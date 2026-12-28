import type { SolarSystemPosition } from "../types";

export const SOLAR_KM_PER_UNIT = 1_010_000; // 148 units * 1.01M km ≈ 149.5M km (1.00 AU)

export interface SolarBodySpec {
  id: string;
  name: string;
  kind: "star" | "planet" | "moon" | "dwarf_planet";
  color: string;
  orbitUnits: number; // Distance from Sun in scene units (Moon is relative to Earth)
  visualRadius: number;
  arriveRadius: number;
  axialTiltDeg: number;
  orbitInclinationDeg: number;
  points: number;
  tagline: string;
  hasRing?: "saturn" | "uranus";
  realDistanceLabel: string;
}

export const SOLAR_SYSTEM_BODIES: SolarBodySpec[] = [
  {
    id: "sun",
    name: "Sun",
    kind: "star",
    color: "#fde047",
    orbitUnits: 0,
    visualRadius: 22,
    arriveRadius: 54,
    axialTiltDeg: 7.25,
    orbitInclinationDeg: 0,
    points: 1000,
    tagline: "G-type main-sequence star · Center of the Solar System",
    realDistanceLabel: "0 AU",
  },
  {
    id: "mercury",
    name: "Mercury",
    kind: "planet",
    color: "#a8a29e",
    orbitUnits: 62,
    visualRadius: 2.3,
    arriveRadius: 9.5,
    axialTiltDeg: 0.03,
    orbitInclinationDeg: 7.0,
    points: 600,
    tagline: "Scorched cratered world · Innermost rocky planet",
    realDistanceLabel: "0.39 AU",
  },
  {
    id: "venus",
    name: "Venus",
    kind: "planet",
    color: "#fbbf24",
    orbitUnits: 102,
    visualRadius: 3.9,
    arriveRadius: 13.5,
    axialTiltDeg: 177.4,
    orbitInclinationDeg: 3.4,
    points: 600,
    tagline: "Dense golden cloud decks · Super-rotating atmosphere",
    realDistanceLabel: "0.72 AU",
  },
  {
    id: "earth",
    name: "Earth",
    kind: "planet",
    color: "#38bdf8",
    orbitUnits: 148,
    visualRadius: 4.5,
    arriveRadius: 14.5,
    axialTiltDeg: 23.4,
    orbitInclinationDeg: 0,
    points: 200,
    tagline: "Oceanic biosphere · Homeworld",
    realDistanceLabel: "1.00 AU",
  },
  {
    id: "moon",
    name: "Moon",
    kind: "moon",
    color: "#cbd5e1",
    orbitUnits: 14.5, // Relative to Earth
    visualRadius: 1.4,
    arriveRadius: 6.2,
    axialTiltDeg: 6.7,
    orbitInclinationDeg: 5.1,
    points: 500,
    tagline: "Earth's natural satellite · First stop off-world",
    realDistanceLabel: "384k km",
  },
  {
    id: "mars",
    name: "Mars",
    kind: "planet",
    color: "#f97316",
    orbitUnits: 215,
    visualRadius: 3.2,
    arriveRadius: 11.5,
    axialTiltDeg: 25.2,
    orbitInclinationDeg: 1.85,
    points: 750,
    tagline: "Iron-oxide canyons & polar ice caps · Red Planet",
    realDistanceLabel: "1.52 AU",
  },
  {
    id: "jupiter",
    name: "Jupiter",
    kind: "planet",
    color: "#fdba74",
    orbitUnits: 340,
    visualRadius: 11.5,
    arriveRadius: 32,
    axialTiltDeg: 3.1,
    orbitInclinationDeg: 1.3,
    points: 1000,
    tagline: "Gas giant · Great Red Spot & swirling cloud belts",
    realDistanceLabel: "5.20 AU",
  },
  {
    id: "saturn",
    name: "Saturn",
    kind: "planet",
    color: "#fde68a",
    orbitUnits: 475,
    visualRadius: 9.8,
    arriveRadius: 33,
    axialTiltDeg: 26.7,
    orbitInclinationDeg: 2.5,
    points: 1200,
    tagline: "Ringed gas giant · Crystalline ice-and-rock ring system",
    hasRing: "saturn",
    realDistanceLabel: "9.58 AU",
  },
  {
    id: "uranus",
    name: "Uranus",
    kind: "planet",
    color: "#67e8f9",
    orbitUnits: 605,
    visualRadius: 6.4,
    arriveRadius: 20,
    axialTiltDeg: 97.8,
    orbitInclinationDeg: 0.77,
    points: 1350,
    tagline: "Ice giant tilted on its side · Faint vertical ring",
    hasRing: "uranus",
    realDistanceLabel: "19.2 AU",
  },
  {
    id: "neptune",
    name: "Neptune",
    kind: "planet",
    color: "#60a5fa",
    orbitUnits: 725,
    visualRadius: 6.2,
    arriveRadius: 19.5,
    axialTiltDeg: 28.3,
    orbitInclinationDeg: 1.77,
    points: 1500,
    tagline: "Deep azure ice giant · Supersonic methane winds",
    realDistanceLabel: "30.1 AU",
  },
  {
    id: "pluto",
    name: "Pluto",
    kind: "dwarf_planet",
    color: "#e2c8b0",
    orbitUnits: 840,
    visualRadius: 2.0,
    arriveRadius: 8.5,
    axialTiltDeg: 122.5,
    orbitInclinationDeg: 11.0,
    points: 1800,
    tagline: "Kuiper Belt dwarf planet · Heart-shaped nitrogen glacier",
    realDistanceLabel: "39.5 AU",
  },
];

const BODY_BY_ID = new Map(SOLAR_SYSTEM_BODIES.map((b) => [b.id, b]));

export function getSolarBodySpec(id: string): SolarBodySpec | undefined {
  return BODY_BY_ID.get(id.toLowerCase());
}

/**
 * Computes heliocentric 3D coordinates (scene units, XZ ecliptic plane) for every explorable body.
 * Deterministic phase offsets anchored to the simulation date so planets feel alive and aligned.
 */
export function computeSolarBodyPositions(
  bodies: SolarSystemPosition[],
  timeMs: number,
  out: Record<string, { x: number; y: number; z: number }> = {},
): Record<string, { x: number; y: number; z: number }> {
  const days = timeMs / 86_400_000;
  // Rough realistic mean orbital periods in days for smooth heliocentric positions.
  const orbitalPeriodDays: Record<string, number> = {
    mercury: 87.97,
    venus: 224.7,
    earth: 365.25,
    moon: 27.32,
    mars: 686.98,
    jupiter: 4332.59,
    saturn: 10759.22,
    uranus: 30688.5,
    neptune: 60182,
    pluto: 90560,
  };
  // Spread initial angles aesthetically so inner & outer planets are all easy to spot & fly between.
  const epochOffsetRad: Record<string, number> = {
    mercury: 0.7,
    venus: 2.15,
    earth: 0.0,
    moon: 0.85,
    mars: -0.45,
    jupiter: 0.55,
    saturn: -0.95,
    uranus: 1.4,
    neptune: -1.65,
    pluto: 2.55,
  };

  // Optional subtle nudge from live eclipticLon for sun/earth alignment coherence.
  const sunEntry = bodies.find((b) => b.id === "sun");
  const baseAngle = sunEntry?.eclipticLon !== undefined ? ((sunEntry.eclipticLon + 180) * Math.PI) / 180 : 0;

  out.sun = { x: 0, y: 0, z: 0 };

  const earthPeriod = orbitalPeriodDays.earth!;
  const earthAngle = baseAngle + (days / earthPeriod) * Math.PI * 2;
  const earthSpec = BODY_BY_ID.get("earth")!;
  const earthPos = {
    x: Math.cos(earthAngle) * earthSpec.orbitUnits,
    y: 0,
    z: Math.sin(earthAngle) * earthSpec.orbitUnits,
  };
  out.earth = earthPos;

  for (const spec of SOLAR_SYSTEM_BODIES) {
    if (spec.id === "sun" || spec.id === "earth") continue;
    const period = orbitalPeriodDays[spec.id] ?? 365.25;
    const inc = (spec.orbitInclinationDeg * Math.PI) / 180;
    const angle = (epochOffsetRad[spec.id] ?? 0) + (days / period) * Math.PI * 2 + baseAngle * 0.15;
    if (spec.id === "moon") {
      const mAng = (epochOffsetRad.moon ?? 0) + (days / period) * Math.PI * 2;
      out.moon = {
        x: earthPos.x + Math.cos(mAng) * spec.orbitUnits,
        y: Math.sin(mAng) * Math.sin(inc) * spec.orbitUnits,
        z: earthPos.z + Math.sin(mAng) * spec.orbitUnits,
      };
    } else {
      out[spec.id] = {
        x: Math.cos(angle) * spec.orbitUnits,
        y: Math.sin(angle) * Math.sin(inc) * spec.orbitUnits,
        z: Math.sin(angle) * spec.orbitUnits,
      };
    }
  }
  return out;
}

const EXPLORED_STORAGE_KEY = "meridian_explored_bodies_v1";

export function loadExploredBodies(): Set<string> {
  try {
    const raw = window.localStorage.getItem(EXPLORED_STORAGE_KEY);
    if (!raw) return new Set(["earth"]);
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) return new Set(["earth", ...arr.map((x) => String(x))]);
  } catch {
    // ignore storage errors
  }
  return new Set(["earth"]);
}

export function saveExploredBodies(ids: Set<string>): void {
  try {
    window.localStorage.setItem(EXPLORED_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage errors
  }
}

export function formatNavDistanceKm(km: number): string {
  const val = Math.max(0, km);
  const auKm = 149_597_870.7;
  const lyKm = 9.461e12;
  if (val < 1) return `${Math.round(val * 1000)} m`;
  if (val < 10_000) return `${Math.round(val).toLocaleString()} km`;
  if (val < 1_000_000) return `${(val / 1000).toFixed(1)}k km`;
  if (val < auKm * 0.45) return `${(val / 1_000_000).toFixed(1)}M km`;
  if (val < lyKm * 0.1) return `${(val / auKm).toFixed(2)} AU`;
  return `${(val / lyKm).toFixed(2)} ly`;
}

export function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "—";
  if (seconds < 1) return "Arriving";
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  if (seconds < 3600) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}m ${s.toString().padStart(2, "0")}s`;
  }
  const h = Math.floor(seconds / 3600);
  if (h < 100) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}
