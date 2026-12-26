import { match, request } from "./data.ts";
import { condition } from "./conditions.ts";
type Point = { lat: number; lon: number; t: number; d?: number };
export function checkpoints(points: Point[]) {
  const first = points[0],
    last = points.at(-1)!;
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      rad = Math.PI / 180;
    const segment =
      6371000 *
      rad *
      Math.hypot(
        b.lat - a.lat,
        (b.lon - a.lon) * Math.cos((rad * (a.lat + b.lat)) / 2),
      );
    distances.push(distances[i - 1] + segment);
  }
  const useStream =
    points.every(
      (p, i) => Number.isFinite(p.d) && (!i || p.d! >= points[i - 1].d!),
    ) && last.d! > first.d!;
  const ds = useStream ? points.map((p) => p.d! - first.d!) : distances;
  const total = ds.at(-1)!;
  const out = [{ ...first, d: 0 }];
  const step = 1000 * Math.max(1, Math.ceil(total / 20000));
  let i = 1;
  for (let d = step; d < total - 50; d += step) {
    while (ds[i] < d) i++;
    const f = (d - ds[i - 1]) / (ds[i] - ds[i - 1]);
    const mix = (k: "lat" | "lon" | "t") =>
      points[i - 1][k] * (1 - f) + points[i][k] * f;
    out.push({ lat: mix("lat"), lon: mix("lon"), t: Math.round(mix("t")), d });
  }
  if (points.length > 1) out.push({ ...last, d: total });
  return out;
}
type Grid = {
  latitude: number;
  longitude: number;
  hourly: Parameters<typeof match>[0] & {
    rain: number[];
    wind_gusts_10m: number[];
  };
};
export async function compare(points: Point[]) {
  const stops = checkpoints(points);
  const date = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
  const params = new URLSearchParams({
    latitude: stops.map((p) => p.lat.toFixed(3)).join(","),
    longitude: stops.map((p) => p.lon.toFixed(3)).join(","),
    elevation: stops.map(() => "nan").join(","),
    cell_selection: "nearest",
    start_date: date(stops[0].t),
    end_date: date(stops.at(-1)!.t + 3600),
    models: "ukmo_uk_deterministic_2km",
    timezone: "UTC",
    timeformat: "unixtime",
    hourly:
      "wind_speed_10m,wind_direction_10m,wind_gusts_10m,rain,weather_code,is_day",
  });
  const data = await request(
    "https://historical-forecast-api.open-meteo.com/v1/forecast?" + params,
  );
  const grids: Grid[] = Array.isArray(data) ? data : [data];
  const cells = new Set<string>();
  return stops.map(({ t, d }, i) => {
    const g = grids[i];
    if (
      !g?.hourly ||
      !Number.isFinite(g.latitude) ||
      !Number.isFinite(g.longitude)
    )
      throw Error();
    const key = g.latitude + "," + g.longitude;
    cells.add(key);
    const h = g.hourly,
      end = Math.ceil(t / 3600) * 3600,
      j = h.time.indexOf(end);
    return {
      t,
      d,
      cell: 1 + [...cells].indexOf(key),
      end,
      rain: h.rain?.[j],
      gust: h.wind_gusts_10m?.[j],
      label: condition(h.weather_code?.[j], h.is_day?.[j]),
      wind: match(h, t, 3600),
    };
  });
}
export async function comparisonPanel(points: Point[]) {
  const title = "<h2>Weather along the route</h2>";
  try {
    const rows = await compare(points);
    if (!rows.some((r) => Number.isFinite(r.rain) || r.wind)) throw Error();
    const stamp = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);
    const num = (n?: number) => (Number.isFinite(n) ? String(n) : "—");
    const count = new Set(rows.map((r) => r.cell)).size;
    return (
      title +
      `<small>UK MET OFFICE UKV · 2 KM · HOURLY</small>
 <p>${rows.length} checkpoints across ${count} grid ${count === 1 ? "cell" : "cells"}. Repeated cell numbers indicate the same model location.</p>
 ${rows
   .map(
     (
       { t, d, cell, end, rain, gust, wind, label },
       i,
     ) => `<article class="stop"><small>${i === 0 ? "START" : i === rows.length - 1 ? "FINISH · " + (d / 1000).toFixed(2) + " KM" : d / 1000 + " KM"} · ${stamp(t)} UTC · CELL ${cell}</small>
 <h3>${num(rain)} mm rain · ${label}</h3>
 <div>${stamp(end - 3600)}–${stamp(end)} UTC · Gust ${num(gust)} km/h</div>
 <div>Wind at checkpoint · ${wind ? wind.speed.toFixed(1) + " km/h" + (wind.from === null ? "" : " from " + wind.from + "°") : "Unavailable"}</div></article>`,
   )
   .join("")}
 <p>Rain totals and peak gusts cover the full hour shown, including time outside your run. Conditions use the hour’s end. Wind is interpolated between hourly vectors. A brief downpour may be missed.</p>`
    );
  } catch {
    return (
      title +
      "<p>UKV data unavailable for this route or date. Try again later.</p>"
    );
  }
}
