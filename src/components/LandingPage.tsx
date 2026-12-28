import { useState } from "react";
import { ArrowRight, ArrowUpRight, Compass, MapPin } from "lucide-react";
import { PRESET_LOCATIONS, type AppTab, type ObserverLocation } from "../types";
import heroAtacamaImg from "../assets/images/hero_atacama_observatory_1798457817011.jpg";
import tourSolarImg from "../assets/images/tour_solar_system_1798457818277.jpg";
import tourCalendarImg from "../assets/images/tour_astrology_calendar_1798457818291.jpg";
import tourObservatoryImg from "../assets/images/tour_desert_observatory_1798457818441.jpg";
import tourDeepSkyImg from "../assets/images/tour_deep_sky_expedition_1798457818592.jpg";

export interface TourLaunchOptions {
  tab?: AppTab;
  viewMode?: "3d" | "2d";
  flyMode?: boolean;
  sepiaOverlay?: boolean;
  location?: ObserverLocation;
}

interface LandingPageProps {
  onLaunch: (opts?: TourLaunchOptions) => void;
  onOpenCredits: () => void;
  leaving?: boolean;
  entering?: boolean;
}

interface TourCardData {
  id: string;
  chapter: string;
  kicker: string;
  title: string;
  summary: string;
  detail: string;
  cta: string;
  image: string;
  alt: string;
  span: "wide" | "narrow";
  fallbackGradient: string;
  launch: TourLaunchOptions;
}

const TOUR_CARDS: TourCardData[] = [
  {
    id: "solar-flight",
    chapter: "01",
    kicker: "3D Starship Expedition · 11 Worlds",
    title: "Grand Solar System Flight",
    summary:
      "Depart Earth’s atmosphere, engage autopilot past the asteroid belt, and orbit Saturn’s rings with live distance, heading, and discovery tracking.",
    detail: "Sun · Mercury · Venus · Mars · Jupiter · Saturn · Uranus · Neptune · Pluto",
    cta: "Board Starship",
    image: tourSolarImg,
    alt: "Golden Saturn rings illuminated by distant sunlight with an exploration craft passing nearby",
    span: "wide",
    fallbackGradient: "from-[#2c2116] via-[#1c1610] to-[#0f0c09]",
    launch: { tab: "sky", viewMode: "3d", flyMode: true },
  },
  {
    id: "calendar-trail",
    chapter: "02",
    kicker: "Historical Overlay · 4 Systems",
    title: "Retrograde & Zodiac Trail",
    summary:
      "Lay translucent sepia sky wheels over real-time planets to compare Tropical, Sidereal, Chinese, and Mayan positions alongside retrograde stations.",
    detail: "4 calendar systems",
    cta: "Open Calendar View",
    image: tourCalendarImg,
    alt: "Antique brass armillary sphere beside a sepia star atlas and compass on a dark walnut desk",
    span: "narrow",
    fallbackGradient: "from-[#352618] via-[#21180f] to-[#120d08]",
    launch: { tab: "sky", viewMode: "3d", sepiaOverlay: true },
  },
  {
    id: "observatory-skies",
    chapter: "03",
    kicker: "Weather & Seeing · Hourly Forecast",
    title: "Mountain Observatory Skies",
    summary:
      "Check cloud cover, transparency, and prime stargazing windows before choosing your viewpoint across world-renowned dark-sky peaks.",
    detail: "Hourly clarity forecast",
    cta: "Check Cloud Forecast",
    image: tourObservatoryImg,
    alt: "White astronomical observatory domes on a high volcanic ridge above twilight clouds",
    span: "narrow",
    fallbackGradient: "from-[#2b241d] via-[#1d1814] to-[#110e0b]",
    launch: { tab: "clouds" },
  },
  {
    id: "deep-sky",
    chapter: "04",
    kicker: "Catalog Archive · 110 Messier Objects",
    title: "Deep-Sky Messier Expedition",
    summary:
      "Browse nebulae, globular clusters, and spiral galaxies inside our curated field catalog, then slew directly to any coordinate in 3D or 2D.",
    detail: "Galaxies · Nebulae · Star clusters",
    cta: "Explore Catalog",
    image: tourDeepSkyImg,
    alt: "Spiral galaxy glowing with warm gold and amber nebulae across deep star-filled space",
    span: "wide",
    fallbackGradient: "from-[#2d1f15] via-[#1c1510] to-[#0f0c09]",
    launch: { tab: "catalog" },
  },
];

const DESTINATIONS: {
  name: string;
  region: string;
  note: string;
  altitude: string;
  presetName: string;
}[] = [
  {
    name: "Atacama Desert",
    region: "Chile",
    note: "Dry high-altitude plateau with exceptional southern Milky Way clarity.",
    altitude: "2,400 m",
    presetName: "Atacama, Chile",
  },
  {
    name: "Mauna Kea",
    region: "Hawaii",
    note: "Sub-alpine summit rising cleanly above Pacific marine cloud layers.",
    altitude: "4,207 m",
    presetName: "Mauna Kea, Hawaii",
  },
  {
    name: "Roque de los Muchachos",
    region: "La Palma, Spain",
    note: "Protected Atlantic sky reserve prized for steady astronomical seeing.",
    altitude: "2,396 m",
    presetName: "La Palma, Spain",
  },
  {
    name: "Tokyo & Northern Sky",
    region: "Japan",
    note: "Compare urban horizon views with seasonal northern constellations.",
    altitude: "40 m",
    presetName: "Tokyo, Japan",
  },
  {
    name: "Sydney Harbour",
    region: "Australia",
    note: "Track the Southern Cross, Magellanic Clouds, and high zenith planets.",
    altitude: "25 m",
    presetName: "Sydney, Australia",
  },
  {
    name: "Royal Greenwich Meridian",
    region: "London, UK",
    note: "Begin at zero degrees longitude and time-lapse across centuries.",
    altitude: "47 m",
    presetName: "London, UK",
  },
];

const CHAPTER_HIGHLIGHTS = [
  {
    num: "01.",
    title: "Live Ephemeris & Voice Briefings",
    body: "Track real-time planetary longitudes, retrograde stations, and horizon crossings with optional cost-free spoken summaries.",
  },
  {
    num: "02.",
    title: "Seamless 3D Dome & 2D Star Charts",
    body: "Move effortlessly between an HDRI-lit 3D sky dome blended over a twilight horizon and crisp stereographic 2D charts.",
  },
  {
    num: "03.",
    title: "Interactive Flight & Weather Planning",
    body: "Pilot an atmospheric plane or interplanetary starship across 11 worlds, paired with hourly cloud forecasts at every destination.",
  },
];

function ResilientImage({
  src,
  alt,
  className,
  fallbackGradient,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackGradient: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${fallbackGradient} ${className ?? ""}`}
        role="img"
        aria-label={alt}
      >
        <Compass className="h-10 w-10 text-amber-400/50" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function LandingPage({
  onLaunch,
  onOpenCredits,
  leaving = false,
  entering = false,
}: LandingPageProps) {
  const animClass = leaving ? "anim-landing-out pointer-events-none" : entering ? "anim-landing-in" : "";

  const handleJumpDestination = (presetName: string) => {
    const found = PRESET_LOCATIONS.find((p) => p.name === presetName);
    onLaunch({ tab: "sky", viewMode: "3d", location: found });
  };

  return (
    <div className={`min-h-screen overflow-x-hidden bg-[#faf7f2] text-[#1c1814] ${animClass}`}>
      {/* Clean 3-zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#e3dace]/80 bg-[#faf7f2]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display whitespace-nowrap shrink-0 text-2xl font-semibold tracking-tight text-[#1c1814]"
          >
            Meridian
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#5c5145] md:flex">
            <a
              href="#tours"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#b45309]"
            >
              Tours
            </a>
            <a
              href="#destinations"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#b45309]"
            >
              Destinations
            </a>
            <a
              href="#observatories"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#b45309]"
            >
              Observatories
            </a>
            <button
              type="button"
              onClick={() => onLaunch({ tab: "clouds" })}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#b45309]"
            >
              Weather
            </button>
          </nav>

          <button
            type="button"
            onClick={() => onLaunch({ tab: "sky", viewMode: "3d" })}
            className="whitespace-nowrap shrink-0 rounded-lg bg-[#b45309] px-4 py-2 text-xs font-semibold text-[#faf7f2] transition-colors hover:bg-[#92400e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b45309] sm:text-sm"
          >
            Launch Atlas
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="relative min-h-[78vh] w-full overflow-hidden bg-[#120f0c]">
        <ResilientImage
          src={heroAtacamaImg}
          alt="Atacama desert open-air observatory terrace illuminated by warm lanterns under the Milky Way"
          fallbackGradient="from-[#2b1f15] via-[#17120e] to-[#0e0b09]"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#120f0c]/90 via-[#120f0c]/45 to-[#120f0c]/25"
          aria-hidden="true"
        />
        <div className="relative mx-auto flex min-h-[78vh] max-w-6xl flex-col justify-end px-6 pb-16 pt-28 md:pb-24">
          <div className="max-w-2xl">
            <p className="mb-3 text-xs font-medium tracking-wide text-[#fcd34d]">
              Interactive Celestial Atlas · Atacama to Saturn
            </p>
            <h1 className="font-display text-balance text-[clamp(2.6rem,5.2vw,4.4rem)] font-semibold leading-[1.06] tracking-tight text-[#faf7f2]">
              Chart the skies above every meridian
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#e6dfd3] sm:text-lg">
              Plan dark-sky evenings around the globe, compare live planetary retrogrades against
              historical calendars, and fly freely through a sunlit 3D solar system.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => onLaunch({ tab: "sky", viewMode: "3d" })}
                className="inline-flex items-center gap-2 rounded-lg bg-[#f59e0b] px-6 py-3 text-sm font-semibold text-[#120f0c] transition-colors hover:bg-[#fbbf24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b]"
              >
                Launch Atlas
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#tours"
                className="inline-flex items-center gap-1.5 border-b border-[#e6dfd3]/60 pb-0.5 text-sm font-medium text-[#faf7f2] transition-colors hover:border-[#fbbf24] hover:text-[#fbbf24]"
              >
                Browse guided tours
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Curated Tour Itineraries (Asymmetric Travel Bento Grid on Alabaster Canvas) */}
      <section id="tours" className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <div className="mb-12 flex flex-col justify-between gap-4 border-b border-[#e3dace] pb-6 md:flex-row md:items-end">
          <div className="max-w-xl">
            <p className="mb-2 text-xs font-medium text-[#b45309]">Curated Itineraries</p>
            <h2 className="font-display text-balance text-3xl font-semibold tracking-tight text-[#1c1814] sm:text-4xl">
              Choose your celestial route
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-[#61574b]">
            Every itinerary opens directly inside the live workspace, pre-configured for the view.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {TOUR_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onLaunch(card.launch)}
              className={`group flex flex-col overflow-hidden rounded-xl border border-[#e3dace] bg-white text-left transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b45309] ${
                card.span === "wide" ? "md:col-span-2" : "md:col-span-1"
              }`}
            >
              <div
                className={`relative w-full overflow-hidden bg-[#1b1713] ${
                  card.span === "wide" ? "aspect-[16/9]" : "aspect-[4/3]"
                }`}
              >
                <ResilientImage
                  src={card.image}
                  alt={card.alt}
                  fallbackGradient={card.fallbackGradient}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>

              <div className="flex flex-1 flex-col justify-between p-6">
                <div>
                  <div className="mb-2 flex items-center gap-2 text-xs text-[#61574b]">
                    <span className="tabular-nums font-medium text-[#b45309]">{card.chapter}</span>
                    <span aria-hidden="true">·</span>
                    <span>{card.kicker}</span>
                  </div>
                  <h3 className="font-display text-2xl font-semibold tracking-tight text-[#1c1814] group-hover:text-[#92400e]">
                    {card.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#5c5145]">{card.summary}</p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#efe9df] pt-4">
                  <span className="truncate pr-3 text-xs text-[#786c5e]">{card.detail}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#b45309]">
                    {card.cta}
                    <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Observatory Destinations Band (Warm Stone) */}
      <section id="destinations" className="border-y border-[#e3dace] bg-[#f1ebe1]">
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
          <div className="mb-10 max-w-xl">
            <p className="mb-2 text-xs font-medium text-[#b45309]">Global Viewpoints</p>
            <h2 className="font-display text-balance text-3xl font-semibold tracking-tight text-[#1c1814] sm:text-4xl">
              Step beneath six celebrated horizons
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#61574b]">
              Select a destination to set local coordinates, sidereal time, and live horizon angles.
            </p>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[#dfd6c7] border-y border-[#dfd6c7] md:grid-cols-2 md:divide-y-0">
            {DESTINATIONS.map((dest, idx) => {
              const preset = PRESET_LOCATIONS.find((p) => p.name === dest.presetName);
              return (
                <button
                  key={dest.presetName}
                  type="button"
                  onClick={() => handleJumpDestination(dest.presetName)}
                  className={`group flex items-start justify-between gap-4 py-6 text-left transition-colors hover:bg-[#e8e0d3]/65 md:px-5 ${
                    idx >= 2 ? "md:border-t md:border-[#dfd6c7]" : ""
                  } ${idx % 2 === 1 ? "md:border-l md:border-[#dfd6c7]" : ""}`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[#61574b]">
                      <span>{dest.region}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{dest.altitude}</span>
                      {preset && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {preset.lat.toFixed(1)}°, {preset.lon.toFixed(1)}°
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 font-display text-2xl font-semibold text-[#1c1814] group-hover:text-[#92400e]">
                      {dest.name}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#5c5145]">{dest.note}</p>
                  </div>
                  <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#d6ccbc] text-[#786c5e] transition-colors group-hover:border-[#b45309] group-hover:bg-[#b45309] group-hover:text-[#faf7f2]">
                    <MapPin className="h-4 w-4" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Capabilities / Editorial Three-Column Rhythm */}
      <section id="observatories" className="mx-auto max-w-6xl px-6 py-20 md:py-24">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-12">
          {CHAPTER_HIGHLIGHTS.map((item) => (
            <div key={item.num} className="border-t border-[#d8cebe] pt-5">
              <p className="tabular-nums text-xs font-semibold text-[#b45309]">{item.num}</p>
              <h3 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#1c1814]">
                {item.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#5c5145]">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Closing CTA Banner */}
      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-[#1b1713] px-8 py-12 text-[#faf7f2] md:flex-row md:items-center md:px-12 md:py-14">
          <div className="max-w-xl">
            <h2 className="font-display text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Your observatory opens immediately
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#cfc4b4] sm:text-base">
              No account needed. Transition straight into the live sky map with full 3D flight,
              catalog search, retrograde alerts, and cloud forecasts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onLaunch({ tab: "sky", viewMode: "3d" })}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#f59e0b] px-6 py-3 text-sm font-semibold text-[#120f0c] transition-colors hover:bg-[#fbbf24]"
          >
            Launch Atlas
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#e3dace] bg-[#f1ebe1]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 py-10 text-sm text-[#61574b] sm:flex-row sm:items-center">
          <div>
            <span className="font-display text-xl font-semibold text-[#1c1814]">Meridian</span>
            <p className="mt-1 text-xs text-[#786c5e]">
              Real-time planetary atlas, historical calendars, and cloud cover guide.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium">
            <button
              type="button"
              onClick={() => onLaunch({ tab: "sky", viewMode: "3d" })}
              className="transition-colors hover:text-[#b45309]"
            >
              3D Planetarium
            </button>
            <button
              type="button"
              onClick={() => onLaunch({ tab: "sky", viewMode: "3d", flyMode: true })}
              className="transition-colors hover:text-[#b45309]"
            >
              Solar System Flight
            </button>
            <button
              type="button"
              onClick={() => onLaunch({ tab: "clouds" })}
              className="transition-colors hover:text-[#b45309]"
            >
              Cloud Forecast
            </button>
            <button
              type="button"
              onClick={() => onLaunch({ tab: "catalog" })}
              className="transition-colors hover:text-[#b45309]"
            >
              Messier Catalog
            </button>
            <button
              type="button"
              onClick={onOpenCredits}
              className="transition-colors hover:text-[#b45309]"
            >
              Credits
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
