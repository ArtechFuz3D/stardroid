import { useMemo } from "react";
import type { AstrologicalAngles, CalendarSystem, RetrogradeInfo } from "../types";
import { getCalendarSegments, normalizeDeg, ZODIAC_SIGNS } from "../lib/astrology";

interface CalendarOverlayProps {
  system: CalendarSystem;
  opacity: number;
  angles: AstrologicalAngles;
  retrogradeMap: Record<string, RetrogradeInfo>;
}

const PLANET_GLYPHS: Record<string, string> = {
  sun: "☉",
  moon: "☽",
  mercury: "☿",
  venus: "♀",
  mars: "♂",
  jupiter: "♃",
  saturn: "♄",
  uranus: "♅",
  neptune: "♆",
  pluto: "♇",
};

const SYSTEM_META: Record<CalendarSystem, { title: string; subtitle: string }> = {
  tropical: {
    title: "Tropical Zodiac",
    subtitle: "Fixed to the Vernal Equinox (0° Aries) · Drifts from real stars due to precession",
  },
  sidereal: {
    title: "Sidereal Zodiac (Lahiri)",
    subtitle: "Aligned to fixed star constellations via Lahiri Ayanamsa offset",
  },
  chinese: {
    title: "Chinese 28 Lunar Mansions",
    subtitle: "Traditional Xiu equatorial-ecliptic divisions · 4 Celestial Guardians",
  },
  mayan: {
    title: "Mayan Haab′ Solar Cycle",
    subtitle: "18 solar months of 20 days + 5 Wayeb′ days mapped along the ecliptic",
  },
};

export function CalendarOverlay({
  system,
  opacity,
  angles,
  retrogradeMap,
}: CalendarOverlayProps) {
  const segments = useMemo(
    () => getCalendarSegments(system, angles.ayanamsaDeg),
    [system, angles.ayanamsaDeg],
  );

  // Rotate wheel so ASC sits cleanly on the left (9 o'clock), matching traditional astrological charts.
  const ascLon = angles.asc.lon;
  const cx = 300;
  const cy = 300;
  const outerR = 266;
  const midR = 218;
  const innerR = 176;
  const planetR = 148;

  const lonToAngleRad = (lonDeg: number) => ((180 + (lonDeg - ascLon)) * Math.PI) / 180;
  const polar = (lonDeg: number, r: number) => {
    const rad = lonToAngleRad(lonDeg);
    return { x: cx + Math.cos(rad) * r, y: cy - Math.sin(rad) * r };
  };

  const arcPath = (startDeg: number, spanDeg: number, rOuter: number, rInner: number) => {
    const a1 = lonToAngleRad(startDeg);
    const a2 = lonToAngleRad(startDeg + spanDeg);
    const large = spanDeg > 180 ? 1 : 0;
    const x1o = cx + Math.cos(a1) * rOuter;
    const y1o = cy - Math.sin(a1) * rOuter;
    const x2o = cx + Math.cos(a2) * rOuter;
    const y2o = cy - Math.sin(a2) * rOuter;
    const x2i = cx + Math.cos(a2) * rInner;
    const y2i = cy - Math.sin(a2) * rInner;
    const x1i = cx + Math.cos(a1) * rInner;
    const y1i = cy - Math.sin(a1) * rInner;
    return [
      `M ${x1o} ${y1o}`,
      `A ${rOuter} ${rOuter} 0 ${large} 0 ${x2o} ${y2o}`,
      `L ${x2i} ${y2i}`,
      `A ${rInner} ${rInner} 0 ${large} 1 ${x1i} ${y1i}`,
      "Z",
    ].join(" ");
  };

  const planets = Object.values(retrogradeMap);
  const meta = SYSTEM_META[system];

  return (
    <div
      className="sepia-wheel-surface pointer-events-none fixed inset-0 z-10 flex items-center justify-center transition-opacity duration-200"
      style={{ opacity }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 600 600"
        className="h-[min(86vw,80vh)] w-[min(86vw,80vh)] max-w-[780px] max-h-[780px]"
        style={{ fontFamily: "var(--app-font-family)" }}
      >
        <defs>
          <radialGradient id="sepiaParchment" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#d8b989" stopOpacity="0.06" />
            <stop offset="68%" stopColor="#b9935a" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#5a3f22" stopOpacity="0.34" />
          </radialGradient>
        </defs>

        {/* Parchment ring backdrop */}
        <circle cx={cx} cy={cy} r={outerR + 8} fill="url(#sepiaParchment)" stroke="#d6b47c" strokeOpacity="0.55" strokeWidth="1.2" />
        <circle cx={cx} cy={cy} r={midR} fill="none" stroke="#c8a265" strokeOpacity="0.55" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={innerR} fill="none" stroke="#c8a265" strokeOpacity="0.45" strokeWidth="0.9" strokeDasharray="3 4" />

        {/* Outer ring: selected mythological / astrological calendar */}
        {segments.map((seg, idx) => {
          const midDeg = seg.startDeg + seg.spanDeg / 2;
          const pt = polar(midDeg, (outerR + midR) / 2);
          return (
            <g key={`${system}-${idx}`}>
              <path
                d={arcPath(seg.startDeg, seg.spanDeg, outerR, midR)}
                fill={idx % 2 === 0 ? "rgba(214,180,124,0.12)" : "rgba(120,86,44,0.14)"}
                stroke="#d8b882"
                strokeOpacity="0.45"
                strokeWidth="0.8"
              />
              <text
                x={pt.x}
                y={pt.y - 3}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#f5dfb6"
                fontSize={segments.length > 16 ? "9" : "12"}
                fontWeight="600"
              >
                {seg.symbol}
              </text>
              <text
                x={pt.x}
                y={pt.y + 8}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#e2c799"
                fontSize={segments.length > 16 ? "6.2" : "7.8"}
              >
                {seg.label}
              </text>
            </g>
          );
        })}

        {/* Inner reference ring: real-world astronomical (sidereal) star constellation positions */}
        {ZODIAC_SIGNS.map((z, idx) => {
          const realStart = normalizeDeg(z.startDeg + angles.ayanamsaDeg);
          const pt = polar(realStart + 15, (midR + innerR) / 2);
          const tickOut = polar(realStart, midR);
          const tickIn = polar(realStart, innerR - 6);
          return (
            <g key={`real-${idx}`}>
              <line
                x1={tickOut.x}
                y1={tickOut.y}
                x2={tickIn.x}
                y2={tickIn.y}
                stroke="#f6e0b8"
                strokeOpacity="0.55"
                strokeWidth="1"
              />
              <text
                x={pt.x}
                y={pt.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#f0d5a4"
                fillOpacity="0.82"
                fontSize="8.5"
              >
                {z.symbol}
              </text>
            </g>
          );
        })}

        {/* Precession offset arc between 0° Tropical Aries and 0° Sidereal Aries */}
        <line
          x1={polar(0, outerR).x}
          y1={polar(0, outerR).y}
          x2={polar(0, innerR).x}
          y2={polar(0, innerR).y}
          stroke="#fbbf24"
          strokeWidth="1.5"
          strokeDasharray="4 2"
        />
        <line
          x1={polar(angles.ayanamsaDeg, midR).x}
          y1={polar(angles.ayanamsaDeg, midR).y}
          x2={polar(angles.ayanamsaDeg, innerR - 14).x}
          y2={polar(angles.ayanamsaDeg, innerR - 14).y}
          stroke="#7dd3fc"
          strokeWidth="1.5"
        />

        {/* Cardinal angle axes: ASC / DSC / MC / IC */}
        {[
          { label: "ASC", lon: angles.asc.lon },
          { label: "DSC", lon: angles.dsc.lon },
          { label: "MC", lon: angles.mc.lon },
          { label: "IC", lon: angles.ic.lon },
        ].map((ang) => {
          const pOut = polar(ang.lon, outerR + 18);
          const pIn = polar(ang.lon, innerR - 8);
          return (
            <g key={ang.label}>
              <line
                x1={pOut.x}
                y1={pOut.y}
                x2={pIn.x}
                y2={pIn.y}
                stroke="#f5d59c"
                strokeOpacity="0.65"
                strokeWidth="1"
              />
              <text
                x={pOut.x}
                y={pOut.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#fde6b4"
                fontSize="9"
                fontWeight="700"
              >
                {ang.label}
              </text>
            </g>
          );
        })}

        {/* Live planets plotted directly at their real-time ecliptic longitude */}
        {planets.map((p) => {
          const pos = polar(p.eclipticLon, planetR);
          const isRetro = p.status === "retrograde";
          return (
            <g key={`wheel-${p.id}`}>
              <circle
                cx={pos.x}
                cy={pos.y}
                r={isRetro ? 9 : 7.5}
                fill={isRetro ? "rgba(225, 29, 72, 0.55)" : "rgba(68, 46, 20, 0.65)"}
                stroke={isRetro ? "#fda4af" : "#f6e0b5"}
                strokeWidth="1.1"
              />
              <text
                x={pos.x}
                y={pos.y + 0.5}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#fff3d6"
                fontSize="10"
              >
                {PLANET_GLYPHS[p.id] ?? "•"}
              </text>
              {isRetro && (
                <text
                  x={pos.x + 11}
                  y={pos.y - 8}
                  fill="#fda4af"
                  fontSize="8.5"
                  fontWeight="700"
                >
                  ℞
                </text>
              )}
            </g>
          );
        })}

        {/* Legend caption inside upper inner arc */}
        <text x={cx} y={cy - 18} textAnchor="middle" fill="#f6e3be" fontSize="13" fontWeight="600">
          {meta.title}
        </text>
        <text x={cx} y={cy + 2} textAnchor="middle" fill="#e6cfa0" fontSize="8.5" fillOpacity="0.9">
          Outer: {meta.title} · Inner: Real-world constellations
        </text>
        <text x={cx} y={cy + 18} textAnchor="middle" fill="#fde68a" fontSize="9.5" fontWeight="600">
          Precession offset Δ {angles.ayanamsaDeg.toFixed(2)}°
        </text>
      </svg>
    </div>
  );
}
