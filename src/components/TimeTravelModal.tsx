import { useEffect, useState } from "react";
import { CalendarClock, X } from "lucide-react";
import { TIME_TRAVEL_PRESETS } from "../lib/events";

interface TimeTravelModalProps {
  open: boolean;
  onClose: () => void;
  currentTime: Date;
  onJumpToTime: (next: Date) => void;
}

export function TimeTravelModal({
  open,
  onClose,
  currentTime,
  onJumpToTime,
}: TimeTravelModalProps) {
  const toLocalInput = (d: Date) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  const [customValue, setCustomValue] = useState(() => toLocalInput(currentTime));

  useEffect(() => {
    if (open) {
      setCustomValue(toLocalInput(currentTime));
    }
  }, [open, currentTime]);

  if (!open) return null;

  const handleGoCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = new Date(customValue);
    if (Number.isNaN(parsed.getTime())) return;
    onJumpToTime(parsed);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Time Travel Presets"
    >
      <div
        className="flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#3d342b] bg-[#16120e] text-[#f6f1e9] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#2e2720] px-5 py-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#faf7f2]">
              Time Travel
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#b8ac9b] hover:bg-[#2c251e] hover:text-white"
            aria-label="Close time travel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <form
            onSubmit={handleGoCustom}
            className="flex flex-wrap items-end gap-2 rounded-xl border border-[#2e2720] bg-[#1f1a15] p-3.5"
          >
            <label className="min-w-[200px] flex-1">
              <span className="mb-1 block text-xs font-medium text-[#b8ac9b]">
                Choose Date &amp; Time (1900–2100)
              </span>
              <input
                type="datetime-local"
                value={customValue}
                min="1900-01-01T00:00"
                max="2100-12-31T23:59"
                onChange={(e) => setCustomValue(e.target.value)}
                className="tabular-nums w-full rounded-lg border border-[#3d342b] bg-[#16120e] px-3 py-2 text-xs text-[#faf7f2] focus:border-amber-500 focus:outline-none"
              />
            </label>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-[#120f0c] transition hover:bg-amber-400"
            >
              Go!
            </button>
          </form>

          <div>
            <p className="mb-2 text-xs font-medium text-[#9e9181]">Astronomical Event Presets</p>
            <div className="space-y-1.5">
              {TIME_TRAVEL_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onJumpToTime(preset.isoUtc ? new Date(preset.isoUtc) : new Date());
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#2e2720] bg-[#1f1a15] px-3.5 py-2.5 text-left transition hover:border-amber-500/50 hover:bg-[#26201a]"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#faf7f2]">{preset.label}</div>
                    <div className="mt-0.5 text-[11px] text-[#9e9181]">{preset.subtitle}</div>
                  </div>
                  <span className="tabular-nums ml-3 shrink-0 text-[10px] font-medium text-amber-300">
                    {preset.isoUtc ? preset.isoUtc.slice(0, 10) : "NOW"}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
