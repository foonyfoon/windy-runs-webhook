# Windy Runs for Codex

## Quick start

Use Node 24.11 or newer. In the extracted project run `npm ci`, `npm run build`, then `npm test`.

In Codex Cloud, select an available private HTTP preview port (default 3000). Copy .env.example to .env and set PORT to that port and PUBLIC_ORIGIN to the full HTTPS preview origin without a path. Start `npm run preview` using the environment's preview launcher. If the launcher clears the environment, set HTTPS_PROXY in .env to the environment's outbound proxy if required for weather or Strava. Keep private settings out of source control.

On a local computer run `npm run dev` and open http://localhost:3000/replay.

The oval demo at /replay needs no account or external API calls. The dashboard at / links to London examples that use Open-Meteo. No personal activity data is bundled.

## Optional Strava access

Use a private preview or localhost only. Create your own app at https://www.strava.com/settings/api. Set its callback domain to your preview hostname without scheme, port or path, or localhost for local testing. Set STRAVA_CLIENT_ID in .env to your numeric ID and restart. The OAuth redirect path is /callback. Use the same signed-in browser throughout. Enter your own Client Secret only in the private dashboard after checking access, or supply STRAVA_CLIENT_SECRET as a server secret. Never paste secrets into chat. Sessions live in memory for up to three hours and end on server restart.

The app requests read and activity:read_all. Selecting a run sends its midpoint rounded to two decimal places and dates to Open-Meteo. Optional kilometre comparison sends route checkpoints including start and finish rounded to three decimals. The comparison uses the UK Met Office UKV hourly model where available. No automated webhooks are configured.

## Replay

Run npm ci and npm run dev on Node 24. Open http://localhost:3000/replay for the 400 m demo. Select a connected run to play its GPS track at 10×. npm run build type-checks and bundles the PixiJS client. npm test runs the vector, route and service tests.

The canvas uses a decorative grid. North is up in the overview. For the main map, the heading comes from positions two seconds either side of the current time, expanding the window during stops. GPS uses a local east/north projection. The private activity page includes local offsets and time-relative wind samples for playback in your browser. No external map service receives the track. Weather follows the original midpoint series. If readings are missing, use manual wind settings. Directions in the settings specify where air comes from. Streaks move with geographic wind in world coordinates. The moving camera changes their apparent motion. Arrows always indicate the geographic flow relative to heading.
