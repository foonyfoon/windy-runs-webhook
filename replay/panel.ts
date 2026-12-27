import { icons, type Section, type Effect } from "./weather.ts";
import type { Fix } from "./route.ts";
export function panel(
  route?: Fix[],
  anchor?: { lat: number; lon: number },
  forecast: Section[] = [],
  hike = false,
  plan = "",
) {
  if (route && route.length < 2)
    return "<p>Replay requires at least two GPS timestamps.</p>";
  const kinds = Object.keys(icons) as Effect[];
  if (!route)
    forecast = kinds.map((kind, i) => ({
      kind,
      start: 24 * i,
      end: 24 * (i + 1),
      level: 0.85,
    }));
  const auto = route?.some((p) => p.w);
  return `<div id="replay"><template id="track">${JSON.stringify(route ?? null).replaceAll("<", "\\u003c")}</template>
 <template id="forecast">${JSON.stringify(forecast)}</template><div id="map"><canvas id="effects" hidden aria-hidden="true"></canvas><div class="runner"></div><canvas width="220" height="220" id="overview" aria-label="North-up route overview"></canvas>
 <div class="hud"><small id="ahead">Loading map…</small><b id="head"></b><small id="side"></small><b id="cross"></b></div>
 <div id="scale">25 m</div><div class="mapfoot"><span class="progress"><b id="distance"></b>${hike ? "" : '<strong id="wap" aria-label="Wind-adjusted pace">WAP —</strong>'}</span><span id="heading"></span></div></div>
 <div class="deck">
 <div class="elev"><span>${route ? "Strava elevation" : "Simulated elevation"} <strong id="altitude"></strong></span><span id="terrainStatus">Abstract grid</span></div>
 <div id="weatherStrip" hidden></div>
 <canvas width="704" height="112" id="profile" aria-label="Elevation in metres over elapsed time"></canvas>
 <div class="scrub"><span id="now">00:00</span><input id="seek" aria-label="Replay time" type="range" min="0" value="0" step=".1"><span id="end"></span></div>
 <div class="buttons"><button id="restart" aria-label="Restart">↺</button><button id="play">Pause</button><select id="rate" aria-label="Playback speed">${[0.5, 1, 2, 5, 10, 20, 40].map((n) => `<option value="${n}" ${n === (route ? 10 : 2) ? "selected" : ""}>${n}×</option>`).join("")}</select></div>
 <div id="air"></div>
 <section class="shelter">
 <small>WIND EXPOSURE</small>
 <div id="landControls" hidden>
 <div id="landStrip" role="group" aria-label="Surroundings along route"></div>
 <strong id="landInfo"></strong>
 ${hike ? "" : '<div id="pace"></div>'}
 <label><input id="adjustLand" type="checkbox"> Adjust for shelter</label>
 <label>Section <select id="landChoice"><option value="">Auto</option></select></label>
 <div class="landEdit"><button id="splitLand" disabled>Split here</button><button id="resetLand" disabled>Reset sections</button></div>
 <p>Pause at a change, split here, then choose the terrain from that point onward within this section.</p>
 </div>
 <p id="landStatus" role="status"></p>
 ${route ? "<p>" + plan + ". Sends approximate checkpoint coordinates (4 decimal places) to OpenStreetMap’s Overpass API. No activity ID or timestamps.</p>" : ""}
 <button id="loadLand" ${route ? "" : "hidden"}>Analyse surroundings</button>
 <details><summary>How estimates work</summary><p>Each section uses its nearest checkpoint in time. Trees and buildings suggest shelter. Open parks and waterfronts use the rural profile. Changes apply to this replay only. Unclassified sections keep the original wind until you choose a profile.</p>
 <p>Wind at 1.5 m is estimated from 10 m wind. ${hike ? "Pace estimates are for running only." : "Wind-adjusted pace (WAP) is your estimated calm-air pace for the same effort without wind, using a 68 kg runner. It excludes slope and gusts."} Manual wind is simulated. <a href="https://apps.runningwritings.com/wind-calculator/">Running Writings model</a></p></details>
 ${route ? '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>' : ""}
 </section>
 <div class="wx"><label><input type="checkbox" id="showWeather"> Weather effects</label><select id="effectMode" aria-label="Weather effect" disabled><option value="auto">${route ? "Automatic" : "Demo cycle"}</option>${kinds.map((k) => `<option value="${k}">${icons[k]} ${k}</option>`).join("")}</select></div>
 <p id="weatherNow"></p>
 <details><summary>Terrain map</summary>
 <label><input type="checkbox" id="terrain" data-lat="${anchor?.lat ?? 51.477}" data-lon="${anchor?.lon ?? 0.001}"> Show hillshade and spot heights</label>
 <p>${route ? "Loads tiles for the area in view." : "Example location in Greenwich Park. The oval and its elevation are simulated."} Map heights can differ from the profile. Terrain requests send tile IDs to AWS via the server. Terrain tiles via <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen / AWS Open Data</a>.</p></details><details><summary>Wind settings</summary>
 ${auto ? '<label><input type="checkbox" id="auto" checked> Use Open-Meteo wind</label>' : ""}
 <label>10 m speed <output id="speedOut"></output><input type="range" id="speed" min="0" max="90" value="12"></label>
 <label>From <output id="dirOut"></output><input type="range" id="direction" min="0" max="359" value="0"></label></details>
 <p>${route ? (auto ? "Midpoint wind · Open-Meteo" : "Weather unavailable · simulated wind") : "400 m oval · 12 km/h runner · simulated wind"}. Arrows show where air travels. Headwind and crosswind exclude running speed. Apparent wind includes it.</p>
 </div></div><script src="/replay.js" defer></script>`;
}
