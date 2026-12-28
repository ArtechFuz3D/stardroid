import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FloatType } from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { Minus, Plus } from "lucide-react";
import {
  FONT_OPTIONS,
  type AstrologicalAngles,
  type LayerVisibility,
  type ObserverLocation,
  type RetrogradeInfo,
  type SelectedObject,
  type SkyConstellation,
  type SkyDso,
  type SkySettings,
  type SkyStar,
  type SolarSystemPosition,
} from "../types";
import {
  getEclipticPoints,
  getSolarSystemPositions,
  meanSiderealTime,
  raDecToAltAz,
} from "../lib/astronomy";
import { eclipticToRaDec, equatorialToGalacticVec, getCalendarSegments } from "../lib/astrology";
import { EARTH_GROUND_HDRI_URL, GAIA_HDRI_ASSET_URL, getConstellationArtUrl } from "../lib/skyTextures";

interface SkyMapViewProps {
  stars: SkyStar[];
  constellations: SkyConstellation[];
  dsos: SkyDso[];
  solarSystem: SolarSystemPosition[];
  retrogradeMap: Record<string, RetrogradeInfo>;
  angles: AstrologicalAngles;
  location: ObserverLocation;
  time: Date;
  isPlaying: boolean;
  timeSpeed: "10m" | "6h" | "1d";
  layers: LayerVisibility;
  settings: SkySettings;
  trackedObject: SelectedObject | null;
  focusTarget: { ra: number; dec: number; key: number } | null;
  onSelectObject: (obj: SelectedObject) => void;
  onStopTracking: () => void;
  onViewTelemetry?: (alt: number, az: number, fov: number) => void;
}

interface ProjectedPoint {
  x: number;
  y: number;
  alt: number;
  az: number;
  visible: boolean;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const DSO_COLORS: Record<string, string> = {
  galaxy: "#f9a8d4",
  open_cluster: "#fde68a",
  globular_cluster: "#fcd34d",
  diffuse_nebula: "#67e8f9",
  planetary_nebula: "#5eead4",
  supernova_remnant: "#fb923c",
  other: "#c4b5fd",
};

function makeProjector(
  centerAltDeg: number,
  centerAzDeg: number,
  fovDeg: number,
  width: number,
  height: number,
) {
  const alt0 = centerAltDeg * DEG_TO_RAD;
  const az0 = centerAzDeg * DEG_TO_RAD;
  const sinAlt0 = Math.sin(alt0);
  const cosAlt0 = Math.cos(alt0);
  const scale = (Math.min(width, height) * 0.5) / Math.tan((fovDeg * DEG_TO_RAD) / 4);
  const cx = width / 2;
  const cy = height / 2;

  return (altDeg: number, azDeg: number): ProjectedPoint => {
    const alt = altDeg * DEG_TO_RAD;
    const az = azDeg * DEG_TO_RAD;
    const dAz = az - az0;
    const sinAlt = Math.sin(alt);
    const cosAlt = Math.cos(alt);
    const cosC = sinAlt0 * sinAlt + cosAlt0 * cosAlt * Math.cos(dAz);
    if (cosC <= -0.92) {
      return { x: -9999, y: -9999, alt: altDeg, az: azDeg, visible: false };
    }
    const k = 2 / (1 + cosC);
    // Positive X for increasing dAz so looking South puts East on the LEFT and West on the RIGHT (true sky view).
    const x = cx + k * scale * cosAlt * Math.sin(dAz);
    const y = cy - k * scale * (cosAlt0 * sinAlt - sinAlt0 * cosAlt * Math.cos(dAz));
    const visible = x > -160 && x < width + 160 && y > -160 && y < height + 160;
    return { x, y, alt: altDeg, az: azDeg, visible };
  };
}

interface HitTarget {
  x: number;
  y: number;
  r: number;
  priority: number;
  obj: SelectedObject;
}

export function SkyMapView({
  stars,
  constellations,
  dsos,
  solarSystem,
  retrogradeMap,
  angles,
  location,
  time,
  isPlaying,
  timeSpeed,
  layers,
  settings,
  trackedObject,
  focusTarget,
  onSelectObject,
  onStopTracking,
  onViewTelemetry,
}: SkyMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitTargetsRef = useRef<HitTarget[]>([]);
  const artCacheRef = useRef<Map<string, HTMLImageElement | "failed">>(new Map());
  const hdriPixelsRef = useRef<{ data: Uint8ClampedArray; w: number; h: number; vScale: number } | null>(null);
  const groundPixelsRef = useRef<{ data: Uint8ClampedArray; w: number; h: number; vScale: number } | null>(null);
  const hdriBufferCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);
  const trackingDisengagedRef = useRef(false);
  const lastTrackedIdRef = useRef<string | null>(null);
  const lastTelemetryRef = useRef<{ alt: number; az: number; fov: number; ts: number }>({
    alt: Number.NaN,
    az: Number.NaN,
    fov: Number.NaN,
    ts: 0,
  });
  const visualTimeMsRef = useRef<number>(time.getTime());
  const dragRef = useRef<{ active: boolean; x: number; y: number; moved: boolean }>({
    active: false,
    x: 0,
    y: 0,
    moved: false,
  });

  const [view, setView] = useState({ alt: 35, az: 180, fov: 95 });
  const [size, setSize] = useState({ width: 960, height: 600 });
  const [artTick, setArtTick] = useState(0);
  const [renderClockMs, setRenderClockMs] = useState<number>(() => time.getTime());

  const ecliptic = useMemo(() => getEclipticPoints(96), []);
  const activeTime = useMemo(() => new Date(renderClockMs), [renderClockMs]);
  const liveSolarSystem = useMemo(
    () => (isPlaying ? getSolarSystemPositions(activeTime) : solarSystem),
    [isPlaying, activeTime, solarSystem],
  );
  const lst = useMemo(() => meanSiderealTime(activeTime, location.lon), [activeTime, location.lon]);
  const fontFamily = useMemo(
    () => FONT_OPTIONS.find((f) => f.id === settings.fontFamily)?.cssFamily ?? "ui-sans-serif, system-ui, sans-serif",
    [settings.fontFamily],
  );

  const wasPlayingRef = useRef<boolean>(isPlaying);

  // Own visualTimeMsRef continuously during playback so React setInterval drift never snaps the 2D sky.
  useEffect(() => {
    const ms = time.getTime();
    const enteringPlay = !wasPlayingRef.current && isPlaying;
    wasPlayingRef.current = isPlaying;
    if (!isPlaying || enteringPlay) {
      visualTimeMsRef.current = ms;
      setRenderClockMs(ms);
      return;
    }
    const rate = timeSpeed === "1d" ? 86400_000 / 0.18 : timeSpeed === "6h" ? 21600_000 / 0.12 : 600_000 / 0.12;
    if (Math.abs(ms - visualTimeMsRef.current) > rate * 2.5) {
      visualTimeMsRef.current = ms;
      setRenderClockMs(ms);
    }
  }, [time, isPlaying, timeSpeed]);

  // Smooth rAF clock during playback (throttled so React never hits nested update limits on high-Hz displays).
  useEffect(() => {
    if (!isPlaying) return;
    const rate = timeSpeed === "1d" ? 86400_000 / 0.18 : timeSpeed === "6h" ? 21600_000 / 0.12 : 600_000 / 0.12;
    let id = 0;
    let prev = performance.now();
    let lastCommit = prev;
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      visualTimeMsRef.current += dt * rate;
      if (now - lastCommit >= 33) {
        lastCommit = now;
        setRenderClockMs(visualTimeMsRef.current);
      }
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [isPlaying, timeSpeed]);

  // Reset tracking disengagement on new tracked target.
  useEffect(() => {
    const nextId = trackedObject?.id ?? null;
    if (nextId !== lastTrackedIdRef.current) {
      lastTrackedIdRef.current = nextId;
      trackingDisengagedRef.current = false;
    }
  }, [trackedObject]);

  // Measure container size.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        const nw = Math.round(rect.width);
        const nh = Math.round(rect.height);
        setSize((prev) => (prev.width === nw && prev.height === nh ? prev : { width: nw, height: nh }));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load Gaia / custom HDRI (including .hdr radiance files) into pixel buffer for exact spherical reprojection.
  useEffect(() => {
    if (!settings.hdriEnabled) return;
    let cancelled = false;

    const ensureBuf = () => {
      if (!hdriBufferCanvasRef.current) {
        hdriBufferCanvasRef.current = document.createElement("canvas");
      }
    };

    if (settings.customHdriUrl && settings.customHdriIsHdr) {
      const loader = new HDRLoader();
      loader.setDataType(FloatType);
      loader.load(settings.customHdriUrl, (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        const img = tex.image as { data: Float32Array; width: number; height: number };
        const sw = img.width;
        const sh = img.height;
        const srcData = img.data;
        const step = sw > 1024 ? Math.ceil(sw / 1024) : 1;
        const tw = Math.max(1, Math.floor(sw / step));
        const th = Math.max(1, Math.floor(sh / step));
        const rgba = new Uint8ClampedArray(tw * th * 4);
        for (let y = 0; y < th; y++) {
          const sy = Math.min(sh - 1, y * step);
          for (let x = 0; x < tw; x++) {
            const sx = Math.min(sw - 1, x * step);
            const si = (sy * sw + sx) * 4;
            const di = (y * tw + x) * 4;
            // Mild filmic tone-map + sRGB gamma so linear .hdr matches 3D view.
            for (let c = 0; c < 3; c++) {
              const lin = Math.max(0, srcData[si + c] ?? 0);
              const mapped = lin / (1 + lin);
              rgba[di + c] = Math.min(255, Math.round(Math.pow(mapped, 1 / 2.2) * 255));
            }
            rgba[di + 3] = 255;
          }
        }
        const aspect = sw > 0 && sh > 0 ? sw / sh : 2.0;
        const vScale = aspect >= 1.9 && aspect <= 2.1 ? 1.0 : Math.min(1.0, aspect / 2.0);
        hdriPixelsRef.current = { data: rgba, w: tw, h: th, vScale };
        tex.dispose();
        ensureBuf();
        setArtTick((t) => t + 1);
      });
      return () => {
        cancelled = true;
      };
    }

    const url = settings.customHdriUrl ?? GAIA_HDRI_ASSET_URL;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      const c = document.createElement("canvas");
      const tw = Math.min(1024, img.naturalWidth || 1024);
      const th = Math.min(512, img.naturalHeight || 512);
      c.width = tw;
      c.height = th;
      const g = c.getContext("2d");
      if (!g) return;
      g.drawImage(img, 0, 0, tw, th);
      const imgData = g.getImageData(0, 0, tw, th);
      const aspect = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 2.0;
      const vScale = aspect >= 1.9 && aspect <= 2.1 ? 1.0 : Math.min(1.0, aspect / 2.0);
      hdriPixelsRef.current = { data: imgData.data, w: tw, h: th, vScale };
      ensureBuf();
      setArtTick((t) => t + 1);
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [settings.hdriEnabled, settings.customHdriUrl, settings.customHdriIsHdr]);

  // Load Earth surface ground HDR (including .hdr radiance files) for dual-HDR horizon blending in 2D.
  useEffect(() => {
    if (!settings.earthGroundEnabled) return;
    let cancelled = false;

    const ensureBuf = () => {
      if (!hdriBufferCanvasRef.current) {
        hdriBufferCanvasRef.current = document.createElement("canvas");
      }
    };

    if (settings.customGroundUrl && settings.customGroundIsHdr) {
      const loader = new HDRLoader();
      loader.setDataType(FloatType);
      loader.load(settings.customGroundUrl, (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        const img = tex.image as { data: Float32Array; width: number; height: number };
        const sw = img.width;
        const sh = img.height;
        const srcData = img.data;
        const step = sw > 1024 ? Math.ceil(sw / 1024) : 1;
        const tw = Math.max(1, Math.floor(sw / step));
        const th = Math.max(1, Math.floor(sh / step));
        const rgba = new Uint8ClampedArray(tw * th * 4);
        for (let y = 0; y < th; y++) {
          const sy = Math.min(sh - 1, y * step);
          for (let x = 0; x < tw; x++) {
            const sx = Math.min(sw - 1, x * step);
            const si = (sy * sw + sx) * 4;
            const di = (y * tw + x) * 4;
            for (let c = 0; c < 3; c++) {
              const lin = Math.max(0, srcData[si + c] ?? 0);
              const mapped = lin / (1 + lin);
              rgba[di + c] = Math.min(255, Math.round(Math.pow(mapped, 1 / 2.2) * 255));
            }
            rgba[di + 3] = 255;
          }
        }
        const aspect = sw > 0 && sh > 0 ? sw / sh : 2.0;
        const vScale = aspect >= 1.9 && aspect <= 2.1 ? 1.0 : Math.min(1.0, aspect / 2.0);
        groundPixelsRef.current = { data: rgba, w: tw, h: th, vScale };
        tex.dispose();
        ensureBuf();
        setArtTick((t) => t + 1);
      });
      return () => {
        cancelled = true;
      };
    }

    const url = settings.customGroundUrl ?? EARTH_GROUND_HDRI_URL;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      const c = document.createElement("canvas");
      const tw = Math.min(1024, img.naturalWidth || 1024);
      const th = Math.min(512, img.naturalHeight || 512);
      c.width = tw;
      c.height = th;
      const g = c.getContext("2d");
      if (!g) return;
      g.drawImage(img, 0, 0, tw, th);
      const imgData = g.getImageData(0, 0, tw, th);
      const aspect = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 2.0;
      const vScale = aspect >= 1.9 && aspect <= 2.1 ? 1.0 : Math.min(1.0, aspect / 2.0);
      groundPixelsRef.current = { data: imgData.data, w: tw, h: th, vScale };
      ensureBuf();
      setArtTick((t) => t + 1);
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [settings.earthGroundEnabled, settings.customGroundUrl, settings.customGroundIsHdr]);

  // Lazy-load constellation artwork when toggled on.
  useEffect(() => {
    if (!layers.constellationArt) return;
    const cache = artCacheRef.current;
    let mounted = true;
    for (const con of constellations) {
      if (cache.has(con.id)) continue;
      const img = new Image();
      img.onload = () => {
        if (!mounted) return;
        cache.set(con.id, img);
        setArtTick((t) => t + 1);
      };
      img.onerror = () => {
        cache.set(con.id, "failed");
      };
      img.src = getConstellationArtUrl(con.id);
    }
    return () => {
      mounted = false;
    };
  }, [layers.constellationArt, constellations]);

  // Jump view when focusTarget changes.
  useEffect(() => {
    if (!focusTarget) return;
    trackingDisengagedRef.current = true;
    const { alt, az } = raDecToAltAz(focusTarget.ra, focusTarget.dec, lst, location.lat);
    if (!Number.isFinite(alt) || !Number.isFinite(az)) return;
    const normAz = ((az % 360) + 360) % 360;
    setView((prev) => ({
      ...prev,
      alt: Math.max(-85, Math.min(89, alt)),
      az: normAz,
      fov: Math.min(prev.fov, 75),
    }));
  }, [focusTarget]);

  // Keep camera cleanly locked on trackedObject (wrapped seam check + finiteness guard).
  useEffect(() => {
    if (!trackedObject || trackingDisengagedRef.current) return;
    const live = liveSolarSystem.find((b) => b.id === trackedObject.id);
    const ra = live?.ra ?? trackedObject.ra;
    const dec = live?.dec ?? trackedObject.dec;
    if (ra === null || dec === null) return;
    const { alt, az } = raDecToAltAz(ra, dec, lst, location.lat);
    if (!Number.isFinite(alt) || !Number.isFinite(az)) return;
    const clampedAlt = Math.max(-85, Math.min(88, alt));
    const normAz = ((az % 360) + 360) % 360;
    setView((prev) => {
      let dAz = (normAz - prev.az) % 360;
      if (dAz > 180) dAz -= 360;
      if (dAz < -180) dAz += 360;
      if (Math.abs(prev.alt - clampedAlt) < 0.05 && Math.abs(dAz) < 0.05) return prev;
      return { ...prev, alt: clampedAlt, az: normAz };
    });
  }, [trackedObject, liveSolarSystem, lst, location.lat]);

  // Report live alt/az/fov to parent telemetry HUD with delta + rate guard.
  useEffect(() => {
    if (!onViewTelemetry) return;
    if (!Number.isFinite(view.alt) || !Number.isFinite(view.az) || !Number.isFinite(view.fov)) return;
    const now = performance.now();
    const prev = lastTelemetryRef.current;
    const normAz = ((view.az % 360) + 360) % 360;
    let dAz = Number.isFinite(prev.az) ? (normAz - prev.az) % 360 : 999;
    if (dAz > 180) dAz -= 360;
    if (dAz < -180) dAz += 360;
    const moved =
      !Number.isFinite(prev.alt) ||
      Math.abs(prev.alt - view.alt) >= 0.4 ||
      Math.abs(dAz) >= 0.4 ||
      Math.abs(prev.fov - view.fov) >= 0.4;
    if (!moved) return;
    if (Number.isFinite(prev.alt) && now - prev.ts < 120) return;
    lastTelemetryRef.current = { alt: view.alt, az: normAz, fov: view.fov, ts: now };
    onViewTelemetry(view.alt, normAz, view.fov);
  }, [view.alt, view.az, view.fov, onViewTelemetry]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = size;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const project = makeProjector(view.alt, view.az, view.fov, width, height);
    const hitTargets: HitTarget[] = [];
    const fScale = settings.fontScale;
    const lAlpha = settings.labelOpacity;

    // 0. Sky background gradient + distortion-free spherical Gaia HDRI reprojection
    if (settings.showSkyGradient) {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, "#02040a");
      bgGrad.addColorStop(0.6, "#090f1f");
      bgGrad.addColorStop(1, "#161922");
      ctx.fillStyle = bgGrad;
    } else {
      ctx.fillStyle = "#000000";
    }
    ctx.fillRect(0, 0, width, height);

    const hasSky = Boolean(settings.hdriEnabled && hdriPixelsRef.current);
    const hasGround = Boolean(settings.earthGroundEnabled && groundPixelsRef.current);
    if ((hasSky || hasGround) && hdriBufferCanvasRef.current) {
      const skySrc = hasSky ? hdriPixelsRef.current : null;
      const groundSrc = hasGround ? groundPixelsRef.current : null;
      const buf = hdriBufferCanvasRef.current;
      // Match viewport aspect ratio cleanly at crisp resolution for smooth panning.
      const bw = Math.min(320, Math.max(180, Math.round(width * 0.28)));
      const bh = Math.max(110, Math.round((bw * height) / Math.max(width, 1)));
      if (buf.width !== bw || buf.height !== bh) {
        buf.width = bw;
        buf.height = bh;
      }
      const bctx = buf.getContext("2d");
      if (bctx) {
        const out = bctx.createImageData(bw, bh);
        const dst = out.data;

        const alt0 = view.alt * DEG_TO_RAD;
        const az0 = view.az * DEG_TO_RAD;
        const sinAlt0 = Math.sin(alt0);
        const cosAlt0 = Math.cos(alt0);
        const projScale = (Math.min(width, height) * 0.5) / Math.tan((view.fov * DEG_TO_RAD) / 4);
        const lat = location.lat * DEG_TO_RAD;
        const sinLat = Math.sin(lat);
        const cosLat = Math.cos(lat);
        const lstRad = lst * DEG_TO_RAD;
        const exp = Math.max(0.15, Math.min(1.8, settings.hdriExposure * 0.72));
        const gExp = Math.max(0.2, Math.min(2.4, settings.earthGroundExposure));
        const bandTop = Math.max(0.03, settings.earthSkyBlend * 0.34);
        const isEquatorial = settings.hdriFrame === "equatorial";
        const uSign = settings.hdriFlipX ? 1 : -1;
        const vSign = settings.hdriFlipY ? 1 : -1;
        const lonOffset = settings.hdriOffsetDeg / 360;

        const sampleEquirect = (
          s: { data: Uint8ClampedArray; w: number; h: number },
          u: number,
          v: number,
          gain: number,
        ): [number, number, number] => {
          const sw = s.w;
          const sh = s.h;
          const sd = s.data;
          const fxPos = u * sw - 0.5;
          const fyPos = v * sh - 0.5;
          const ix0 = ((Math.floor(fxPos) % sw) + sw) % sw;
          const ix1 = (ix0 + 1) % sw;
          const iy0 = Math.max(0, Math.min(sh - 1, Math.floor(fyPos)));
          const iy1 = Math.max(0, Math.min(sh - 1, iy0 + 1));
          const tx = fxPos - Math.floor(fxPos);
          const ty = Math.max(0, Math.min(1, fyPos - iy0));
          const i00 = (iy0 * sw + ix0) * 4;
          const i10 = (iy0 * sw + ix1) * 4;
          const i01 = (iy1 * sw + ix0) * 4;
          const i11 = (iy1 * sw + ix1) * 4;
          const w00 = (1 - tx) * (1 - ty);
          const w10 = tx * (1 - ty);
          const w01 = (1 - tx) * ty;
          const w11 = tx * ty;
          return [
            (sd[i00]! * w00 + sd[i10]! * w10 + sd[i01]! * w01 + sd[i11]! * w11) * gain,
            (sd[i00 + 1]! * w00 + sd[i10 + 1]! * w10 + sd[i01 + 1]! * w01 + sd[i11 + 1]! * w11) * gain,
            (sd[i00 + 2]! * w00 + sd[i10 + 2]! * w10 + sd[i01 + 2]! * w01 + sd[i11 + 2]! * w11) * gain,
          ];
        };

        for (let py = 0; py < bh; py++) {
          const yNorm = (height * 0.5 - ((py + 0.5) / bh) * height) / projScale;
          for (let px = 0; px < bw; px++) {
            const xNorm = (((px + 0.5) / bw) * width - width * 0.5) / projScale;
            const rho2 = xNorm * xNorm + yNorm * yNorm;
            const c = 2 * Math.atan(Math.sqrt(rho2) * 0.5);
            const sinC = Math.sin(c);
            const cosC = Math.cos(c);
            const rho = Math.sqrt(rho2) || 1;
            const sinAlt = Math.max(-1, Math.min(1, cosC * sinAlt0 + (yNorm * sinC * cosAlt0) / rho));
            const alt = Math.asin(sinAlt);
            const dAz = Math.atan2(xNorm * sinC, rho * cosAlt0 * cosC - yNorm * sinAlt0 * sinC);
            const az = az0 + dAz;

            let sr = 3;
            let sg = 5;
            let sb = 10;
            if (skySrc) {
              const cosAlt = Math.cos(alt);
              const sinDec = sinAlt * sinLat + cosAlt * cosLat * Math.cos(az);
              const dec = Math.asin(Math.max(-1, Math.min(1, sinDec)));
              const ha = Math.atan2(-Math.sin(az) * cosAlt, cosLat * sinAlt - sinLat * cosAlt * Math.cos(az));
              const ra = lstRad - ha;
              const cosDec = Math.cos(dec);
              const ex = cosDec * Math.cos(ra);
              const ey = cosDec * Math.sin(ra);
              const ez = sinDec;

              let lon: number;
              let phi: number;
              if (isEquatorial) {
                lon = Math.atan2(ey, ex);
                phi = dec;
              } else {
                const [gx, gy, gz] = equatorialToGalacticVec(ex, ey, ez);
                lon = Math.atan2(gy, gx);
                phi = Math.asin(Math.max(-1, Math.min(1, gz)));
              }
              let u = 0.5 + uSign * (lon / (Math.PI * 2)) + lonOffset;
              u = u - Math.floor(u);
              const v = Math.max(0.001, Math.min(0.999, 0.5 + vSign * (phi / Math.PI) * skySrc.vScale));
              [sr, sg, sb] = sampleEquirect(skySrc, u, v, exp);
            }

            let r = sr;
            let g = sg;
            let b = sb;
            if (groundSrc) {
              let gu = 0.5 - az / (Math.PI * 2);
              gu = gu - Math.floor(gu);
              // Canvas 2D row 0 is TOP (+90° zenith), bottom row is nadir (-90°).
              const gv = Math.max(0.001, Math.min(0.999, 0.5 - (alt / Math.PI) * groundSrc.vScale));
              const [gr, gg, gb] = sampleEquirect(groundSrc, gu, gv, gExp);

              const t = Math.max(0, Math.min(1, (sinAlt + 0.04) / (bandTop + 0.04)));
              const skyWeight = t * t * (3 - 2 * t);
              const gw = 1 - skyWeight;
              const rim = Math.exp(-Math.abs(sinAlt - 0.015) * 14) * 0.45;
              r = sr * skyWeight + gr * gw + 28 * rim;
              g = sg * skyWeight + gg * gw + 41 * rim;
              b = sb * skyWeight + gb * gw + 76 * rim;
            }

            const di = (py * bw + px) * 4;
            dst[di] = Math.min(255, r);
            dst[di + 1] = Math.min(255, g);
            dst[di + 2] = Math.min(255, b);
            dst[di + 3] = 255;
          }
        }
        bctx.putImageData(out, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.globalAlpha = 0.94;
        ctx.drawImage(buf, 0, 0, width, height);
        ctx.restore();
      }
    }

    // 1. Equatorial RA/Dec Grid
    if (layers.grid) {
      ctx.save();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
      ctx.lineWidth = 1;
      for (let ra = 0; ra < 360; ra += 30) {
        ctx.beginPath();
        let started = false;
        for (let dec = -80; dec <= 80; dec += 4) {
          const { alt, az } = raDecToAltAz(ra, dec, lst, location.lat);
          const p = project(alt, az);
          if (!p.visible) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; } else { ctx.lineTo(p.x, p.y); }
        }
        ctx.stroke();
      }
      for (let dec = -60; dec <= 60; dec += 30) {
        ctx.beginPath();
        let started = false;
        for (let ra = 0; ra <= 360; ra += 5) {
          const { alt, az } = raDecToAltAz(ra, dec, lst, location.lat);
          const p = project(alt, az);
          if (!p.visible) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; } else { ctx.lineTo(p.x, p.y); }
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Sepia Alternate-Calendar Overlay (projected directly onto the real sky chart!)
    if (settings.sepiaOverlay) {
      ctx.save();
      const op = settings.sepiaOpacity;
      ctx.fillStyle = `rgba(116, 80, 38, ${(op * 0.14).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);

      // Ecliptic parallels & alternate calendar meridians
      const segs = getCalendarSegments(settings.calendarSystem, angles.ayanamsaDeg);
      ctx.strokeStyle = `rgba(232, 194, 128, ${(Math.max(0.22, op * 0.5)).toFixed(2)})`;
      ctx.lineWidth = 1;
      for (const lat of [-60, -30, 30, 60]) {
        ctx.beginPath();
        let started = false;
        for (let lon = 0; lon <= 360; lon += 6) {
          const eq = eclipticToRaDec(lon, lat);
          const aa = raDecToAltAz(eq.ra, eq.dec, lst, location.lat);
          const p = project(aa.alt, aa.az);
          if (!p.visible) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; } else { ctx.lineTo(p.x, p.y); }
        }
        ctx.stroke();
      }
      for (const seg of segs) {
        ctx.beginPath();
        let started = false;
        for (let lat = -84; lat <= 84; lat += 6) {
          const eq = eclipticToRaDec(seg.startDeg, lat);
          const aa = raDecToAltAz(eq.ra, eq.dec, lst, location.lat);
          const p = project(aa.alt, aa.az);
          if (!p.visible) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; } else { ctx.lineTo(p.x, p.y); }
        }
        ctx.stroke();
      }

      // Curved translucent zodiac ribbon (±12°) along the ecliptic with glyphs & labels
      for (const seg of segs) {
        const midLon = seg.startDeg + seg.spanDeg / 2;
        const eq = eclipticToRaDec(midLon, 0);
        const aa = raDecToAltAz(eq.ra, eq.dec, lst, location.lat);
        const p = project(aa.alt, aa.az);
        if (!p.visible) continue;
        ctx.font = `700 ${Math.round(13 * fScale)}px "Cinzel", Georgia, serif`;
        ctx.textAlign = "center";
        ctx.fillStyle = `rgba(255, 232, 186, ${(Math.max(0.45, op * 0.92)).toFixed(2)})`;
        ctx.fillText(`${seg.symbol} ${seg.label}`, p.x, p.y - 6);
      }
      for (const boundLat of [-12, 12]) {
        ctx.strokeStyle = `rgba(236, 200, 134, ${(op * 0.72).toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        let started = false;
        for (let lon = 0; lon <= 360; lon += 4) {
          const eq = eclipticToRaDec(lon, boundLat);
          const aa = raDecToAltAz(eq.ra, eq.dec, lst, location.lat);
          const p = project(aa.alt, aa.az);
          if (!p.visible) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; } else { ctx.lineTo(p.x, p.y); }
        }
        ctx.stroke();
      }

      // Precession comparison arc: 0° Tropical Aries -> 0° Sidereal Aries
      ctx.strokeStyle = "#7dd3fc";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      let started = false;
      for (let d = 0; d <= angles.ayanamsaDeg; d += 1) {
        const eq = eclipticToRaDec(d, 0);
        const aa = raDecToAltAz(eq.ra, eq.dec, lst, location.lat);
        const p = project(aa.alt, aa.az);
        if (!p.visible) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; } else { ctx.lineTo(p.x, p.y); }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3. Ecliptic line
    if (layers.ecliptic) {
      ctx.save();
      ctx.strokeStyle = "rgba(250, 204, 21, 0.36)";
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      let started = false;
      for (const pt of ecliptic) {
        const { alt, az } = raDecToAltAz(pt.ra, pt.dec, lst, location.lat);
        const p = project(alt, az);
        if (!p.visible) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; } else { ctx.lineTo(p.x, p.y); }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 4. Constellation Artwork
    if (layers.constellationArt && settings.constellationArtOpacity > 0.01) {
      const cache = artCacheRef.current;
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = settings.constellationArtOpacity * 0.9;
      for (const con of constellations) {
        const img = cache.get(con.id);
        if (!img || img === "failed") continue;
        const { alt, az } = raDecToAltAz(con.ra, con.dec, lst, location.lat);
        const p = project(alt, az);
        if (!p.visible) continue;
        const baseSpanPx = Math.max(60, Math.min(280, (24 / view.fov) * Math.min(width, height) * 0.8));
        ctx.drawImage(img, p.x - baseSpanPx / 2, p.y - baseSpanPx / 2, baseSpanPx, baseSpanPx);
      }
      ctx.restore();
    }

    // 5. Constellations lines + labels
    if (layers.constellations) {
      ctx.save();
      ctx.strokeStyle = "rgba(125, 211, 252, 0.4)";
      ctx.lineWidth = 1.15;
      for (const con of constellations) {
        for (const polyline of con.lines) {
          ctx.beginPath();
          let started = false;
          for (const v of polyline) {
            const { alt, az } = raDecToAltAz(v.ra, v.dec, lst, location.lat);
            const p = project(alt, az);
            if (!p.visible) { started = false; continue; }
            if (!started) { ctx.moveTo(p.x, p.y); started = true; } else { ctx.lineTo(p.x, p.y); }
          }
          ctx.stroke();
        }
        if (layers.labels) {
          const { alt, az } = raDecToAltAz(con.ra, con.dec, lst, location.lat);
          const p = project(alt, az);
          if (p.visible) {
            ctx.font = `500 ${Math.round(11 * fScale)}px ${fontFamily}`;
            ctx.textAlign = "center";
            ctx.fillStyle = `rgba(125, 211, 252, ${(0.72 * lAlpha).toFixed(2)})`;
            ctx.fillText(con.name.toUpperCase(), p.x, p.y);
            hitTargets.push({ x: p.x, y: p.y - 4, r: 22, priority: 1, obj: { id: con.id, name: con.name, ra: con.ra, dec: con.dec, type: "constellation" } });
          }
        }
      }
      ctx.restore();
    }

    // 6. Retrograde & Direct Motion Loop Trails
    if (layers.retrogradeTrails) {
      ctx.save();
      for (const info of Object.values(retrogradeMap)) {
        if (!info.trail || info.trail.length < 2) continue;
        for (let i = 0; i < info.trail.length - 1; i++) {
          const a = info.trail[i]!;
          const b = info.trail[i + 1]!;
          const aa = raDecToAltAz(a.ra, a.dec, lst, location.lat);
          const bb = raDecToAltAz(b.ra, b.dec, lst, location.lat);
          const p1 = project(aa.alt, aa.az);
          const p2 = project(bb.alt, bb.az);
          if (!p1.visible || !p2.visible) continue;
          if (Math.hypot(p2.x - p1.x, p2.y - p1.y) > Math.max(width, height) * 0.6) continue;
          ctx.beginPath();
          ctx.strokeStyle = b.retrograde ? "rgba(251, 113, 133, 0.9)" : "rgba(52, 211, 153, 0.45)";
          ctx.lineWidth = b.retrograde ? 2.4 : 1.3;
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 7. Stars
    if (layers.stars) {
      ctx.save();
      const sMult = settings.starSize;
      for (const star of stars) {
        const { alt, az } = raDecToAltAz(star.ra, star.dec, lst, location.lat);
        const p = project(alt, az);
        if (!p.visible) continue;
        const r = Math.max(0.7, (star.size || 1) * 0.62 * sMult);
        ctx.beginPath();
        ctx.fillStyle = star.color || "#ffffff";
        ctx.globalAlpha = Math.min(1, 0.45 + (star.size || 1) * 0.14);
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();

        if (star.size >= 4 || settings.starShader === "corona" || settings.starShader === "bokeh") {
          ctx.globalAlpha = settings.starShader === "corona" ? 0.28 : 0.18;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * (settings.starShader === "corona" ? 2.9 : 2.3), 0, Math.PI * 2);
          ctx.fill();
        }
        if (star.size >= 3.5 && settings.starShader === "diffraction") {
          ctx.strokeStyle = star.color || "#ffffff";
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 0.9;
          const sp = r * 3.4;
          ctx.beginPath();
          ctx.moveTo(p.x - sp, p.y); ctx.lineTo(p.x + sp, p.y);
          ctx.moveTo(p.x, p.y - sp); ctx.lineTo(p.x, p.y + sp);
          ctx.stroke();
        }
        if (star.name) {
          hitTargets.push({ x: p.x, y: p.y, r: Math.max(10, r + 6), priority: 3, obj: { id: star.id, name: star.name, ra: star.ra, dec: star.dec, type: "star" } });
          if (layers.labels && (star.size >= 3 || view.fov < 65)) {
            ctx.globalAlpha = 0.85 * lAlpha;
            ctx.font = `500 ${Math.round(11 * fScale)}px ${fontFamily}`;
            ctx.textAlign = "left";
            ctx.fillStyle = "#e2e8f0";
            ctx.fillText(star.name, p.x + r + 5, p.y + 3.5);
          }
        }
      }
      ctx.restore();
    }

    // 8. Deep Sky Objects
    if (layers.deepSky) {
      ctx.save();
      const dMult = settings.dsoSize;
      for (const dso of dsos) {
        const { alt, az } = raDecToAltAz(dso.ra, dso.dec, lst, location.lat);
        const p = project(alt, az);
        if (!p.visible) continue;
        const color = DSO_COLORS[dso.shape] ?? "#c4b5fd";
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1.25;
        if (dso.shape === "galaxy") {
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 6 * dMult, 3.2 * dMult, -0.5, 0, Math.PI * 2);
          ctx.stroke();
        } else if (dso.shape === "globular_cluster") {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4.5 * dMult, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(p.x - 4.5 * dMult, p.y); ctx.lineTo(p.x + 4.5 * dMult, p.y);
          ctx.moveTo(p.x, p.y - 4.5 * dMult); ctx.lineTo(p.x, p.y + 4.5 * dMult);
          ctx.stroke();
        } else if (dso.shape === "open_cluster") {
          ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4.5 * dMult, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.strokeRect(p.x - 4 * dMult, p.y - 4 * dMult, 8 * dMult, 8 * dMult);
        }
        hitTargets.push({ x: p.x, y: p.y, r: 12 * dMult, priority: 2, obj: { id: dso.id, name: dso.name, ra: dso.ra, dec: dso.dec, type: dso.shape } });
        if (layers.labels && view.fov <= 105) {
          ctx.font = `500 ${Math.round(10 * fScale)}px ${fontFamily}`;
          ctx.textAlign = "left";
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.85 * lAlpha;
          ctx.fillText(dso.name, p.x + 7 * dMult, p.y + 3);
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    }

    // 9. Solar System bodies
    if (layers.planets) {
      ctx.save();
      const pMult = settings.planetScale;
      for (const body of liveSolarSystem) {
        const { alt, az } = raDecToAltAz(body.ra, body.dec, lst, location.lat);
        const p = project(alt, az);
        if (!p.visible) continue;
        const r = Math.max(3.5, body.radiusPx * pMult);
        const retro = retrogradeMap[body.id];
        if (retro?.status === "retrograde") {
          ctx.strokeStyle = "rgba(251, 113, 133, 0.85)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 5.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (body.isSun) {
          const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, r * 3.6);
          glow.addColorStop(0, "rgba(253, 224, 71, 0.95)");
          glow.addColorStop(0.35, "rgba(253, 186, 116, 0.4)");
          glow.addColorStop(1, "rgba(253, 186, 116, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fef08a";
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        } else if (body.isMoon) {
          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          const phase = ((body.phaseAngle ?? 180) * DEG_TO_RAD) % (Math.PI * 2);
          const lit = (1 - Math.cos(phase)) / 2;
          ctx.fillStyle = "#f1f5f9";
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, -Math.PI / 2, Math.PI / 2, phase > Math.PI);
          ctx.ellipse(p.x, p.y, r * Math.abs(1 - 2 * lit), r, 0, Math.PI / 2, -Math.PI / 2, (phase < Math.PI && lit > 0.5) || (phase > Math.PI && lit < 0.5));
          ctx.fill();
        } else if (settings.planetShader === "wireframe") {
          ctx.strokeStyle = body.color;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, r, r * 0.4, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = settings.planetShader === "brass" ? "#d4af6a" : body.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          if (body.id === "saturn") {
            ctx.strokeStyle = settings.planetShader === "brass" ? "rgba(212, 175, 106, 0.85)" : "rgba(253, 211, 77, 0.75)";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, r * 1.9, r * 0.62, -0.35, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        if (layers.labels) {
          ctx.font = `600 ${Math.round(12 * fScale)}px ${fontFamily}`;
          ctx.textAlign = "left";
          ctx.globalAlpha = lAlpha;
          ctx.fillStyle = body.isSun ? "#fde047" : body.isMoon ? "#f8fafc" : "#fcd34d";
          let label = body.name;
          if (retro && !body.isSun && !body.isMoon) {
            if (retro.status === "retrograde") { label = `${body.name} ℞`; ctx.fillStyle = "#fda4af"; }
            else if (retro.status === "stationary") { label = `${body.name} S`; ctx.fillStyle = "#fde68a"; }
            else { label = `${body.name} D`; }
          }
          ctx.fillText(label, p.x + r + 6, p.y + 4);
          ctx.globalAlpha = 1;
        }
        hitTargets.push({ x: p.x, y: p.y, r: Math.max(15, r + 9), priority: 5, obj: { id: body.id, name: body.name, ra: body.ra, dec: body.dec, type: body.isSun ? "star" : body.isMoon ? "moon" : "planet" } });
      }
      ctx.restore();
    }

    // 10. Horizon dome & Azimuth degree markers
    if (layers.horizon) {
      ctx.save();
      ctx.strokeStyle = "rgba(16, 185, 129, 0.5)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      let started = false;
      for (let az = 0; az <= 360; az += 2) {
        const p = project(0, az);
        if (!p.visible) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; } else { ctx.lineTo(p.x, p.y); }
      }
      ctx.stroke();

      const cardinals = [
        { label: "N", az: 0 }, { label: "NE", az: 45 }, { label: "E", az: 90 }, { label: "SE", az: 135 },
        { label: "S", az: 180 }, { label: "SW", az: 225 }, { label: "W", az: 270 }, { label: "NW", az: 315 },
      ];
      ctx.font = `700 ${Math.round(12 * fScale)}px ${fontFamily}`;
      ctx.textAlign = "center";
      for (const c of cardinals) {
        const p = project(0, c.az);
        if (!p.visible) continue;
        ctx.fillStyle = c.label.length === 1 ? "rgba(52, 211, 153, 0.96)" : "rgba(52, 211, 153, 0.6)";
        ctx.fillText(`${c.label} ${c.az}°`, p.x, p.y + 18);
      }
      ctx.restore();
    }

    // 11. Astrological & Reference Indicators
    if (layers.indicators) {
      ctx.save();
      const markers: { label: string; alt: number; az: number; color: string }[] = [
        { label: "ZENITH +90°", alt: 90, az: 0, color: "#5eead4" },
        { label: "NADIR −90°", alt: -90, az: 0, color: "#94a3b8" },
      ];
      for (const e of [
        { label: "ASC", ra: angles.asc.ra, dec: angles.asc.dec, color: "#fcd34d" },
        { label: "DSC", ra: angles.dsc.ra, dec: angles.dsc.dec, color: "#fbbf24" },
        { label: "MC", ra: angles.mc.ra, dec: angles.mc.dec, color: "#fb923c" },
        { label: "IC", ra: angles.ic.ra, dec: angles.ic.dec, color: "#f97316" },
        { label: "0° ♈", ra: angles.vernalEquinox.ra, dec: angles.vernalEquinox.dec, color: "#e879f9" },
      ]) {
        const aa = raDecToAltAz(e.ra, e.dec, lst, location.lat);
        markers.push({ label: e.label, alt: aa.alt, az: aa.az, color: e.color });
      }
      ctx.font = `700 ${Math.round(11 * fScale)}px ${fontFamily}`;
      ctx.textAlign = "center";
      for (const m of markers) {
        const p = project(m.alt, m.az);
        if (!p.visible) continue;
        ctx.strokeStyle = m.color;
        ctx.fillStyle = m.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(p.x - 6, p.y); ctx.lineTo(p.x + 6, p.y);
        ctx.moveTo(p.x, p.y - 6); ctx.lineTo(p.x, p.y + 6);
        ctx.stroke();
        ctx.globalAlpha = Math.max(0.55, lAlpha);
        ctx.fillText(m.label, p.x, p.y - 10);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    // Center reticle
    ctx.save();
    ctx.strokeStyle = trackedObject && !trackingDisengagedRef.current ? "rgba(251, 191, 36, 0.72)" : "rgba(148, 163, 184, 0.28)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 9, height / 2); ctx.lineTo(width / 2 - 3, height / 2);
    ctx.moveTo(width / 2 + 3, height / 2); ctx.lineTo(width / 2 + 9, height / 2);
    ctx.moveTo(width / 2, height / 2 - 9); ctx.lineTo(width / 2, height / 2 - 3);
    ctx.moveTo(width / 2, height / 2 + 3); ctx.lineTo(width / 2, height / 2 + 9);
    ctx.stroke();
    ctx.restore();

    hitTargetsRef.current = hitTargets;
  }, [
    size, view, stars, constellations, dsos, liveSolarSystem, retrogradeMap, angles, ecliptic, lst,
    location.lat, layers, settings, fontFamily, trackedObject, artTick,
  ]);

  useEffect(() => {
    draw();
  }, [draw]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointersRef.current.size === 1) {
      dragRef.current = { active: true, x: e.clientX, y: e.clientY, moved: false };
    } else if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchDistRef.current = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      dragRef.current.moved = true;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      if (pinchDistRef.current !== null) {
        const delta = pinchDistRef.current - dist;
        setView((prev) => ({ ...prev, fov: Math.max(20, Math.min(145, prev.fov + delta * 0.25)) }));
      }
      pinchDistRef.current = dist;
      return;
    }

    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    if (Math.hypot(dx, dy) > 3) {
      dragRef.current.moved = true;
      if (!trackingDisengagedRef.current && trackedObject) {
        trackingDisengagedRef.current = true;
        onStopTracking();
      }
    }
    dragRef.current.x = e.clientX;
    dragRef.current.y = e.clientY;
    // Exact 1:1 grab-the-sky math matching the corrected 3D view.
    const degPerPx = view.fov / Math.max(size.height, 200);
    setView((prev) => {
      const cosAlt = Math.max(0.22, Math.cos(prev.alt * DEG_TO_RAD));
      return {
        ...prev,
        az: (prev.az - (dx * degPerPx) / cosAlt + 360) % 360,
        alt: Math.max(-85, Math.min(88, prev.alt + dy * degPerPx)),
      };
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) pinchDistRef.current = null;
    const wasClick = !dragRef.current.moved && activePointersRef.current.size === 0;
    dragRef.current.active = activePointersRef.current.size > 0;
    e.currentTarget.releasePointerCapture(e.pointerId);
    if (!wasClick) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    let best: { target: HitTarget; score: number } | null = null;
    for (const target of hitTargetsRef.current) {
      const dist = Math.hypot(cx - target.x, cy - target.y);
      if (dist <= target.r) {
        const score = dist - target.priority * 4;
        if (!best || score < best.score) best = { target, score };
      }
    }
    if (best) onSelectObject(best.target.obj);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    setView((prev) => ({ ...prev, fov: Math.max(20, Math.min(145, prev.fov + (e.deltaY > 0 ? 8 : -8))) }));
  };

  void RAD_TO_DEG;

  return (
    <div ref={containerRef} className="relative h-full w-full select-none overflow-hidden bg-gray-950">
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-grab active:cursor-grabbing"
        style={{ touchAction: "none" }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      />

      <div className="pointer-events-auto absolute right-3 top-14 z-20 flex flex-col gap-1 rounded-xl border border-slate-700/80 bg-slate-950/90 p-1">
        <button
          onClick={() => setView((v) => ({ ...v, fov: Math.max(20, v.fov - 12) }))}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800"
          aria-label="Zoom in"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          onClick={() => setView((v) => ({ ...v, fov: Math.min(145, v.fov + 12) }))}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800"
          aria-label="Zoom out"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          onClick={() => {
            if (trackedObject) {
              trackingDisengagedRef.current = true;
              onStopTracking();
            }
            setView({ alt: 88, az: 180, fov: 120 });
          }}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[10px] font-bold text-slate-200 hover:bg-slate-800"
          title="Look at Zenith"
          aria-label="Look at Zenith"
        >
          Z
        </button>
      </div>
    </div>
  );
}
