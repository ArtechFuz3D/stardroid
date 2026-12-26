import type { SolarSystemPosition } from "../types";

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const TWO_PI = Math.PI * 2;
const OBLIQUITY_J2000 = 23.439281 * DEG_TO_RAD;

function mod2pi(angle: number): number {
  let a = angle % TWO_PI;
  if (a < 0) a += TWO_PI;
  return a;
}

function positiveMod(val: number, mod: number): number {
  const r = val % mod;
  return r < 0 ? r + mod : r;
}

/** Ported from stardroid-v1 TimeUtils.kt */
export function julianDay(date: Date): number {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const hour =
    date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  return (
    367 * year -
    Math.floor((7 * (year + Math.floor((month + 9) / 12))) / 4) +
    Math.floor((275 * month) / 9) +
    day +
    1721013.5 +
    hour / 24
  );
}

export function julianCenturies(date: Date): number {
  return (julianDay(date) - 2451545.0) / 36525.0;
}

export function deltaTSeconds(date: Date): number {
  const year = 2000.0 + (julianDay(date) - 2451545.0) / 365.25;
  const u = year - 2000.0;
  return 62.92 + 0.32217 * u + 0.005589 * u * u;
}

export function julianCenturiesTerrestrial(date: Date): number {
  const jdTt = julianDay(date) + deltaTSeconds(date) / 86400.0;
  return (jdTt - 2451545.0) / 36525.0;
}

export function meanSiderealTime(date: Date, longitudeDeg: number): number {
  const delta = julianDay(date) - 2451545.0;
  const gst = 280.461 + 360.98564737 * delta;
  return positiveMod(gst + longitudeDeg, 360.0);
}

interface OrbitalElements {
  distance: number;
  eccentricity: number;
  inclination: number;
  ascendingNode: number;
  perihelion: number;
  meanLongitude: number;
}

function calculateTrueAnomaly(m: number, e: number): number {
  let e0 = m + e * Math.sin(m) * (1.0 + e * Math.cos(m));
  for (let i = 0; i < 100; i++) {
    const e1 = e0;
    e0 = e1 - (e1 - e * Math.sin(e1) - m) / (1.0 - e * Math.cos(e1));
    if (Math.abs(e0 - e1) <= 1.0e-6) break;
  }
  const v = 2 * Math.atan(Math.sqrt((1 + e) / (1 - e)) * Math.tan(0.5 * e0));
  return mod2pi(v);
}

function heliocentricCoords(elem: OrbitalElements): [number, number, number] {
  const anomaly = calculateTrueAnomaly(elem.meanLongitude - elem.perihelion, elem.eccentricity);
  const e = elem.eccentricity;
  const r = (elem.distance * (1 - e * e)) / (1 + e * Math.cos(anomaly));
  const per = elem.perihelion;
  const asc = elem.ascendingNode;
  const inc = elem.inclination;
  const u = anomaly + per - asc;
  const xh = r * (Math.cos(asc) * Math.cos(u) - Math.sin(asc) * Math.sin(u) * Math.cos(inc));
  const yh = r * (Math.sin(asc) * Math.cos(u) + Math.cos(asc) * Math.sin(u) * Math.cos(inc));
  const zh = r * (Math.sin(u) * Math.sin(inc));
  return [xh, yh, zh];
}

function eclipticToEquatorialVec(x: number, y: number, z: number): [number, number, number] {
  return [
    x,
    y * Math.cos(OBLIQUITY_J2000) - z * Math.sin(OBLIQUITY_J2000),
    y * Math.sin(OBLIQUITY_J2000) + z * Math.cos(OBLIQUITY_J2000),
  ];
}

function vecToRaDec(x: number, y: number, z: number): { ra: number; dec: number } {
  const len = Math.hypot(x, y, z) || 1;
  const ra = positiveMod(Math.atan2(y / len, x / len) * RAD_TO_DEG, 360);
  const dec = Math.asin(Math.max(-1, Math.min(1, z / len))) * RAD_TO_DEG;
  return { ra, dec };
}

/** Ported from stardroid-v1 SolarSystemBody.kt (JPL low-precision orbital elements) */
function planetElements(id: string, jc: number): OrbitalElements {
  switch (id) {
    case "mercury":
      return {
        distance: 0.38709927 + 0.00000037 * jc,
        eccentricity: 0.20563593 + 0.00001906 * jc,
        inclination: (7.00497902 - 0.00594749 * jc) * DEG_TO_RAD,
        meanLongitude: mod2pi((252.2503235 + 149472.67411175 * jc) * DEG_TO_RAD),
        perihelion: (77.45779628 + 0.16047689 * jc) * DEG_TO_RAD,
        ascendingNode: (48.33076593 - 0.12534081 * jc) * DEG_TO_RAD,
      };
    case "venus":
      return {
        distance: 0.72333566 + 0.0000039 * jc,
        eccentricity: 0.00677672 - 0.00004107 * jc,
        inclination: (3.39467605 - 0.0007889 * jc) * DEG_TO_RAD,
        meanLongitude: mod2pi((181.9790995 + 58517.81538729 * jc) * DEG_TO_RAD),
        perihelion: (131.60246718 + 0.00268329 * jc) * DEG_TO_RAD,
        ascendingNode: (76.67984255 - 0.27769418 * jc) * DEG_TO_RAD,
      };
    case "earth":
      return {
        distance: 1.00000261 + 0.00000562 * jc,
        eccentricity: 0.01671123 - 0.00004392 * jc,
        inclination: (-0.00001531 - 0.01294668 * jc) * DEG_TO_RAD,
        meanLongitude: mod2pi((100.46457166 + 35999.37244981 * jc) * DEG_TO_RAD),
        perihelion: (102.93768193 + 0.32327364 * jc) * DEG_TO_RAD,
        ascendingNode: 0,
      };
    case "mars":
      return {
        distance: 1.52371034 + 0.00001847 * jc,
        eccentricity: 0.0933941 + 0.00007882 * jc,
        inclination: (1.84969142 - 0.00813131 * jc) * DEG_TO_RAD,
        meanLongitude: mod2pi((-4.55343205 + 19140.30268499 * jc) * DEG_TO_RAD),
        perihelion: (-23.94362959 + 0.44441088 * jc) * DEG_TO_RAD,
        ascendingNode: (49.55953891 - 0.29257343 * jc) * DEG_TO_RAD,
      };
    case "jupiter":
      return {
        distance: 5.202887 - 0.00011607 * jc,
        eccentricity: 0.04838624 - 0.00013253 * jc,
        inclination: (1.30439695 - 0.00183714 * jc) * DEG_TO_RAD,
        meanLongitude: mod2pi((34.39644051 + 3034.74612775 * jc) * DEG_TO_RAD),
        perihelion: (14.72847983 + 0.21252668 * jc) * DEG_TO_RAD,
        ascendingNode: (100.47390909 + 0.20469106 * jc) * DEG_TO_RAD,
      };
    case "saturn":
      return {
        distance: 9.53667594 - 0.0012506 * jc,
        eccentricity: 0.05386179 - 0.00050991 * jc,
        inclination: (2.48599187 + 0.00193609 * jc) * DEG_TO_RAD,
        meanLongitude: mod2pi((49.95424423 + 1222.49362201 * jc) * DEG_TO_RAD),
        perihelion: (92.59887831 - 0.41897216 * jc) * DEG_TO_RAD,
        ascendingNode: (113.66242448 - 0.28867794 * jc) * DEG_TO_RAD,
      };
    case "uranus":
      return {
        distance: 19.18916464 - 0.00196176 * jc,
        eccentricity: 0.04725744 - 0.00004397 * jc,
        inclination: (0.77263783 - 0.00242939 * jc) * DEG_TO_RAD,
        meanLongitude: mod2pi((313.23810451 + 428.48202785 * jc) * DEG_TO_RAD),
        perihelion: (170.9542763 + 0.40805281 * jc) * DEG_TO_RAD,
        ascendingNode: (74.01692503 + 0.04240589 * jc) * DEG_TO_RAD,
      };
    case "neptune":
      return {
        distance: 30.06992276 + 0.00026291 * jc,
        eccentricity: 0.00859048 + 0.00005105 * jc,
        inclination: (1.77004347 + 0.00035372 * jc) * DEG_TO_RAD,
        meanLongitude: mod2pi((-55.12002969 + 218.45945325 * jc) * DEG_TO_RAD),
        perihelion: (44.96476227 - 0.32241464 * jc) * DEG_TO_RAD,
        ascendingNode: (131.78422574 - 0.00508664 * jc) * DEG_TO_RAD,
      };
    default: // pluto
      return {
        distance: 39.48211675 - 0.00031596 * jc,
        eccentricity: 0.2488273 + 0.0000517 * jc,
        inclination: (17.14001206 + 0.00004818 * jc) * DEG_TO_RAD,
        meanLongitude: mod2pi((238.92903833 + 145.20780515 * jc) * DEG_TO_RAD),
        perihelion: (224.06891629 - 0.04062942 * jc) * DEG_TO_RAD,
        ascendingNode: (110.30393684 - 0.01183482 * jc) * DEG_TO_RAD,
      };
  }
}

/** Ported from stardroid-v1 Sun.kt (Meeus ch. 25) */
export function getSunRaDec(date: Date): { ra: number; dec: number; lambdaDeg: number } {
  const t = julianCenturiesTerrestrial(date);
  const l0 = 280.46646 + 36000.76983 * t + 0.0003032 * t * t;
  const m = (357.52911 + 35999.05029 * t - 0.0001537 * t * t) * DEG_TO_RAD;
  const c =
    (1.914602 - 0.004817 * t - 0.000014 * t * t) * Math.sin(m) +
    (0.019993 - 0.000101 * t) * Math.sin(2 * m) +
    0.000289 * Math.sin(3 * m);
  const trueLong = l0 + c;
  const omega = (125.04 - 1934.136 * t) * DEG_TO_RAD;
  const lambdaDeg = trueLong - 0.00569 - 0.00478 * Math.sin(omega);
  const lambda = lambdaDeg * DEG_TO_RAD;
  const epsilon = (23.439291 - 0.0130042 * t + 0.00256 * Math.cos(omega)) * DEG_TO_RAD;
  const ra = positiveMod(Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda)) * RAD_TO_DEG, 360);
  const dec = Math.asin(Math.sin(epsilon) * Math.sin(lambda)) * RAD_TO_DEG;
  return { ra, dec, lambdaDeg: positiveMod(lambdaDeg, 360) };
}

/** Leading ELP-2000/82 terms from stardroid-v1 Moon.kt (Meeus ch. 47) */
export function getMoonRaDec(date: Date): { ra: number; dec: number; lambdaDeg: number } {
  const t = julianCenturiesTerrestrial(date);
  const t2 = t * t;
  const t3 = t2 * t;
  const t4 = t3 * t;

  const lp = 218.3164477 + 481267.88123421 * t - 0.0015786 * t2 + t3 / 538841 - t4 / 65194000;
  const d = 297.8501921 + 445267.1114034 * t - 0.0018819 * t2 + t3 / 545868 - t4 / 113065000;
  const m = 357.5291092 + 35999.0502909 * t - 0.0001536 * t2 + t3 / 24490000;
  const mp = 134.9633964 + 477198.8675055 * t + 0.0087414 * t2 + t3 / 69699 - t4 / 14712000;
  const f = 93.272095 + 483202.0175233 * t - 0.0036539 * t2 - t3 / 3526000 + t4 / 863310000;
  const e = 1.0 - 0.002516 * t - 0.0000074 * t2;

  const lonTerms: [number, number, number, number, number][] = [
    [0, 0, 1, 0, 6288774],
    [2, 0, -1, 0, 1274027],
    [2, 0, 0, 0, 658314],
    [0, 0, 2, 0, 213618],
    [0, 1, 0, 0, -185116],
    [0, 0, 0, 2, -114332],
    [2, 0, -2, 0, 58793],
    [2, -1, -1, 0, 57066],
    [2, 0, 1, 0, 53322],
    [2, -1, 0, 0, 45758],
    [0, 1, -1, 0, -40923],
    [1, 0, 0, 0, -34720],
    [0, 1, 1, 0, -30383],
    [2, 0, 0, -2, 15327],
    [0, 0, 1, -2, 10980],
    [4, 0, -1, 0, 10675],
    [0, 0, 3, 0, 10034],
  ];
  const latTerms: [number, number, number, number, number][] = [
    [0, 0, 0, 1, 5128122],
    [0, 0, 1, 1, 280602],
    [0, 0, 1, -1, 277693],
    [2, 0, 0, -1, 173237],
    [2, 0, -1, 1, 55413],
    [2, 0, -1, -1, 46271],
    [2, 0, 0, 1, 32573],
    [0, 0, 2, 1, 17198],
    [2, 0, 1, -1, 9266],
    [0, 0, 2, -1, 8822],
  ];

  let sumL = 0;
  for (const [cd, cm, cmp, cf, coeff] of lonTerms) {
    const ef = Math.abs(cm) === 1 ? e : Math.abs(cm) === 2 ? e * e : 1;
    sumL += coeff * ef * Math.sin((cd * d + cm * m + cmp * mp + cf * f) * DEG_TO_RAD);
  }
  let sumB = 0;
  for (const [cd, cm, cmp, cf, coeff] of latTerms) {
    const ef = Math.abs(cm) === 1 ? e : Math.abs(cm) === 2 ? e * e : 1;
    sumB += coeff * ef * Math.sin((cd * d + cm * m + cmp * mp + cf * f) * DEG_TO_RAD);
  }

  const lambdaDeg = lp + sumL / 1_000_000;
  const betaDeg = sumB / 1_000_000;
  const eps = (23.4392911 - 0.0130042 * t) * DEG_TO_RAD;
  const lr = lambdaDeg * DEG_TO_RAD;
  const br = betaDeg * DEG_TO_RAD;
  const l = Math.cos(br) * Math.cos(lr);
  const my = Math.cos(eps) * Math.cos(br) * Math.sin(lr) - Math.sin(eps) * Math.sin(br);
  const n = Math.sin(eps) * Math.cos(br) * Math.sin(lr) + Math.cos(eps) * Math.sin(br);
  return { ...vecToRaDec(l, my, n), lambdaDeg: positiveMod(lambdaDeg, 360) };
}

export function getSolarSystemPositions(date: Date): SolarSystemPosition[] {
  const jc = julianCenturies(date);
  const earth = heliocentricCoords(planetElements("earth", jc));
  const sun = getSunRaDec(date);
  const moon = getMoonRaDec(date);
  const phaseAngle = positiveMod(moon.lambdaDeg - sun.lambdaDeg, 360);

  const bodies: { id: string; name: string; color: string; radiusPx: number }[] = [
    { id: "pluto", name: "Pluto", color: "#c4b5a5", radiusPx: 3.5 },
    { id: "neptune", name: "Neptune", color: "#60a5fa", radiusPx: 4.5 },
    { id: "uranus", name: "Uranus", color: "#67e8f9", radiusPx: 4.8 },
    { id: "saturn", name: "Saturn", color: "#fcd34d", radiusPx: 6 },
    { id: "jupiter", name: "Jupiter", color: "#fdba74", radiusPx: 6.5 },
    { id: "mars", name: "Mars", color: "#f87171", radiusPx: 5.5 },
    { id: "venus", name: "Venus", color: "#fef3c7", radiusPx: 6 },
    { id: "mercury", name: "Mercury", color: "#d1d5db", radiusPx: 4.5 },
  ];

  const out: SolarSystemPosition[] = bodies.map((b) => {
    const p = heliocentricCoords(planetElements(b.id, jc));
    const eq = eclipticToEquatorialVec(p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]);
    const { ra, dec } = vecToRaDec(eq[0], eq[1], eq[2]);
    return { ...b, ra, dec };
  });

  out.push({
    id: "sun",
    name: "Sun",
    ra: sun.ra,
    dec: sun.dec,
    color: "#fde047",
    radiusPx: 11,
    isSun: true,
  });
  out.push({
    id: "moon",
    name: "Moon",
    ra: moon.ra,
    dec: moon.dec,
    color: "#e2e8f0",
    radiusPx: 9.5,
    isMoon: true,
    phaseAngle,
  });

  return out;
}

export function getEclipticPoints(steps = 96): { ra: number; dec: number }[] {
  const pts: { ra: number; dec: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const lambda = (i / steps) * TWO_PI;
    const eq = eclipticToEquatorialVec(Math.cos(lambda), Math.sin(lambda), 0);
    pts.push(vecToRaDec(eq[0], eq[1], eq[2]));
  }
  return pts;
}

/** Converts equatorial (RA, Dec in degrees) to horizontal (Azimuth from North clockwise, Altitude in degrees). */
export function raDecToAltAz(
  raDeg: number,
  decDeg: number,
  lstDeg: number,
  latDeg: number,
): { alt: number; az: number } {
  const ha = (lstDeg - raDeg) * DEG_TO_RAD;
  const dec = decDeg * DEG_TO_RAD;
  const lat = latDeg * DEG_TO_RAD;
  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const cosAlt = Math.cos(alt) || 1e-6;
  const sinAz = (-Math.cos(dec) * Math.sin(ha)) / cosAlt;
  const cosAz = (Math.sin(dec) - Math.sin(alt) * Math.sin(lat)) / (cosAlt * Math.cos(lat) || 1e-6);
  const az = positiveMod(Math.atan2(sinAz, cosAz) * RAD_TO_DEG, 360);
  return { alt: alt * RAD_TO_DEG, az };
}

export function altAzToRaDec(
  altDeg: number,
  azDeg: number,
  lstDeg: number,
  latDeg: number,
): { ra: number; dec: number } {
  const alt = altDeg * DEG_TO_RAD;
  const az = azDeg * DEG_TO_RAD;
  const lat = latDeg * DEG_TO_RAD;
  const sinDec = Math.sin(alt) * Math.sin(lat) + Math.cos(alt) * Math.cos(lat) * Math.cos(az);
  const dec = Math.asin(Math.max(-1, Math.min(1, sinDec)));
  const cosDec = Math.cos(dec) || 1e-6;
  const sinHa = (-Math.cos(alt) * Math.sin(az)) / cosDec;
  const cosHa = (Math.sin(alt) - Math.sin(dec) * Math.sin(lat)) / (cosDec * Math.cos(lat) || 1e-6);
  const ha = Math.atan2(sinHa, cosHa) * RAD_TO_DEG;
  return { ra: positiveMod(lstDeg - ha, 360), dec: dec * RAD_TO_DEG };
}

export function formatRa(raDeg: number): string {
  const totalSec = positiveMod(raDeg / 15, 24) * 3600;
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = Math.floor(totalSec % 60);
  return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
}

export function formatDec(decDeg: number): string {
  const sign = decDeg < 0 ? "−" : "+";
  const abs = Math.abs(decDeg);
  const d = Math.floor(abs);
  const m = Math.floor((abs - d) * 60);
  return `${sign}${d}° ${String(m).padStart(2, "0")}′`;
}

export function snapToQuarterGrid(value: number, min: number, max: number): number {
  const snapped = Math.round(value * 4) / 4;
  return Math.max(min, Math.min(max, snapped));
}

export function lunarPhaseLabel(phaseAngleDeg: number): string {
  const p = positiveMod(phaseAngleDeg, 360);
  if (p < 22.5 || p >= 337.5) return "New Moon";
  if (p < 67.5) return "Waxing Crescent";
  if (p < 112.5) return "First Quarter";
  if (p < 157.5) return "Waxing Gibbous";
  if (p < 202.5) return "Full Moon";
  if (p < 247.5) return "Waning Gibbous";
  if (p < 292.5) return "Last Quarter";
  return "Waning Crescent";
}
