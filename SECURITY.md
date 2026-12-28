# Security Policy — Meridian Atlas

## Scope

Security concerns relevant to **Meridian Atlas** include:

- **Location & Sensor Privacy** — Browser geolocation and `DeviceOrientationEvent` sensor access must stay strictly client-side.
- **Server Proxy Privacy** — The `/api/clouds` Open-Meteo proxy must not log user coordinates or query strings containing location data.
- **Dependency Vulnerabilities** — Known vulnerabilities in npm packages used by the frontend or Express server.
- **Client Input Safety** — Safe handling of custom local HDRI/image uploads and external API responses.

## Reporting a Vulnerability

Please report potential vulnerabilities privately to the repository maintainers via GitHub Security Advisories rather than opening a public issue containing exploit details.

> Note: Meridian Atlas is an independent project and is not affiliated with Penterakt LLC or the official Sky Map (`getskymap.app`) security team. Do not send Meridian Atlas reports to upstream maintainers.

## Out of Scope

- Vulnerabilities in third-party browsers, operating systems, or external APIs (such as Open-Meteo) outside this repository.
- Upstream Android/iOS builds in the archived `stardroid-v1/` reference folder.
