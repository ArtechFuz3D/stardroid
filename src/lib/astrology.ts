import type { AstrologicalAngles, CalendarSystem, RetrogradeInfo } from "../types";
import { getSolarSystemPositions, julianCenturies, meanSiderealTime } from "./astronomy";

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const OBLIQUITY_DEG = 23.439281;

export function normalizeDeg(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

/** Converts equatorial RA/Dec (deg) to ecliptic longitude/latitude (deg). */
export function raDecToEcliptic(raDeg: number, decDeg: number): { lon: number; lat: number } {
  const ra = raDeg * DEG_TO_RAD;
  const dec = decDeg * DEG_TO_RAD;
  const eps = OBLIQUITY_DEG * DEG_TO_RAD;
  const sinLat = Math.sin(dec) * Math.cos(eps) - Math.cos(dec) * Math.sin(eps) * Math.sin(ra);
  const lat = Math.asin(Math.max(-1, Math.min(1, sinLat))) * RAD_TO_DEG;
  const y = Math.sin(ra) * Math.cos(eps) + Math.tan(dec) * Math.sin(eps);
  const x = Math.cos(ra);
  const lon = normalizeDeg(Math.atan2(y, x) * RAD_TO_DEG);
  return { lon, lat };
}

/** Converts ecliptic longitude/latitude (deg) to equatorial RA/Dec (deg). */
export function eclipticToRaDec(lonDeg: number, latDeg = 0): { ra: number; dec: number } {
  const lon = lonDeg * DEG_TO_RAD;
  const lat = latDeg * DEG_TO_RAD;
  const eps = OBLIQUITY_DEG * DEG_TO_RAD;
  const sinDec = Math.sin(lat) * Math.cos(eps) + Math.cos(lat) * Math.sin(eps) * Math.sin(lon);
  const dec = Math.asin(Math.max(-1, Math.min(1, sinDec))) * RAD_TO_DEG;
  const y = Math.sin(lon) * Math.cos(eps) - Math.tan(lat) * Math.sin(eps);
  const x = Math.cos(lon);
  const ra = normalizeDeg(Math.atan2(y, x) * RAD_TO_DEG);
  return { ra, dec };
}

/** Lahiri ayanamsa (approximate precession offset from Tropical to Sidereal zodiac). */
export function getLahiriAyanamsa(date: Date): number {
  const jc = julianCenturies(date);
  return 23.85708 + 1.39697 * jc;
}

export interface ZodiacSignDef {
  name: string;
  symbol: string;
  startDeg: number;
  element: string;
  color: string;
}

export const ZODIAC_SIGNS: ZodiacSignDef[] = [
  { name: "Aries", symbol: "♈", startDeg: 0, element: "Fire", color: "#ef4444" },
  { name: "Taurus", symbol: "♉", startDeg: 30, element: "Earth", color: "#84cc16" },
  { name: "Gemini", symbol: "♊", startDeg: 60, element: "Air", color: "#eab308" },
  { name: "Cancer", symbol: "♋", startDeg: 90, element: "Water", color: "#38bdf8" },
  { name: "Leo", symbol: "♌", startDeg: 120, element: "Fire", color: "#f97316" },
  { name: "Virgo", symbol: "♍", startDeg: 150, element: "Earth", color: "#22c55e" },
  { name: "Libra", symbol: "♎", startDeg: 180, element: "Air", color: "#f472b6" },
  { name: "Scorpio", symbol: "♏", startDeg: 210, element: "Water", color: "#dc2626" },
  { name: "Sagittarius", symbol: "♐", startDeg: 240, element: "Fire", color: "#a855f7" },
  { name: "Capricorn", symbol: "♑", startDeg: 270, element: "Earth", color: "#64748b" },
  { name: "Aquarius", symbol: "♒", startDeg: 300, element: "Air", color: "#06b6d4" },
  { name: "Pisces", symbol: "♓", startDeg: 330, element: "Water", color: "#818cf8" },
];

export const CHINESE_MANSIONS_GROUPS = [
  { name: "Azure Dragon", short: "East · Dragon", startDeg: 195, color: "#10b981" },
  { name: "Black Tortoise", short: "North · Tortoise", startDeg: 285, color: "#38bdf8" },
  { name: "White Tiger", short: "West · Tiger", startDeg: 15, color: "#e2e8f0" },
  { name: "Vermilion Bird", short: "South · Bird", startDeg: 105, color: "#f97316" },
];

export const CHINESE_28_XIU = [
  "Jiao", "Kang", "Di", "Fang", "Xin", "Wei", "Ji",
  "Dou", "Niu", "Nü", "Xu", "Wei*", "Shi", "Bi",
  "Kui", "Lou", "Wei†", "Mao", "Bi*", "Zui", "Shen",
  "Jing", "Gui", "Liu", "Xing", "Zhang", "Yi", "Zhen",
];

export const MAYAN_HAAB_MONTHS = [
  "Pop", "Wo'", "Sip", "Sotz'", "Sek", "Xul", "Yaxk'in", "Mol", "Ch'en",
  "Yax", "Sak'", "Keh", "Mak", "K'ank'in", "Muwan", "Pax", "K'ayab", "Kumk'u",
];

export function signFromLongitude(lonDeg: number): {
  sign: ZodiacSignDef;
  degreeInSign: number;
} {
  const n = normalizeDeg(lonDeg);
  const idx = Math.floor(n / 30) % 12;
  return { sign: ZODIAC_SIGNS[idx]!, degreeInSign: n - idx * 30 };
}

export function getCalendarSegments(
  system: CalendarSystem,
  ayanamsaDeg: number,
): { label: string; symbol: string; startDeg: number; spanDeg: number; sublabel?: string }[] {
  if (system === "tropical") {
    return ZODIAC_SIGNS.map((z) => ({
      label: z.name,
      symbol: z.symbol,
      startDeg: z.startDeg,
      spanDeg: 30,
      sublabel: z.element,
    }));
  }
  if (system === "sidereal") {
    return ZODIAC_SIGNS.map((z) => ({
      label: z.name,
      symbol: z.symbol,
      startDeg: normalizeDeg(z.startDeg + ayanamsaDeg),
      spanDeg: 30,
      sublabel: `Lahiri +${ayanamsaDeg.toFixed(1)}°`,
    }));
  }
  if (system === "chinese") {
    const span = 360 / 28;
    return CHINESE_28_XIU.map((name, i) => ({
      label: name,
      symbol: String(i + 1),
      startDeg: normalizeDeg(i * span + 195),
      spanDeg: span,
      sublabel: CHINESE_MANSIONS_GROUPS[Math.floor(i / 7)]?.name,
    }));
  }
  // Mayan Haab' solar cycle (18 months of ~19.7° + 5-day Wayeb')
  const degPerDay = 360 / 365;
  const segs: { label: string; symbol: string; startDeg: number; spanDeg: number; sublabel?: string }[] =
    MAYAN_HAAB_MONTHS.map((m, i) => ({
      label: m,
      symbol: String(i + 1),
      startDeg: normalizeDeg(i * 20 * degPerDay),
      spanDeg: 20 * degPerDay,
      sublabel: "20 days",
    }));
  segs.push({
    label: "Wayeb'",
    symbol: "✦",
    startDeg: normalizeDeg(360 - 5 * degPerDay),
    spanDeg: 5 * degPerDay,
    sublabel: "5 days",
  });
  return segs;
}

/** Computes real-time ASC, DSC, MC, IC and Vernal Equinox from LST and observer latitude. */
export function getAstrologicalAngles(date: Date, observerLat: number, observerLon: number): AstrologicalAngles {
  const lstDeg = meanSiderealTime(date, observerLon);
  const ramc = lstDeg * DEG_TO_RAD;
  const eps = OBLIQUITY_DEG * DEG_TO_RAD;
  const lat = observerLat * DEG_TO_RAD;

  // Midheaven (MC): intersection of local meridian with ecliptic.
  const mcLon = normalizeDeg(Math.atan2(Math.sin(ramc), Math.cos(ramc) * Math.cos(eps)) * RAD_TO_DEG);
  const icLon = normalizeDeg(mcLon + 180);

  // Ascendant (ASC): eastern intersection of horizon with ecliptic.
  const ascY = Math.cos(ramc);
  const ascX = -(Math.sin(eps) * Math.tan(lat) + Math.cos(eps) * Math.sin(ramc));
  const ascLon = normalizeDeg(Math.atan2(ascY, ascX) * RAD_TO_DEG);
  const dscLon = normalizeDeg(ascLon + 180);

  const ascEq = eclipticToRaDec(ascLon, 0);
  const dscEq = eclipticToRaDec(dscLon, 0);
  const mcEq = eclipticToRaDec(mcLon, 0);
  const icEq = eclipticToRaDec(icLon, 0);

  return {
    asc: { ...ascEq, lon: ascLon },
    dsc: { ...dscEq, lon: dscLon },
    mc: { ...mcEq, lon: mcLon },
    ic: { ...icEq, lon: icLon },
    vernalEquinox: { ra: 0, dec: 0 },
    ayanamsaDeg: getLahiriAyanamsa(date),
  };
}

/** Signed shortest angular difference (b - a) in [-180, 180]. */
function signedDeltaDeg(a: number, b: number): number {
  let d = (b - a) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

const RETROGRADE_PLANET_IDS = new Set([
  "mercury",
  "venus",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
  "pluto",
]);

/** Fast retrograde/direct analysis + ecliptic motion loop trail for planets. */
export function computeRetrogradeData(
  date: Date,
  trailDays = 120,
): Record<string, RetrogradeInfo> {
  const halfDayMs = 12 * 3600_000;
  const dayMs = 24 * 3600_000;
  const ayanamsa = getLahiriAyanamsa(date);

  const nowBodies = getSolarSystemPositions(date);
  const prevBodies = getSolarSystemPositions(new Date(date.getTime() - halfDayMs));
  const nextBodies = getSolarSystemPositions(new Date(date.getTime() + halfDayMs));

  const out: Record<string, RetrogradeInfo> = {};
  const stepDays = Math.max(2, Math.round(trailDays / 32));
  const halfWindow = Math.round(trailDays / 2);

  // Sample ephemeris once per day offset (shared across all planets for speed).
  const trailSamples: {
    d: number;
    pos: ReturnType<typeof getSolarSystemPositions>;
    next: ReturnType<typeof getSolarSystemPositions>;
  }[] = [];
  for (let d = -halfWindow; d <= halfWindow; d += stepDays) {
    const t = new Date(date.getTime() + d * dayMs);
    const tNext = new Date(t.getTime() + dayMs);
    trailSamples.push({
      d,
      pos: getSolarSystemPositions(t),
      next: getSolarSystemPositions(tNext),
    });
  }

  for (let i = 0; i < nowBodies.length; i++) {
    const b = nowBodies[i]!;
    const p = prevBodies[i]!;
    const n = nextBodies[i]!;
    const eNow = raDecToEcliptic(b.ra, b.dec);
    const ePrev = raDecToEcliptic(p.ra, p.dec);
    const eNext = raDecToEcliptic(n.ra, n.dec);
    const dailySpeedDeg = signedDeltaDeg(ePrev.lon, eNext.lon);
    const isPlanet = RETROGRADE_PLANET_IDS.has(b.id);
    const status: RetrogradeInfo["status"] =
      !isPlanet
        ? "direct"
        : Math.abs(dailySpeedDeg) < 0.025
          ? "stationary"
          : dailySpeedDeg < 0
            ? "retrograde"
            : "direct";

    const trop = signFromLongitude(eNow.lon);
    const sid = signFromLongitude(normalizeDeg(eNow.lon - ayanamsa));

    const trail: RetrogradeInfo["trail"] = [];
    if (isPlanet) {
      for (const sample of trailSamples) {
        const pos = sample.pos[i];
        const posNext = sample.next[i];
        if (!pos || !posNext) continue;
        const ec = raDecToEcliptic(pos.ra, pos.dec);
        const ecNext = raDecToEcliptic(posNext.ra, posNext.dec);
        trail.push({
          ra: pos.ra,
          dec: pos.dec,
          eclipticLon: ec.lon,
          retrograde: signedDeltaDeg(ec.lon, ecNext.lon) < 0,
          dayOffset: sample.d,
        });
      }
    }

    out[b.id] = {
      id: b.id,
      name: b.name,
      eclipticLon: eNow.lon,
      eclipticLat: eNow.lat,
      dailySpeedDeg,
      status,
      tropicalSign: trop.sign.name,
      tropicalSymbol: trop.sign.symbol,
      tropicalDegree: trop.degreeInSign,
      siderealSign: sid.sign.name,
      siderealSymbol: sid.sign.symbol,
      siderealDegree: sid.degreeInSign,
      trail,
    };
  }

  return out;
}

/**
 * Galactic (l, b) -> Equatorial J2000 (RA, Dec) conversion used to orient the
 * Gaia EDR3 flux equirectangular sky dome accurately behind real constellations.
 */
export function equatorialToGalacticVec(eqX: number, eqY: number, eqZ: number): [number, number, number] {
  // Standard IAU 1958 / J2000 rotation matrix from Equatorial to Galactic coordinates.
  const gx = -0.0548755604 * eqX - 0.8734370902 * eqY - 0.4838350155 * eqZ;
  const gy = +0.4941094279 * eqX - 0.4448296299 * eqY + 0.7469822445 * eqZ;
  const gz = -0.8676661490 * eqX - 0.1980763734 * eqY + 0.4559837762 * eqZ;
  return [gx, gy, gz];
}

export function galacticToEquatorialVec(gx: number, gy: number, gz: number): [number, number, number] {
  // Transpose of orthogonal matrix above.
  const ex = -0.0548755604 * gx + 0.4941094279 * gy - 0.8676661490 * gz;
  const ey = -0.8734370902 * gx - 0.4448296299 * gy - 0.1980763734 * gz;
  const ez = -0.4838350155 * gx + 0.7469822445 * gy + 0.4559837762 * gz;
  return [ex, ey, ez];
}

export function formatZodiacPos(symbol: string, sign: string, deg: number): string {
  const d = Math.floor(deg);
  const m = Math.floor((deg - d) * 60);
  return `${d}°${String(m).padStart(2, "0")}′ ${symbol} ${sign}`;
}
