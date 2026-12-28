import type { VehicleMode } from "../types";

export const EARTH_RADIUS_KM = 6371;
export const AIRPLANE_CEILING_KM = 22; // Realistic max altitude before gravity forces nose down
export const KARMAN_ALT_KM = 100; // Official boundary of space
export const INTERGALACTIC_START_KM = 9.461e12 * 100_000; // 100,000 light-years

export interface FlightMilestone {
  id: string;
  altitudeKm: number;
  label: string;
  points: number;
  vehicleHint?: string;
}

export const FLIGHT_MILESTONES: FlightMilestone[] = [
  { id: "troposphere", altitudeKm: 8, label: "Cruising Altitude (8 km)", points: 100 },
  { id: "stratosphere", altitudeKm: 20, label: "Edge of Airplane Ceiling (20 km)", points: 200, vehicleHint: "Switch to Starship to escape gravity" },
  { id: "karman", altitudeKm: 100, label: "Kármán Line · Gravity Escaped!", points: 500 },
  { id: "leo", altitudeKm: 400, label: "Low Earth Orbit (400 km)", points: 750 },
  { id: "geo", altitudeKm: 35_786, label: "Geostationary Orbit", points: 1000 },
  { id: "lunar", altitudeKm: 384_400, label: "Lunar Distance (384k km)", points: 1500 },
  { id: "solar", altitudeKm: 149_600_000, label: "Deep Solar System (1 AU)", points: 2500 },
  { id: "interstellar", altitudeKm: 9.461e12, label: "Interstellar Space (1 ly)", points: 4000 },
  { id: "galactic_rim", altitudeKm: 9.461e12 * 50_000, label: "Milky Way Rim (50 kly)", points: 6000 },
  { id: "intergalactic", altitudeKm: 9.461e12 * 2_500_000, label: "Intergalactic Void (Andromeda Range)", points: 10000 },
];

export interface FlightRecord {
  bestAltitudeKm: number;
  bestScore: number;
}

const FLIGHT_RECORD_KEY = "meridian_flight_record_v1";

export function loadFlightRecord(): FlightRecord {
  try {
    const raw = window.localStorage.getItem(FLIGHT_RECORD_KEY);
    if (!raw) return { bestAltitudeKm: 0, bestScore: 0 };
    const parsed = JSON.parse(raw) as Partial<FlightRecord>;
    return {
      bestAltitudeKm: Number.isFinite(parsed.bestAltitudeKm) ? Math.max(0, parsed.bestAltitudeKm!) : 0,
      bestScore: Number.isFinite(parsed.bestScore) ? Math.max(0, parsed.bestScore!) : 0,
    };
  } catch {
    return { bestAltitudeKm: 0, bestScore: 0 };
  }
}

export function saveFlightRecord(rec: FlightRecord): void {
  try {
    window.localStorage.setItem(FLIGHT_RECORD_KEY, JSON.stringify(rec));
  } catch {
    // Ignore storage quota errors.
  }
}

export function computeGravityG(altKm: number): number {
  const ratio = EARTH_RADIUS_KM / (EARTH_RADIUS_KM + Math.max(0, altKm));
  return ratio * ratio;
}

export function getFlightZone(altKm: number): string {
  if (altKm < 12) return "Troposphere";
  if (altKm < 50) return "Stratosphere";
  if (altKm < KARMAN_ALT_KM) return "Mesosphere";
  if (altKm < 2_000) return "Low Earth Orbit";
  if (altKm < 100_000) return "High Earth Orbit";
  if (altKm < 1_500_000) return "Cislunar Space";
  if (altKm < 9.461e12 * 0.1) return "Solar System";
  if (altKm < 9.461e12 * 100) return "Local Interstellar";
  if (altKm < 9.461e12 * 100_000) return "Milky Way Disk";
  return "Intergalactic Space";
}

export function formatAltitude(altKm: number): string {
  const km = Math.max(0, altKm);
  const lyKm = 9.461e12;
  const auKm = 149_597_870.7;
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 1000) return `${km.toFixed(1)} km`;
  if (km < 1_000_000) return `${(km / 1000).toFixed(1)}k km`;
  if (km < auKm * 0.5) return `${(km / 1_000_000).toFixed(2)}M km`;
  if (km < lyKm * 0.1) return `${(km / auKm).toFixed(2)} AU`;
  const ly = km / lyKm;
  if (ly < 1000) return `${ly.toFixed(2)} ly`;
  if (ly < 1_000_000) return `${(ly / 1000).toFixed(1)} kly`;
  return `${(ly / 1_000_000).toFixed(2)} Mly`;
}

export function formatSpeed(speedKms: number, vehicle: VehicleMode): string {
  if (vehicle === "airplane") {
    const knots = speedKms * 1943.84;
    if (speedKms > 0.343) {
      return `Mach ${(speedKms / 0.343).toFixed(2)}`;
    }
    return `${Math.round(knots)} kt`;
  }
  const c = 299_792.458;
  if (speedKms < 100) return `${speedKms.toFixed(1)} km/s`;
  if (speedKms < c * 0.05) return `${(speedKms / 1000).toFixed(1)}k km/s`;
  const fracC = speedKms / c;
  if (fracC < 1) return `${fracC.toFixed(2)} c`;
  return `Warp ${Math.pow(fracC, 1 / 3).toFixed(2)}`;
}

/** Zero-dependency procedural Web Audio synthesizer for flight hum & beacon/milestone chimes. */
export class FlightAudioEngine {
  private ctx: AudioContext | null = null;
  private oscMain: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private gainMain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private active = false;

  start(): void {
    if (this.active) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = this.ctx ?? new AudioCtx();
      this.ctx = ctx;
      if (ctx.state === "suspended") void ctx.resume();

      const oscMain = ctx.createOscillator();
      const oscSub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gainMain = ctx.createGain();

      oscMain.type = "sawtooth";
      oscMain.frequency.value = 68;
      oscSub.type = "sine";
      oscSub.frequency.value = 34;

      filter.type = "lowpass";
      filter.frequency.value = 260;

      gainMain.gain.value = 0.0001;

      oscMain.connect(filter);
      oscSub.connect(filter);
      filter.connect(gainMain);
      gainMain.connect(ctx.destination);

      oscMain.start();
      oscSub.start();

      this.oscMain = oscMain;
      this.oscSub = oscSub;
      this.filter = filter;
      this.gainMain = gainMain;
      this.active = true;
    } catch {
      // AudioContext blocked or unsupported; silently continue.
    }
  }

  update(enabled: boolean, vehicle: VehicleMode, throttle: number, warpFactor: number): void {
    if (!this.active || !this.ctx || !this.oscMain || !this.oscSub || !this.gainMain || !this.filter) return;
    const now = this.ctx.currentTime;
    if (!enabled) {
      this.gainMain.gain.setTargetAtTime(0.0001, now, 0.12);
      return;
    }
    const baseFreq = vehicle === "airplane" ? 58 + throttle * 75 : 44 + throttle * 48 + Math.min(180, warpFactor * 38);
    this.oscMain.type = vehicle === "airplane" ? "sawtooth" : "triangle";
    this.oscMain.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.oscSub.frequency.setTargetAtTime(baseFreq * (vehicle === "airplane" ? 0.5 : 0.75), now, 0.08);
    this.filter.frequency.setTargetAtTime(
      vehicle === "airplane" ? 200 + throttle * 480 : 340 + throttle * 900 + Math.min(1200, warpFactor * 220),
      now,
      0.08,
    );
    this.gainMain.gain.setTargetAtTime(0.014 + throttle * 0.022, now, 0.1);
  }

  playChime(kind: "beacon" | "milestone" | "ceiling"): void {
    if (!this.ctx) return;
    try {
      const ctx = this.ctx;
      if (ctx.state === "suspended") void ctx.resume();
      const now = ctx.currentTime;
      const notes =
        kind === "milestone"
          ? [523.25, 659.25, 783.99, 1046.5]
          : kind === "beacon"
            ? [587.33, 880]
            : [220, 185];
      notes.forEach((freq, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = kind === "ceiling" ? "sawtooth" : "sine";
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, now + idx * 0.065);
        g.gain.exponentialRampToValueAtTime(kind === "ceiling" ? 0.035 : 0.045, now + idx * 0.065 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.065 + 0.32);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(now + idx * 0.065);
        o.stop(now + idx * 0.065 + 0.35);
      });
    } catch {
      // Ignore audio errors.
    }
  }

  stop(): void {
    if (!this.active) return;
    try {
      this.oscMain?.stop();
      this.oscSub?.stop();
      this.oscMain?.disconnect();
      this.oscSub?.disconnect();
      this.filter?.disconnect();
      this.gainMain?.disconnect();
    } catch {
      // ignore
    }
    this.oscMain = null;
    this.oscSub = null;
    this.filter = null;
    this.gainMain = null;
    this.active = false;
  }

  dispose(): void {
    this.stop();
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
