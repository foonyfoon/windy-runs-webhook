import { isHike, type Run, type weather } from "./data.ts";
const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const clock = (n: number) =>
  [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
export function page(body: string) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Windy Runs</title><link rel="stylesheet" href="/style.css"><header><a href="/"><svg width="32" height="26" viewBox="0 0 32 26"><path d="M4 8H17a3 3 0 1 0-3-3M0 13H25a4 4 0 1 0-4-4M6 18H18a3 3 0 1 1-3 3" stroke="currentColor" stroke-width="2.5" fill="none"/></svg>Windy Runs</a><small>PRIVATE PREVIEW</small></header><main>${body}</main></html>`;
}
export function home(configured: boolean, checked: boolean, enabled: boolean) {
  const wind = Array.from(
    { length: 32 },
    (_, i) =>
      `<path d="M-20 ${45 + i * 4} C100 ${-100 + i * 8} 210 ${260 - i * 3} 440 ${-40 + i * 6}" stroke="#66ece1" opacity="${((i % 7) + 1) * 0.09}"/>`,
  ).join("");
  return `<section><svg viewBox="0 0 400 170" fill="none" aria-hidden="true">${wind}
<path d="M110 126 L128 94 161 88 186 53 209 61 233 34 284 48 301 72 260 90 227 84 193 122 144 117Z" stroke="#ff733e" stroke-width="4" stroke-linejoin="round"/>
<circle cx="193" cy="122" r="16" fill="#ff733e" opacity=".3"/><circle cx="193" cy="122" r="7" fill="#ff733e" stroke="white" stroke-width="3"/></svg></section>
<a href="/replay" class="run">▶ Play the oval wind replay</a><small>STRAVA &nbsp; / &nbsp; OPEN-METEO</small>
<h1>Wind on your route</h1><p>Choose a run or hike to see how wind speed and direction changed along the way.</p>
${
  !enabled
    ? `<p>Strava is optional. See README.md to connect your own account.</p>`
    : checked
      ? `<small>✓ PRIVATE SESSION READY</small><form action="/connect" method="post">${configured ? "" : `<label>Strava Client Secret <input type="password" name="secret" autocomplete="off" required maxlength="128" placeholder="Paste your app secret"></label><p>Used once to connect. Held in server memory for up to 10 minutes.</p>`}
<button>Connect with Strava &nbsp; ↗</button><p>Read-only access, including private activities.</p></form>`
      : `<form action="/check" method="post"><button>Check private access</button><p>Test this browser’s session before entering your Strava Client Secret.</p></form>`
}
<a class="sample" href="/sample">Try a London wind sample →</a><a class="sample" href="/sample/route">Try the 4 km weather comparison →</a>`;
}
export function list(items: Run[], page: number, older: boolean) {
  const pager =
    page > 1 || older
      ? `<nav class="pages" aria-label="Runs &amp; hikes">
 ${page > 1 ? `<a href="/?page=${page - 1}" rel="prev">← Newer</a>` : "<span></span>"}
 <span>Page ${page}</span>
 ${older ? `<a href="/?page=${page + 1}" rel="next">Older →</a>` : "<span>Oldest</span>"}
 </nav>`
      : "";

  return (
    `<small>● STRAVA CONNECTED</small><h1>Runs &amp; hikes</h1><a href="/replay">▶ Play oval demo</a><p>Select a run or hike to send its approximate midpoint and dates to Open-Meteo.</p>` +
    pager +
    (items
      .map(
        (a) =>
          `<a class="run" href="/runs/${a.id}"><small>${escape(a.start_date_local.slice(0, 10))} · ${isHike(a) ? "HIKE" : "RUN"}</small><h2>${escape(a.name)} ›</h2>${(a.distance / 1000).toFixed(2)} km · ${clock(a.moving_time)} moving · ${a.distance ? clock(Math.round((a.moving_time * 1000) / a.distance)).replace(/^00:/, "") + " /km" : "—"}</a>`,
      )
      .join("") || "<p>No runs or hikes found.</p>") +
    pager +
    '<form method="post" action="/logout"><button>End session</button></form>'
  );
}
export function report(
  title: string,
  w: Awaited<ReturnType<typeof weather>>,
  count: number,
  points?: { alt?: number; v?: number }[],
  extra = "",
  runPage?: number,
) {
  let html = `<a href="${runPage ? `/?page=${runPage}` : "/"}">← ${runPage ? `History · page ${runPage}` : "Dashboard"}</a><h1>${escape(title)}</h1>`;
  if (points)
    html += `<p>${count} GPS points · ${points.filter((p) => Number.isFinite(p.alt)).length} elevation samples · ${points.filter((p) => Number.isFinite(p.v)).length} speed samples</p>`;
  html += extra;
  if (!w)
    return html + "<p>Wind unavailable for these dates. Try again later.</p>";
  const { samples, minutes, source } = w;
  const max = samples.reduce((v, s) => Math.max(v, s.speed), 1);
  const first = samples[0].t;
  const span = samples.at(-1)!.t - first || 1;
  const line = samples
    .map(
      (s) => ((s.t - first) * 320) / span + "," + (102 - (96 * s.speed) / max),
    )
    .join(" ");
  const rows = Array.from(
    { length: Math.min(samples.length, 13) },
    (_, i) =>
      samples[
        Math.round(
          (i * (samples.length - 1)) / Math.min(12, samples.length - 1 || 1),
        )
      ],
  );
  return (
    html +
    `<small>OPEN-METEO · ${minutes} MIN INTERVAL</small><h2>Weather conditions</h2>
<p>Model estimates at one location, including readings just outside the selected time range. Times in UTC.</p>
<div class="conditions">${w.readings.map((r) => `<div><time>${new Date(r.t * 1000).toISOString().slice(11, 16)}</time><strong>${r.label}</strong><span>${Number.isFinite(r.speed) ? r.speed.toFixed(1) + " km/h" : "—"} · ${Number.isFinite(r.from) && r.speed > 0 ? r.from + "°" : "—"}</span></div>`).join("")}</div>
<h2>Wind speed · km/h</h2>
<svg viewBox="0 0 320 110" role="img" aria-label="Wind speed over time"><polygon fill="#143c40" points="0,110 ${line} 320,110"/><polyline fill="none" stroke="#65eed4" stroke-width="2" points="${line}"/></svg>
<p>${samples.length} of ${count} timestamps matched · ${new Date(first * 1000).toISOString().slice(0, 10)} UTC</p>
<table><thead><tr><th>UTC</th><th>km/h</th><th>From</th><th>Match</th></tr></thead><tbody>${rows.map((s) => `<tr><td>${clock(s.t % 86400)}</td><td>${s.speed.toFixed(1)}</td><td>${s.from === null ? "Calm" : s.from + "°"}</td><td>${s.estimated ? "Interpolated" : "Source"}</td></tr>`).join("")}</tbody></table>
<p>Open-Meteo · ${source} · 10 m wind at one location. Source values are model estimates and may already include interpolation. Intermediate values use vector interpolation.</p>`
  );
}
