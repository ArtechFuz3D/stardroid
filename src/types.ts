export interface SkyStar {
  id: string;
  name: string;
  aliases: string[];
  ra: number;
  dec: number;
  size: number;
  color: string;
}

export interface SkyPoint {
  ra: number;
  dec: number;
}

export interface SkyConstellation {
  id: string;
  name: string;
  ra: number;
  dec: number;
  lines: SkyPoint[][];
}

export interface SkyDso {
  id: string;
  name: string;
  aliases: string[];
  ra: number;
  dec: number;
  shape: string;
}

export interface CatalogObject {
  id: string;
  name: string;
  type: string;
  description: string;
  funFact: string;
  distance: string;
  size: string;
  mass: string;
  spectralClass: string;
  magnitude: string;
  imageUrl: string | null;
  imageCredit: string;
  ra: number | null;
  dec: number | null;
}

export interface SolarSystemPosition {
  id: string;
  name: string;
  ra: number;
  dec: number;
  eclipticLon?: number;
  eclipticLat?: number;
  color: string;
  radiusPx: number;
  isSun?: boolean;
  isMoon?: boolean;
  phaseAngle?: number;
}

export interface ObserverLocation {
  name: string;
  lat: number;
  lon: number;
}

export interface CloudForecastResponse {
  start: number;
  cover: (number | null)[];
  fetched: number;
  credit: { text: string; url: string };
}

export interface LayerVisibility {
  stars: boolean;
  constellations: boolean;
  constellationArt: boolean;
  deepSky: boolean;
  planets: boolean;
  retrogradeTrails: boolean;
  grid: boolean;
  ecliptic: boolean;
  horizon: boolean;
  indicators: boolean;
  labels: boolean;
}

export interface SelectedObject {
  id: string;
  name: string;
  ra: number | null;
  dec: number | null;
  type?: string;
}

export type AppTab = "sky" | "clouds" | "catalog";
export type ViewDimension = "3d" | "2d";
export type CalendarSystem = "tropical" | "sidereal" | "chinese" | "mayan";
export type HdriFrameMode = "galactic" | "equatorial";
export type VehicleMode = "airplane" | "starship";
export type StarShaderMode = "optical" | "diffraction" | "bokeh" | "corona";
export type PlanetShaderMode = "pbr" | "emissive" | "brass" | "wireframe";
export type PlanetTextureMode = "procedural" | "nasa" | "solid";
export type TrackingControlMode = "manual" | "auto";
export type ViewingDirectionMode = "standard" | "pointer";
export type SensorSpeedMode = "slow" | "standard" | "fast";
export type SensorDampingMode = "low" | "medium" | "high" | "extra_high";
export type ScreenDimnessMode = "system" | "low" | "medium" | "high";

export type FontFamilyId = "jakarta" | "cinzel" | "cormorant" | "dmsans" | "jetbrains";

export interface FontOption {
  id: FontFamilyId;
  label: string;
  cssFamily: string;
}

export const FONT_OPTIONS: FontOption[] = [
  { id: "jakarta", label: "Plus Jakarta Sans", cssFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif' },
  { id: "cinzel", label: "Cinzel (Celestial Serif)", cssFamily: '"Cinzel", Georgia, serif' },
  { id: "cormorant", label: "Cormorant Garamond", cssFamily: '"Cormorant Garamond", Georgia, serif' },
  { id: "dmsans", label: "DM Sans", cssFamily: '"DM Sans", ui-sans-serif, system-ui, sans-serif' },
  { id: "jetbrains", label: "JetBrains Mono", cssFamily: '"JetBrains Mono", ui-monospace, monospace' },
];

export interface SkySettings {
  fontFamily: FontFamilyId;
  fontScale: number;
  labelOpacity: number;
  starSize: number;
  planetScale: number;
  dsoSize: number;
  starShader: StarShaderMode;
  planetShader: PlanetShaderMode;
  planetTexture: PlanetTextureMode;
  constellationArtOpacity: number;
  retrogradeDays: number;
  hdriEnabled: boolean;
  hdriExposure: number;
  hdriFrame: HdriFrameMode;
  hdriOffsetDeg: number;
  hdriFlipX: boolean;
  hdriFlipY: boolean;
  customHdriUrl: string | null;
  customHdriName: string | null;
  customHdriIsHdr: boolean;
  earthGroundEnabled: boolean;
  earthGroundExposure: number;
  earthSkyBlend: number;
  customGroundUrl: string | null;
  customGroundName: string | null;
  customGroundIsHdr: boolean;
  flightAudioEnabled: boolean;
  sepiaOverlay: boolean;
  calendarSystem: CalendarSystem;
  sepiaOpacity: number;
  ttsEnabled: boolean;
  ttsRetrogradeAlerts: boolean;
  ttsHorizonAlerts: boolean;
  ttsVoiceURI: string;
  ttsRate: number;
  ttsPitch: number;
  // Restored original Sky Map (Stardroid) preferences.
  trackingMode: TrackingControlMode;
  useMagneticCorrection: boolean;
  manualCompassAdjustmentDeg: number;
  viewingDirection: ViewingDirectionMode;
  sensorSpeed: SensorSpeedMode;
  sensorDamping: SensorDampingMode;
  disableGyro: boolean;
  reverseMagneticZ: boolean;
  showObjectInfoOnTap: boolean;
  showObjectInfoAutoMode: boolean;
  autoLevelHorizon: boolean;
  screenDimness: ScreenDimnessMode;
  showSkyGradient: boolean;
  soundEffects: boolean;
}

export const DEFAULT_SKY_SETTINGS: SkySettings = {
  fontFamily: "jakarta",
  fontScale: 1.0,
  labelOpacity: 0.9,
  starSize: 1.0,
  planetScale: 1.0,
  dsoSize: 1.0,
  starShader: "optical",
  planetShader: "pbr",
  planetTexture: "procedural",
  constellationArtOpacity: 0.38,
  retrogradeDays: 120,
  hdriEnabled: true,
  hdriExposure: 1.15,
  hdriFrame: "galactic",
  hdriOffsetDeg: 0,
  hdriFlipX: false,
  hdriFlipY: false,
  customHdriUrl: null,
  customHdriName: null,
  customHdriIsHdr: false,
  earthGroundEnabled: true,
  earthGroundExposure: 1.05,
  earthSkyBlend: 0.48,
  customGroundUrl: null,
  customGroundName: null,
  customGroundIsHdr: false,
  flightAudioEnabled: true,
  sepiaOverlay: false,
  calendarSystem: "tropical",
  sepiaOpacity: 0.62,
  ttsEnabled: false,
  ttsRetrogradeAlerts: true,
  ttsHorizonAlerts: true,
  ttsVoiceURI: "",
  ttsRate: 1.0,
  ttsPitch: 1.0,
  trackingMode: "manual",
  useMagneticCorrection: true,
  manualCompassAdjustmentDeg: 0,
  viewingDirection: "standard",
  sensorSpeed: "standard",
  sensorDamping: "extra_high",
  disableGyro: false,
  reverseMagneticZ: false,
  showObjectInfoOnTap: true,
  showObjectInfoAutoMode: false,
  autoLevelHorizon: true,
  screenDimness: "system",
  showSkyGradient: true,
  soundEffects: true,
};

export interface RetrogradeInfo {
  id: string;
  name: string;
  eclipticLon: number;
  eclipticLat: number;
  dailySpeedDeg: number;
  status: "direct" | "retrograde" | "stationary";
  tropicalSign: string;
  tropicalSymbol: string;
  tropicalDegree: number;
  siderealSign: string;
  siderealSymbol: string;
  siderealDegree: number;
  trail: { ra: number; dec: number; eclipticLon: number; retrograde: boolean; dayOffset: number }[];
}

export interface AstrologicalAngles {
  asc: { ra: number; dec: number; lon: number };
  dsc: { ra: number; dec: number; lon: number };
  mc: { ra: number; dec: number; lon: number };
  ic: { ra: number; dec: number; lon: number };
  vernalEquinox: { ra: number; dec: number };
  ayanamsaDeg: number;
}

export interface SkyAlert {
  id: string;
  message: string;
  kind: "retrograde" | "direct" | "rise" | "set" | "info" | "milestone";
  timestamp: number;
}

export interface FlightControlInput {
  pitchUp: boolean;
  pitchDown: boolean;
  turnLeft: boolean;
  turnRight: boolean;
  throttleUp: boolean;
  throttleDown: boolean;
  boost: boolean;
}

export interface FlightNavTarget {
  id: string;
  name: string;
  kind: "star" | "planet" | "moon" | "dwarf_planet" | "deep_sky";
  ra?: number | null;
  dec?: number | null;
}

export interface FlightTelemetry {
  active: boolean;
  vehicle: VehicleMode;
  altitudeKm: number;
  speedKms: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  gravityG: number;
  throttle: number;
  escapedGravity: boolean;
  atCeiling: boolean;
  zoneName: string;
  score: number;
  beaconsCollected: number;
  totalBeacons: number;
  nearestBeaconDistKm: number | null;
  distanceTravelledKm: number;
  bestAltitudeKm: number;
  bestScore: number;
  warpFactor: number;
  // Repurposed flight navigation (duplicated from object tracking) & solar system exploration.
  navTargetId: string | null;
  navTargetName: string | null;
  navDistanceKm: number | null;
  navEtaSec: number | null;
  navAutopilot: boolean;
  navArrived: boolean;
  exploredCount: number;
  totalBodies: number;
  exploredIds: string[];
  nearestBodyName: string | null;
  nearestBodyDistKm: number | null;
}

export const PRESET_LOCATIONS: ObserverLocation[] = [
  { name: "London, UK", lat: 51.5, lon: -0.25 },
  { name: "New York, USA", lat: 40.75, lon: -74.0 },
  { name: "San Francisco, USA", lat: 37.75, lon: -122.5 },
  { name: "Tokyo, Japan", lat: 35.75, lon: 139.75 },
  { name: "Sydney, Australia", lat: -33.75, lon: 151.25 },
  { name: "Atacama, Chile", lat: -24.5, lon: -70.5 },
  { name: "Mauna Kea, Hawaii", lat: 19.75, lon: -155.5 },
  { name: "La Palma, Spain", lat: 28.75, lon: -17.75 },
];
