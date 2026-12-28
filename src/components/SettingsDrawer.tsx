import { useEffect, useState } from "react";
import { RotateCcw, Upload, Volume2, X } from "lucide-react";
import {
  DEFAULT_SKY_SETTINGS,
  FONT_OPTIONS,
  type CalendarSystem,
  type PlanetShaderMode,
  type PlanetTextureMode,
  type SkySettings,
  type StarShaderMode,
} from "../types";
import { isTtsSupported, listTtsVoices, speakAlert } from "../lib/tts";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: SkySettings;
  onUpdate: (patch: Partial<SkySettings>) => void;
  onReset: () => void;
  onSpeakBrief: () => void;
}

type SettingsTab = "objects" | "hdri" | "fonts" | "tts";

export function SettingsDrawer({
  open,
  onClose,
  settings,
  onUpdate,
  onReset,
  onSpeakBrief,
}: SettingsDrawerProps) {
  const [tab, setTab] = useState<SettingsTab>("objects");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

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

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: "objects", label: "Objects" },
    { id: "hdri", label: "HDRI & Calendar" },
    { id: "fonts", label: "Fonts" },
    { id: "tts", label: "TTS Alerts" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Sky Map Settings"
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-[#372f27] bg-[#16120e] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#372f27] px-5 py-4">
          <h2 className="text-lg font-semibold text-white">Settings</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-lg border border-[#372f27] px-2.5 py-1.5 text-xs text-slate-300 transition hover:bg-[#2c251e]"
              title="Reset all settings to defaults"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-[#2c251e] hover:text-white"
              aria-label="Close settings"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex gap-1 border-b border-[#372f27] px-4 py-2.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                tab === t.id
                  ? "bg-amber-500 text-[#120f0c]"
                  : "text-slate-400 hover:bg-[#211b16] hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 text-sm">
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
                      className="rounded-md border border-[#43392f] bg-slate-800/80 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
                    >
                      Center 0°
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdate({ hdriOffsetDeg: 180 })}
                      className="rounded-md border border-[#43392f] bg-slate-800/80 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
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
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700">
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
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700">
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
                    speakAlert("Sky Map voice alerts ready.", {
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
        className="w-full accent-sky-500"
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
      <span className="text-xs font-medium text-slate-200">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition ${
          checked ? "bg-amber-500" : "bg-slate-700"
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
