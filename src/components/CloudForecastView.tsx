import { useCallback, useEffect, useMemo, useState } from "react";
import { Cloud, ExternalLink, RefreshCw, Sparkles, AlertCircle, MapPin } from "lucide-react";
import type { CloudForecastResponse, ObserverLocation } from "../types";
import { snapToQuarterGrid } from "../lib/astronomy";

interface CloudForecastViewProps {
  location: ObserverLocation;
  onChangeLocation: (loc: ObserverLocation) => void;
}

function coverColor(pct: number | null): string {
  if (pct === null) return "bg-slate-700";
  if (pct <= 20) return "bg-emerald-400";
  if (pct <= 45) return "bg-sky-400";
  if (pct <= 70) return "bg-amber-400";
  return "bg-slate-500";
}

function coverLabel(pct: number | null): string {
  if (pct === null) return "No data";
  if (pct <= 15) return "Clear skies";
  if (pct <= 35) return "Mostly clear";
  if (pct <= 60) return "Partly cloudy";
  if (pct <= 85) return "Mostly cloudy";
  return "Overcast";
}

export function CloudForecastView({ location, onChangeLocation }: CloudForecastViewProps) {
  const [data, setData] = useState<CloudForecastResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latInput, setLatInput] = useState(String(location.lat));
  const [lonInput, setLonInput] = useState(String(location.lon));

  const gridLat = snapToQuarterGrid(location.lat, -90, 90);
  const gridLon = snapToQuarterGrid(location.lon, -180, 180);

  useEffect(() => {
    setLatInput(String(gridLat));
    setLonInput(String(gridLon));
  }, [gridLat, gridLon]);

  const fetchForecast = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const url = `/v1/clouds?lat=${gridLat.toFixed(2)}&lon=${gridLon.toFixed(2)}`;
      const res = await fetch(url);
      const body = await res.json();
      if (!res.ok) {
        setError(body?.error ?? `Request failed (${res.status})`);
        setData(null);
        return;
      }
      setData(body as CloudForecastResponse);
    } catch {
      setError("Could not reach the /v1/clouds forecast endpoint.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [gridLat, gridLon]);

  useEffect(() => {
    void fetchForecast();
  }, [fetchForecast]);

  const hours = useMemo(() => {
    if (!data) return [];
    const nowSec = Date.now() / 1000;
    return data.cover.map((pct, i) => {
      const epochSec = data.start + i * 3600;
      const dt = new Date(epochSec * 1000);
      return {
        index: i,
        epochSec,
        dt,
        pct,
        isPast: epochSec < nowSec - 1800,
        isCurrent: Math.abs(epochSec - nowSec) <= 1800,
      };
    });
  }, [data]);

  const summary = useMemo(() => {
    const upcoming = hours.filter((h) => !h.isPast && h.pct !== null);
    if (upcoming.length === 0) return null;
    const clearHours = upcoming.filter((h) => (h.pct ?? 100) <= 25).length;
    const best = upcoming.reduce((a, b) => ((a.pct ?? 101) <= (b.pct ?? 101) ? a : b));
    const current = hours.find((h) => h.isCurrent) ?? upcoming[0];
    return { clearHours, best, current };
  }, [hours]);

  const handleApplyCoords = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(latInput);
    const lon = Number(lonInput);
    if (Number.isNaN(lat) || Number.isNaN(lon)) return;
    const snappedLat = snapToQuarterGrid(lat, -90, 90);
    const snappedLon = snapToQuarterGrid(lon, -180, 180);
    onChangeLocation({
      name: `${snappedLat.toFixed(2)}°, ${snappedLon.toFixed(2)}°`,
      lat: snappedLat,
      lon: snappedLon,
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-white">
            <Cloud className="h-6 w-6 text-sky-400" />
            Cloud Cover Forecast
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Served by the migrated Node.js <code className="text-sky-300">/v1/clouds</code> API
            (0.25° grid, 3-hour cache, zero URL logging).
          </p>
        </div>

        <button
          onClick={() => void fetchForecast()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Coordinate input bar */}
      <form
        onSubmit={handleApplyCoords}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4"
      >
        <div className="flex items-center gap-2 pr-2 text-sm text-slate-300">
          <MapPin className="h-4 w-4 text-emerald-400" />
          <span className="font-medium">{location.name}</span>
        </div>
        <div>
          <label className="block text-[11px] uppercase tracking-wide text-slate-400">
            Latitude (0.25° grid)
          </label>
          <input
            type="number"
            step="0.25"
            min="-90"
            max="90"
            value={latInput}
            onChange={(e) => setLatInput(e.target.value)}
            className="tabular-nums mt-1 w-28 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-white focus:border-sky-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] uppercase tracking-wide text-slate-400">
            Longitude (0.25° grid)
          </label>
          <input
            type="number"
            step="0.25"
            min="-180"
            max="180"
            value={lonInput}
            onChange={(e) => setLonInput(e.target.value)}
            className="tabular-nums mt-1 w-28 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-white focus:border-sky-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-sky-500 px-3.5 py-1.5 text-sm font-medium text-slate-950 transition hover:bg-sky-400"
        >
          Update Grid Cell
        </button>
      </form>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {summary && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="text-xs uppercase tracking-wide text-slate-400">Current Cover</div>
            <div className="tabular-nums mt-1 text-3xl font-semibold text-white">
              {summary.current.pct !== null ? `${summary.current.pct}%` : "—"}
            </div>
            <div className="mt-0.5 text-xs text-slate-400">{coverLabel(summary.current.pct)}</div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-1 text-xs uppercase tracking-wide text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              Clear Hours Ahead
            </div>
            <div className="tabular-nums mt-1 text-3xl font-semibold text-emerald-400">
              {summary.clearHours}h
            </div>
            <div className="mt-0.5 text-xs text-slate-400">≤ 25% cloud cover next ~72h</div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="text-xs uppercase tracking-wide text-slate-400">Clearest Window</div>
            <div className="tabular-nums mt-1 text-3xl font-semibold text-sky-300">
              {summary.best.pct}%
            </div>
            <div className="mt-0.5 text-xs text-slate-400">
              {summary.best.dt.toLocaleString(undefined, {
                weekday: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </div>
          </div>
        </div>
      )}

      {data && hours.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-slate-200">
              96-Hour Total Cloud Cover (Past 24h + Next 72h)
            </h2>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> Clear
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-sky-400" /> Light
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> Moderate
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-slate-500" /> Overcast
              </span>
            </div>
          </div>

          <div className="overflow-x-auto pb-2">
            <div className="flex h-44 min-w-[720px] items-end gap-[2px] border-b border-slate-700/80 pt-4">
              {hours.map((h) => (
                <div
                  key={h.epochSec}
                  className="group relative flex h-full flex-1 flex-col items-center justify-end"
                  title={`${h.dt.toLocaleString()} — ${h.pct !== null ? `${h.pct}%` : "No data"}`}
                >
                  {h.isCurrent && (
                    <div className="absolute -top-3 bottom-0 w-px bg-sky-400/80" />
                  )}
                  <div
                    className={`w-full rounded-t-sm transition-opacity ${coverColor(h.pct)} ${
                      h.isPast ? "opacity-45" : "opacity-95 group-hover:opacity-100"
                    }`}
                    style={{ height: `${h.pct === null ? 6 : Math.max(4, h.pct)}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-2 flex min-w-[720px] justify-between text-[11px] text-slate-400">
              {[0, 24, 48, 72, 95].map((idx) => {
                const h = hours[idx];
                if (!h) return null;
                return (
                  <span key={idx} className="tabular-nums">
                    {h.dt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Mandatory linked Open-Meteo credit */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-xs text-slate-400">
            <a
              href={data.credit.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-sky-400 hover:underline"
            >
              {data.credit.text}
              <ExternalLink className="h-3 w-3" />
            </a>
            <span className="tabular-nums">
              Fetched {new Date(data.fetched * 1000).toLocaleTimeString()}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
