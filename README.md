# Windy Runs for Codex

## Quick start

Use Node 24.11 or newer. In the extracted project run `npm ci`, `npm run build`, then `npm test`.

In Codex Cloud, select an available private HTTP preview port (default 3000). Copy .env.example to .env and set PORT to that port and PUBLIC_ORIGIN to the full HTTPS preview origin without a path. Start `npm run preview` using the environment's preview launcher. If the launcher clears the environment, set HTTPS_PROXY in .env to the environment's outbound proxy if required for weather or Strava. Keep private settings out of source control.

On a local computer run `npm run dev` and open http://localhost:3000/replay.

The oval demo at /replay needs no account or external API calls. The dashboard at / links to London examples that use Open-Meteo. No personal activity data is bundled.

## Optional Strava access

Use a private preview or localhost only. Create your own app at https://www.strava.com/settings/api. Set its callback domain to your preview hostname without scheme, port or path, or localhost for local testing. Set STRAVA_CLIENT_ID in .env to your numeric ID and restart. The OAuth redirect path is /callback. Use the same signed-in browser throughout. Enter your own Client Secret only in the private dashboard after checking access, or supply STRAVA_CLIENT_SECRET as a server secret. Never paste secrets into chat. Sessions live in memory for up to three hours and end on server restart.

The app requests read and activity:read_all. Selecting a run sends its midpoint rounded to two decimal places and dates to Open-Meteo. Optional route comparison sends checkpoint locations rounded to three decimals. The comparison uses the UK Met Office UKV hourly model where available. No automated webhooks are configured.

## Replay

Run npm ci and npm run dev on Node 24. Open http://localhost:3000/replay for the 400 m demo. Select a connected run to play its GPS track at 10×. npm run build type-checks and bundles the PixiJS client. npm test runs the vector, route and service tests.

The canvas uses a decorative grid. North is up in the overview. For the main map, the heading comes from positions two seconds either side of the current time, expanding the window during stops. GPS uses a local east/north projection. The private activity page includes local offsets and time-relative wind samples for playback in your browser. No external map service receives the track. Weather follows the original midpoint series. If readings are missing, use manual wind settings. Directions in the settings specify where air comes from. Streaks move with geographic wind in world coordinates. The moving camera changes their apparent motion. Arrows always indicate the geographic flow relative to heading.

## Run and hike history

Use Older and Newer to browse ten runs and hikes at a time. The dashboard caches summaries during the session. Return from a replay to the same page. A new session starts with the latest runs. Older runs may lack weather or GPS coverage.

## Elevation and terrain

The live profile uses Strava altitude in metres against elapsed time, with missing segments left blank. The oval uses a simulated elevation trace. Enable Terrain map to request zoom 13 Mapzen Terrarium tiles from AWS through the server. Tile IDs reveal the approximate area. The map shades slopes and shows spot elevations and 25 m contours with labelled 100 m index lines and optional 5 m detail derived from terrain estimates, independent of the activity's altitude. The synthetic demo uses Greenwich Park as an example area. The default abstract grid is decorative. See https://registry.opendata.aws/terrain-tiles/ for data sources and attribution.

## Weather effects

Turn on Weather effects to animate the nearest midpoint weather estimate. The strip groups adjacent rain, fog, snow and thunderstorm intervals above the elevation profile. Tap a symbol to jump to that interval. Other codes and missing data have no effect. Use the menu to simulate one of those effects or a heat wave across the replay. Heat waves are manual only. The oval cycles through all five simulated effects.

## Route sampling

Route comparison and terrain tiles use the elapsed time between the first and last GPS fixes, including pauses. Below five minutes we use one midpoint. Otherwise we divide the duration into up to 999 equal gaps of at least five minutes, including both endpoints. Locations are interpolated along the GPS track. A 26-minute run gives six checkpoints spaced 5 min 12 s apart.

The optional comparison batches up to 50 distinct rounded locations per request. Terrain loads only visible tiles containing checkpoints and reuses them during replay. Areas between checkpoints or across tile boundaries may show the grid. The main weather report still uses one location with the provider's native time series. The limits apply to route lookups, while GPS, elevation and local wind interpolation keep their full resolution.

## Wind exposure and equivalent pace

Choose **Analyse surroundings** in a replay to send checkpoint coordinates (four decimal places, roughly 7–11 m resolution in London) to the Overpass API through this server. They can reveal a route. The query excludes Strava credentials, timestamps and activity identifiers. The server groups up to 25 distinct locations per request, caches results with the current activity in memory and stops on failures. The oval uses simulated land cover offline.

[OpenStreetMap contributors](https://www.openstreetmap.org/copyright) provide the mapping. The classifier checks containing areas, buildings within 80 m, trees within 60 m and waterways within 60 m. Forest and park containment take precedence, followed by nearby waterfronts, dense buildings (12 footprints or three buildings of five or more levels), mixed shelter (four buildings or six trees), developed land and open land. These thresholds and the waterfront mapping are heuristics. Missing tags do not imply open terrain. Sections meet halfway in time and can be split or overridden locally for the current replay. Short stretches between checkpoints can go undetected.

Following the [Running Writings calculator](https://apps.runningwritings.com/wind-calculator/), multiply the 10 m vector by (1.5/10)^α. Forest and dense buildings use 0.40, mixed shelter 0.30, and open land, parks and waterfronts 0.16. The estimate preserves direction and cannot resolve street canyons, local gusts or wind direction relative to obstacles.

The running estimate uses the calculator’s 68 kg reference runner, 1.225 kg/m³ air density, Livingston–Lee surface area, Black treadmill cost and da Silva horizontal-force scaling. We solve for the calm outdoor speed at equal metabolic cost by bisection. The result is instantaneous and excludes slope, fatigue and lateral stabilisation effort. Hikes, speeds below 6 km/h, missing wind and out-of-range estimates have no equivalent pace. Manual wind settings represent simulated 10 m wind. Turning shelter off shows the unscaled calculation.
