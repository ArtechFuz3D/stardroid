import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  BookOpen,
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  Compass,
  Crosshair,
  Eye,
  Grid,
  Image as ImageIcon,
  Layers,
  MapPin,
  Minus,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Search,
  Settings,
  SlidersHorizontal,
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
  type LayerVisibility,
  type ObserverLocation,
  type SelectedObject,
  type SkyAlert,
  type SkyConstellation,
  type SkyDso,
  type SkySettings,
  type SkyStar,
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
import { SettingsDrawer } from "./components/SettingsDrawer";
import { CloudForecastView } from "./components/CloudForecastView";
import { CatalogView } from "./components/CatalogView";
import { ObjectInfoModal } from "./components/ObjectInfoModal";

const SETTINGS_STORAGE_KEY = "skymap_astro_settings_v1";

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
    };
  } catch {
    return DEFAULT_SKY_SETTINGS;
  }
}

export default function App() {
  const [tab, setTab] = useState<AppTab>("sky");
  const [viewMode, setViewMode] = useState<ViewDimension>("3d");
  const [stars, setStars] = useState<SkyStar[]>([]);
  const [constellations, setConstellations] = useState<SkyConstellation[]>([]);
  const [dsos, setDsos] = useState<SkyDso[]>([]);
  const [catalog, setCatalog] = useState<Record<string, CatalogObject>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [location, setLocation] = useState<ObserverLocation>(PRESET_LOCATIONS[0]!);
  const [time, setTime] = useState<Date>(() => new Date());
  const [isPlaying, setIsPlaying] = useState(false);
  const [timeSpeed, setTimeSpeed] = useState<"10m" | "6h" | "1d">("10m");
  const [nightVision, setNightVision] = useState(false);
  const [layers, setLayers] = useState<LayerVisibility>(DEFAULT_LAYERS);
  const [settings, setSettings] = useState<SkySettings>(loadInitialSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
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

  const prevPlanetStatusRef = useRef<Record<string, string>>({});
  const prevTrackedAboveRef = useRef<boolean | null>(null);

  // Persist user settings to localStorage.
  useEffect(() => {
    try {
      const { customHdriUrl: _u, customHdriName: _n, customHdriIsHdr: _h, ...serializable } = settings;
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore storage quota errors.
    }
  }, [settings]);

  // Apply font customization CSS custom properties at root.
  const activeFontCss = useMemo(
    () =>
      FONT_OPTIONS.find((f) => f.id === settings.fontFamily)?.cssFamily ??
      FONT_OPTIONS[0]!.cssFamily,
    [settings.fontFamily],
  );

  // Load decoded Stardroid catalogs once.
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
    { id: "sky", label: "Sky Map", icon: Compass },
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

  return (
    <div
      className={`flex h-screen flex-col overflow-hidden bg-gray-950 text-slate-100 ${nightVision ? "night-vision" : ""}`}
      style={
        {
          "--app-font-family": activeFontCss,
          "--app-font-scale": String(settings.fontScale),
          fontFamily: "var(--app-font-family)",
        } as React.CSSProperties
      }
    >
      {/* Header navigation */}
      <header className="z-30 flex shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-950 px-3 py-2 sm:px-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400 ring-1 ring-sky-500/40">
            <Compass className="h-4.5 w-4.5" />
          </div>
          <span className="hidden text-base font-semibold tracking-tight text-white sm:inline">
            Sky Map
          </span>
        </div>

        <nav className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/90 p-0.5">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:px-3 sm:text-sm ${
                  active
                    ? "bg-sky-500 text-slate-950"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5">
          <label className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 lg:flex">
            <MapPin className="h-3.5 w-3.5 text-emerald-400" />
            <select
              value={location.name}
              onChange={(e) => {
                const found = PRESET_LOCATIONS.find((p) => p.name === e.target.value);
                if (found) setLocation(found);
              }}
              className="bg-transparent text-xs text-slate-200 focus:outline-none"
              aria-label="Observer location"
            >
              {!PRESET_LOCATIONS.some((p) => p.name === location.name) && (
                <option value={location.name} className="bg-slate-900">
                  {location.name}
                </option>
              )}
              {PRESET_LOCATIONS.map((p) => (
                <option key={p.name} value={p.name} className="bg-slate-900">
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => setNightVision((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
              nightVision
                ? "border-red-500/60 bg-red-950/70 text-red-300"
                : "border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
            title="Toggle Night Vision mode"
            aria-label="Toggle Night Vision mode"
          >
            <Eye className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Night</span>
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 hover:text-white"
            title="Open Settings"
            aria-label="Open Settings"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Settings</span>
          </button>
        </div>
      </header>

      {/* Main viewport */}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        {loading ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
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
                onSelectObject={setSelected}
                onStopTracking={handleStopTracking}
                onViewTelemetry={handleTelemetry}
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
                onSelectObject={setSelected}
                onStopTracking={handleStopTracking}
                onViewTelemetry={handleTelemetry}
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
                <span className="tabular-nums text-sky-300">
                  Δ {angles.ayanamsaDeg.toFixed(1)}°
                </span>
              </div>
            )}

            {/* Top-left Search + Tracking lock status */}
            <div className="pointer-events-auto absolute left-3 top-3 z-20 flex flex-col gap-1.5">
              <div className="relative w-56 sm:w-68">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search stars, planets, M31..."
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 py-1.5 pl-8 pr-7 text-xs text-slate-100 placeholder-slate-400 focus:border-sky-500 focus:outline-none sm:text-sm"
                />
                {searchQuery && (
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setSearchOpen(false);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                {searchOpen && searchResults.length > 0 && (
                  <div className="mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-700/80 bg-slate-950/95 p-1 shadow-xl">
                    {searchResults.map((item) => (
                      <button
                        key={`${item.type}-${item.id}`}
                        onClick={() => jumpFromSearch(item)}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 transition hover:bg-sky-500/20 hover:text-white sm:text-sm"
                      >
                        <span className="truncate font-medium">{item.name}</span>
                        <span className="ml-2 shrink-0 text-[10px] uppercase tracking-wide text-slate-400">
                          {(item.type ?? "").replace(/_/g, " ")}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {trackedObject && (
                <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-amber-500/50 bg-slate-950/90 px-2.5 py-1 text-xs text-amber-200">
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

            {/* Top-right compact telemetry readout */}
            <div className="pointer-events-auto absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
              <div className="tabular-nums rounded-xl border border-slate-700/80 bg-slate-950/90 px-2.5 py-1.5 text-[11px] text-slate-200 sm:text-xs">
                <span className="font-semibold text-emerald-400">{compassLabel}</span>{" "}
                {telemetry.az.toFixed(0)}° · Alt {telemetry.alt.toFixed(0)}° · FOV{" "}
                {telemetry.fov.toFixed(0)}°
              </div>
              {retrogradeCount > 0 && (
                <div className="rounded-lg border border-rose-500/40 bg-slate-950/90 px-2 py-0.5 text-[11px] font-medium text-rose-200">
                  {retrogradeCount} ℞ Retrograde
                </div>
              )}
            </div>

            {/* Alert toast stack */}
            {alerts.length > 0 && (
              <div className="pointer-events-none absolute left-1/2 top-14 z-30 flex w-full max-w-md -translate-x-1/2 flex-col gap-1.5 px-3">
                {alerts.map((a) => (
                  <div
                    key={a.id}
                    className={`pointer-events-auto flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs shadow-xl ${
                      a.kind === "retrograde"
                        ? "border-rose-500/60 bg-slate-950/95 text-rose-100"
                        : a.kind === "direct"
                          ? "border-emerald-500/60 bg-slate-950/95 text-emerald-100"
                          : "border-sky-500/50 bg-slate-950/95 text-sky-100"
                    }`}
                  >
                    <span>{a.message}</span>
                    <button
                      onClick={() => setAlerts((prev) => prev.filter((x) => x.id !== a.id))}
                      className="text-slate-400 hover:text-white"
                      aria-label="Dismiss alert"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Collapsible unified bottom control dock */}
            <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-20 flex flex-col items-stretch gap-1.5">
              <div className="flex justify-center">
                <button
                  onClick={() => setDockCollapsed((c) => !c)}
                  className="pointer-events-auto inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-slate-700/80 bg-slate-950/90 px-3 py-1 text-[11px] font-medium text-slate-300 transition hover:text-white"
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
                <div className="pointer-events-auto flex flex-col gap-1.5 rounded-2xl border border-slate-700/80 bg-slate-950/92 p-2 shadow-2xl">
                  {/* Row 1: 3D/2D + Layers */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-0.5 rounded-lg border border-slate-800 bg-slate-900 p-0.5">
                      <button
                        onClick={() => setViewMode("3d")}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
                          viewMode === "3d"
                            ? "bg-sky-500 text-slate-950"
                            : "text-slate-300 hover:bg-slate-800"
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
                            ? "bg-sky-500 text-slate-950"
                            : "text-slate-300 hover:bg-slate-800"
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
                                ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40"
                                : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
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
                  <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-800/80 pt-1.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        onClick={() => handleUpdateSettings({ hdriEnabled: !settings.hdriEnabled })}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                          settings.hdriEnabled
                            ? "border-indigo-400/50 bg-indigo-500/20 text-indigo-200"
                            : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                        }`}
                        title="Toggle Gaia EDR3 HDRI Sky Dome"
                      >
                        <Sparkles className="h-3 w-3" />
                        HDRI
                      </button>

                      <button
                        onClick={() =>
                          handleUpdateSettings({ sepiaOverlay: !settings.sepiaOverlay })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                          settings.sepiaOverlay
                            ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                            : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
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
                          className="rounded-lg border border-amber-500/40 bg-slate-900 px-2 py-1 text-[11px] text-amber-200 focus:outline-none"
                          aria-label="Calendar system"
                        >
                          {calendarOptions.map((o) => (
                            <option key={o.id} value={o.id} className="bg-slate-900">
                              {o.label}
                            </option>
                          ))}
                        </select>
                      )}

                      <button
                        onClick={handleSpeakBrief}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
                        title="Speak Live Sky Brief (free browser TTS)"
                      >
                        <Volume2 className="h-3 w-3" />
                        <span className="hidden md:inline">Brief</span>
                      </button>

                      <button
                        onClick={() => setSettingsOpen(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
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
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-slate-300 hover:bg-slate-800"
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
                            : "bg-slate-900 text-slate-200 hover:bg-slate-800"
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
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-slate-300 hover:bg-slate-800"
                        title="Step forward"
                        aria-label="Step forward"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <select
                        value={timeSpeed}
                        onChange={(e) => setTimeSpeed(e.target.value as "10m" | "6h" | "1d")}
                        className="rounded-lg border border-slate-800 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200 focus:outline-none"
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
                        className="tabular-nums rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 focus:border-sky-500 focus:outline-none"
                        aria-label="Observation date and time"
                      />
                      <button
                        onClick={() => {
                          setIsPlaying(false);
                          setTime(new Date());
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-slate-300 hover:bg-slate-800"
                        title="Jump to Now"
                        aria-label="Jump to Now"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setDockCollapsed(true)}
                        className="hidden h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white lg:flex"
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
          onClose={() => setSelected(null)}
          onLocate={handleLocate}
        />
      )}

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdate={handleUpdateSettings}
        onReset={() => setSettings(DEFAULT_SKY_SETTINGS)}
        onSpeakBrief={handleSpeakBrief}
      />
    </div>
  );
}
