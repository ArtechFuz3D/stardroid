import { ArrowLeft, Compass, ExternalLink, Scale, Sparkles, Telescope } from "lucide-react";

interface CreditsPageProps {
  onBack: () => void;
}

const DATA_CREDITS = [
  {
    title: "NASA / ESA / Hubble / JPL",
    role: "Planetary, lunar, solar, and deep-sky imagery alongside low-precision orbital element foundations.",
  },
  {
    title: "ESA Gaia EDR3",
    role: "Inspirational reference for the built-in equirectangular galactic flux sky dome.",
  },
  {
    title: "International Astronomical Union (IAU)",
    role: "Constellation designations, boundaries, and celestial artwork catalog references.",
  },
  {
    title: "Open-Meteo",
    role: "Keyless hourly cloud-cover forecasts and place-name geocoding for observatory locations.",
    url: "https://open-meteo.com/",
  },
];

const TECH_CREDITS = [
  { name: "React 19 & TypeScript", detail: "Application interface and strict type safety" },
  { name: "Three.js", detail: "Real-time 3D WebGL sky dome, dual-layer HDRI, and Solar System flight" },
  { name: "Vite & Express", detail: "Development tooling, bundling, and local API proxy" },
  { name: "Tailwind CSS", detail: "Design tokens and responsive layout system" },
  { name: "Lucide Icons", detail: "Crisp monochrome iconography" },
  { name: "Google Fonts", detail: "Cormorant Garamond, Plus Jakarta Sans, Cinzel, DM Sans & JetBrains Mono" },
];

export function CreditsPage({ onBack }: CreditsPageProps) {
  return (
    <div className="min-h-screen bg-[#faf7f2] text-[#1c1814]">
      {/* Minimal header returning cleanly to the landing page */}
      <header className="sticky top-0 z-40 border-b border-[#e3dace]/80 bg-[#faf7f2]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-6 py-4">
          <button
            type="button"
            onClick={onBack}
            className="font-display whitespace-nowrap text-2xl font-semibold tracking-tight text-[#1c1814] transition-colors hover:text-[#b45309]"
          >
            Meridian
          </button>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#d6cabb] bg-[#f4efe7] px-3.5 py-2 text-xs font-semibold text-[#3f372e] transition-colors hover:border-[#b45309]/50 hover:text-[#1c1814]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-14 sm:py-20">
        {/* Intro */}
        <section className="border-b border-[#e3dace] pb-12">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#b45309]">
            Provenance &amp; Acknowledgments
          </p>
          <h1 className="font-display mt-3 text-4xl font-semibold leading-[1.08] tracking-tight text-[#1c1814] sm:text-5xl">
            Credits &amp; Open-Source Heritage
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#5c5145]">
            <strong className="font-semibold text-[#1c1814]">Meridian Atlas</strong> is an
            independent, rebranded web planetarium built with gratitude upon decades of open-source
            astronomy software and publicly funded space science.
          </p>
        </section>

        {/* Original Project Credit */}
        <section className="border-b border-[#e3dace] py-12">
          <div className="flex items-center gap-2.5 text-[#b45309]">
            <Compass className="h-5 w-5" />
            <h2 className="font-display text-2xl font-semibold text-[#1c1814] sm:text-3xl">
              Original Open-Source Project
            </h2>
          </div>

          <div className="mt-6 rounded-2xl border border-[#dfd5c7] bg-[#f3ede3] p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#1c1814]">
                  Sky Map (Stardroid)
                </h3>
                <p className="mt-1 text-xs font-medium text-[#786c5e]">
                  Originally launched as Google Sky Map (2009) · Open-sourced in 2011 · Maintained by
                  the Sky Map Team &amp; Penterakt LLC
                </p>
              </div>
              <a
                href="https://github.com/sky-map-team/stardroid"
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#cfc2b2] bg-[#faf7f2] px-3.5 py-2 text-xs font-semibold text-[#1c1814] transition-colors hover:border-[#b45309] hover:text-[#b45309]"
              >
                Upstream Repository
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <p className="mt-5 text-sm leading-relaxed text-[#4f453b]">
              Meridian Atlas adapts core astronomical time and orbital calculation helpers, star and
              constellation catalog structures, Messier/deep-sky object descriptions, and public
              celestial imagery originally curated in the open-source{" "}
              <code className="whitespace-nowrap rounded bg-[#e7dfd3] px-1.5 py-0.5 text-xs text-[#1c1814]">
                stardroid-v1
              </code>{" "}
              module. We deeply thank the original creators, Google&apos;s Open Source Programs
              Office, the Sky Map Team, Penterakt LLC, and every community contributor who kept
              that project alive for over fifteen years.
            </p>

            <div className="mt-5 rounded-xl border border-[#d6c8b6] bg-[#faf7f2] px-4 py-3.5 text-xs leading-relaxed text-[#5c5145]">
              <strong className="font-semibold text-[#1c1814]">Independence Notice:</strong>{" "}
              Meridian Atlas is an independent derivative web application and is{" "}
              <strong>not</strong> affiliated with, endorsed by, published by, or supported by
              Penterakt LLC, Google LLC, or the official Sky Map mobile apps. All user-facing
              branding, name, interface design, and generated editorial artwork belong exclusively
              to Meridian Atlas&apos;s independent identity.
            </div>
          </div>
        </section>

        {/* Licensing */}
        <section className="border-b border-[#e3dace] py-12">
          <div className="flex items-center gap-2.5 text-[#b45309]">
            <Scale className="h-5 w-5" />
            <h2 className="font-display text-2xl font-semibold text-[#1c1814] sm:text-3xl">
              Licensing &amp; Compliance
            </h2>
          </div>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div className="rounded-xl border border-[#e3dace] bg-[#f7f2ea] p-5">
              <h3 className="text-sm font-semibold text-[#1c1814]">Apache License, Version 2.0</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#5c5145]">
                Applies to the upstream legacy{" "}
                <code className="text-[#1c1814]">stardroid-v1/</code> reference codebase, including
                preserved copyright headers and original astronomical formulas adapted for the web.
              </p>
            </div>
            <div className="rounded-xl border border-[#e3dace] bg-[#f7f2ea] p-5">
              <h3 className="text-sm font-semibold text-[#1c1814]">
                GNU General Public License v3.0
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#5c5145]">
                Applies to the combined Meridian Atlas distribution and repository as a whole,
                honoring the copyleft licensing terms of the upstream project.
              </p>
            </div>
          </div>
        </section>

        {/* Scientific Data & APIs */}
        <section className="border-b border-[#e3dace] py-12">
          <div className="flex items-center gap-2.5 text-[#b45309]">
            <Telescope className="h-5 w-5" />
            <h2 className="font-display text-2xl font-semibold text-[#1c1814] sm:text-3xl">
              Astronomical Data &amp; Open Services
            </h2>
          </div>

          <div className="mt-6 divide-y divide-[#e3dace] rounded-2xl border border-[#e3dace] bg-[#f7f2ea]">
            {DATA_CREDITS.map((item) => (
              <div
                key={item.title}
                className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center sm:gap-6"
              >
                <div>
                  <h3 className="text-sm font-semibold text-[#1c1814]">{item.title}</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#5c5145]">{item.role}</p>
                </div>
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-[#b45309] hover:underline"
                  >
                    Visit
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Built With */}
        <section className="pt-12">
          <div className="flex items-center gap-2.5 text-[#b45309]">
            <Sparkles className="h-5 w-5" />
            <h2 className="font-display text-2xl font-semibold text-[#1c1814] sm:text-3xl">
              Web Platform &amp; Craft
            </h2>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {TECH_CREDITS.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-[#e3dace] bg-[#f7f2ea] px-4 py-3.5"
              >
                <div className="text-xs font-semibold text-[#1c1814]">{item.name}</div>
                <div className="mt-0.5 text-xs text-[#695d4f]">{item.detail}</div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#e3dace] bg-[#f1ebe1]">
        <div className="mx-auto flex max-w-4xl flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-[#61574b] sm:flex-row sm:items-center">
          <p>
            <span className="font-display text-base font-semibold text-[#1c1814]">Meridian</span>{" "}
            Atlas — Independent open-source web planetarium.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="font-medium text-[#b45309] transition-colors hover:underline"
          >
            Return to Home
          </button>
        </div>
      </footer>
    </div>
  );
}
