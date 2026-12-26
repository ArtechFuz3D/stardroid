import crypto from "node:crypto";

const MINUTE = 60;
export const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Below Open-Meteo's free limits of 600 a minute, 5,000 an hour and 10,000 a day.
// Longest first, so that a refusal reports the longest wait.
export const CAPS = [
  { seconds: DAY, max: 9_000 },
  { seconds: HOUR, max: 4_500 },
  { seconds: MINUTE, max: 300 },
] as const;

export const MAX_CONSECUTIVE_FAILURES = 5;
export const CIRCUIT_OPEN_SECONDS = HOUR;
export const MAX_IN_FLIGHT = 4;
export const UPSTREAM_TIMEOUT_SECONDS = 4;
export const LEASE_SECONDS = UPSTREAM_TIMEOUT_SECONDS + 2;
export const BUSY_RETRY_SECONDS = 5;

export type Permit =
  | { allowed: true; lease: string }
  | { allowed: false; reason: "capped" | "circuit_open" | "busy"; retryAfter: number };

export type UpstreamResult = "ok" | "failed" | "rate_limited";

interface LimiterState {
  counts: { window: number; calls: number }[];
  leases: { id: string; expires: number }[];
  consecutiveFailures: number;
  openUntil: number;
}

/**
 * In-memory Node.js port of the Cloudflare Durable Object UpstreamLimiter (api/src/limiter.ts).
 * Methods are synchronous so concurrent requests cannot interleave within a turn.
 */
export class UpstreamLimiter {
  private state: LimiterState = {
    counts: [],
    leases: [],
    consecutiveFailures: 0,
    openUntil: 0,
  };

  acquire(): Permit {
    const now = Date.now() / 1000;
    const state = this.state;
    if (now < state.openUntil) {
      return {
        allowed: false,
        reason: "circuit_open",
        retryAfter: Math.ceil(state.openUntil - now),
      };
    }

    const counts = CAPS.map(({ seconds }, i) => {
      const window = Math.floor(now / seconds);
      const previous = state.counts[i];
      return { window, calls: previous?.window === window ? previous.calls : 0 };
    });

    for (const [i, { seconds, max }] of CAPS.entries()) {
      const entry = counts[i]!;
      if (entry.calls >= max) {
        const retryAfter = Math.ceil((entry.window + 1) * seconds - now);
        return { allowed: false, reason: "capped", retryAfter };
      }
    }

    const leases = state.leases.filter(({ expires }) => expires > now);
    if (leases.length >= MAX_IN_FLIGHT) {
      return { allowed: false, reason: "busy", retryAfter: BUSY_RETRY_SECONDS };
    }

    const lease = crypto.randomUUID();
    for (const count of counts) count.calls++;
    this.state = {
      ...state,
      counts,
      leases: [...leases, { id: lease, expires: now + LEASE_SECONDS }],
    };
    return { allowed: true, lease };
  }

  report(lease: string, result: UpstreamResult): void {
    const loaded = this.state;
    const state = { ...loaded, leases: loaded.leases.filter(({ id }) => id !== lease) };
    if (result === "ok") {
      this.state = { ...state, consecutiveFailures: 0 };
      return;
    }
    const consecutiveFailures = state.consecutiveFailures + 1;
    if (result === "rate_limited" || consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      const openUntil = Date.now() / 1000 + CIRCUIT_OPEN_SECONDS;
      this.state = { ...state, consecutiveFailures: 0, openUntil };
    } else {
      this.state = { ...state, consecutiveFailures };
    }
  }
}
