# Privacy Policy — Meridian Atlas

**Last Updated:** December 2026

This policy applies solely to **Meridian Atlas**, an independent web planetarium application. It is **not** affiliated with Penterakt LLC or the official Sky Map (`getskymap.app`) apps.

## Summary

- **No accounts, no ads, no analytics tracking:** Meridian Atlas does not include Firebase Analytics, advertising SDKs, or user accounts.
- **Local browser storage only:** Your preferences, saved observatory location, and Solar System flight records are stored locally in your browser via `localStorage` under `meridian_*` keys and never uploaded to a Meridian Atlas database.
- **Your location stays client-side unless you use weather or search:** Coordinates are used directly in your browser to calculate the local sky dome and sidereal time.

## External Requests

Meridian Atlas makes external requests only for the following optional features:

1. **Hourly Cloud Forecast (`/api/clouds` → Open-Meteo):** When you open the Clouds tab, the server proxies a request to [Open-Meteo](https://open-meteo.com/) for your rounded latitude and longitude grid cell without logging user coordinates.
2. **City / Place Search (Open-Meteo Geocoding):** When you search a city name in **Settings → Location**, your browser sends that query directly to Open-Meteo's keyless geocoding endpoint.
3. **Device Geolocation & Motion Sensors:** If you tap **Use My Current GPS Location** or enable **Auto (Compass / Gyro)** mode, your browser requests permission to read those sensors locally on your device. Sensor readings are never transmitted off-device.
4. **Custom Local Files:** Uploaded HDRI sky or Earth surface images are read purely in-browser via temporary object URLs and are never uploaded anywhere.

## Upstream Attribution

For information about the open-source origins of the astronomical datasets and algorithms used by Meridian Atlas, see [`NOTICE.md`](NOTICE.md).
