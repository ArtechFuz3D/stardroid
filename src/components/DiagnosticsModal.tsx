import { useEffect, useState } from "react";
import { Check, Compass, Copy, MapPin, X } from "lucide-react";
import type { ObserverLocation, SkySettings } from "../types";
import { meanSiderealTime } from "../lib/astronomy";
import { estimateMagneticDeclinationDeg, formatCoordDeg } from "../lib/events";

interface DiagnosticsModalProps {
  open: boolean;
  onClose: () => void;
  location: ObserverLocation;
  time: Date;
  telemetry: { alt: number; az: number; fov: number };
  settings: SkySettings;
  counts: { stars: number; constellations: number; dsos: number; catalog: number };
  onOpenLocationSettings: () => void;
}

export function DiagnosticsModal({
  open,
  onClose,
  location,
  time,
  telemetry,
  settings,
  counts,
  onOpenLocationSettings,
}: DiagnosticsModalProps) {
  const [sensorReading, setSensorReading] = useState<{
    alpha: number | null;
    beta: number | null;
    gamma: number | null;
  }>({ alpha: null, beta: null, gamma: null });
  const [copied, setCopied] = useState(false);

  const hasOrientationApi =
    typeof window !== "undefined" && "DeviceOrientationEvent" in window;
  const hasGeolocationApi =
    typeof navigator !== "undefined" && "geolocation" in navigator;

  useEffect(() => {
    if (!open || !hasOrientationApi) return;
    const onOrient = (e: DeviceOrientationEvent) => {
      setSensorReading({ alpha: e.alpha, beta: e.beta, gamma: e.gamma });
    };
    window.addEventListener("deviceorientation", onOrient);
    return () => window.removeEventListener("deviceorientation", onOrient);
  }, [open, hasOrientationApi]);

  if (!open) return null;

  const lstDeg = meanSiderealTime(time, location.lon);
  const lstHours = lstDeg / 15;
  const lh = Math.floor(lstHours);
  const lm = Math.floor((lstHours - lh) * 60);
  const magDec = estimateMagneticDeclinationDeg(location.lat, location.lon);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  const copyReport = async () => {
    const lines = [
      "Meridian Atlas Diagnostics Report",
      `Location: ${location.name} (${location.lat.toFixed(4)}, ${location.lon.toFixed(4)})`,
      `Magnetic Declination (est.): ${magDec >= 0 ? "+" : ""}${magDec.toFixed(1)}°`,
      `Local Time: ${time.toLocaleString()} (${timezone})`,
      `UTC Time: ${time.toISOString()}`,
      `Sidereal Time (LST): ${String(lh).padStart(2, "0")}h ${String(lm).padStart(2, "0")}m (${lstDeg.toFixed(1)}°)`,
      `View: Az ${telemetry.az.toFixed(1)}° · Alt ${telemetry.alt.toFixed(1)}° · FOV ${telemetry.fov.toFixed(1)}°`,
      `Mode: ${settings.trackingMode} · Direction: ${settings.viewingDirection}`,
      `Catalog: ${counts.stars} stars · ${counts.constellations} constellations · ${counts.dsos} DSOs · ${counts.catalog} info cards`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted frames.
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Meridian Atlas Diagnostics"
    >
      <div
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#3d342b] bg-[#16120e] text-[#f6f1e9] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#2e2720] px-5 py-4">
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#faf7f2]">
              Diagnostics
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copyReport()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3d342b] bg-[#211b16] px-2.5 py-1.5 text-xs font-medium text-[#e6dfd3] hover:bg-[#2c251e]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy Report"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#b8ac9b] hover:bg-[#2c251e] hover:text-white"
              aria-label="Close diagnostics"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4 text-xs">
          <section className="rounded-xl border border-[#2e2720] bg-[#1f1a15] p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-semibold text-amber-300">Observer Location</h3>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLocationSettings();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 hover:underline"
              >
                <MapPin className="h-3 w-3" />
                Change Location
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 tabular-nums text-[#d5cab9]">
              <dt className="text-[#9e9181]">Place</dt>
              <dd className="text-right font-medium text-[#faf7f2]">{location.name}</dd>
              <dt className="text-[#9e9181]">Latitude</dt>
              <dd className="text-right">{formatCoordDeg(location.lat, "N", "S")}</dd>
              <dt className="text-[#9e9181]">Longitude</dt>
              <dd className="text-right">{formatCoordDeg(location.lon, "E", "W")}</dd>
              <dt className="text-[#9e9181]">Magnetic Declination</dt>
              <dd className="text-right">
                {magDec >= 0 ? "+" : ""}
                {magDec.toFixed(1)}° ({settings.useMagneticCorrection ? "Applied" : "Off"})
              </dd>
              <dt className="text-[#9e9181]">Compass Offset</dt>
              <dd className="text-right">
                {settings.manualCompassAdjustmentDeg >= 0 ? "+" : ""}
                {settings.manualCompassAdjustmentDeg.toFixed(1)}°
              </dd>
            </dl>
          </section>

          <section className="rounded-xl border border-[#2e2720] bg-[#1f1a15] p-3.5">
            <h3 className="mb-2 font-semibold text-amber-300">Time &amp; Sidereal Reference</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 tabular-nums text-[#d5cab9]">
              <dt className="text-[#9e9181]">Local Time</dt>
              <dd className="text-right">{time.toLocaleString()}</dd>
              <dt className="text-[#9e9181]">Time Zone</dt>
              <dd className="text-right">{timezone}</dd>
              <dt className="text-[#9e9181]">UTC Time</dt>
              <dd className="text-right">{time.toISOString().replace("T", " ").slice(0, 19)}Z</dd>
              <dt className="text-[#9e9181]">Local Sidereal Time</dt>
              <dd className="text-right font-medium text-[#faf7f2]">
                {String(lh).padStart(2, "0")}h {String(lm).padStart(2, "0")}m ({lstDeg.toFixed(1)}°)
              </dd>
            </dl>
          </section>

          <section className="rounded-xl border border-[#2e2720] bg-[#1f1a15] p-3.5">
            <h3 className="mb-2 font-semibold text-amber-300">View &amp; Device Sensors</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 tabular-nums text-[#d5cab9]">
              <dt className="text-[#9e9181]">Viewing Direction</dt>
              <dd className="text-right">
                Az {telemetry.az.toFixed(1)}° · Alt {telemetry.alt.toFixed(1)}° · FOV {telemetry.fov.toFixed(0)}°
              </dd>
              <dt className="text-[#9e9181]">Navigation Mode</dt>
              <dd className="text-right capitalize">
                {settings.trackingMode} ({settings.viewingDirection})
              </dd>
              <dt className="text-[#9e9181]">Geolocation API</dt>
              <dd className="text-right">{hasGeolocationApi ? "Available" : "Unavailable"}</dd>
              <dt className="text-[#9e9181]">Orientation Sensor</dt>
              <dd className="text-right">
                {sensorReading.alpha !== null
                  ? `α ${sensorReading.alpha.toFixed(0)}° · β ${sensorReading.beta?.toFixed(0) ?? "--"}° · γ ${sensorReading.gamma?.toFixed(0) ?? "--"}°`
                  : hasOrientationApi
                    ? "No live events (desktop / permission needed)"
                    : "Not supported"}
              </dd>
              <dt className="text-[#9e9181]">Sensor Damping / Speed</dt>
              <dd className="text-right capitalize">
                {settings.sensorDamping.replace("_", " ")} · {settings.sensorSpeed}
              </dd>
            </dl>
          </section>

          <section className="rounded-xl border border-[#2e2720] bg-[#1f1a15] p-3.5">
            <h3 className="mb-2 font-semibold text-amber-300">Loaded Sky Catalogs</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 tabular-nums text-[#d5cab9]">
              <dt className="text-[#9e9181]">Stars</dt>
              <dd className="text-right">{counts.stars.toLocaleString()}</dd>
              <dt className="text-[#9e9181]">Constellations</dt>
              <dd className="text-right">{counts.constellations.toLocaleString()}</dd>
              <dt className="text-[#9e9181]">Deep-Sky Objects</dt>
              <dd className="text-right">{counts.dsos.toLocaleString()}</dd>
              <dt className="text-[#9e9181]">Info Cards</dt>
              <dd className="text-right">{counts.catalog.toLocaleString()}</dd>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
