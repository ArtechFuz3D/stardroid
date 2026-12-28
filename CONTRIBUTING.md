# Contributing to Meridian Atlas

Thank you for your interest in contributing to **Meridian Atlas**!

## Development Setup

### Prerequisites
- Node.js 22+
- npm

### Running Locally
```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000` (Express server with Vite middleware).

### Verifying Changes
Before submitting changes, confirm that type-checking and the production build succeed:

```bash
npm run lint
npm run build
```

## Project Layout

- `src/App.tsx` — App shell, stage transitions (Landing → Atlas, Landing Footer → Credits), sidebar navigation, and modal wiring.
- `src/components/` — Landing page, Credits page, 3D/2D sky views, Flight HUD, Settings drawer, Diagnostics modal, Time Travel modal, Cloud Forecast, and Catalog views.
- `src/lib/` — Astronomy, astrology, flight physics, solar-system navigation, TTS, textures, and event helpers.
- `server.ts` & `server/cloudsApi.ts` — Express server and Open-Meteo cloud forecast proxy.
- `scripts/extract-stardroid-data.mjs` — Script that extracts JSON catalogs from `stardroid-v1/` into `public/data/`.

## Upstream Provenance

Meridian Atlas is derived from the open-source **Sky Map / Stardroid** project (`github.com/sky-map-team/stardroid`). Please preserve existing Apache-2.0 headers in inherited files and keep Meridian Atlas branding distinct from upstream trademarks. See [`NOTICE.md`](NOTICE.md) and [`LICENSE.md`](LICENSE.md).
