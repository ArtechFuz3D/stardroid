# Meridian Atlas

**Meridian Atlas** is an independent, interactive 3D/2D web planetarium and solar expedition atlas built with React, TypeScript, Vite, Tailwind CSS, Express, and Three.js.

It combines real-time astronomical rendering, dual-layer HDRI sky and terrain blending, an explorable 3D Solar System flight mode, retrograde tracking, historical calendar overlays, a searchable celestial catalog, device orientation compass support, and hourly cloud cover forecasts into a single browser experience.

> **Independent Project & Attribution Notice**  
> Meridian Atlas is an independent, rebranded web application and is **not** affiliated with, endorsed by, published by, or supported by **Penterakt LLC** or the official **Sky Map** (`getskymap.app`) project.  
> It builds upon the open-source astronomical data, catalog imagery, and core orbital algorithms from the original **Sky Map / Stardroid** project (`github.com/sky-map-team/stardroid`, originally released as Google Sky Map in 2009 and open-sourced in 2011). See [Credits & Provenance](#credits-provenance--licensing) and [`NOTICE.md`](NOTICE.md) for full attribution.

---

## Features

- **Travel-Tour Landing Page & Seamless Transition** — Editorial destination showcase that transitions via a spinning brass astrolabe dial into the interactive planetarium workspace.
- **3D WebGL & 2D Stereographic Sky Dome** — Pan, zoom, and inspect 3,186 stars, 89 constellations, deep-sky Messier/NGC objects, and live Solar System positions computed in the browser.
- **Dual-Layer HDRI Sky & Ground Blending** — Gaia EDR3-style galactic sky dome blended smoothly with an Earth horizon surface layer, plus local `.hdr` / `.png` / `.jpg` upload support.
- **Solar System Flight Mode** — Switch between atmospheric Airplane flight (gravity ceiling at 22 km) and Starship mode to navigate across planets, moons, and dwarf planets with autopilot and explored-body tracking.
- **Observer Location & Compass Settings** — Set your location via GPS geolocation, Open-Meteo city search, manual latitude/longitude, or dark-sky observatory presets, with magnetic declination readout, compass offset, and Auto (Compass/Gyro) or Manual navigation mode.
- **Sensor Tuning, Appearance & Night Vision** — Adjust viewing direction (Standard vs. Pointer), sensor speed and damping, gyroscope toggle, horizon auto-leveling, object-info tap controls, sky gradient, sound effects, font styles, shaders, and Night Vision screen dimness.
- **Time Travel & Event Presets** — Scrub from 1900 to 2100 or jump straight to solstices, equinoxes, eclipses, meteor shower peaks, and historical moments like Apollo 11.
- **Historical Calendar Overlays & Retrograde Loops** — Toggle Tropical Zodiac, Sidereal (Lahiri), Chinese 28 Xiu, and Mayan Haab′ overlays alongside planetary retrograde trails.
- **Celestial Catalog & Cloud Forecast** — Browse 302 object info cards, hear optional Web Speech API sky briefs, inspect live system values in Diagnostics, and check 96-hour cloud cover forecasts powered by Open-Meteo.

---

## Quick Start

### Prerequisites
- Node.js 22+

### Install & Run
```bash
npm install
npm run dev
```

The development server runs at `http://localhost:3000`.

### Build & Type-Check
```bash
npm run lint
npm run build
npm start
```

### Regenerating Extracted Data Assets
If you update the underlying catalog assets in `stardroid-v1/`, regenerate the JSON bundles under `public/data/` with:

```bash
npm run extract-data
```

---

## Project Structure

- `src/` — Meridian Atlas React + TypeScript frontend (`App.tsx`, components, astronomy/astrology/flight math libraries, bespoke photography assets).
- `server.ts` & `server/` — Express backend serving the app, `/celestial_images` assets, and the Open-Meteo cloud forecast proxy (`/api/clouds`).
- `public/data/` — Extracted star, constellation, deep-sky, and info-card JSON catalogs.
- `scripts/extract-stardroid-data.mjs` — Asset extraction script from the upstream `stardroid-v1/` catalogs.
- `stardroid-v1/` — Retained upstream astronomical datasets, English catalog XML strings, and NASA/ESA/Hubble/IAU imagery (**Apache License, Version 2.0**) used by `server.ts` and `extract-stardroid-data.mjs`.

---

## Credits, Provenance & Licensing

### Original Open-Source Project
Meridian Atlas owes its astronomical foundation to the **original Sky Map (Stardroid)** open-source project:

- **Repository:** [github.com/sky-map-team/stardroid](https://github.com/sky-map-team/stardroid)
- **Origins:** Originally launched as Google Sky Map (2009) and open-sourced in 2011 with Google's permission; subsequently maintained by the **Sky Map Team / Penterakt LLC**.
- **Code & Data Provenance:** Orbital calculation helpers (`src/lib/astronomy.ts`), star/constellation/DSO catalogs, and public-domain celestial imagery originate from the Apache-2.0 `stardroid-v1/` module. See [`NOTICE.md`](NOTICE.md) for detailed file-level attribution.

### Source Code Licenses
- **Combined Repository & Meridian Atlas Web App:** Licensed under the **GNU General Public License v3.0 (GPLv3)**. See [`LICENSE.md`](LICENSE.md).
- **`stardroid-v1/` Upstream Reference:** Licensed under the **Apache License, Version 2.0**, with original copyright headers and notices preserved.
- **Branding & Trademarks:** **Meridian Atlas** uses its own original name, visual theme, layout, and generated landing-page imagery. No reserved brand assets, icons, or trademarks belonging to Penterakt LLC or the official Sky Map project are claimed or redistributed as Meridian Atlas branding.

### Scientific Data & Open Services
- **Astronomical Imagery & Catalogs:** Public-domain and open-licensed imagery and catalog data from NASA, ESA, Hubble, JPL, IAU, and Gaia EDR3-style sky flux projections.
- **Weather & Geocoding:** Hourly cloud forecasts and place-name search provided by [Open-Meteo](https://open-meteo.com/).
- **Browser Capabilities:** Speech synthesis via the Web Speech API, device sensors via `DeviceOrientationEvent`, and optional coordinates via the browser Geolocation API.

---

## Documentation

- [Credits & Attribution Notice (`NOTICE.md`)](NOTICE.md)
- [User Guide (`help.md`)](help.md)
- [Contributing Guide (`CONTRIBUTING.md`)](CONTRIBUTING.md)
- [Privacy Policy (`PRIVACY_POLICY.md`)](PRIVACY_POLICY.md)
- [Terms of Use (`TERMS.md`)](TERMS.md)
- [Security Policy (`SECURITY.md`)](SECURITY.md)
- [License (`LICENSE.md`)](LICENSE.md)
