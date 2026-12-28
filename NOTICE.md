# NOTICE — Provenance & Attribution

**Meridian Atlas** is an independent, rebranded web planetarium and solar expedition application. It is **not** affiliated with, endorsed by, published by, or supported by **Penterakt LLC**, **Google LLC**, or the official **Sky Map** (`getskymap.app`) project.

## Upstream Open-Source Attribution

This repository contains and builds upon work from the open-source **Sky Map / Stardroid** project:

- **Upstream Repository:** <https://github.com/sky-map-team/stardroid>
- **Original History:** Originally launched as *Google Sky Map* (2009) and open-sourced by Google in 2011; maintained independently by the **Sky Map Team / Penterakt LLC**.

### Module Licensing
- **`stardroid-v1/` (Legacy Reference Code & Data)** — Licensed under the **Apache License, Version 2.0**. Original copyright headers and license notices inside inherited files are preserved. Meridian Atlas adapts orbital/time math in `src/lib/astronomy.ts` and extracts astronomical catalog datasets via `scripts/extract-stardroid-data.mjs`.
- **Original `stardroid-v2/` Provenance** — Licensed under the **GNU General Public License v3.0 (GPLv3)** by Penterakt LLC.
- **Meridian Atlas Combined Distribution** — Distributed under the **GNU General Public License v3.0 (GPLv3)** (see [`LICENSE.md`](LICENSE.md)).

## Branding & Trademarks

In compliance with the upstream trademark notice:
- All user-facing branding, product names, metadata, documentation, and landing-page visual design have been rebranded to **Meridian Atlas**.
- Reserved brand assets, app icons, onboarding artwork, and trade names of Penterakt LLC ("Sky Map", "getskymap.app") are **not** used as Meridian Atlas branding.

## Scientific Datasets, Imagery & External APIs

- **NASA / ESA / Hubble / JPL:** Public-domain and open-licensed planetary, solar, lunar, and deep-sky imagery and low-precision orbital elements.
- **ESA Gaia EDR3:** Sky flux dome styling inspired by public Gaia EDR3 cartesian star-density data.
- **International Astronomical Union (IAU):** Constellation names, boundaries, and artwork references.
- **Open-Meteo (`https://open-meteo.com/`):** Keyless hourly cloud-cover forecasts and city/place geocoding.
- **Typography:** Plus Jakarta Sans, Cormorant Garamond, Cinzel, DM Sans, and JetBrains Mono served via Google Fonts.
