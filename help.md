# Meridian Atlas Help Guide

**Meridian Atlas** is an interactive 3D/2D web planetarium and solar expedition atlas that lets you explore the night sky, fly through the Solar System, check local cloud cover, and inspect celestial catalogs right in your browser.

---

## Quick Start

1. Click **Launch Atlas** (or choose a featured tour) on the Meridian Atlas landing page.
2. Open **Observatory → GPS / Edit** (or **Settings → Location**) to choose your observing location via GPS, city search, manual latitude/longitude, or dark-sky observatory presets.
3. Drag to pan across the sky dome, scroll or pinch to zoom, and click any star, planet, constellation, or deep-sky object to open its info card.

---

## Navigation Modes

- **Manual Drag Mode (Default):** Drag with a mouse or finger to look around, scroll/pinch to zoom, and use the search bar to jump to any cataloged object.
- **Auto Mode (Compass / Gyro):** Toggle under **Settings → Controls** (or the **Manual / Auto** button in the bottom dock) to drive the view with your device's orientation sensors on supported phones and tablets. You can fine-tune **Viewing Direction** (Standard vs. Pointer), **Sensor Speed**, **Sensor Damping**, **Disable Gyroscope**, **Reverse Magnetic Z-Axis**, **Auto-Level Horizon**, and magnetic declination correction.

---

## Sky Layers & Visual Controls

Use the bottom dock to switch between **3D** and **2D** views and toggle layers:

- **Stars**, **Lines** (constellations), **Art** (IAU constellation artwork), **DSO** (Messier/NGC objects), **Planets**, **Retro** (retrograde loops), **Grid**, **Ecliptic**, **Horizon**, **Angles** (Ascendant/Midheaven), and **Labels**.
- **HDRI:** Toggle the Gaia EDR3-style Milky Way sky dome blended with the Earth surface horizon layer, or upload your own `.hdr`, `.png`, or `.jpg` sky/ground files under **Settings → HDRI**.
- **Calendar:** Overlay Tropical Zodiac, Sidereal (Lahiri), Chinese 28 Xiu, or Mayan Haab′ rings.
- **Night Vision:** Enable red-adapted night mode from the sidebar and adjust **Night Vision Screen Dimness** under **Settings → Controls**.

---

## Time Travel

Use the time controls in the bottom dock to play/pause time-lapse simulation, pick step speed (`10m/tick`, `6h/tick`, `1d/tick`), choose any date/time, or click **Events** to open **Time Travel** presets (solstices, equinoxes, eclipses, meteor shower peaks, Apollo 11, and custom dates from 1900 to 2100).

---

## Solar System Flight Mode

Click **Solar Flight** in the sidebar (or **Fly** in the bottom dock) to launch into 3D flight mode:
- **Airplane Mode:** Atmospheric flight with a gravity ceiling at 22 km.
- **Starship Mode:** Escape gravity to explore planets, moons, and dwarf planets with autopilot navigation and explored-body tracking.

---

## Diagnostics & Voice Briefs

- **Diagnostics:** Open **Diagnostics** from the sidebar footer or **Settings → Controls** to inspect your coordinates, magnetic declination, UTC/local/sidereal time (LST), camera Az/Alt/FOV, sensor API status, and loaded catalog counts, with a **Copy Report** button.
- **Voice Briefs:** Click **Brief** in the bottom dock or configure spoken alerts under **Settings → Alerts** using your browser's built-in Web Speech API.

---

## Credits & Attribution

Meridian Atlas is an independent, rebranded web application derived from the open-source **Sky Map / Stardroid** project (`github.com/sky-map-team/stardroid`). You can view full acknowledgments on the **Credits** page linked in the landing page footer or in [`NOTICE.md`](NOTICE.md).
