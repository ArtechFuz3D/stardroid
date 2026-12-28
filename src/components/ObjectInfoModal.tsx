import { Compass, Crosshair, Rocket, Sparkles, X } from "lucide-react";
import type { CatalogObject, RetrogradeInfo, SelectedObject } from "../types";
import { formatDec, formatRa, lunarPhaseLabel, meanSiderealTime, raDecToAltAz } from "../lib/astronomy";
import { formatZodiacPos } from "../lib/astrology";

interface ObjectInfoModalProps {
  selected: SelectedObject;
  catalogEntry: CatalogObject | null;
  observerLat: number;
  observerLon: number;
  time: Date;
  moonPhaseAngle?: number;
  retrogradeInfo?: RetrogradeInfo | null;
  isTracked?: boolean;
  onToggleTrack?: (obj: SelectedObject) => void;
  onFlyTo?: (obj: SelectedObject) => void;
  onClose: () => void;
  onLocate?: (ra: number, dec: number) => void;
}

const TYPE_LABELS: Record<string, string> = {
  star: "Star",
  moon: "Moon",
  planet: "Planet",
  dwarf_planet: "Dwarf Planet",
  nebula: "Nebula",
  cluster: "Star Cluster",
  galaxy: "Galaxy",
  constellation: "Constellation",
  black_hole: "Black Hole",
  meteor_shower: "Meteor Shower",
  other: "Celestial Object",
};

export function ObjectInfoModal({
  selected,
  catalogEntry,
  observerLat,
  observerLon,
  time,
  moonPhaseAngle,
  retrogradeInfo,
  isTracked = false,
  onToggleTrack,
  onFlyTo,
  onClose,
  onLocate,
}: ObjectInfoModalProps) {
  const ra = selected.ra ?? catalogEntry?.ra ?? null;
  const dec = selected.dec ?? catalogEntry?.dec ?? null;
  const lst = meanSiderealTime(time, observerLon);
  const altAz = ra !== null && dec !== null ? raDecToAltAz(ra, dec, lst, observerLat) : null;
  const displayType = TYPE_LABELS[catalogEntry?.type ?? selected.type ?? "other"] ?? "Celestial Object";

  const stats: { label: string; value: string }[] = [];
  if (retrogradeInfo) {
    stats.push({
      label: "Daily Motion",
      value: `${retrogradeInfo.dailySpeedDeg >= 0 ? "+" : ""}${retrogradeInfo.dailySpeedDeg.toFixed(3)}° / day`,
    });
    stats.push({
      label: "Tropical Zodiac",
      value: formatZodiacPos(
        retrogradeInfo.tropicalSymbol,
        retrogradeInfo.tropicalSign,
        retrogradeInfo.tropicalDegree,
      ),
    });
    stats.push({
      label: "Sidereal (Lahiri)",
      value: formatZodiacPos(
        retrogradeInfo.siderealSymbol,
        retrogradeInfo.siderealSign,
        retrogradeInfo.siderealDegree,
      ),
    });
  }
  if (catalogEntry?.distance) stats.push({ label: "Distance", value: catalogEntry.distance });
  if (catalogEntry?.size) stats.push({ label: "Size", value: catalogEntry.size });
  if (catalogEntry?.mass) stats.push({ label: "Mass", value: catalogEntry.mass });
  if (catalogEntry?.magnitude) stats.push({ label: "Magnitude", value: catalogEntry.magnitude });
  if (catalogEntry?.spectralClass)
    stats.push({ label: "Spectral Class", value: catalogEntry.spectralClass });
  if (selected.id === "moon" && moonPhaseAngle !== undefined) {
    stats.push({ label: "Phase", value: lunarPhaseLabel(moonPhaseAngle) });
  }
  if (ra !== null && dec !== null) {
    stats.push({ label: "RA / Dec", value: `${formatRa(ra)} · ${formatDec(dec)}` });
  }
  if (altAz) {
    stats.push({
      label: "Alt / Az",
      value: `${altAz.alt.toFixed(1)}° · ${altAz.az.toFixed(0)}° ${altAz.alt >= 0 ? "(Above horizon)" : "(Below horizon)"}`,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={catalogEntry?.name ?? selected.name}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#3d342b] bg-[#16120e]/95 shadow-2xl"
        style={{ fontFamily: "var(--app-font-family)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-slate-200 transition hover:bg-[#2c251e] hover:text-white"
          aria-label="Close object info"
        >
          <X className="h-4 w-4" />
        </button>

        {catalogEntry?.imageUrl && (
          <div className="relative h-56 w-full overflow-hidden rounded-t-2xl bg-black">
            <img
              src={catalogEntry.imageUrl}
              alt={catalogEntry.name}
              className="h-full w-full object-contain"
              loading="eager"
            />
            {catalogEntry.imageCredit && (
              <span className="absolute bottom-2 right-2 rounded bg-black/75 px-2 py-0.5 text-[11px] text-slate-300">
                Credit: {catalogEntry.imageCredit}
              </span>
            )}
          </div>
        )}

        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-amber-400">
                {displayType}
              </p>
              <h2 className="mt-0.5 text-2xl font-semibold text-white">
                {catalogEntry?.name ?? selected.name}
              </h2>
            </div>

            {retrogradeInfo && (
              <div
                className={`mt-1 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                  retrogradeInfo.status === "retrograde"
                    ? "border-rose-500/50 bg-rose-500/15 text-rose-200"
                    : retrogradeInfo.status === "stationary"
                      ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                      : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                }`}
              >
                <span>
                  {retrogradeInfo.status === "retrograde"
                    ? "℞ Retrograde"
                    : retrogradeInfo.status === "stationary"
                      ? "S Stationary"
                      : "D Direct"}
                </span>
              </div>
            )}
          </div>

          {catalogEntry?.description && (
            <p className="text-sm leading-relaxed text-slate-300">{catalogEntry.description}</p>
          )}

          {catalogEntry?.funFact && (
            <div className="flex gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm text-amber-100">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <p>{catalogEntry.funFact}</p>
            </div>
          )}

          {stats.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5">
              {stats.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-[#372f27] bg-[#211b16]/75 px-3 py-2"
                >
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                    {item.label}
                  </div>
                  <div className="tabular-nums mt-0.5 text-sm text-slate-100">{item.value}</div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {onToggleTrack && (ra !== null || selected.type === "planet" || selected.type === "moon") && (
              <button
                onClick={() => {
                  onToggleTrack({
                    ...selected,
                    ra,
                    dec,
                  });
                  onClose();
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-medium transition ${
                  isTracked
                    ? "border-amber-500/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
                    : "border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                }`}
              >
                <Crosshair className="h-4 w-4" />
                {isTracked ? "Stop Tracking" : "Track Object"}
              </button>
            )}
            {onFlyTo && (ra !== null || selected.type === "planet" || selected.type === "moon" || selected.type === "dwarf_planet") && (
              <button
                onClick={() => {
                  onFlyTo({
                    ...selected,
                    ra,
                    dec,
                  });
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/55 bg-cyan-500/20 px-3.5 py-2 text-sm font-medium text-cyan-200 transition hover:bg-cyan-500/30"
              >
                <Rocket className="h-4 w-4" />
                Fly To
              </button>
            )}
            {onLocate && ra !== null && dec !== null && (
              <button
                onClick={() => {
                  onLocate(ra, dec);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-sm font-medium text-[#120f0c] transition hover:bg-amber-400"
              >
                <Compass className="h-4 w-4" />
                Locate on Sky
              </button>
            )}
            <button
              onClick={onClose}
              className="rounded-lg border border-[#43392f] bg-[#211b16] px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:bg-[#2c251e]"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
