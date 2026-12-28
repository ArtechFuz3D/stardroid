import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Crosshair,
  Flame,
  Gauge,
  LogOut,
  Navigation,
  Plane,
  Rocket,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { FlightControlInput, FlightNavTarget, FlightTelemetry, VehicleMode } from "../types";
import { AIRPLANE_CEILING_KM, formatAltitude, formatSpeed } from "../lib/flight";
import { formatEta, formatNavDistanceKm, SOLAR_SYSTEM_BODIES } from "../lib/solarSystemNav";

interface FlightHudProps {
  telemetry: FlightTelemetry;
  audioEnabled: boolean;
  navTarget: FlightNavTarget | null;
  navAutopilot: boolean;
  navMarkerRef: React.RefObject<HTMLDivElement | null>;
  onToggleAudio: () => void;
  onChangeVehicle: (vehicle: VehicleMode) => void;
  onSelectNavTarget: (target: FlightNavTarget | null) => void;
  onToggleAutopilot: () => void;
  onExit: () => void;
  onSetControl: (key: keyof FlightControlInput, pressed: boolean) => void;
}

export function FlightHud({
  telemetry,
  audioEnabled,
  navTarget,
  navAutopilot,
  navMarkerRef,
  onToggleAudio,
  onChangeVehicle,
  onSelectNavTarget,
  onToggleAutopilot,
  onExit,
  onSetControl,
}: FlightHudProps) {
  const [navOpen, setNavOpen] = useState(true);

  if (!telemetry.active) return null;

  const isAirplane = telemetry.vehicle === "airplane";
  const altRatio = isAirplane
    ? Math.min(1, telemetry.altitudeKm / AIRPLANE_CEILING_KM)
    : Math.min(1, Math.log10(Math.max(1, telemetry.altitudeKm + 1)) / 10);
  const exploredSet = new Set(telemetry.exploredIds);

  const holdProps = (key: keyof FlightControlInput) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onSetControl(key, true);
    },
    onPointerUp: () => onSetControl(key, false),
    onPointerCancel: () => onSetControl(key, false),
    onPointerLeave: () => onSetControl(key, false),
  });

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between overflow-hidden">
      {/* 60fps GPU-composited Flight Navigation Waypoint Reticle (positioned directly by SkyMap3DView) */}
      <div
        ref={navMarkerRef}
        className="pointer-events-none absolute left-0 top-0 z-10 hidden items-center gap-1.5 rounded-lg border border-cyan-400/70 bg-[#16120e]/88 px-2 py-1 text-[10px] font-medium text-cyan-100 shadow-lg"
        style={{ willChange: "transform" }}
      >
        <Crosshair className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
        <div className="flex flex-col leading-tight">
          <span data-nav-name className="font-semibold text-white">Target</span>
          <span data-nav-dist className="tabular-nums text-[9px] text-cyan-300">—</span>
        </div>
      </div>

      {/* Top compact flight telemetry bar */}
      <div className="relative z-20 flex flex-col items-center gap-1.5 px-3 pt-14 sm:pt-3">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-amber-500/35 bg-[#16120e]/90 px-3 py-1.5 text-[11px] text-slate-100 shadow-2xl sm:gap-3 sm:text-xs">
          {/* Vehicle mode toggle */}
          <div className="flex items-center gap-0.5 rounded-lg border border-[#3d342b] bg-[#211b16] p-0.5">
            <button
              type="button"
              onClick={() => onChangeVehicle("airplane")}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                isAirplane
                  ? "bg-amber-400 text-[#120f0c]"
                  : "text-slate-300 hover:bg-[#2c251e] hover:text-white"
              }`}
              title="Airplane — atmospheric flight (cannot escape gravity)"
            >
              <Plane className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Airplane</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeVehicle("starship")}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                !isAirplane
                  ? "bg-cyan-400 text-[#120f0c]"
                  : "text-slate-300 hover:bg-[#2c251e] hover:text-white"
              }`}
              title="Starship — capable of escaping gravity across the Solar System & beyond"
            >
              <Rocket className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Starship</span>
            </button>
          </div>

          <div className="h-4 w-px bg-slate-700/70" />

          {/* Readouts */}
          <div className="flex items-center gap-3 tabular-nums">
            <div>
              <span className="mr-1 text-[10px] uppercase tracking-wider text-slate-400">Alt</span>
              <span className={telemetry.atCeiling ? "font-semibold text-amber-300" : "font-semibold text-amber-300"}>
                {formatAltitude(telemetry.altitudeKm)}
              </span>
            </div>
            <div>
              <span className="mr-1 text-[10px] uppercase tracking-wider text-slate-400">Spd</span>
              <span className="font-semibold text-emerald-300">
                {formatSpeed(telemetry.speedKms, telemetry.vehicle)}
              </span>
            </div>
            <div className="hidden md:block">
              <span className="mr-1 text-[10px] uppercase tracking-wider text-slate-400">G</span>
              <span className={telemetry.escapedGravity ? "font-semibold text-cyan-300" : "font-semibold text-slate-200"}>
                {telemetry.gravityG.toFixed(telemetry.gravityG < 0.01 ? 3 : 2)}g
              </span>
            </div>
            <div className="hidden sm:block">
              <span className="mr-1 text-[10px] uppercase tracking-wider text-slate-400">HDG</span>
              <span className="font-medium text-slate-200">
                {Math.round(((telemetry.headingDeg % 360) + 360) % 360).toString().padStart(3, "0")}°
              </span>
            </div>
            <div className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-950/50 px-1.5 py-0.5 text-amber-200">
              <Trophy className="h-3 w-3 text-amber-400" />
              <span className="font-semibold">{telemetry.score.toLocaleString()}</span>
            </div>
          </div>

          <div className="h-4 w-px bg-slate-700/70" />

          {/* Nav toggle, Audio & Exit */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setNavOpen((o) => !o)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                navOpen
                  ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-200"
                  : "border-[#43392f]/70 bg-[#211b16] text-slate-300 hover:bg-[#2c251e] hover:text-white"
              }`}
              title="Toggle Solar System Flight Navigation"
            >
              <Navigation className="h-3 w-3" />
              <span className="hidden sm:inline">Nav</span>
            </button>
            <button
              type="button"
              onClick={onToggleAudio}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#43392f]/70 bg-[#211b16] text-slate-300 hover:bg-[#2c251e] hover:text-white"
              title={audioEnabled ? "Mute flight audio" : "Enable flight audio"}
              aria-label={audioEnabled ? "Mute flight audio" : "Enable flight audio"}
            >
              {audioEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/60 px-2 py-1 text-[11px] font-medium text-rose-200 transition hover:bg-rose-900/70"
              title="Exit Fly Mode (F)"
            >
              <LogOut className="h-3 w-3" />
              <span className="hidden sm:inline">Exit</span>
            </button>
          </div>
        </div>

        {/* Zone, exploration progress & active Nav lock bar */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
          <div className="flex items-center gap-2 rounded-lg border border-[#2e2720] bg-[#16120e]/85 px-2.5 py-1 text-[10px] text-slate-300">
            <span className="font-medium text-amber-200">{telemetry.zoneName}</span>
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-800 sm:w-28">
              <div
                className={`h-full transition-all duration-150 ${
                  telemetry.atCeiling
                    ? "bg-amber-400"
                    : telemetry.escapedGravity
                      ? "bg-cyan-400"
                      : "bg-amber-400"
                }`}
                style={{ width: `${Math.max(4, Math.min(100, altRatio * 100)).toFixed(1)}%` }}
              />
            </div>
            <span className="tabular-nums text-emerald-300">
              {telemetry.exploredCount}/{telemetry.totalBodies} Explored
            </span>
          </div>

          {/* Repurposed Tracking -> Active Flight Navigation Lock chip */}
          {navTarget && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/55 bg-[#16120e]/92 px-2.5 py-1 text-[10px] text-cyan-100 shadow-lg">
              <Compass className="h-3 w-3 text-cyan-300" />
              <span className="font-semibold text-white">NAV: {navTarget.name}</span>
              {telemetry.navDistanceKm !== null && (
                <span className="tabular-nums text-cyan-300">
                  {telemetry.navArrived ? "In Orbit" : formatNavDistanceKm(telemetry.navDistanceKm)}
                </span>
              )}
              {!telemetry.navArrived && telemetry.navEtaSec !== null && (
                <span className="hidden tabular-nums text-slate-400 sm:inline">
                  ETA {formatEta(telemetry.navEtaSec)}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isAirplane) onChangeVehicle("starship");
                  onToggleAutopilot();
                }}
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                  navAutopilot
                    ? "bg-cyan-400 text-[#120f0c]"
                    : "border border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25"
                }`}
                title="Toggle Autopilot steering & arrival cruise (G)"
              >
                {navAutopilot ? "Autopilot ON" : "Engage Autopilot"}
              </button>
              <button
                type="button"
                onClick={() => onSelectNavTarget(null)}
                className="rounded p-0.5 text-slate-400 hover:bg-[#2c251e] hover:text-white"
                title="Clear navigation target"
                aria-label="Clear navigation target"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {/* Gravity ceiling notice in Airplane mode */}
        {isAirplane && telemetry.atCeiling && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-amber-400/60 bg-[#16120e]/92 px-3 py-1.5 text-xs text-amber-100 shadow-xl">
            <span>Gravity Ceiling ({AIRPLANE_CEILING_KM} km) — Airplane cannot escape Earth&apos;s gravity.</span>
            <button
              type="button"
              onClick={() => onChangeVehicle("starship")}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-cyan-400 px-2.5 py-1 text-[11px] font-semibold text-[#120f0c] transition hover:bg-cyan-300"
            >
              <Rocket className="h-3 w-3" />
              Switch to Starship
            </button>
          </div>
        )}
      </div>

      {/* Left-side Solar System Navigation Panel (repurposed from object tracking) */}
      {navOpen && (
        <div className="pointer-events-auto absolute left-3 top-36 z-20 hidden w-48 flex-col overflow-hidden rounded-xl border border-[#3d342b] bg-[#16120e]/90 shadow-2xl sm:flex md:top-24">
          <div className="flex items-center justify-between border-b border-[#372f27] px-2.5 py-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-200">
              <Navigation className="h-3 w-3 text-cyan-400" />
              <span>Solar System Nav</span>
            </div>
            <button
              type="button"
              onClick={() => setNavOpen(false)}
              className="rounded p-0.5 text-slate-400 hover:bg-[#2c251e] hover:text-white"
              aria-label="Hide navigation panel"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <div className="max-h-80 overflow-y-auto p-1">
            {SOLAR_SYSTEM_BODIES.map((body) => {
              const locked = navTarget?.id === body.id;
              const visited = exploredSet.has(body.id);
              return (
                <button
                  key={body.id}
                  type="button"
                  onClick={() =>
                    onSelectNavTarget(
                      locked
                        ? null
                        : { id: body.id, name: body.name, kind: body.kind },
                    )
                  }
                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-[11px] transition ${
                    locked
                      ? "bg-cyan-500/20 text-white ring-1 ring-cyan-400/50"
                      : "text-slate-300 hover:bg-[#2c251e]/80 hover:text-white"
                  }`}
                  title={body.tagline}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: body.color }}
                    />
                    <span className={locked ? "font-semibold" : ""}>{body.name}</span>
                  </span>
                  <span className="ml-1 flex shrink-0 items-center gap-1 text-[9px] tabular-nums text-slate-400">
                    {body.realDistanceLabel}
                    {visited && <Check className="h-3 w-3 text-emerald-400" />}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="border-t border-[#372f27] px-2.5 py-1 text-[9px] text-slate-400">
            Click a world to lock Nav · G Autopilot
          </div>
        </div>
      )}

      {/* Center subtle artificial horizon / flight reticle */}
      <div className="relative flex flex-1 items-center justify-center">
        <svg
          width="180"
          height="110"
          viewBox="0 0 180 110"
          className="opacity-55"
          style={{
            transform: `rotate(${(-telemetry.rollDeg * 0.45).toFixed(1)}deg)`,
          }}
        >
          <line
            x1="28"
            y1="55"
            x2="72"
            y2="55"
            stroke={navAutopilot ? "#22d3ee" : isAirplane ? "#fbbf24" : "#38bdf8"}
            strokeWidth="1.2"
          />
          <line
            x1="108"
            y1="55"
            x2="152"
            y2="55"
            stroke={navAutopilot ? "#22d3ee" : isAirplane ? "#fbbf24" : "#38bdf8"}
            strokeWidth="1.2"
          />
          <line
            x1="72"
            y1="55"
            x2="72"
            y2="61"
            stroke={navAutopilot ? "#22d3ee" : isAirplane ? "#fbbf24" : "#38bdf8"}
            strokeWidth="1.2"
          />
          <line
            x1="108"
            y1="55"
            x2="108"
            y2="61"
            stroke={navAutopilot ? "#22d3ee" : isAirplane ? "#fbbf24" : "#38bdf8"}
            strokeWidth="1.2"
          />
          <circle
            cx="90"
            cy="55"
            r="3"
            fill="none"
            stroke={navAutopilot ? "#22d3ee" : isAirplane ? "#fbbf24" : "#38bdf8"}
            strokeWidth="1.2"
          />
          <line x1="64" y1="31" x2="78" y2="31" stroke="rgba(226,232,240,0.45)" strokeWidth="1" />
          <line x1="102" y1="31" x2="116" y2="31" stroke="rgba(226,232,240,0.45)" strokeWidth="1" />
          <line x1="64" y1="79" x2="78" y2="79" stroke="rgba(226,232,240,0.45)" strokeWidth="1" />
          <line x1="102" y1="79" x2="116" y2="79" stroke="rgba(226,232,240,0.45)" strokeWidth="1" />
        </svg>
      </div>

      {/* Bottom compact flight controls */}
      <div className="mb-4 flex items-end justify-between px-3 sm:mb-6">
        {/* Left steer / pitch pad */}
        <div className="pointer-events-auto grid grid-cols-3 gap-1 rounded-xl border border-[#3d342b] bg-[#16120e]/85 p-1">
          <div />
          <button
            type="button"
            {...holdProps("pitchUp")}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#211b16] text-slate-200 active:bg-amber-500 active:text-[#120f0c]"
            title="Climb (W / ↑)"
            aria-label="Climb"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <div />
          <button
            type="button"
            {...holdProps("turnLeft")}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#211b16] text-slate-200 active:bg-amber-500 active:text-[#120f0c]"
            title="Turn left (A / ←)"
            aria-label="Turn left"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            {...holdProps("pitchDown")}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#211b16] text-slate-200 active:bg-amber-500 active:text-[#120f0c]"
            title="Dive (S / ↓)"
            aria-label="Dive"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            {...holdProps("turnRight")}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#211b16] text-slate-200 active:bg-amber-500 active:text-[#120f0c]"
            title="Turn right (D / →)"
            aria-label="Turn right"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Center hint + mobile compact planet selector */}
        <div className="flex flex-col items-center gap-1">
          {navOpen && (
            <div className="pointer-events-auto flex max-w-[210px] items-center gap-1 overflow-x-auto rounded-lg border border-[#3d342b] bg-[#16120e]/90 p-1 sm:hidden">
              {SOLAR_SYSTEM_BODIES.map((body) => {
                const locked = navTarget?.id === body.id;
                return (
                  <button
                    key={body.id}
                    type="button"
                    onClick={() =>
                      onSelectNavTarget(
                        locked ? null : { id: body.id, name: body.name, kind: body.kind },
                      )
                    }
                    className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-medium ${
                      locked
                        ? "bg-cyan-400 text-[#120f0c]"
                        : "bg-[#211b16] text-slate-300"
                    }`}
                  >
                    {body.name}
                  </button>
                );
              })}
            </div>
          )}
          <div className="hidden rounded-lg border border-[#372f27]/70 bg-[#16120e]/75 px-2.5 py-1 text-[10px] text-slate-400 md:block">
            WASD steer · E/Q throttle · Shift {isAirplane ? "burn" : "warp"} · G autopilot · V vehicle · F exit
          </div>
        </div>

        {/* Right throttle & boost */}
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[#3d342b] bg-[#16120e]/85 p-1">
          <div className="flex flex-col gap-1">
            <button
              type="button"
              {...holdProps("throttleUp")}
              className="flex h-7 items-center gap-1 rounded-lg bg-[#211b16] px-2 text-[11px] font-medium text-emerald-300 active:bg-emerald-500 active:text-[#120f0c]"
              title="Increase throttle (E)"
            >
              <Gauge className="h-3 w-3" />+
            </button>
            <button
              type="button"
              {...holdProps("throttleDown")}
              className="flex h-7 items-center gap-1 rounded-lg bg-[#211b16] px-2 text-[11px] font-medium text-slate-300 active:bg-slate-600"
              title="Decrease throttle (Q)"
            >
              <Gauge className="h-3 w-3" />-
            </button>
          </div>
          <button
            type="button"
            {...holdProps("boost")}
            className={`flex h-15 flex-col items-center justify-center rounded-lg px-2.5 text-[10px] font-semibold transition ${
              isAirplane
                ? "bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/50 active:bg-amber-400 active:text-[#120f0c]"
                : "bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50 active:bg-cyan-400 active:text-[#120f0c]"
            }`}
            title={isAirplane ? "Afterburner (Shift)" : "Warp Boost (Shift)"}
          >
            <Flame className="mb-0.5 h-4 w-4" />
            {isAirplane ? "Burn" : "Warp"}
          </button>
        </div>
      </div>
    </div>
  );
}
