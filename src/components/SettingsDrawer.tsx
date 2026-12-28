import { useEffect, useState } from "react";
import {
  Activity,
  Compass,
  Crosshair,
  Loader2,
  MapPin,
  RotateCcw,
  Search,
  Smartphone,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import {
  DEFAULT_SKY_SETTINGS,
  FONT_OPTIONS,
  PRESET_LOCATIONS,
  type CalendarSystem,
  type ObserverLocation,
  type PlanetShaderMode,
  type PlanetTextureMode,
  type ScreenDimnessMode,
  type SensorDampingMode,
  type SensorSpeedMode,
  type SkySettings,
  type StarShaderMode,
} from "../types";
import { isTtsSupported, listTtsVoices, speakAlert } from "../lib/tts";
import { estimateMagneticDeclinationDeg, formatCoordDeg } from "../lib/events";

export type SettingsTab = "location" | "controls" | "objects" | "hdri" | "fonts" | "tts";

interface SettingsDrawerProps {
  open: boolean;
  initialTab?: SettingsTab;
  onClose: () => void;
  location: ObserverLocation;
  onChangeLocation: (loc: ObserverLocation) => void;
  settings: SkySettings;
  onUpdate: (patch: Partial<SkySettings>) => void;
  onReset: () => void;
  onSpeakBrief: () => void;
  onOpenDiagnostics: () => void;
}

interface GeoResult {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export function SettingsDrawer({
  open,
  initialTab = "objects",
  onClose,
  location,
  onChangeLocation,
  settings,
  onUpdate,
  onReset,
  onSpeakBrief,
  onOpenDiagnostics,
}: SettingsDrawerProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [placeQuery, setPlaceQuery] = useState("");
  const [placeResults, setPlaceResults] = useState<GeoResult[]>([]);
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [locStatus, setLocStatus] = useState<{ kind: "idle" | "error" | "ok"; message: string }>({
    kind: "idle",
    message: "",
  });
  const [gpsLoading, setGpsLoading] = useState(false);
  const [manualName, setManualName] = useState(location.name);
  const [manualLat, setManualLat] = useState(location.lat.toFixed(4));
  const [manualLon, setManualLon] = useState(location.lon.toFixed(4));
  const [sensorStatus, setSensorStatus] = useState<string>("");

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    setManualName(location.name);
    setManualLat(location.lat.toFixed(4));
    setManualLon(location.lon.toFixed(4));
  }, [location.name, location.lat, location.lon]);

  useEffect(() => {
    if (!open || !isTtsSupported()) return;
    const refresh = () => setVoices(listTtsVoices());
    refresh();
    window.speechSynthesis.addEventListener("voiceschanged", refresh);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", refresh);
  }, [open]);

  if (!open) return null;

  const handleHdriUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const isHdr = /\.hdr$/i.test(file.name);
    onUpdate({
      hdriEnabled: true,
      customHdriUrl: url,
      customHdriName: file.name,
      customHdriIsHdr: isHdr,
    });
  };

  const applyPreset = (preset: "default" | "observatory" | "minimal") => {
    if (preset === "default") {
      onUpdate({
        starSize: 1.0,
        planetScale: 1.0,
        dsoSize: 1.0,
        starShader: "optical",
        planetShader: "pbr",
        planetTexture: "procedural",
        constellationArtOpacity: 0.38,
        hdriExposure: 1.15,
      });
    } else if (preset === "observatory") {
      onUpdate({
        starSize: 1.25,
        planetScale: 1.35,
        dsoSize: 1.3,
        starShader: "diffraction",
        planetShader: "pbr",
        planetTexture: "nasa",
        constellationArtOpacity: 0.5,
        hdriExposure: 1.4,
      });
    } else {
      onUpdate({
        starSize: 0.85,
        planetScale: 0.9,
        dsoSize: 0.85,
        starShader: "bokeh",
        planetShader: "brass",
        planetTexture: "solid",
        constellationArtOpacity: 0.25,
        hdriExposure: 0.75,
      });
    }
  };

  const magDeclination = estimateMagneticDeclinationDeg(location.lat, location.lon);

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLocStatus({ kind: "error", message: "Geolocation is not supported in this browser." });
      return;
    }
    setGpsLoading(true);
    setLocStatus({ kind: "idle", message: "" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));
        onChangeLocation({ name: "GPS Location", lat, lon });
        setLocStatus({
          kind: "ok",
          message: `Updated to GPS (${formatCoordDeg(lat, "N", "S")}, ${formatCoordDeg(lon, "E", "W")}).`,
        });
        setGpsLoading(false);
      },
      (err) => {
        setLocStatus({
          kind: "error",
          message: err.message || "Unable to retrieve device location.",
        });
        setGpsLoading(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  };

  const handleSearchPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = placeQuery.trim();
    if (q.length < 2) return;
    setSearchingPlace(true);
    setLocStatus({ kind: "idle", message: "" });
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&format=json`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Location search failed.");
      const data = (await res.json()) as { results?: GeoResult[] };
      const results = data.results ?? [];
      setPlaceResults(results);
      if (results.length === 0) {
        setLocStatus({ kind: "error", message: `No places found matching "${q}".` });
      }
    } catch (err) {
      setLocStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "Could not reach place search.",
      });
    } finally {
      setSearchingPlace(false);
    }
  };

  const handleApplyManualCoords = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(manualLat);
    const lon = Number(manualLon);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setLocStatus({ kind: "error", message: "Latitude must be between -90° and +90°." });
      return;
    }
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
      setLocStatus({ kind: "error", message: "Longitude must be between -180° and +180°." });
      return;
    }
    const cleanName = manualName.trim() || `Custom (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`;
    onChangeLocation({ name: cleanName, lat, lon });
    setLocStatus({ kind: "ok", message: `Observer set to ${cleanName}.` });
  };

  const handleSelectTrackingMode = async (mode: "manual" | "auto") => {
    if (mode === "manual") {
      onUpdate({ trackingMode: "manual" });
      setSensorStatus("Manual touch / drag mode active.");
      return;
    }
    const hasApi = typeof window !== "undefined" && "DeviceOrientationEvent" in window;
    if (!hasApi) {
      onUpdate({ trackingMode: "auto" });
      setSensorStatus("Device orientation API unavailable on this browser; drag still works.");
      return;
    }
    const maybeIos = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<"granted" | "denied">;
    };
    if (typeof maybeIos.requestPermission === "function") {
      try {
        const perm = await maybeIos.requestPermission();
        if (perm === "granted") {
          onUpdate({ trackingMode: "auto" });
          setSensorStatus("Motion sensors enabled — point your device at the sky.");
        } else {
          setSensorStatus("Motion sensor permission was denied. Staying in Manual mode.");
        }
      } catch {
        setSensorStatus("Could not request motion sensor permission.");
      }
    } else {
      onUpdate({ trackingMode: "auto" });
      setSensorStatus("Auto sensor mode enabled (active on devices with compass/gyroscope).");
    }
  };

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: "location", label: "Location" },
    { id: "controls", label: "Controls" },
    { id: "objects", label: "Objects" },
    { id: "hdri", label: "HDRI" },
    { id: "fonts", label: "Fonts" },
    { id: "tts", label: "Alerts" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Meridian Atlas Settings"
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-[#372f27] bg-[#16120e] text-[#f6f1e9] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#372f27] px-5 py-4">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[#faf7f2]">
            Settings
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-lg border border-[#372f27] px-2.5 py-1.5 text-xs text-[#d5cab9] transition hover:bg-[#2c251e]"
              title="Reset all settings to defaults"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#b8ac9b] transition hover:bg-[#2c251e] hover:text-white"
              aria-label="Close settings"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex gap-1 overflow-x-auto border-b border-[#372f27] px-4 py-2.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                tab === t.id
                  ? "bg-amber-500 text-[#120f0c]"
                  : "text-[#b8ac9b] hover:bg-[#211b16] hover:text-[#faf7f2]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 text-sm">
          {tab === "location" && (
            <>
              <div className="rounded-xl border border-[#372f27] bg-[#1f1a15] p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-medium text-[#9e9181]">Active Observatory</p>
                    <p className="mt-0.5 text-sm font-semibold text-[#faf7f2]">{location.name}</p>
                    <p className="tabular-nums mt-0.5 text-xs text-[#cfc4b4]">
                      {formatCoordDeg(location.lat, "N", "S")} ·{" "}
                      {formatCoordDeg(location.lon, "E", "W")}
                    </p>
                  </div>
                  <MapPin className="h-4 w-4 shrink-0 text-amber-400" />
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-[#2e2720] pt-2.5 text-[11px] text-[#b8ac9b]">
                  <span>Estimated Magnetic Declination</span>
                  <span className="tabular-nums font-medium text-amber-300">
                    {magDeclination >= 0 ? "+" : ""}
                    {magDeclination.toFixed(1)}°
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleUseGps}
                disabled={gpsLoading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-[#120f0c] transition hover:bg-amber-400 disabled:opacity-60"
              >
                {gpsLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Crosshair className="h-4 w-4" />
                )}
                {gpsLoading ? "Getting GPS coordinates..." : "Use My Current GPS Location"}
              </button>

              {locStatus.message && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    locStatus.kind === "error"
                      ? "border-rose-500/40 bg-rose-500/10 text-rose-200"
                      : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                  }`}
                >
                  {locStatus.message}
                </div>
              )}

              <form onSubmit={(e) => void handleSearchPlace(e)} className="space-y-2">
                <label className="block text-xs font-medium text-[#b8ac9b]">
                  Search City or Place Name
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9e9181]" />
                    <input
                      type="text"
                      value={placeQuery}
                      onChange={(e) => setPlaceQuery(e.target.value)}
                      placeholder="e.g. Flagstaff, Reykjavik, Kyoto..."
                      className="w-full rounded-lg border border-[#3d342b] bg-[#211b16] py-2 pl-8 pr-3 text-xs text-[#faf7f2] placeholder-[#7f7466] focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={searchingPlace}
                    className="shrink-0 rounded-lg border border-[#3d342b] bg-[#26201a] px-3 py-2 text-xs font-medium text-[#f6f1e9] transition hover:bg-[#332a22] disabled:opacity-60"
                  >
                    {searchingPlace ? "Searching..." : "Search"}
                  </button>
                </div>
                {placeResults.length > 0 && (
                  <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-[#372f27] bg-[#1a1511] p-1.5">
                    {placeResults.map((r) => {
                      const label = [r.name, r.admin1, r.country].filter(Boolean).join(", ");
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            const lat = Number(r.latitude.toFixed(4));
                            const lon = Number(r.longitude.toFixed(4));
                            const shortName = r.country ? `${r.name}, ${r.country}` : r.name;
                            onChangeLocation({ name: shortName, lat, lon });
                            setPlaceResults([]);
                            setPlaceQuery("");
                            setLocStatus({ kind: "ok", message: `Set location to ${label}.` });
                          }}
                          className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs text-[#e6dfd3] transition hover:bg-amber-500/20 hover:text-white"
                        >
                          <span className="truncate pr-2 font-medium">{label}</span>
                          <span className="tabular-nums shrink-0 text-[10px] text-[#9e9181]">
                            {r.latitude.toFixed(2)}°, {r.longitude.toFixed(2)}°
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </form>

              <form
                onSubmit={handleApplyManualCoords}
                className="space-y-3 rounded-xl border border-[#372f27] bg-[#1f1a15]/70 p-3.5"
              >
                <div className="text-xs font-medium text-[#e6dfd3]">Manual Latitude &amp; Longitude</div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#9e9181]">Location Label</label>
                  <input
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    className="w-full rounded-lg border border-[#3d342b] bg-[#16120e] px-2.5 py-1.5 text-xs text-[#faf7f2] focus:border-amber-500 focus:outline-none"
                    placeholder="My Backyard"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] text-[#9e9181]">
                      Latitude (-90 to 90)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min={-90}
                      max={90}
                      value={manualLat}
                      onChange={(e) => setManualLat(e.target.value)}
                      className="tabular-nums w-full rounded-lg border border-[#3d342b] bg-[#16120e] px-2.5 py-1.5 text-xs text-[#faf7f2] focus:border-amber-500 focus:outline-none"
                      aria-label="Manual latitude"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#9e9181]">
                      Longitude (-180 to 180)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min={-180}
                      max={180}
                      value={manualLon}
                      onChange={(e) => setManualLon(e.target.value)}
                      className="tabular-nums w-full rounded-lg border border-[#3d342b] bg-[#16120e] px-2.5 py-1.5 text-xs text-[#faf7f2] focus:border-amber-500 focus:outline-none"
                      aria-label="Manual longitude"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg border border-amber-500/50 bg-amber-500/15 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
                >
                  Apply Coordinates
                </button>
              </form>

              <div>
                <label className="mb-2 block text-xs font-medium text-[#9e9181]">
                  Dark-Sky Observatory Presets
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {PRESET_LOCATIONS.map((preset) => {
                    const active =
                      Math.abs(preset.lat - location.lat) < 0.01 &&
                      Math.abs(preset.lon - location.lon) < 0.01;
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          onChangeLocation(preset);
                          setLocStatus({ kind: "ok", message: `Moved observatory to ${preset.name}.` });
                        }}
                        className={`rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                          active
                            ? "border-amber-500 bg-amber-500/20 text-amber-200"
                            : "border-[#372f27] bg-[#211b16] text-[#d5cab9] hover:bg-[#2c251e]"
                        }`}
                      >
                        <div className="truncate font-medium">{preset.name}</div>
                        <div className="tabular-nums text-[10px] text-[#9e9181]">
                          {preset.lat.toFixed(1)}°, {preset.lon.toFixed(1)}°
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 border-t border-[#372f27] pt-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <Compass className="h-3.5 w-3.5" />
                  Compass &amp; Magnetic Calibration
                </div>
                <ToggleField
                  label="Use Magnetic Declination (True North)"
                  checked={settings.useMagneticCorrection}
                  onChange={(v) => onUpdate({ useMagneticCorrection: v })}
                />
                <SliderField
                  label="Manual Compass Adjustment"
                  value={settings.manualCompassAdjustmentDeg}
                  min={-45}
                  max={45}
                  step={0.5}
                  format={(v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}°`}
                  onChange={(v) => onUpdate({ manualCompassAdjustmentDeg: v })}
                />
              </div>
            </>
          )}

          {tab === "controls" && (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <Smartphone className="h-3.5 w-3.5" />
                  Navigation Mode
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSelectTrackingMode("manual")}
                    className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition ${
                      settings.trackingMode === "manual"
                        ? "border-amber-500 bg-amber-500/20 text-amber-200"
                        : "border-[#372f27] bg-[#211b16] text-[#d5cab9] hover:bg-[#2c251e]"
                    }`}
                  >
                    Manual Drag
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSelectTrackingMode("auto")}
                    className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition ${
                      settings.trackingMode === "auto"
                        ? "border-amber-500 bg-amber-500/20 text-amber-200"
                        : "border-[#372f27] bg-[#211b16] text-[#d5cab9] hover:bg-[#2c251e]"
                    }`}
                  >
                    Auto (Compass / Gyro)
                  </button>
                </div>
                {sensorStatus && <p className="text-[11px] text-[#b8ac9b]">{sensorStatus}</p>}
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#b8ac9b]">Viewing Direction</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdate({ viewingDirection: "standard" })}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      settings.viewingDirection === "standard"
                        ? "border-amber-500 bg-amber-500/20 text-amber-200"
                        : "border-[#372f27] bg-[#211b16] text-[#d5cab9] hover:bg-[#2c251e]"
                    }`}
                  >
                    Standard (Back Camera)
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdate({ viewingDirection: "pointer" })}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      settings.viewingDirection === "pointer"
                        ? "border-amber-500 bg-amber-500/20 text-amber-200"
                        : "border-[#372f27] bg-[#211b16] text-[#d5cab9] hover:bg-[#2c251e]"
                    }`}
                  >
                    Pointer (Top Edge)
                  </button>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-[#372f27] bg-[#1f1a15]/70 p-3.5">
                <div className="text-xs font-medium text-[#faf7f2]">Sensor Tuning</div>
                <div>
                  <label className="mb-1.5 block text-[11px] text-[#9e9181]">Sensor Speed</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ["slow", "Slow"],
                        ["standard", "Standard"],
                        ["fast", "Fast"],
                      ] as [SensorSpeedMode, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onUpdate({ sensorSpeed: id })}
                        className={`rounded-lg border py-1.5 text-xs font-medium transition ${
                          settings.sensorSpeed === id
                            ? "border-amber-500 bg-amber-500/20 text-amber-200"
                            : "border-[#372f27] bg-[#16120e] text-[#cfc4b4] hover:bg-[#26201a]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] text-[#9e9181]">Sensor Damping</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        ["low", "Low"],
                        ["medium", "Medium"],
                        ["high", "High"],
                        ["extra_high", "Extra"],
                      ] as [SensorDampingMode, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onUpdate({ sensorDamping: id })}
                        className={`rounded-lg border py-1.5 text-xs font-medium transition ${
                          settings.sensorDamping === id
                            ? "border-amber-500 bg-amber-500/20 text-amber-200"
                            : "border-[#372f27] bg-[#16120e] text-[#cfc4b4] hover:bg-[#26201a]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <ToggleField
                  label="Disable Gyroscope (Compass Only)"
                  checked={settings.disableGyro}
                  onChange={(v) => onUpdate({ disableGyro: v })}
                />
                <ToggleField
                  label="Reverse Magnetic Z-Axis"
                  checked={settings.reverseMagneticZ}
                  onChange={(v) => onUpdate({ reverseMagneticZ: v })}
                />
                <ToggleField
                  label="Auto-Level Horizon"
                  checked={settings.autoLevelHorizon}
                  onChange={(v) => onUpdate({ autoLevelHorizon: v })}
                />
              </div>

              <div className="space-y-3 border-t border-[#372f27] pt-4">
                <div className="text-xs font-semibold text-amber-300">
                  Interaction &amp; Appearance
                </div>
                <ToggleField
                  label="Show Object Info Cards on Tap"
                  checked={settings.showObjectInfoOnTap}
                  onChange={(v) => onUpdate({ showObjectInfoOnTap: v })}
                />
                <ToggleField
                  label="Allow Info Card Taps in Auto Mode"
                  checked={settings.showObjectInfoAutoMode}
                  onChange={(v) => onUpdate({ showObjectInfoAutoMode: v })}
                />
                <ToggleField
                  label="Show Sky Horizon Gradient"
                  checked={settings.showSkyGradient}
                  onChange={(v) => onUpdate({ showSkyGradient: v })}
                />
                <ToggleField
                  label="Sound Effects"
                  checked={settings.soundEffects}
                  onChange={(v) => onUpdate({ soundEffects: v })}
                />

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#b8ac9b]">
                    Night Vision Screen Dimness
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        ["system", "System"],
                        ["low", "Low"],
                        ["medium", "Medium"],
                        ["high", "High"],
                      ] as [ScreenDimnessMode, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onUpdate({ screenDimness: id })}
                        className={`rounded-lg border py-1.5 text-xs font-medium transition ${
                          settings.screenDimness === id
                            ? "border-amber-500 bg-amber-500/20 text-amber-200"
                            : "border-[#372f27] bg-[#211b16] text-[#cfc4b4] hover:bg-[#2c251e]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenDiagnostics}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#3d342b] bg-[#211b16] px-4 py-2.5 text-xs font-semibold text-[#f6f1e9] transition hover:border-amber-500/50 hover:bg-[#2c251e]"
              >
                <Activity className="h-4 w-4 text-amber-400" />
                Open Live Diagnostics
              </button>
            </>
          )}

          {tab === "objects" && (
            <>
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-400">Presets</label>
                <div className="grid grid-cols-3 gap-2">
                  {(["default", "observatory", "minimal"] as const).map((p) => (
                    <button
                      key={p}
                      onClick={() => applyPreset(p)}
                      className="rounded-lg border border-[#372f27] bg-[#211b16] py-2 text-xs font-medium capitalize text-slate-200 transition hover:border-amber-500/60"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <SliderField
                label="Star Size"
                value={settings.starSize}
                min={0.5}
                max={2.2}
                step={0.05}
                format={(v) => `${v.toFixed(2)}×`}
                onChange={(v) => onUpdate({ starSize: v })}
              />
              <SliderField
                label="Planet Scale"
                value={settings.planetScale}
                min={0.5}
                max={2.5}
                step={0.05}
                format={(v) => `${v.toFixed(2)}×`}
                onChange={(v) => onUpdate({ planetScale: v })}
              />
              <SliderField
                label="Deep Sky Size"
                value={settings.dsoSize}
                min={0.5}
                max={2.2}
                step={0.05}
                format={(v) => `${v.toFixed(2)}×`}
                onChange={(v) => onUpdate({ dsoSize: v })}
              />
              <SliderField
                label="Constellation Art Opacity"
                value={settings.constellationArtOpacity}
                min={0.1}
                max={0.9}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onUpdate({ constellationArtOpacity: v })}
              />
              <SliderField
                label="Retrograde Loop Window"
                value={settings.retrogradeDays}
                min={40}
                max={240}
                step={10}
                format={(v) => `${Math.round(v)} days`}
                onChange={(v) => onUpdate({ retrogradeDays: v })}
              />

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-400">Star Shader</label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ["optical", "Optical Point"],
                      ["diffraction", "Diffraction Spikes"],
                      ["bokeh", "Soft Bokeh"],
                      ["corona", "Glow Corona"],
                    ] as [StarShaderMode, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => onUpdate({ starShader: id })}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                        settings.starShader === id
                          ? "border-amber-500 bg-amber-500/20 text-amber-200"
                          : "border-[#372f27] bg-[#211b16] text-slate-300 hover:bg-[#2c251e]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-400">
                  Planet Shader / Material
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ["pbr", "Realistic PBR"],
                      ["emissive", "Self-Lit Glow"],
                      ["brass", "Celestial Brass"],
                      ["wireframe", "Wireframe Orb"],
                    ] as [PlanetShaderMode, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => onUpdate({ planetShader: id })}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                        settings.planetShader === id
                          ? "border-amber-500 bg-amber-500/20 text-amber-200"
                          : "border-[#372f27] bg-[#211b16] text-slate-300 hover:bg-[#2c251e]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-400">
                  Planet Texture Set
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["procedural", "Procedural"],
                      ["nasa", "NASA Photos"],
                      ["solid", "Minimal"],
                    ] as [PlanetTextureMode, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => onUpdate({ planetTexture: id })}
                      className={`rounded-lg border px-2 py-2 text-xs font-medium transition ${
                        settings.planetTexture === id
                          ? "border-amber-500 bg-amber-500/20 text-amber-200"
                          : "border-[#372f27] bg-[#211b16] text-slate-300 hover:bg-[#2c251e]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === "hdri" && (
            <>
              <ToggleField
                label="HDRI Sky Mode (Gaia EDR3 Flux 2k)"
                checked={settings.hdriEnabled}
                onChange={(v) => onUpdate({ hdriEnabled: v })}
              />
              <SliderField
                label="HDRI Exposure"
                value={settings.hdriExposure}
                min={0.3}
                max={2.4}
                step={0.05}
                format={(v) => `${v.toFixed(2)} EV`}
                onChange={(v) => onUpdate({ hdriExposure: v })}
              />

              <div className="space-y-3 rounded-xl border border-[#372f27] bg-[#1f1a15]/70 p-3.5">
                <div className="text-xs font-medium text-slate-200">HDRI Projection Alignment</div>
                <div>
                  <div className="mb-1.5 text-[11px] text-slate-400">Coordinate Frame</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdate({ hdriFrame: "galactic" })}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        settings.hdriFrame === "galactic"
                          ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                          : "border-[#43392f] bg-[#211b16] text-slate-300 hover:bg-[#2c251e]"
                      }`}
                    >
                      Galactic (l, b)
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdate({ hdriFrame: "equatorial" })}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        settings.hdriFrame === "equatorial"
                          ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                          : "border-[#43392f] bg-[#211b16] text-slate-300 hover:bg-[#2c251e]"
                      }`}
                    >
                      Equatorial (RA/Dec)
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <SliderField
                    label="Longitude Offset"
                    value={settings.hdriOffsetDeg}
                    min={-180}
                    max={180}
                    step={5}
                    format={(v) => `${v > 0 ? "+" : ""}${v}°`}
                    onChange={(v) => onUpdate({ hdriOffsetDeg: v })}
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdate({ hdriOffsetDeg: 0 })}
                      className="rounded-md border border-[#43392f] bg-[#2a231c] px-2 py-1 text-[11px] text-[#e6dfd3] hover:bg-[#372e25]"
                    >
                      Center 0°
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdate({ hdriOffsetDeg: 180 })}
                      className="rounded-md border border-[#43392f] bg-[#2a231c] px-2 py-1 text-[11px] text-[#e6dfd3] hover:bg-[#372e25]"
                    >
                      Shift 180°
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <ToggleField
                    label="Mirror E / W"
                    checked={settings.hdriFlipX}
                    onChange={(v) => onUpdate({ hdriFlipX: v })}
                  />
                  <ToggleField
                    label="Flip N / S"
                    checked={settings.hdriFlipY}
                    onChange={(v) => onUpdate({ hdriFlipY: v })}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#372f27] bg-[#1f1a15]/70 p-3.5 space-y-2.5">
                <div className="text-xs font-medium text-slate-200">
                  Custom Gaia_EDR3_flux_cartesian_2k File
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Built-in Gaia EDR3 style equirectangular sky map is active by default. You can
                  also load a local <code className="text-amber-300">.hdr</code>,{" "}
                  <code className="text-amber-300">.png</code>, or{" "}
                  <code className="text-amber-300">.jpg</code> file directly in your browser.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2a231c] px-3 py-1.5 text-xs font-medium text-[#f6f1e9] transition hover:bg-[#372e25]">
                    <Upload className="h-3.5 w-3.5" />
                    Load Local HDR/Image
                    <input
                      type="file"
                      accept=".hdr,.png,.jpg,.jpeg,.webp"
                      onChange={handleHdriUpload}
                      className="hidden"
                    />
                  </label>
                  {settings.customHdriUrl && (
                    <button
                      onClick={() =>
                        onUpdate({
                          customHdriUrl: null,
                          customHdriName: null,
                          customHdriIsHdr: false,
                        })
                      }
                      className="text-xs text-rose-300 hover:underline"
                    >
                      Use built-in
                    </button>
                  )}
                </div>
                {settings.customHdriName && (
                  <p className="text-[11px] text-emerald-300">Loaded: {settings.customHdriName}</p>
                )}
              </div>

              <div className="space-y-3 rounded-xl border border-[#372f27] bg-[#1f1a15]/70 p-3.5">
                <ToggleField
                  label="Earth Surface HDR (Ground Layer)"
                  checked={settings.earthGroundEnabled}
                  onChange={(v) => onUpdate({ earthGroundEnabled: v })}
                />
                <SliderField
                  label="Ground Exposure"
                  value={settings.earthGroundExposure}
                  min={0.3}
                  max={2.2}
                  step={0.05}
                  format={(v) => `${v.toFixed(2)} EV`}
                  onChange={(v) => onUpdate({ earthGroundExposure: v })}
                />
                <SliderField
                  label="Horizon Sky Blend"
                  value={settings.earthSkyBlend}
                  min={0.05}
                  max={1.0}
                  step={0.05}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => onUpdate({ earthSkyBlend: v })}
                />
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2a231c] px-3 py-1.5 text-xs font-medium text-[#f6f1e9] transition hover:bg-[#372e25]">
                    <Upload className="h-3.5 w-3.5" />
                    Load Earth HDR/Image
                    <input
                      type="file"
                      accept=".hdr,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        onUpdate({
                          earthGroundEnabled: true,
                          customGroundUrl: URL.createObjectURL(file),
                          customGroundName: file.name,
                          customGroundIsHdr: /\.hdr$/i.test(file.name),
                        });
                      }}
                      className="hidden"
                    />
                  </label>
                  {settings.customGroundUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({
                          customGroundUrl: null,
                          customGroundName: null,
                          customGroundIsHdr: false,
                        })
                      }
                      className="text-xs text-rose-300 hover:underline"
                    >
                      Use built-in
                    </button>
                  )}
                </div>
                {settings.customGroundName && (
                  <p className="text-[11px] text-emerald-300">Loaded: {settings.customGroundName}</p>
                )}
                <ToggleField
                  label="Fly Mode Engine Audio"
                  checked={settings.flightAudioEnabled}
                  onChange={(v) => onUpdate({ flightAudioEnabled: v })}
                />
              </div>

              <div className="border-t border-[#372f27] pt-5 space-y-4">
                <ToggleField
                  label="Sepia Astrological Calendar Overlay"
                  checked={settings.sepiaOverlay}
                  onChange={(v) => onUpdate({ sepiaOverlay: v })}
                />
                <div>
                  <label className="mb-2 block text-xs font-medium text-slate-400">
                    Calendar System
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ["tropical", "Tropical Zodiac"],
                        ["sidereal", "Sidereal (Lahiri)"],
                        ["chinese", "Chinese 28 Xiu"],
                        ["mayan", "Mayan Haab′"],
                      ] as [CalendarSystem, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        onClick={() => onUpdate({ calendarSystem: id, sepiaOverlay: true })}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                          settings.calendarSystem === id
                            ? "border-amber-500/70 bg-amber-500/20 text-amber-200"
                            : "border-[#372f27] bg-[#211b16] text-slate-300 hover:bg-[#2c251e]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <SliderField
                  label="Sepia Overlay Opacity"
                  value={settings.sepiaOpacity}
                  min={0.15}
                  max={0.95}
                  step={0.05}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => onUpdate({ sepiaOpacity: v })}
                />
              </div>
            </>
          )}

          {tab === "fonts" && (
            <>
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-400">
                  Font Family
                </label>
                <div className="space-y-2">
                  {FONT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => onUpdate({ fontFamily: opt.id })}
                      style={{ fontFamily: opt.cssFamily }}
                      className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-sm transition ${
                        settings.fontFamily === opt.id
                          ? "border-amber-500 bg-amber-500/15 text-white"
                          : "border-[#372f27] bg-[#211b16] text-slate-300 hover:bg-[#2c251e]"
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="text-xs text-slate-400">♈ Orion 24.2°</span>
                    </button>
                  ))}
                </div>
              </div>
              <SliderField
                label="Label & UI Size"
                value={settings.fontScale}
                min={0.8}
                max={1.4}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onUpdate({ fontScale: v })}
              />
              <SliderField
                label="Sky Label Opacity"
                value={settings.labelOpacity}
                min={0.35}
                max={1.0}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onUpdate({ labelOpacity: v })}
              />
            </>
          )}

          {tab === "tts" && (
            <>
              {!isTtsSupported() && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                  Your browser does not expose the Web Speech API; on-screen alerts remain active.
                </div>
              )}
              <ToggleField
                label="Enable Free Spoken Alerts (Web Speech API)"
                checked={settings.ttsEnabled}
                onChange={(v) => onUpdate({ ttsEnabled: v })}
              />
              <ToggleField
                label="Retrograde / Direct Station Alerts"
                checked={settings.ttsRetrogradeAlerts}
                onChange={(v) => onUpdate({ ttsRetrogradeAlerts: v })}
              />
              <ToggleField
                label="Tracked Object Rise / Set Alerts"
                checked={settings.ttsHorizonAlerts}
                onChange={(v) => onUpdate({ ttsHorizonAlerts: v })}
              />
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">
                  System Voice
                </label>
                <select
                  value={settings.ttsVoiceURI}
                  onChange={(e) => onUpdate({ ttsVoiceURI: e.target.value })}
                  className="w-full rounded-lg border border-[#43392f] bg-[#211b16] px-3 py-2 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
                >
                  <option value="">Default Browser Voice</option>
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
              <SliderField
                label="Speech Rate"
                value={settings.ttsRate}
                min={0.7}
                max={1.4}
                step={0.05}
                format={(v) => `${v.toFixed(2)}×`}
                onChange={(v) => onUpdate({ ttsRate: v })}
              />
              <SliderField
                label="Speech Pitch"
                value={settings.ttsPitch}
                min={0.7}
                max={1.3}
                step={0.05}
                format={(v) => v.toFixed(2)}
                onChange={(v) => onUpdate({ ttsPitch: v })}
              />
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  onClick={() =>
                    speakAlert("Meridian Atlas voice alerts ready.", {
                      voiceURI: settings.ttsVoiceURI,
                      rate: settings.ttsRate,
                      pitch: settings.ttsPitch,
                      interrupt: true,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#43392f] bg-[#211b16] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-[#2c251e]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Test Voice
                </button>
                <button
                  onClick={onSpeakBrief}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-medium text-[#120f0c] transition hover:bg-amber-400"
                >
                  Speak Sky Brief
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Uses your device&apos;s built-in speech synthesis — zero API keys, zero cost, works
                offline.
              </p>
            </>
          )}
        </div>

        <div className="border-t border-[#372f27] px-5 py-3 text-[11px] text-slate-500">
          Settings are saved locally. Default preset: {DEFAULT_SKY_SETTINGS.starShader} stars ·{" "}
          {DEFAULT_SKY_SETTINGS.planetShader} planets.
        </div>
      </div>
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-300">{label}</span>
        <span className="tabular-nums text-amber-300">{format(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-amber-500"
      />
    </div>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span className="text-xs font-medium text-[#e6dfd3]">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition ${
          checked ? "bg-amber-500" : "bg-[#3d342b]"
        }`}
      >
        <span
          className={`block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
            checked ? "translate-x-[18px]" : "translate-x-[3px]"
          }`}
        />
      </button>
    </label>
  );
}
