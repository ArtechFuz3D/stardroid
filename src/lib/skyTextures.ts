import * as THREE from "three";
import type { CalendarSystem } from "../types";
import { getCalendarSegments } from "./astrology";
import gaiaHdriUrl from "../assets/images/gaia_edr3_flux_2k_1798281499719.jpg";
import earthSurfaceHdriUrl from "../assets/images/earth_surface_hdr_1798288324381.jpg";

export const GAIA_HDRI_ASSET_URL = gaiaHdriUrl;
export const EARTH_GROUND_HDRI_URL = earthSurfaceHdriUrl;

// Detect software WebGL strictly from renderer string to tune GPU cost only.
export function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const NASA_PLANET_IMAGE_MAP: Record<string, string> = {
  sun: "/celestial_images/stars/nasa_sun.webp",
  moon: "/celestial_images/planets/moon_lroc.webp",
  mercury: "/celestial_images/planets/nasa_mercury.webp",
  venus: "/celestial_images/planets/hubble_venus_clouds_tops.webp",
  mars: "/celestial_images/planets/hubble_mars.webp",
  jupiter: "/celestial_images/planets/hubble_jupiter.webp",
  saturn: "/celestial_images/planets/hubble_saturn.webp",
  uranus: "/celestial_images/planets/hubble_uranus.webp",
  neptune: "/celestial_images/planets/hubble_neptune.webp",
  pluto: "/celestial_images/planets/nh_pluto_in_false_color.webp",
};

/** Maps Stardroid constellation id to real IAU artwork file under /celestial_images/constellations/. */
export function getConstellationArtUrl(constellationId: string): string {
  const clean = constellationId.toLowerCase().replace(/\s+/g, "_");
  return `/celestial_images/constellations/iau_${clean}.webp`;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Procedural equirectangular planet textures (sRGB CanvasTexture, zero 404s). */
export function createPlanetProceduralTexture(bodyId: string): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const rand = seededRandom(bodyId.split("").reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7));

  if (bodyId === "jupiter") {
    const bands = ["#d6c3a5", "#a46a44", "#eadbc2", "#c88d5c", "#7c4b32", "#dfd0b4", "#b37c52", "#ede1cb"];
    for (let y = 0; y < h; y++) {
      const idx = Math.floor((y / h) * bands.length * 2) % bands.length;
      ctx.fillStyle = bands[idx]!;
      ctx.fillRect(0, y, w, 1);
    }
    ctx.fillStyle = "rgba(182, 74, 48, 0.85)";
    ctx.beginPath();
    ctx.ellipse(w * 0.62, h * 0.62, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (bodyId === "saturn") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#b8a67d");
    g.addColorStop(0.25, "#e5d1a1");
    g.addColorStop(0.5, "#f0dfB4");
    g.addColorStop(0.75, "#ccb584");
    g.addColorStop(1, "#9c8b63");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `rgba(120, 96, 56, ${0.06 + rand() * 0.12})`;
      ctx.fillRect(0, rand() * h, w, 2 + rand() * 4);
    }
  } else if (bodyId === "mars") {
    ctx.fillStyle = "#b95335";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(130, 44, 24, 0.35)" : "rgba(222, 128, 76, 0.25)";
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 3 + rand() * 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(245, 240, 232, 0.8)";
    ctx.fillRect(0, 0, w, 7);
    ctx.fillRect(0, h - 6, w, 6);
  } else if (bodyId === "venus") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#e2c38f");
    g.addColorStop(0.5, "#f4dfb2");
    g.addColorStop(1, "#d8b47c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = `rgba(255, 244, 214, ${0.12 + rand() * 0.15})`;
      ctx.fillRect(0, rand() * h, w, 3 + rand() * 7);
    }
  } else if (bodyId === "sun") {
    const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    g.addColorStop(0, "#fffbe6");
    g.addColorStop(0.6, "#fcd34d");
    g.addColorStop(1, "#ea580c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = rand() > 0.4 ? "rgba(255, 255, 210, 0.28)" : "rgba(220, 80, 12, 0.25)";
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 2 + rand() * 9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (bodyId === "moon" || bodyId === "mercury") {
    ctx.fillStyle = bodyId === "moon" ? "#c2c5cb" : "#9c968e";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(75, 78, 86, 0.35)" : "rgba(235, 238, 242, 0.2)";
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 1.5 + rand() * 10, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (bodyId === "neptune") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#23429d");
    g.addColorStop(0.5, "#3b6be0");
    g.addColorStop(1, "#1e3682");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = "rgba(180, 220, 255, 0.16)";
      ctx.fillRect(0, rand() * h, w, 1.5 + rand() * 3);
    }
  } else if (bodyId === "uranus") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#7dd3df");
    g.addColorStop(0.5, "#a5e8f0");
    g.addColorStop(1, "#62bcca");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = "#bda997";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(110, 82, 62, 0.32)" : "rgba(235, 224, 210, 0.24)";
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 2 + rand() * 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createGlowSpriteTexture(innerColor: string, midColor: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.32, midColor);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSaturnRingTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 32;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  for (let x = 0; x < w; x++) {
    const t = x / w;
    let alpha = 0;
    if (t > 0.14 && t < 0.45) alpha = 0.72 * Math.sin(((t - 0.14) / 0.31) * Math.PI);
    else if (t > 0.5 && t < 0.88) alpha = 0.52 * Math.sin(((t - 0.5) / 0.38) * Math.PI);
    const bright = 185 + Math.round(40 * Math.sin(t * 70));
    ctx.fillStyle = `rgba(${bright}, ${bright - 16}, ${bright - 48}, ${alpha.toFixed(3)})`;
    ctx.fillRect(x, 0, 1, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural equirectangular Earth globe texture (oceans, continents, polar ice, cloud wisps, night city lights). */
export function createEarthGlobeTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const rand = seededRandom(4219);

  // Deep ocean gradient
  const ocean = ctx.createLinearGradient(0, 0, 0, h);
  ocean.addColorStop(0, "#102845");
  ocean.addColorStop(0.25, "#0d3560");
  ocean.addColorStop(0.5, "#0b4170");
  ocean.addColorStop(0.75, "#0d3560");
  ocean.addColorStop(1, "#102845");
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, w, h);

  // Simplified stylized continents
  const drawLand = (cx: number, cy: number, rx: number, ry: number, color: string) => {
    ctx.save();
    ctx.translate(cx * w, cy * h);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const wob = 0.78 + 0.32 * Math.sin(a * 3 + cx * 12) + 0.14 * Math.cos(a * 5 + cy * 9);
      const px = Math.cos(a) * rx * w * wob;
      const py = Math.sin(a) * ry * h * wob;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawLand(0.22, 0.32, 0.1, 0.13, "#274736"); // N America
  drawLand(0.31, 0.62, 0.06, 0.14, "#244333"); // S America
  drawLand(0.52, 0.30, 0.07, 0.09, "#2d4c39"); // Europe
  drawLand(0.54, 0.52, 0.085, 0.15, "#3d4c34"); // Africa
  drawLand(0.69, 0.33, 0.15, 0.13, "#2e4736"); // Asia
  drawLand(0.82, 0.68, 0.06, 0.07, "#4b4735"); // Australia

  // Polar ice caps
  const iceTop = ctx.createLinearGradient(0, 0, 0, h * 0.12);
  iceTop.addColorStop(0, "rgba(218, 234, 248, 0.92)");
  iceTop.addColorStop(1, "rgba(218, 234, 248, 0)");
  ctx.fillStyle = iceTop;
  ctx.fillRect(0, 0, w, h * 0.12);

  const iceBot = ctx.createLinearGradient(0, h, 0, h * 0.86);
  iceBot.addColorStop(0, "rgba(218, 234, 248, 0.94)");
  iceBot.addColorStop(1, "rgba(218, 234, 248, 0)");
  ctx.fillStyle = iceBot;
  ctx.fillRect(0, h * 0.86, w, h * 0.14);

  // Faint golden city light clusters along coasts/temperate bands
  for (let i = 0; i < 240; i++) {
    const x = rand() * w;
    const y = (0.2 + rand() * 0.55) * h;
    ctx.fillStyle = `rgba(255, 224, 152, ${(0.08 + rand() * 0.25).toFixed(2)})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // Soft wispy atmospheric cloud bands
  for (let i = 0; i < 110; i++) {
    const x = rand() * w;
    const y = (0.08 + rand() * 0.84) * h;
    const rw = 24 + rand() * 90;
    const rh = 6 + rand() * 18;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rw);
    g.addColorStop(0, `rgba(232, 242, 255, ${(0.08 + rand() * 0.18).toFixed(2)})`);
    g.addColorStop(1, "rgba(232, 242, 255, 0)");
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, rh / rw);
    ctx.beginPath();
    ctx.arc(0, 0, rw, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a high-resolution transparent sepia parchment ecliptic band texture
 * mapped directly onto the 3D celestial sphere so the alternate calendar curves
 * in exact perspective with the real stars, planets, and constellations.
 * Horizontal axis u in [0, 1] maps linearly to ecliptic longitude [0°, 360°].
 */
export function createCalendarBandTexture(
  system: CalendarSystem,
  ayanamsaDeg: number,
): THREE.CanvasTexture {
  const w = 2048;
  const h = 224;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, w, h);

  // Subtle translucent parchment ribbon gradient (stronger toward top/bottom ornamental edges).
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "rgba(182, 138, 76, 0.34)");
  bg.addColorStop(0.14, "rgba(148, 108, 56, 0.16)");
  bg.addColorStop(0.5, "rgba(116, 84, 44, 0.10)");
  bg.addColorStop(0.86, "rgba(148, 108, 56, 0.16)");
  bg.addColorStop(1, "rgba(182, 138, 76, 0.34)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Top, bottom, and central ecliptic hairline borders.
  ctx.strokeStyle = "rgba(232, 198, 136, 0.85)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 3);
  ctx.lineTo(w, 3);
  ctx.moveTo(0, h - 3);
  ctx.lineTo(w, h - 3);
  ctx.stroke();

  ctx.strokeStyle = "rgba(220, 182, 112, 0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 26);
  ctx.lineTo(w, 26);
  ctx.moveTo(0, h - 26);
  ctx.lineTo(w, h - 26);
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = "rgba(244, 214, 152, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
  ctx.restore();

  // Degree ruler ticks along both edges (every 2°, medium every 10°).
  ctx.strokeStyle = "rgba(238, 206, 148, 0.65)";
  for (let deg = 0; deg < 360; deg += 2) {
    const x = (1 - deg / 360) * w;
    const isTen = deg % 10 === 0;
    const tickH = isTen ? 14 : 6;
    ctx.lineWidth = isTen ? 1.5 : 0.8;
    ctx.beginPath();
    ctx.moveTo(x, 3);
    ctx.lineTo(x, 3 + tickH);
    ctx.moveTo(x, h - 3);
    ctx.lineTo(x, h - 3 - tickH);
    ctx.stroke();
  }

  // Alternate-calendar divisions mapped with u = 1 - lon/360 so East (+lon) is LEFT and text reads upright L→R.
  const segments = getCalendarSegments(system, ayanamsaDeg);
  segments.forEach((seg, idx) => {
    const endLon = seg.startDeg + seg.spanDeg;
    const spanW = (seg.spanDeg / 360) * w;
    const leftX = ((360 - (endLon % 360)) / 360) * w;
    const startLineX = ((360 - (seg.startDeg % 360)) / 360) * w;

    // Alternating subtle parchment tint
    ctx.fillStyle = idx % 2 === 0 ? "rgba(218, 178, 110, 0.12)" : "rgba(74, 52, 26, 0.15)";
    if (leftX + spanW <= w) {
      ctx.fillRect(leftX, 26, spanW, h - 52);
    } else {
      const part1 = w - leftX;
      ctx.fillRect(leftX, 26, part1, h - 52);
      ctx.fillRect(0, 26, spanW - part1, h - 52);
    }

    // Division border line at startDeg
    ctx.strokeStyle = "rgba(244, 210, 144, 0.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(startLineX, 3);
    ctx.lineTo(startLineX, h - 3);
    ctx.stroke();

    // Glyph & label centered upright in the division
    const midDeg = (seg.startDeg + seg.spanDeg / 2) % 360;
    const mx = (1 - midDeg / 360) * w;
    const isDense = segments.length > 16;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255, 238, 198, 0.96)";
    ctx.font = `700 ${isDense ? 24 : 36}px Georgia, serif`;
    ctx.fillText(seg.symbol, mx, h * 0.36);

    ctx.fillStyle = "rgba(242, 214, 158, 0.94)";
    ctx.font = `600 ${isDense ? 15 : 22}px Georgia, serif`;
    ctx.fillText(seg.label.toUpperCase(), mx, h * 0.66);

    if (seg.sublabel && !isDense) {
      ctx.fillStyle = "rgba(224, 190, 132, 0.78)";
      ctx.font = `500 13px Georgia, serif`;
      ctx.fillText(seg.sublabel, mx, h * 0.81);
    }
  });

  // Mark 0° Aries Tropical (gold) vs Sidereal (sky blue) offset ticks for direct real-sky comparison.
  ctx.fillStyle = "#fde68a";
  ctx.fillRect(0, 0, 4, h);
  ctx.fillRect(w - 4, 0, 4, h);

  const sidX = (1 - (ayanamsaDeg % 360) / 360) * w;
  ctx.fillStyle = "rgba(125, 211, 252, 0.95)";
  ctx.fillRect(sidX - 2, 0, 4, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}
