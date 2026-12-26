import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { CatalogObject, SelectedObject } from "../types";

interface CatalogViewProps {
  catalog: Record<string, CatalogObject>;
  onSelectObject: (obj: SelectedObject) => void;
}

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "planet", label: "Planets" },
  { id: "moon", label: "Moons" },
  { id: "star", label: "Stars" },
  { id: "constellation", label: "Constellations" },
  { id: "galaxy", label: "Galaxies" },
  { id: "nebula", label: "Nebulae" },
  { id: "cluster", label: "Clusters" },
  { id: "meteor_shower", label: "Meteor Showers" },
  { id: "black_hole", label: "Black Holes" },
];

export function CatalogView({ catalog, onSelectObject }: CatalogViewProps) {
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(catalog)
      .filter((item) => {
        if (category !== "all") {
          if (category === "planet") {
            if (item.type !== "planet" && item.type !== "dwarf_planet") return false;
          } else if (item.type !== category) {
            return false;
          }
        }
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.type.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [catalog, category, query]);

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Celestial Object Catalog</h1>
          <p className="mt-1 text-sm text-slate-400">
            {items.length} of {Object.keys(catalog).length} objects loaded from Stardroid&apos;s{" "}
            <code className="text-sky-300">object_info.json</code> and NASA/ESA/IAU archives.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter objects..."
            className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2 pl-9 pr-8 text-sm text-slate-100 placeholder-slate-400 focus:border-sky-500 focus:outline-none"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              aria-label="Clear filter"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setCategory(cat.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              category === cat.id
                ? "bg-sky-500 text-slate-950"
                : "border border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800"
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <button
            key={item.id}
            onClick={() =>
              onSelectObject({
                id: item.id,
                name: item.name,
                ra: item.ra,
                dec: item.dec,
                type: item.type,
              })
            }
            className="group flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 text-left transition hover:border-sky-500/50 hover:bg-slate-900"
          >
            <div className="relative h-40 w-full overflow-hidden bg-black">
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 to-slate-950 text-xs uppercase tracking-widest text-slate-600">
                  {item.type.replace(/_/g, " ")}
                </div>
              )}
              <span className="absolute left-2.5 top-2.5 rounded bg-black/70 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-sky-300 backdrop-blur-sm">
                {item.type.replace(/_/g, " ")}
              </span>
            </div>
            <div className="flex flex-1 flex-col p-4">
              <h3 className="text-base font-semibold text-white">{item.name}</h3>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400">
                {item.description || "Click to inspect astronomical details."}
              </p>
              {(item.distance || item.magnitude) && (
                <div className="tabular-nums mt-auto flex items-center gap-3 pt-3 text-[11px] text-slate-500">
                  {item.distance && <span>{item.distance}</span>}
                  {item.magnitude && <span>Mag {item.magnitude}</span>}
                </div>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
