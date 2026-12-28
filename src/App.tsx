import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  BookOpen,
  Box,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  Compass,
  Crosshair,
  Eye,
  Grid,
  Home,
  Image as ImageIcon,
  Layers,
  MapPin,
  Menu,
  Minus,
  Orbit,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Plane,
  Play,
  Rocket,
  RotateCcw,
  ScrollText,
  Search,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  SunMedium,
  Sunrise,
  Tag,
  Volume2,
  X,
} from "lucide-react";
import {
  DEFAULT_SKY_SETTINGS,
  FONT_OPTIONS,
  PRESET_LOCATIONS,
  type AppTab,
  type CalendarSystem,
  type CatalogObject,
  type FlightControlInput,
  type FlightNavTarget,
  type FlightTelemetry,
  type LayerVisibility,
  type ObserverLocation,
  type SelectedObject,
  type SkyAlert,
  type SkyConstellation,
  type SkyDso,
  type SkySettings,
  type SkyStar,
  type VehicleMode,
  type ViewDimension,
} from "./types";
import {
  getSolarSystemPositions,
  lunarPhaseLabel,
  meanSiderealTime,
  raDecToAltAz,
} from "./lib/astronomy";
import {
  computeRetrogradeData,
  getAstrologicalAngles,
  signFromLongitude,
} from "./lib/astrology";
import { speakAlert } from "./lib/tts";
import { SkyMapView } from "./components/SkyMapView";
import { SkyMap3DView } from "./components/SkyMap3DView";
import { FlightHud } from "./components/FlightHud";
import { SettingsDrawer, type SettingsTab } from "./components/SettingsDrawer";
import { CloudForecastView } from "./components/CloudForecastView";
import { CatalogView } from "./components/CatalogView";
import { ObjectInfoModal } from "./components/ObjectInfoModal";
import { DiagnosticsModal } from "./components/DiagnosticsModal";
import { TimeTravelModal } from "./components/TimeTravelModal";
import { LandingPage, type TourLaunchOptions } from "./components/LandingPage";
import { CreditsPage } from "./components/CreditsPage";
import { AstrolabeTransition } from "./components/AstrolabeTransition";

const SETTINGS_STORAGE_KEY = "meridian_astro_settings_v1";
const LOCATION_STORAGE_KEY = "meridian_observer_location_v1";

function loadInitialLocation(): ObserverLocation {
  try {
    const raw = window.localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return PRESET_LOCATIONS[0]!;
    const parsed = JSON.parse(raw) as Partial<ObserverLocation>;
    if (
      typeof parsed.name === "string" &&
      typeof parsed.lat === "number" &&
      Number.isFinite(parsed.lat) &&
      parsed.lat >= -90 &&
      parsed.lat <= 90 &&
      typeof parsed.lon === "number" &&
      Number.isFinite(parsed.lon) &&
      parsed.lon >= -180 &&
      parsed.lon <= 180
    ) {
      return { name: parsed.name, lat: parsed.lat, lon: parsed.lon };
    }
  } catch {
    // Ignore storage errors.
  }
  return PRESET_LOCATIONS[0]!;
}

const DEFAULT_LAYERS: LayerVisibility = {
  stars: true,
  constellations: true,
  constellationArt: false,
  deepSky: true,
  planets: true,
  retrogradeTrails: true,
  grid: false,
  ecliptic: true,
  horizon: true,
  indicators: true,
  labels: true,
};

function loadInitialSettings(): SkySettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SKY_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SkySettings>;
    return {
      ...DEFAULT_SKY_SETTINGS,
      ...parsed,
      // Blob object URLs do not survive reloads.
      customHdriUrl: null,
      customHdriName: null,
      customHdriIsHdr: false,
      customGroundUrl: null,
      customGroundName: null,
      customGroundIsHdr: false,
    };
  } catch {
    return DEFAULT_SKY_SETTINGS;
  }
}

const INITIAL_FLIGHT_TELEMETRY: FlightTelemetry = {
  active: false,
  vehicle: "airplane",
  altitudeKm: 0.25,
  speedKms: 0.22,
  throttle: 0.55,
  pitchDeg: 10,
  headingDeg: 180,
  rollDeg: 0,
  gravityG: 1,
  zoneName: "Troposphere",
  escapedGravity: false,
  atCeiling: false,
  score: 0,
  bestAltitudeKm: 0,
  bestScore: 0,
  beaconsCollected: 0,
  totalBeacons: 8,
  nearestBeaconDistKm: null,
  distanceTravelledKm: 0,
  warpFactor: 0,
  navTargetId: null,
  navTargetName: null,
  navDistanceKm: null,
  navEtaSec: null,
  navAutopilot: false,
  navArrived: false,
  exploredCount: 1,
  totalBodies: 11,
  exploredIds: ["earth"],
  nearestBodyName: "Earth",
  nearestBodyDistKm: 0.25,
};

const EMPTY_FLIGHT_CONTROLS: FlightControlInput = {
  pitchUp: false,
  pitchDown: false,
  turnLeft: false,
  turnRight: false,
  throttleUp: false,
  throttleDown: false,
  boost: false,
};

type ViewStage = "landing" | "credits" | "to-app" | "app" | "to-landing";

function getInitialStage(): ViewStage {
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    if (params.get("autostart") === "1") return "app";
  }
  return "landing";
}

export default function App() {
  const [stage, setStage] = useState<ViewStage>(getInitialStage);
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const transitionTimerRef = useRef<number | null>(null);
  const [tab, setTab] = useState<AppTab>("sky");
  const [viewMode, setViewMode] = useState<ViewDimension>("3d");
  const [stars, setStars] = useState<SkyStar[]>([]);
  const [constellations, setConstellations] = useState<SkyConstellation[]>([]);
  const [dsos, setDsos] = useState<SkyDso[]>([]);
  const [catalog, setCatalog] = useState<Record<string, CatalogObject>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [location, setLocation] = useState<ObserverLocation>(loadInitialLocation);
  const [time, setTime] = useState<Date>(() => new Date());
  const [isPlaying, setIsPlaying] = useState(false);
  const [timeSpeed, setTimeSpeed] = useState<"10m" | "6h" | "1d">("10m");
  const [nightVision, setNightVision] = useState(false);
  const [layers, setLayers] = useState<LayerVisibility>(DEFAULT_LAYERS);
  const [settings, setSettings] = useState<SkySettings>(loadInitialSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>("location");
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [timeTravelOpen, setTimeTravelOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [selected, setSelected] = useState<SelectedObject | null>(null);
  const [trackedObject, setTrackedObject] = useState<SelectedObject | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ ra: number; dec: number; key: number } | null>(
    null,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [alerts, setAlerts] = useState<SkyAlert[]>([]);
  const [telemetry, setTelemetry] = useState({ alt: 35, az: 180, fov: 85 });
  const [flyMode, setFlyMode] = useState(false);
  const [vehicleMode, setVehicleMode] = useState<VehicleMode>("airplane");
  const [flightTelemetry, setFlightTelemetry] = useState<FlightTelemetry>(INITIAL_FLIGHT_TELEMETRY);
  const [navTarget, setNavTarget] = useState<FlightNavTarget | null>(null);
  const [navAutopilot, setNavAutopilot] = useState(false);
  const navMarkerRef = useRef<HTMLDivElement | null>(null);
  const flightControlRef = useRef<FlightControlInput>({ ...EMPTY_FLIGHT_CONTROLS });

  const prevPlanetStatusRef = useRef<Record<string, string>>({});
  const prevTrackedAboveRef = useRef<boolean | null>(null);

  // Persist user settings to localStorage.
  useEffect(() => {
    try {
      const {
        customHdriUrl: _u,
        customHdriName: _n,
        customHdriIsHdr: _h,
        customGroundUrl: _gu,
        customGroundName: _gn,
        customGroundIsHdr: _gh,
        ...serializable
      } = settings;
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore storage quota errors.
    }
  }, [settings]);

  // Persist observer location to localStorage.
  useEffect(() => {
    try {
      window.localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(location));
    } catch {
      // Ignore storage quota errors.
    }
  }, [location]);

  // Apply font customization CSS custom properties at root.
  const activeFontCss = useMemo(
    () =>
      FONT_OPTIONS.find((f) => f.id === settings.fontFamily)?.cssFamily ??
      FONT_OPTIONS[0]!.cssFamily,
    [settings.fontFamily],
  );

  // Load decoded astronomical catalogs once.
  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      try {
        const [sRes, cRes, dRes, catRes] = await Promise.all([
          fetch("/data/stars.json"),
          fetch("/data/constellations.json"),
          fetch("/data/deep_sky_objects.json"),
          fetch("/data/catalog.json"),
        ]);
        if (!sRes.ok || !cRes.ok || !dRes.ok || !catRes.ok) {
          throw new Error("Failed to load star catalog assets");
        }
        const [sData, cData, dData, catData] = await Promise.all([
          sRes.json(),
          cRes.json(),
          dRes.json(),
          catRes.json(),
        ]);
        if (cancelled) return;
        setStars(sData);
        setConstellations(cData);
        setDsos(dData);
        setCatalog(catData);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Failed to load astronomical data.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadData();
    return () => {
      cancelled = true;
    };
  }, []);

  // Time-lapse playback timer.
  useEffect(() => {
    if (!isPlaying) return;
    const stepMs = timeSpeed === "1d" ? 86400_000 : timeSpeed === "6h" ? 21600_000 : 600_000;
    const intervalMs = timeSpeed === "1d" ? 180 : 120;
    const id = window.setInterval(() => {
      setTime((prev) => new Date(prev.getTime() + stepMs));
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPlaying, timeSpeed]);

  const solarSystem = useMemo(() => getSolarSystemPositions(time), [time]);
  const angles = useMemo(
    () => getAstrologicalAngles(time, location.lat, location.lon),
    [time, location.lat, location.lon],
  );

  // Bucket retrograde calculations by 6h window so time-lapse stays silky smooth.
  const retroBucket = Math.floor(time.getTime() / (6 * 3600_000));
  const retrogradeMap = useMemo(
    () => computeRetrogradeData(new Date(retroBucket * 6 * 3600_000), settings.retrogradeDays),
    [retroBucket, settings.retrogradeDays],
  );

  const pushAlert = useCallback(
    (kind: SkyAlert["kind"], message: string, shouldSpeak: boolean) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setAlerts((prev) => [{ id, message, kind, timestamp: Date.now() }, ...prev].slice(0, 3));
      window.setTimeout(() => {
        setAlerts((prev) => prev.filter((a) => a.id !== id));
      }, 7500);
      if (shouldSpeak && settings.ttsEnabled) {
        speakAlert(message, {
          voiceURI: settings.ttsVoiceURI,
          rate: settings.ttsRate,
          pitch: settings.ttsPitch,
        });
      }
    },
    [settings.ttsEnabled, settings.ttsVoiceURI, settings.ttsRate, settings.ttsPitch],
  );

  // Monitor planet direct <-> retrograde transitions.
  useEffect(() => {
    const prev = prevPlanetStatusRef.current;
    const isInitial = Object.keys(prev).length === 0;
    const next: Record<string, string> = {};
    for (const [id, info] of Object.entries(retrogradeMap)) {
      if (id === "sun" || id === "moon") continue;
      next[id] = info.status;
      if (!isInitial && prev[id] && prev[id] !== info.status) {
        if (info.status === "retrograde") {
          pushAlert(
            "retrograde",
            `${info.name} is now turning retrograde in ${info.tropicalSign}.`,
            settings.ttsRetrogradeAlerts,
          );
        } else if (info.status === "direct" && prev[id] === "retrograde") {
          pushAlert(
            "direct",
            `${info.name} has stationed direct in ${info.tropicalSign}.`,
            settings.ttsRetrogradeAlerts,
          );
        }
      }
    }
    prevPlanetStatusRef.current = next;
  }, [retrogradeMap, pushAlert, settings.ttsRetrogradeAlerts]);

  // Monitor tracked object rise / set horizon crossings.
  useEffect(() => {
    if (!trackedObject) {
      prevTrackedAboveRef.current = null;
      return;
    }
    const live = solarSystem.find((b) => b.id === trackedObject.id);
    const ra = live?.ra ?? trackedObject.ra;
    const dec = live?.dec ?? trackedObject.dec;
    if (ra === null || dec === null) return;
    const lst = meanSiderealTime(time, location.lon);
    const { alt } = raDecToAltAz(ra, dec, lst, location.lat);
    const isAbove = alt >= 0;
    if (prevTrackedAboveRef.current !== null && prevTrackedAboveRef.current !== isAbove) {
      pushAlert(
        isAbove ? "rise" : "set",
        `${trackedObject.name} has ${isAbove ? "risen above" : "set below"} the horizon.`,
        settings.ttsHorizonAlerts,
      );
    }
    prevTrackedAboveRef.current = isAbove;
  }, [trackedObject, solarSystem, time, location.lat, location.lon, pushAlert, settings.ttsHorizonAlerts]);

  const handleSpeakBrief = useCallback(() => {
    const moon = solarSystem.find((b) => b.id === "moon");
    const phaseText = moon?.phaseAngle !== undefined ? lunarPhaseLabel(moon.phaseAngle) : "unknown";
    const retroNames = Object.values(retrogradeMap)
      .filter((r) => r.id !== "sun" && r.id !== "moon" && r.status === "retrograde")
      .map((r) => r.name);
    const ascSign = signFromLongitude(angles.asc.lon).sign.name;
    const mcSign = signFromLongitude(angles.mc.lon).sign.name;

    let msg = `Sky brief for ${location.name}. Ascendant in ${ascSign}, Midheaven in ${mcSign}. The Moon is ${phaseText}. `;
    msg +=
      retroNames.length > 0
        ? `Planets currently in retrograde: ${retroNames.join(", ")}. `
        : `All planets are currently in direct motion. `;

    if (trackedObject) {
      const live = solarSystem.find((b) => b.id === trackedObject.id);
      const ra = live?.ra ?? trackedObject.ra;
      const dec = live?.dec ?? trackedObject.dec;
      if (ra !== null && dec !== null) {
        const lst = meanSiderealTime(time, location.lon);
        const aa = raDecToAltAz(ra, dec, lst, location.lat);
        msg += `Tracking ${trackedObject.name} at altitude ${aa.alt.toFixed(0)} degrees, azimuth ${aa.az.toFixed(0)} degrees.`;
      }
    }

    pushAlert("info", msg, false);
    speakAlert(msg, {
      voiceURI: settings.ttsVoiceURI,
      rate: settings.ttsRate,
      pitch: settings.ttsPitch,
    });
  }, [solarSystem, retrogradeMap, angles, location, trackedObject, time, pushAlert, settings.ttsVoiceURI, settings.ttsRate, settings.ttsPitch]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: SelectedObject[] = [];
    for (const p of solarSystem) {
      if (p.name.toLowerCase().includes(q) || p.id.includes(q)) {
        results.push({
          id: p.id,
          name: p.name,
          ra: p.ra,
          dec: p.dec,
          type: p.isSun ? "star" : p.isMoon ? "moon" : "planet",
        });
      }
    }
    for (const c of constellations) {
      if (c.name.toLowerCase().includes(q) || c.id.includes(q)) {
        results.push({ id: c.id, name: c.name, ra: c.ra, dec: c.dec, type: "constellation" });
      }
    }
    for (const s of stars) {
      if (!s.name) continue;
      if (s.name.toLowerCase().includes(q) || s.aliases.some((a) => a.toLowerCase().includes(q))) {
        results.push({ id: s.id, name: s.name, ra: s.ra, dec: s.dec, type: "star" });
      }
    }
    for (const d of dsos) {
      if (d.name.toLowerCase().includes(q) || d.aliases.some((a) => a.toLowerCase().includes(q))) {
        results.push({
          id: d.id,
          name: d.aliases[1] ? `${d.name} (${d.aliases[1]})` : d.name,
          ra: d.ra,
          dec: d.dec,
          type: d.shape,
        });
      }
    }
    return results.slice(0, 12);
  }, [searchQuery, solarSystem, constellations, stars, dsos]);

  const moonPhaseAngle = useMemo(() => {
    if (selected?.id !== "moon") return undefined;
    return solarSystem.find((b) => b.id === "moon")?.phaseAngle;
  }, [selected?.id, solarSystem]);

  const handleToggleLayer = (key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleUpdateSettings = useCallback((patch: Partial<SkySettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const openSettings = useCallback((nextTab: SettingsTab = "location") => {
    setSettingsInitialTab(nextTab);
    setSettingsOpen(true);
  }, []);

  const handleCanvasSelectObject = useCallback(
    (obj: SelectedObject) => {
      if (!settings.showObjectInfoOnTap) return;
      if (settings.trackingMode === "auto" && !settings.showObjectInfoAutoMode) return;
      setSelected(obj);
    },
    [settings.showObjectInfoOnTap, settings.showObjectInfoAutoMode, settings.trackingMode],
  );

  const handleLocate = (ra: number, dec: number) => {
    setTab("sky");
    setTrackedObject(null);
    setFocusTarget({ ra, dec, key: Date.now() });
  };

  const handleToggleTrack = (obj: SelectedObject) => {
    setTab("sky");
    setTrackedObject((prev) => (prev?.id === obj.id ? null : obj));
    prevTrackedAboveRef.current = null;
  };

  const handleStopTracking = useCallback(() => {
    setTrackedObject(null);
  }, []);

  const handleTelemetry = useCallback((alt: number, az: number, fov: number) => {
    if (!Number.isFinite(alt) || !Number.isFinite(az) || !Number.isFinite(fov)) return;
    const normAz = ((az % 360) + 360) % 360;
    setTelemetry((prev) => {
      let dAz = (normAz - prev.az) % 360;
      if (dAz > 180) dAz -= 360;
      if (dAz < -180) dAz += 360;
      if (
        Math.abs(prev.alt - alt) < 0.35 &&
        Math.abs(dAz) < 0.35 &&
        Math.abs(prev.fov - fov) < 0.35
      ) {
        return prev;
      }
      return { alt, az: normAz, fov };
    });
  }, []);

  const handleToggleFlyMode = useCallback(() => {
    setTab("sky");
    setViewMode("3d");
    setFlyMode((prev) => {
      const next = !prev;
      if (next) {
        // Duplicate active Object Tracking directly into Flight Navigation if user was tracking something!
        if (trackedObject) {
          setNavTarget({
            id: trackedObject.id,
            name: trackedObject.name,
            kind:
              trackedObject.type === "moon"
                ? "moon"
                : trackedObject.type === "planet"
                  ? "planet"
                  : trackedObject.type === "dwarf_planet"
                    ? "dwarf_planet"
                    : trackedObject.type === "star"
                      ? "star"
                      : "deep_sky",
            ra: trackedObject.ra,
            dec: trackedObject.dec,
          });
          setTrackedObject(null);
        }
      } else {
        flightControlRef.current = { ...EMPTY_FLIGHT_CONTROLS };
        setNavAutopilot(false);
        setFlightTelemetry((ft) => ({ ...ft, active: false }));
      }
      return next;
    });
  }, [trackedObject]);

  const handleExitFlyMode = useCallback(() => {
    flightControlRef.current = { ...EMPTY_FLIGHT_CONTROLS };
    setFlyMode(false);
    setNavAutopilot(false);
    setFlightTelemetry((ft) => ({ ...ft, active: false }));
  }, []);

  const handleChangeVehicle = useCallback(
    (next: VehicleMode) => {
      setVehicleMode(next);
      if (next === "airplane") setNavAutopilot(false);
      pushAlert(
        "milestone",
        next === "starship"
          ? "Switched to Starship — Solar System & intergalactic travel unlocked."
          : "Switched to Airplane — atmospheric flight (gravity ceiling at 22 km).",
        false,
      );
    },
    [pushAlert],
  );

  const handleSelectNavTarget = useCallback((target: FlightNavTarget | null) => {
    setNavTarget(target);
    if (!target) setNavAutopilot(false);
  }, []);

  const handleToggleAutopilot = useCallback(() => {
    setNavAutopilot((prev) => {
      const next = !prev;
      if (next) setVehicleMode("starship");
      return next;
    });
  }, []);

  const handleDisengageAutopilot = useCallback(() => {
    setNavAutopilot(false);
  }, []);

  const handleFlyToObject = useCallback(
    (obj: SelectedObject) => {
      setTab("sky");
      setViewMode("3d");
      setTrackedObject(null);
      setVehicleMode("starship");
      setNavTarget({
        id: obj.id,
        name: obj.name,
        kind:
          obj.type === "moon"
            ? "moon"
            : obj.type === "planet"
              ? "planet"
              : obj.type === "dwarf_planet"
                ? "dwarf_planet"
                : obj.type === "star"
                  ? "star"
                  : "deep_sky",
        ra: obj.ra,
        dec: obj.dec,
      });
      setNavAutopilot(true);
      setFlyMode(true);
      pushAlert("milestone", `Flight Nav locked on ${obj.name} — Autopilot engaged!`, settings.ttsEnabled);
    },
    [pushAlert, settings.ttsEnabled],
  );

  const handleSetFlightControl = useCallback((key: keyof FlightControlInput, pressed: boolean) => {
    flightControlRef.current[key] = pressed;
  }, []);

  const handleFlightMilestone = useCallback(
    (message: string) => {
      pushAlert("milestone", message, settings.ttsEnabled);
    },
    [pushAlert, settings.ttsEnabled],
  );

  const handleToggleFlightAudio = useCallback(() => {
    setSettings((prev) => ({ ...prev, flightAudioEnabled: !prev.flightAudioEnabled }));
  }, []);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const handleLaunchFromLanding = useCallback((opts?: TourLaunchOptions) => {
    if (opts?.location) setLocation(opts.location);
    if (opts?.tab) setTab(opts.tab);
    if (opts?.viewMode) setViewMode(opts.viewMode);
    if (opts?.sepiaOverlay !== undefined) {
      setSettings((prev) => ({ ...prev, sepiaOverlay: opts.sepiaOverlay ?? false }));
    }
    if (opts?.flyMode) {
      setTab("sky");
      setViewMode("3d");
      setVehicleMode("starship");
      setFlyMode(true);
    }
    setStage("to-app");
    if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = window.setTimeout(() => {
      setStage("app");
      transitionTimerRef.current = null;
    }, 520);
  }, []);

  const handleReturnToLanding = useCallback(() => {
    setMobileNavOpen(false);
    setFlyMode(false);
    setNavAutopilot(false);
    setStage("to-landing");
    if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = window.setTimeout(() => {
      setStage("landing");
      transitionTimerRef.current = null;
    }, 460);
  }, []);

  const jumpFromSearch = (obj: SelectedObject) => {
    setSearchOpen(false);
    setSearchQuery("");
    if (obj.ra !== null && obj.dec !== null) {
      setFocusTarget({ ra: obj.ra, dec: obj.dec, key: Date.now() });
    }
    setSelected(obj);
  };

  const compassLabel = useMemo(() => {
    const az = ((telemetry.az % 360) + 360) % 360;
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    return dirs[Math.round(az / 45) % 8] ?? "N";
  }, [telemetry.az]);

  const retrogradeCount = useMemo(
    () =>
      Object.values(retrogradeMap).filter(
        (r) => r.id !== "sun" && r.id !== "moon" && r.status === "retrograde",
      ).length,
    [retrogradeMap],
  );

  const isoLocal = new Date(time.getTime() - time.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);

  const navItems: { id: AppTab; label: string; icon: typeof Compass }[] = [
    { id: "sky", label: "Star Atlas", icon: Compass },
    { id: "clouds", label: "Clouds", icon: Cloud },
    { id: "catalog", label: "Catalog", icon: BookOpen },
  ];

  const layerItems: { key: keyof LayerVisibility; label: string; icon: typeof Star }[] = [
    { key: "stars", label: "Stars", icon: Star },
    { key: "constellations", label: "Lines", icon: Sparkles },
    { key: "constellationArt", label: "Art", icon: ImageIcon },
    { key: "deepSky", label: "DSO", icon: Orbit },
    { key: "planets", label: "Planets", icon: SunMedium },
    { key: "retrogradeTrails", label: "Retro", icon: Activity },
    { key: "grid", label: "Grid", icon: Grid },
    { key: "ecliptic", label: "Ecliptic", icon: Compass },
    { key: "horizon", label: "Horizon", icon: Sunrise },
    { key: "indicators", label: "Angles", icon: Crosshair },
    { key: "labels", label: "Labels", icon: Tag },
  ];

  const calendarOptions: { id: CalendarSystem; label: string }[] = [
    { id: "tropical", label: "Tropical" },
    { id: "sidereal", label: "Sidereal" },
    { id: "chinese", label: "Chinese" },
    { id: "mayan", label: "Mayan" },
  ];

  if (stage === "credits") {
    return (
      <div
        className={`relative min-h-screen bg-[#faf7f2] ${nightVision ? "night-vision" : ""}`}
        style={
          {
            "--app-font-family": activeFontCss,
            "--app-font-scale": String(settings.fontScale),
            fontFamily: "var(--app-font-family)",
          } as React.CSSProperties
        }
      >
        <CreditsPage
          onBack={() => {
            setStage("landing");
            window.scrollTo({ top: 0 });
          }}
        />
      </div>
    );
  }

  if (stage === "landing" || stage === "to-app") {
    return (
      <div
        className={`relative min-h-screen bg-[#faf7f2] ${nightVision ? "night-vision" : ""}`}
        style={
          {
            "--app-font-family": activeFontCss,
            "--app-font-scale": String(settings.fontScale),
            fontFamily: "var(--app-font-family)",
          } as React.CSSProperties
        }
      >
        <LandingPage
          onLaunch={handleLaunchFromLanding}
          onOpenCredits={() => {
            setStage("credits");
            window.scrollTo({ top: 0 });
          }}
          leaving={stage === "to-app"}
        />
        {stage === "to-app" && <AstrolabeTransition mode="to-app" />}
      </div>
    );
  }

  const nightBrightness =
    nightVision && settings.screenDimness !== "system"
      ? settings.screenDimness === "high"
        ? 0.5
        : settings.screenDimness === "medium"
          ? 0.68
          : 0.85
      : null;

  return (
    <div
      className={`flex h-screen flex-col overflow-hidden bg-[#120f0c] text-[#f6f1e9] md:flex-row ${
        stage === "to-landing" ? "anim-landing-out" : "anim-workspace-reveal"
      } ${nightVision ? "night-vision" : ""}`}
      style={
        {
          "--app-font-family": activeFontCss,
          "--app-font-scale": String(settings.fontScale),
          fontFamily: "var(--app-font-family)",
          ...(nightBrightness !== null ? { filter: `brightness(${nightBrightness})` } : {}),
        } as React.CSSProperties
      }
    >
      {stage === "to-landing" && <AstrolabeTransition mode="to-landing" />}

      {/* Mobile compact top bar (< 10% viewport height) */}
      <div className="z-30 flex shrink-0 items-center justify-between border-b border-[#372f27] bg-[#16120e] px-3 py-2.5 md:hidden">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#372f27] bg-[#1f1a15] text-[#f6f1e9] hover:border-amber-500/60"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleReturnToLanding}
          className="font-display text-xl font-semibold tracking-tight text-[#faf7f2]"
        >
          Meridian
        </button>
        <button
          type="button"
          onClick={() => openSettings("location")}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#372f27] bg-[#1f1a15] text-[#e6dfd3] hover:border-amber-500/60"
          aria-label="Open Settings"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      {/* Mobile slide-over navigation drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 flex-col justify-between border-r border-[#372f27] bg-[#16120e] p-4 shadow-2xl">
            <div className="flex flex-col gap-5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleReturnToLanding}
                  className="font-display text-2xl font-semibold tracking-tight text-[#faf7f2]"
                >
                  Meridian
                </button>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#b8ac9b] hover:bg-[#26201a] hover:text-white"
                  aria-label="Close navigation menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex flex-col gap-1">
                {navItems.map(({ id, label, icon: Icon }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      onClick={() => {
                        setTab(id);
                        setMobileNavOpen(false);
                      }}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                        active
                          ? "bg-amber-500 text-[#120f0c]"
                          : "text-[#d5cab9] hover:bg-[#26201a] hover:text-white"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
                <button
                  onClick={() => {
                    handleToggleFlyMode();
                    setMobileNavOpen(false);
                  }}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    flyMode
                      ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/50"
                      : "text-[#d5cab9] hover:bg-[#26201a] hover:text-white"
                  }`}
                >
                  <Rocket className="h-4 w-4 shrink-0" />
                  <span>{flyMode ? "Exit Flight" : "Solar Flight"}</span>
                </button>
              </nav>
            </div>
            <div className="flex flex-col gap-2 border-t border-[#2b241d] pt-4">
              <label className="flex items-center gap-2 rounded-lg border border-[#372f27] bg-[#1f1a15] px-2.5 py-2 text-xs text-[#e6dfd3]">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <select
                  value={location.name}
                  onChange={(e) => {
                    const found = PRESET_LOCATIONS.find((p) => p.name === e.target.value);
                    if (found) setLocation(found);
                  }}
                  className="w-full bg-transparent text-xs text-[#f6f1e9] focus:outline-none"
                  aria-label="Observer location"
                >
                  {!PRESET_LOCATIONS.some((p) => p.name === location.name) && (
                    <option value={location.name} className="bg-[#1b1713]">
                      {location.name}
                    </option>
                  )}
                  {PRESET_LOCATIONS.map((p) => (
                    <option key={p.name} value={p.name} className="bg-[#1b1713]">
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  openSettings("location");
                }}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-amber-300 hover:bg-[#26201a]"
              >
                <Crosshair className="h-4 w-4 shrink-0" />
                <span>GPS / Custom Location</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setDiagnosticsOpen(true);
                }}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#cfc4b4] hover:bg-[#26201a]"
              >
                <Activity className="h-4 w-4 shrink-0" />
                <span>Diagnostics</span>
              </button>
              <button
                onClick={handleReturnToLanding}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#b8ac9b] hover:bg-[#26201a] hover:text-[#faf7f2]"
              >
                <Home className="h-4 w-4 shrink-0" />
                <span>Tours Home</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Left Sidebar Navigation (swings in cleanly from landing spin transition) */}
      <aside
        className={`anim-sidebar-swing-in z-30 hidden shrink-0 flex-col justify-between border-r border-[#372f27] bg-[#16120e] transition-[width] duration-200 md:flex ${
          sidebarExpanded ? "w-56" : "w-[68px]"
        }`}
      >
        <div className="flex flex-col gap-5 p-3">
          {/* Brand lockup + collapse toggle */}
          <div className={`flex items-center ${sidebarExpanded ? "justify-between px-1" : "justify-center"}`}>
            {sidebarExpanded ? (
              <button
                type="button"
                onClick={handleReturnToLanding}
                className="font-display whitespace-nowrap text-2xl font-semibold tracking-tight text-[#faf7f2] transition-colors hover:text-amber-300"
                title="Return to Tours landing page"
              >
                Meridian
              </button>
            ) : (
              <button
                type="button"
                onClick={handleReturnToLanding}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/40 transition-colors hover:bg-amber-500/25"
                title="Meridian Atlas — Return to Tours"
                aria-label="Return to Tours"
              >
                <Compass className="h-4.5 w-4.5" />
              </button>
            )}
            {sidebarExpanded && (
              <button
                type="button"
                onClick={() => setSidebarExpanded(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9e9181] transition-colors hover:bg-[#26201a] hover:text-[#faf7f2]"
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
          </div>

          {!sidebarExpanded && (
            <button
              type="button"
              onClick={() => setSidebarExpanded(true)}
              className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg text-[#9e9181] transition-colors hover:bg-[#26201a] hover:text-[#faf7f2]"
              title="Expand sidebar"
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          {/* Primary Navigation */}
          <nav className="flex flex-col gap-1" aria-label="Workspace navigation">
            {navItems.map(({ id, label, icon: Icon }) => {
              const active = tab === id && !(id === "sky" && flyMode);
              return (
                <button
                  key={id}
                  onClick={() => {
                    setTab(id);
                    if (id !== "sky" && flyMode) setFlyMode(false);
                  }}
                  title={label}
                  className={`flex items-center rounded-lg py-2.5 text-sm font-medium transition-colors ${
                    sidebarExpanded ? "gap-3 px-3" : "justify-center px-2"
                  } ${
                    active
                      ? "bg-amber-500 text-[#120f0c]"
                      : "text-[#cfc4b4] hover:bg-[#241e18] hover:text-[#faf7f2]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {sidebarExpanded && <span className="whitespace-nowrap">{label}</span>}
                </button>
              );
            })}

            <button
              onClick={handleToggleFlyMode}
              title={flyMode ? "Exit Solar Flight" : "Solar Flight"}
              className={`flex items-center rounded-lg py-2.5 text-sm font-medium transition-colors ${
                sidebarExpanded ? "gap-3 px-3" : "justify-center px-2"
              } ${
                flyMode
                  ? "bg-amber-500 text-[#120f0c]"
                  : "text-[#cfc4b4] hover:bg-[#241e18] hover:text-[#faf7f2]"
              }`}
            >
              <Rocket className="h-4 w-4 shrink-0" />
              {sidebarExpanded && (
                <span className="whitespace-nowrap">{flyMode ? "Exit Flight" : "Solar Flight"}</span>
              )}
            </button>
          </nav>

          {/* Observer Location Selector */}
          {sidebarExpanded && (
            <div className="border-t border-[#2b241d] pt-4">
              <div className="mb-1.5 flex items-center justify-between px-1">
                <p className="text-[11px] font-medium text-[#9e9181]">Observatory</p>
                <button
                  type="button"
                  onClick={() => openSettings("location")}
                  className="text-[11px] font-medium text-amber-300 transition hover:text-amber-200 hover:underline"
                  title="Set GPS, search city, or enter custom coordinates"
                >
                  GPS / Edit
                </button>
              </div>
              <label className="flex items-center gap-2 rounded-lg border border-[#372f27] bg-[#1f1a15] px-2.5 py-2 text-xs text-[#e6dfd3]">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <select
                  value={location.name}
                  onChange={(e) => {
                    const found = PRESET_LOCATIONS.find((p) => p.name === e.target.value);
                    if (found) setLocation(found);
                  }}
                  className="w-full min-w-0 bg-transparent text-xs text-[#f6f1e9] focus:outline-none"
                  aria-label="Observer location"
                >
                  {!PRESET_LOCATIONS.some((p) => p.name === location.name) && (
                    <option value={location.name} className="bg-[#1b1713]">
                      {location.name}
                    </option>
                  )}
                  {PRESET_LOCATIONS.map((p) => (
                    <option key={p.name} value={p.name} className="bg-[#1b1713]">
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>

        {/* Utility Actions pinned at bottom of sidebar */}
        <div className="flex flex-col gap-1 border-t border-[#2b241d] p-3">
          <button
            onClick={() => setNightVision((v) => !v)}
            className={`flex items-center rounded-lg py-2 text-xs font-medium transition-colors ${
              sidebarExpanded ? "gap-3 px-3" : "justify-center px-2"
            } ${
              nightVision
                ? "bg-red-950/75 text-red-300 ring-1 ring-red-500/50"
                : "text-[#cfc4b4] hover:bg-[#241e18] hover:text-[#faf7f2]"
            }`}
            title="Toggle Night Vision mode"
            aria-label="Toggle Night Vision mode"
          >
            <Eye className="h-4 w-4 shrink-0" />
            {sidebarExpanded && <span className="whitespace-nowrap">Night Vision</span>}
          </button>

          <button
            onClick={() => setDiagnosticsOpen(true)}
            className={`flex items-center rounded-lg py-2 text-xs font-medium text-[#cfc4b4] transition-colors hover:bg-[#241e18] hover:text-[#faf7f2] ${
              sidebarExpanded ? "gap-3 px-3" : "justify-center px-2"
            }`}
            title="Open live Diagnostics"
            aria-label="Open Diagnostics"
          >
            <Activity className="h-4 w-4 shrink-0" />
            {sidebarExpanded && <span className="whitespace-nowrap">Diagnostics</span>}
          </button>

          <button
            onClick={() => openSettings("location")}
            className={`flex items-center rounded-lg py-2 text-xs font-medium text-[#cfc4b4] transition-colors hover:bg-[#241e18] hover:text-[#faf7f2] ${
              sidebarExpanded ? "gap-3 px-3" : "justify-center px-2"
            }`}
            title="Open Settings"
            aria-label="Open Settings"
          >
            <Settings className="h-4 w-4 shrink-0" />
            {sidebarExpanded && <span className="whitespace-nowrap">Settings</span>}
          </button>

          <button
            onClick={handleReturnToLanding}
            className={`flex items-center rounded-lg py-2 text-xs font-medium text-[#9e9181] transition-colors hover:bg-[#241e18] hover:text-amber-300 ${
              sidebarExpanded ? "gap-3 px-3" : "justify-center px-2"
            }`}
            title="Back to Tours Landing Page"
            aria-label="Back to Tours Landing Page"
          >
            <Home className="h-4 w-4 shrink-0" />
            {sidebarExpanded && <span className="whitespace-nowrap">Tours Home</span>}
          </button>
        </div>
      </aside>

      {/* Main viewport */}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        {loading ? (
          <div className="flex h-full items-center justify-center text-sm text-[#b8ac9b]">
            Loading star catalogs...
          </div>
        ) : loadError ? (
          <div className="flex h-full items-center justify-center p-6 text-sm text-rose-300">
            {loadError}
          </div>
        ) : tab === "sky" ? (
          <div className="relative h-full w-full overflow-hidden">
            {viewMode === "3d" ? (
              <SkyMap3DView
                stars={stars}
                constellations={constellations}
                dsos={dsos}
                solarSystem={solarSystem}
                retrogradeMap={retrogradeMap}
                angles={angles}
                location={location}
                time={time}
                isPlaying={isPlaying}
                timeSpeed={timeSpeed}
                layers={layers}
                settings={settings}
                trackedObject={trackedObject}
                focusTarget={focusTarget}
                onSelectObject={handleCanvasSelectObject}
                onStopTracking={handleStopTracking}
                onViewTelemetry={handleTelemetry}
                flyMode={flyMode}
                vehicleMode={vehicleMode}
                flightControlRef={flightControlRef}
                onFlightTelemetry={setFlightTelemetry}
                onFlightMilestone={handleFlightMilestone}
                onRequestSwitchVehicle={handleChangeVehicle}
                onExitFlyMode={handleExitFlyMode}
                navTarget={navTarget}
                navAutopilot={navAutopilot}
                navMarkerRef={navMarkerRef}
                onToggleAutopilot={handleToggleAutopilot}
                onDisengageAutopilot={handleDisengageAutopilot}
              />
            ) : (
              <SkyMapView
                stars={stars}
                constellations={constellations}
                dsos={dsos}
                solarSystem={solarSystem}
                retrogradeMap={retrogradeMap}
                angles={angles}
                location={location}
                time={time}
                isPlaying={isPlaying}
                timeSpeed={timeSpeed}
                layers={layers}
                settings={settings}
                trackedObject={trackedObject}
                focusTarget={focusTarget}
                onSelectObject={handleCanvasSelectObject}
                onStopTracking={handleStopTracking}
                onViewTelemetry={handleTelemetry}
              />
            )}

            {flyMode && viewMode === "3d" && (
              <FlightHud
                telemetry={flightTelemetry}
                audioEnabled={settings.flightAudioEnabled}
                navTarget={navTarget}
                navAutopilot={navAutopilot}
                navMarkerRef={navMarkerRef}
                onToggleAudio={handleToggleFlightAudio}
                onChangeVehicle={handleChangeVehicle}
                onSelectNavTarget={handleSelectNavTarget}
                onToggleAutopilot={handleToggleAutopilot}
                onExit={handleExitFlyMode}
                onSetControl={handleSetFlightControl}
              />
            )}

            {/* Compact legend pill when the 3D/2D Sepia Alternate-Calendar overlay is active */}
            {settings.sepiaOverlay && (
              <div className="pointer-events-none absolute left-3 top-[52px] z-20 inline-flex items-center gap-2 rounded-lg border border-amber-400/50 bg-[#241a0d]/88 px-2.5 py-1 text-[11px] text-amber-100 shadow-lg">
                <ScrollText className="h-3.5 w-3.5 text-amber-300" />
                <span className="font-semibold">
                  {settings.calendarSystem === "tropical"
                    ? "Tropical Zodiac"
                    : settings.calendarSystem === "sidereal"
                      ? "Sidereal (Lahiri)"
                      : settings.calendarSystem === "chinese"
                        ? "Chinese 28 Xiu"
                        : "Mayan Haab′"}
                </span>
                <span className="tabular-nums text-amber-300">
                  Δ {angles.ayanamsaDeg.toFixed(1)}°
                </span>
              </div>
            )}

            {/* Top-left Search + Tracking lock status (hidden during Fly Mode for uncluttered cockpit) */}
            {!flyMode && (
              <div className="pointer-events-auto absolute left-3 top-3 z-20 flex flex-col gap-1.5">
                <div className="relative w-56 sm:w-68">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#b8ac9b]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onFocus={() => setSearchOpen(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchOpen(true);
                    }}
                    placeholder="Search stars, planets, M31..."
                    className="w-full rounded-xl border border-[#3d342b] bg-[#16120e]/92 py-1.5 pl-8 pr-7 text-xs text-[#f6f1e9] placeholder-[#9e9181] focus:border-amber-500 focus:outline-none sm:text-sm"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => {
                        setSearchQuery("");
                        setSearchOpen(false);
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#b8ac9b] hover:text-white"
                      aria-label="Clear search"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {searchOpen && searchResults.length > 0 && (
                    <div className="mt-1 max-h-60 overflow-y-auto rounded-xl border border-[#3d342b] bg-[#16120e]/95 p-1 shadow-xl">
                      {searchResults.map((item) => (
                        <button
                          key={`${item.type}-${item.id}`}
                          onClick={() => jumpFromSearch(item)}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-[#e6dfd3] transition hover:bg-amber-500/20 hover:text-white sm:text-sm"
                        >
                          <span className="truncate font-medium">{item.name}</span>
                          <span className="ml-2 shrink-0 text-[10px] uppercase tracking-wide text-[#9e9181]">
                            {(item.type ?? "").replace(/_/g, " ")}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {trackedObject && (
                  <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-amber-500/50 bg-[#16120e]/92 px-2.5 py-1 text-xs text-amber-200">
                    <Crosshair className="h-3.5 w-3.5 text-amber-400" />
                    <span className="font-medium">Tracking {trackedObject.name}</span>
                    <button
                      onClick={() => setTrackedObject(null)}
                      className="rounded p-0.5 text-amber-300 hover:bg-amber-500/20"
                      title="Stop Tracking"
                      aria-label="Stop Tracking"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Top-right compact telemetry readout (hidden during Fly Mode) */}
            {!flyMode && (
              <div className="pointer-events-auto absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
                <div className="tabular-nums rounded-xl border border-[#3d342b] bg-[#16120e]/92 px-2.5 py-1.5 text-[11px] text-[#e6dfd3] sm:text-xs">
                  <span className="font-semibold text-amber-400">{compassLabel}</span>{" "}
                  {telemetry.az.toFixed(0)}° · Alt {telemetry.alt.toFixed(0)}° · FOV{" "}
                  {telemetry.fov.toFixed(0)}°
                </div>
                {retrogradeCount > 0 && (
                  <div className="rounded-lg border border-rose-500/40 bg-[#16120e]/92 px-2 py-0.5 text-[11px] font-medium text-rose-200">
                    {retrogradeCount} ℞ Retrograde
                  </div>
                )}
              </div>
            )}

            {/* Alert toast stack */}
            {alerts.length > 0 && (
              <div className={`pointer-events-none absolute left-1/2 z-30 flex w-full max-w-md -translate-x-1/2 flex-col gap-1.5 px-3 ${flyMode ? "top-28" : "top-14"}`}>
                {alerts.map((a) => (
                  <div
                    key={a.id}
                    className={`pointer-events-auto flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs shadow-xl ${
                      a.kind === "retrograde"
                        ? "border-rose-500/60 bg-[#16120e]/95 text-rose-100"
                        : a.kind === "direct"
                          ? "border-emerald-500/60 bg-[#16120e]/95 text-emerald-100"
                          : "border-amber-400/60 bg-[#16120e]/95 text-amber-100"
                    }`}
                  >
                    <span>{a.message}</span>
                    <button
                      onClick={() => setAlerts((prev) => prev.filter((x) => x.id !== a.id))}
                      className="text-[#b8ac9b] hover:text-white"
                      aria-label="Dismiss alert"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Collapsible unified bottom control dock (hidden during Fly Mode) */}
            {!flyMode && (
            <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-20 flex flex-col items-stretch gap-1.5">
              <div className="flex justify-center">
                <button
                  onClick={() => setDockCollapsed((c) => !c)}
                  className="pointer-events-auto inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-[#3d342b] bg-[#16120e]/92 px-3 py-1 text-[11px] font-medium text-[#cfc4b4] transition hover:text-white"
                  aria-label={dockCollapsed ? "Expand controls" : "Collapse controls"}
                >
                  {dockCollapsed ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      <span>Controls</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      <span>Hide Bar</span>
                    </>
                  )}
                </button>
              </div>

              {!dockCollapsed && (
                <div className="pointer-events-auto flex flex-col gap-1.5 rounded-2xl border border-[#3d342b] bg-[#16120e]/94 p-2 shadow-2xl">
                  {/* Row 1: 3D/2D + Layers */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-0.5 rounded-lg border border-[#372f27] bg-[#211b16] p-0.5">
                      <button
                        onClick={() => setViewMode("3d")}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
                          viewMode === "3d"
                            ? "bg-amber-500 text-[#120f0c]"
                            : "text-[#cfc4b4] hover:bg-[#2c251e]"
                        }`}
                        title="3D WebGL Sky Dome"
                      >
                        <Box className="h-3.5 w-3.5" />
                        3D
                      </button>
                      <button
                        onClick={() => setViewMode("2d")}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
                          viewMode === "2d"
                            ? "bg-amber-500 text-[#120f0c]"
                            : "text-[#cfc4b4] hover:bg-[#2c251e]"
                        }`}
                        title="2D Stereographic Sky Chart"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        2D
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {layerItems.map(({ key, label, icon: Icon }) => {
                        const active = layers[key];
                        return (
                          <button
                            key={key}
                            onClick={() => handleToggleLayer(key)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                              active
                                ? "bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/45"
                                : "text-[#9e9181] hover:bg-[#26201a] hover:text-[#f6f1e9]"
                            }`}
                            title={`Toggle ${label}`}
                          >
                            <Icon className="h-3 w-3" />
                            <span className="hidden sm:inline">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Row 2: HDRI / Sepia Calendar / TTS / Time Travel */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#2b241d] pt-1.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        onClick={() => handleUpdateSettings({ hdriEnabled: !settings.hdriEnabled })}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                          settings.hdriEnabled
                            ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                            : "border-[#372f27] bg-[#211b16] text-[#9e9181] hover:text-[#f6f1e9]"
                        }`}
                        title="Toggle Gaia EDR3 HDRI Sky Dome"
                      >
                        <Sparkles className="h-3 w-3" />
                        HDRI
                      </button>

                      <button
                        onClick={() => {
                          if (settings.trackingMode === "auto") {
                            handleUpdateSettings({ trackingMode: "manual" });
                          } else {
                            openSettings("controls");
                          }
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                          settings.trackingMode === "auto"
                            ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                            : "border-[#372f27] bg-[#211b16] text-[#9e9181] hover:text-[#f6f1e9]"
                        }`}
                        title="Toggle Manual drag vs Auto compass/gyro navigation"
                      >
                        <Smartphone className="h-3 w-3" />
                        {settings.trackingMode === "auto" ? "Auto" : "Manual"}
                      </button>

                      <button
                        onClick={handleToggleFlyMode}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                          flyMode
                            ? "border-amber-400/70 bg-amber-500 text-[#120f0c]"
                            : "border-amber-500/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                        }`}
                        title="Launch Fly Mode (Airplane vs Starship intergalactic travel)"
                      >
                        {vehicleMode === "starship" ? (
                          <Rocket className="h-3 w-3" />
                        ) : (
                          <Plane className="h-3 w-3" />
                        )}
                        Fly
                      </button>

                      <button
                        onClick={() =>
                          handleUpdateSettings({ sepiaOverlay: !settings.sepiaOverlay })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                          settings.sepiaOverlay
                            ? "border-amber-400/60 bg-amber-500/25 text-amber-100"
                            : "border-[#372f27] bg-[#211b16] text-[#9e9181] hover:text-[#f6f1e9]"
                        }`}
                        title="Toggle Transparent Sepia Calendar Wheel"
                      >
                        <ScrollText className="h-3 w-3" />
                        Calendar
                      </button>

                      {settings.sepiaOverlay && (
                        <select
                          value={settings.calendarSystem}
                          onChange={(e) =>
                            handleUpdateSettings({
                              calendarSystem: e.target.value as CalendarSystem,
                            })
                          }
                          className="rounded-lg border border-amber-500/40 bg-[#211b16] px-2 py-1 text-[11px] text-amber-200 focus:outline-none"
                          aria-label="Calendar system"
                        >
                          {calendarOptions.map((o) => (
                            <option key={o.id} value={o.id} className="bg-[#1b1713]">
                              {o.label}
                            </option>
                          ))}
                        </select>
                      )}

                      <button
                        onClick={handleSpeakBrief}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#372f27] bg-[#211b16] px-2 py-1 text-[11px] font-medium text-[#cfc4b4] transition hover:bg-[#2c251e] hover:text-white"
                        title="Speak Live Sky Brief (free browser TTS)"
                      >
                        <Volume2 className="h-3 w-3" />
                        <span className="hidden md:inline">Brief</span>
                      </button>

                      <button
                        onClick={() => openSettings("objects")}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#372f27] bg-[#211b16] px-2 py-1 text-[11px] font-medium text-[#cfc4b4] transition hover:bg-[#2c251e] hover:text-white"
                        title="Customize shaders, textures, fonts & alerts"
                      >
                        <SlidersHorizontal className="h-3 w-3" />
                        <span className="hidden md:inline">Customize</span>
                      </button>
                    </div>

                    {/* Time Travel */}
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        onClick={() =>
                          setTime(
                            (t) =>
                              new Date(
                                t.getTime() - (timeSpeed === "1d" ? 86400_000 : 3600_000),
                              ),
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#211b16] text-[#cfc4b4] hover:bg-[#2c251e]"
                        title="Step backward"
                        aria-label="Step backward"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setIsPlaying((p) => !p)}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                          isPlaying
                            ? "bg-amber-500/25 text-amber-300 ring-1 ring-amber-400/50"
                            : "bg-[#211b16] text-[#e6dfd3] hover:bg-[#2c251e]"
                        }`}
                        title={isPlaying ? "Pause time lapse" : "Play time lapse"}
                        aria-label={isPlaying ? "Pause time lapse" : "Play time lapse"}
                      >
                        {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        onClick={() =>
                          setTime(
                            (t) =>
                              new Date(
                                t.getTime() + (timeSpeed === "1d" ? 86400_000 : 3600_000),
                              ),
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#211b16] text-[#cfc4b4] hover:bg-[#2c251e]"
                        title="Step forward"
                        aria-label="Step forward"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <select
                        value={timeSpeed}
                        onChange={(e) => setTimeSpeed(e.target.value as "10m" | "6h" | "1d")}
                        className="rounded-lg border border-[#372f27] bg-[#211b16] px-1.5 py-1 text-[11px] text-[#e6dfd3] focus:outline-none"
                        aria-label="Time lapse speed"
                      >
                        <option value="10m">10m/tick</option>
                        <option value="6h">6h/tick</option>
                        <option value="1d">1d/tick</option>
                      </select>
                      <input
                        type="datetime-local"
                        value={isoLocal}
                        onChange={(e) => {
                          const next = new Date(e.target.value);
                          if (!Number.isNaN(next.getTime())) {
                            setIsPlaying(false);
                            setTime(next);
                          }
                        }}
                        className="tabular-nums rounded-lg border border-[#372f27] bg-[#211b16] px-2 py-1 text-[11px] text-[#e6dfd3] focus:border-amber-500 focus:outline-none"
                        aria-label="Observation date and time"
                      />
                      <button
                        type="button"
                        onClick={() => setTimeTravelOpen(true)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#372f27] bg-[#211b16] px-2 text-[11px] font-medium text-[#e6dfd3] transition hover:border-amber-500/50 hover:text-white"
                        title="Open Time Travel Event Presets"
                      >
                        <CalendarClock className="h-3.5 w-3.5 text-amber-400" />
                        <span className="hidden sm:inline">Events</span>
                      </button>
                      <button
                        onClick={() => {
                          setIsPlaying(false);
                          setTime(new Date());
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#211b16] text-[#cfc4b4] hover:bg-[#2c251e]"
                        title="Jump to Now"
                        aria-label="Jump to Now"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setDockCollapsed(true)}
                        className="hidden h-7 w-7 items-center justify-center rounded-lg bg-[#211b16] text-[#9e9181] hover:bg-[#2c251e] hover:text-white lg:flex"
                        title="Minimize controls"
                        aria-label="Minimize controls"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            )}
          </div>
        ) : tab === "clouds" ? (
          <div className="h-full overflow-y-auto">
            <CloudForecastView location={location} onChangeLocation={setLocation} />
          </div>
        ) : (
          <div className="h-full overflow-y-auto">
            <CatalogView catalog={catalog} onSelectObject={setSelected} />
          </div>
        )}
      </main>

      {selected && (
        <ObjectInfoModal
          selected={selected}
          catalogEntry={catalog[selected.id] ?? null}
          observerLat={location.lat}
          observerLon={location.lon}
          time={time}
          moonPhaseAngle={moonPhaseAngle}
          retrogradeInfo={retrogradeMap[selected.id] ?? null}
          isTracked={trackedObject?.id === selected.id}
          onToggleTrack={handleToggleTrack}
          onFlyTo={handleFlyToObject}
          onClose={() => setSelected(null)}
          onLocate={handleLocate}
        />
      )}

      <SettingsDrawer
        open={settingsOpen}
        initialTab={settingsInitialTab}
        onClose={() => setSettingsOpen(false)}
        location={location}
        onChangeLocation={setLocation}
        settings={settings}
        onUpdate={handleUpdateSettings}
        onReset={() => setSettings(DEFAULT_SKY_SETTINGS)}
        onSpeakBrief={handleSpeakBrief}
        onOpenDiagnostics={() => {
          setSettingsOpen(false);
          setDiagnosticsOpen(true);
        }}
      />

      <DiagnosticsModal
        open={diagnosticsOpen}
        onClose={() => setDiagnosticsOpen(false)}
        location={location}
        time={time}
        telemetry={telemetry}
        settings={settings}
        counts={{
          stars: stars.length,
          constellations: constellations.length,
          dsos: dsos.length,
          catalog: Object.keys(catalog).length,
        }}
        onOpenLocationSettings={() => openSettings("location")}
      />

      <TimeTravelModal
        open={timeTravelOpen}
        onClose={() => setTimeTravelOpen(false)}
        currentTime={time}
        onJumpToTime={(next) => {
          setIsPlaying(false);
          setTime(next);
          pushAlert("info", `Jumped sky clock to ${next.toLocaleString()}.`, false);
        }}
      />
    </div>
  );
}
