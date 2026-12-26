import type { Request, Response } from "express";
import {
  CIRCUIT_OPEN_SECONDS,
  HOUR,
  UPSTREAM_TIMEOUT_SECONDS,
  UpstreamLimiter,
  type UpstreamResult,
} from "./limiter.js";

// Never log here: the URL holds the user's grid cell. See api/README.md, "Logging must stay off".

const CACHE_SECONDS = 3 * HOUR;
const USER_AGENT = "SkyMap-api/1.0 (+https://getskymap.app)";
const CREDIT = { text: "Weather data by Open-Meteo.com", url: "https://open-meteo.com/" };
const EXPECTED_HOURS = 4 * 24;

export interface Forecast {
  start: number;
  cover: (number | null)[];
  fetched: number;
  credit: { text: string; url: string };
}

interface Cell {
  lat: number;
  lon: number;
}

type Outcome =
  | "rejected"
  | "cache_hit"
  | "upstream_ok"
  | "upstream_failed"
  | "upstream_rate_limited"
  | "capped"
  | "circuit_open"
  | "busy"
  | "internal_error";

interface CacheEntry {
  body: string;
  expiresAt: number;
}

const limiter = new UpstreamLimiter();
const forecastCache = new Map<string, CacheEntry>();
const totals = new Map<Outcome, number>();

function recordOutcome(outcome: Outcome): void {
  totals.set(outcome, (totals.get(outcome) ?? 0) + 1);
}

function sendJson(
  res: Response,
  status: number,
  body: string,
  headers: Record<string, string> = {},
): void {
  res.status(status);
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(headers)) {
    res.setHeader(k, v);
  }
  res.send(body);
}

function sendFailure(
  res: Response,
  status: number,
  error: string,
  headers: Record<string, string> = {},
): void {
  sendJson(res, status, JSON.stringify({ error }), headers);
}

function sendUnavailable(res: Response, retryAfter: number): void {
  sendFailure(res, 503, "Forecast unavailable, try later", {
    "Retry-After": String(retryAfter),
  });
}

function parseGridCoordinate(text: string | null, limit: number): number | null {
  if (text === null || !/^-?\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Math.abs(value) <= limit && Number.isInteger(value * 4) ? value : null;
}

function parseCell(rawUrl: string): Cell | null {
  const qIndex = rawUrl.indexOf("?");
  if (qIndex === -1) return null;
  const params = new URLSearchParams(rawUrl.slice(qIndex + 1));
  if (params.size !== 2) return null;
  const lat = parseGridCoordinate(params.get("lat"), 90);
  const lon = parseGridCoordinate(params.get("lon"), 180);
  return lat === null || lon === null ? null : { lat, lon };
}

function cacheKey({ lat, lon }: Cell): string {
  // Normalize -0 to 0 to match api/src/index.ts behavior.
  const normLat = Object.is(lat, -0) ? 0 : lat;
  const normLon = Object.is(lon, -0) ? 0 : lon;
  return `${normLat.toFixed(2)},${normLon.toFixed(2)}`;
}

function isCover(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && value >= 0 && value <= 100);
}

function parseForecast(body: unknown): Forecast | null {
  const hourly = (body as { hourly?: { time?: unknown; cloud_cover?: unknown } } | null)?.hourly;
  const time = hourly?.time;
  const cover = hourly?.cloud_cover;
  if (!Array.isArray(time) || !Array.isArray(cover)) return null;
  if (time.length !== EXPECTED_HOURS || cover.length !== EXPECTED_HOURS) return null;

  const start: unknown = time[0];
  if (typeof start !== "number" || start <= 0 || !Number.isInteger(start / HOUR)) return null;
  if (!time.every((t, i) => t === start + i * HOUR)) return null;
  if (!cover.every(isCover)) return null;

  return {
    start,
    cover: cover.map((c) => (c === null ? null : Math.round(c))),
    fetched: Math.floor(Date.now() / 1000),
    credit: CREDIT,
  };
}

async function fetchForecast({ lat, lon }: Cell): Promise<Forecast | "failed" | "rate_limited"> {
  const normLat = Object.is(lat, -0) ? 0 : lat;
  const normLon = Object.is(lon, -0) ? 0 : lon;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${normLat.toFixed(2)}&longitude=${normLon.toFixed(2)}` +
    "&hourly=cloud_cover&past_days=1&forecast_days=3&timeformat=unixtime";
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      redirect: "manual",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_SECONDS * 1000),
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return response.status === 429 ? "rate_limited" : "failed";
    }
    return parseForecast(await response.json()) ?? "failed";
  } catch {
    return "failed";
  }
}

export async function handleCloudsRequest(req: Request, res: Response): Promise<void> {
  try {
    if (req.path !== "/v1/clouds") {
      recordOutcome("rejected");
      sendFailure(res, 404, "Not found");
      return;
    }
    if (req.method !== "GET") {
      recordOutcome("rejected");
      sendFailure(res, 405, "Method not allowed", { Allow: "GET" });
      return;
    }
    const cell = parseCell(req.originalUrl);
    if (!cell) {
      recordOutcome("rejected");
      sendFailure(res, 400, "Expected only lat and lon, on a 0.25 degree grid");
      return;
    }

    const key = cacheKey(cell);
    const cached = forecastCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      recordOutcome("cache_hit");
      sendJson(res, 200, cached.body);
      return;
    }
    if (cached) {
      forecastCache.delete(key);
    }

    const permit = limiter.acquire();
    if (!permit.allowed) {
      recordOutcome(permit.reason);
      sendUnavailable(res, permit.retryAfter);
      return;
    }

    const forecast = await fetchForecast(cell);
    const result: UpstreamResult = typeof forecast === "string" ? forecast : "ok";
    limiter.report(permit.lease, result);

    if (forecast === "rate_limited") {
      recordOutcome("upstream_rate_limited");
      sendUnavailable(res, CIRCUIT_OPEN_SECONDS);
      return;
    }
    if (forecast === "failed") {
      recordOutcome("upstream_failed");
      sendFailure(res, 502, "Forecast provider failed");
      return;
    }

    const body = JSON.stringify(forecast);
    forecastCache.set(key, { body, expiresAt: Date.now() + CACHE_SECONDS * 1000 });
    if (forecastCache.size > 500) {
      const now = Date.now();
      for (const [k, entry] of forecastCache.entries()) {
        if (entry.expiresAt <= now) forecastCache.delete(k);
      }
    }

    recordOutcome("upstream_ok");
    sendJson(res, 200, body);
  } catch {
    recordOutcome("internal_error");
    sendFailure(res, 500, "Internal error");
  }
}
