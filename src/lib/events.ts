export interface TimeTravelPreset {
  id: string;
  label: string;
  subtitle: string;
  isoUtc: string;
}

export const TIME_TRAVEL_PRESETS: TimeTravelPreset[] = [
  {
    id: "now",
    label: "Live Now",
    subtitle: "Current device clock",
    isoUtc: "",
  },
  {
    id: "eclipse-2026",
    label: "Total Solar Eclipse (Aug 2026)",
    subtitle: "Totality over Greenland, Iceland & Spain",
    isoUtc: "2026-08-12T17:46:00Z",
  },
  {
    id: "perseids-2026",
    label: "Perseid Meteor Shower Peak",
    subtitle: "Best viewing near midnight UTC",
    isoUtc: "2026-08-13T00:00:00Z",
  },
  {
    id: "geminids-2026",
    label: "Geminid Meteor Shower Peak",
    subtitle: "Rich annual winter meteor stream",
    isoUtc: "2026-12-14T02:00:00Z",
  },
  {
    id: "summer-solstice-2027",
    label: "June Solstice 2027",
    subtitle: "Longest day in Northern Hemisphere",
    isoUtc: "2027-06-21T08:11:00Z",
  },
  {
    id: "winter-solstice-2026",
    label: "December Solstice 2026",
    subtitle: "Sun reaches southernmost declination",
    isoUtc: "2026-12-21T20:50:00Z",
  },
  {
    id: "vernal-equinox-2027",
    label: "March Equinox 2027",
    subtitle: "Sun crosses 0° Vernal Point",
    isoUtc: "2027-03-20T20:25:00Z",
  },
  {
    id: "lunar-eclipse-2026",
    label: "Total Lunar Eclipse (Mar 2026)",
    subtitle: "Blood Moon peak shadow phase",
    isoUtc: "2026-03-03T11:34:00Z",
  },
  {
    id: "conjunction-2020",
    label: "Great Conjunction (2020)",
    subtitle: "Jupiter & Saturn 0.1° apart",
    isoUtc: "2020-12-21T18:22:00Z",
  },
  {
    id: "apollo-11",
    label: "Apollo 11 Moon Landing",
    subtitle: "July 20, 1969 · Sea of Tranquility",
    isoUtc: "1969-07-20T20:17:00Z",
  },
  {
    id: "halley-2061",
    label: "Halley's Comet Return (2061)",
    subtitle: "Predicted perihelion passage",
    isoUtc: "2061-07-28T12:00:00Z",
  },
];

export interface MeteorShowerRadiant {
  id: string;
  name: string;
  ra: number; // degrees
  dec: number; // degrees
  peakLabel: string;
}

export const METEOR_SHOWER_RADIANTS: MeteorShowerRadiant[] = [
  { id: "quadrantids", name: "Quadrantids", ra: 230.1, dec: 48.5, peakLabel: "Jan 3–4" },
  { id: "lyrids", name: "Lyrids", ra: 271.4, dec: 33.6, peakLabel: "Apr 22" },
  { id: "eta_aquariids", name: "Eta Aquariids", ra: 338.0, dec: -1.0, peakLabel: "May 6" },
  { id: "perseids", name: "Perseids", ra: 48.0, dec: 58.0, peakLabel: "Aug 12–13" },
  { id: "draconids", name: "Draconids", ra: 262.0, dec: 54.0, peakLabel: "Oct 8" },
  { id: "orionids", name: "Orionids", ra: 95.0, dec: 16.0, peakLabel: "Oct 21" },
  { id: "leonids", name: "Leonids", ra: 152.0, dec: 22.0, peakLabel: "Nov 17" },
  { id: "geminids", name: "Geminids", ra: 112.0, dec: 33.0, peakLabel: "Dec 14" },
  { id: "ursids", name: "Ursids", ra: 217.0, dec: 76.0, peakLabel: "Dec 22" },
];

/**
 * Tilted geomagnetic dipole approximation (~±1°–3° outside polar regions)
 * for Meridian Atlas's True North magnetic declination readout.
 */
export function estimateMagneticDeclinationDeg(latDeg: number, lonDeg: number): number {
  const degToRad = Math.PI / 180;
  // North magnetic pole approximation (2025 WMM epoch ~80.7°N, -72.7°W).
  const poleLat = 80.7 * degToRad;
  const poleLon = -72.7 * degToRad;
  const phi = latDeg * degToRad;
  const lam = lonDeg * degToRad;
  const dLon = poleLon - lam;
  const sinD = Math.cos(poleLat) * Math.sin(dLon);
  const cosD = Math.cos(phi) * Math.sin(poleLat) - Math.sin(phi) * Math.cos(poleLat) * Math.cos(dLon);
  const dec = Math.atan2(sinD, cosD) / degToRad;
  return Number.isFinite(dec) ? Math.max(-45, Math.min(45, dec)) : 0;
}

export function formatCoordDeg(value: number, pos: string, neg: string): string {
  const hemi = value >= 0 ? pos : neg;
  return `${Math.abs(value).toFixed(3)}° ${hemi}`;
}
