import { condition } from "./conditions.ts";
export type Run = {
  id: number;
  name: string;
  start_date: string;
  start_date_local: string;
  distance: number;
  moving_time: number;
  type: string;
  sport_type: string;
};
type Series = {
  weather_code?: (number | null)[];
  is_day?: (number | null)[];
  time: number[];
  wind_speed_10m: number[];
  wind_direction_10m: number[];
};
export class Failure extends Error {}
export async function request(url: string, init: RequestInit = {}) {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(15000),
    redirect: "error",
  });
  if (!response.ok)
    throw new Failure(
      response.status === 429
        ? "Service rate limit reached. Try later."
        : "Request failed (HTTP " +
            response.status +
            "). Try again or reconnect.",
    );
  return response.json();
}
export async function runs(token: string) {
  const list: Run[] = [];
  for (let page = 1; list.length < 10; page++) {
    const batch: Run[] = await request(
      "https://www.strava.com/api/v3/athlete/activities?per_page=100&page=" +
        page,
      { headers: { Authorization: "Bearer " + token } },
    );
    list.push(
      ...batch.filter(
        (a) =>
          a.type === "Run" ||
          ["Run", "TrailRun", "VirtualRun"].includes(a.sport_type),
      ),
    );
    if (!batch.length) break;
  }
  return list.slice(0, 10);
}
export function match(series: Series, t: number, step: number) {
  const i = Math.floor((t - series.time[0]) / step);
  const f = (t - series.time[i]) / step;
  const j = f === 0 ? i : i + 1;
  if (!(f >= 0 && f < 1) || series.time[j] !== series.time[i] + (j - i) * step)
    return null;
  const vector = (k: number) => {
    const speed = series.wind_speed_10m[k],
      from = series.wind_direction_10m[k];
    if (!Number.isFinite(speed) || !Number.isFinite(from)) return null;
    const angle = (from * Math.PI) / 180;
    return { x: -speed * Math.sin(angle), y: -speed * Math.cos(angle) };
  };
  const a = vector(i),
    b = vector(j);
  if (!a || !b) return null;
  const x = a.x * (1 - f) + b.x * f,
    y = a.y * (1 - f) + b.y * f;
  const speed = Math.hypot(x, y);
  return {
    t,
    x,
    y,
    speed,
    from:
      speed < 0.05
        ? null
        : Math.round((Math.atan2(-x, -y) * 180) / Math.PI + 360) % 360,
    estimated: f !== 0,
  };
}
export async function weather(lat: number, lon: number, times: number[]) {
  const date = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
  const common = new URLSearchParams({
    latitude: lat.toFixed(2),
    longitude: lon.toFixed(2),
    start_date: date(times[0]),
    end_date: date(times.at(-1)! + 3600),
    timezone: "UTC",
    timeformat: "unixtime",
    wind_speed_unit: "kmh",
  });
  let best;
  for (const [host, key, step] of [
    ["historical-forecast-api.open-meteo.com/v1/forecast", "minutely_15", 900],
    ["archive-api.open-meteo.com/v1/archive", "hourly", 3600],
    ["api.open-meteo.com/v1/forecast", "hourly", 3600],
  ] as const) {
    try {
      const url =
        "https://" +
        host +
        "?" +
        common +
        "&" +
        key +
        "=wind_speed_10m,wind_direction_10m";
      const data = await request(url + ",weather_code,is_day").catch(
        (error) => {
          if (error instanceof Failure && error.message.includes("400"))
            return request(url);
          throw error;
        },
      );
      const series: Series = data[key];
      const samples = times
        .map((t) => match(series, t, step))
        .filter((s) => s !== null);
      if (samples.length && (!best || samples.length > best.samples.length)) {
        const start = Math.floor(times[0] / step) * step;
        const end = Math.ceil(times.at(-1)! / step) * step;
        const readings = series.time.flatMap((t, i) =>
          t < start || t > end
            ? []
            : [
                {
                  t,
                  label: condition(
                    series.weather_code?.[i],
                    series.is_day?.[i],
                  ),
                  speed: series.wind_speed_10m[i],
                  from: series.wind_direction_10m[i],
                },
              ],
        );
        best = {
          readings,
          samples,
          minutes: step / 60,
          source: host.split(".")[0],
        };
      }
      if (samples.length === times.length) break;
    } catch {
      continue;
    }
  }
  return best;
}
export async function analyse(run: Run, token: string) {
  const streams = await request(
    "https://www.strava.com/api/v3/activities/" +
      run.id +
      "/streams?keys=time,distance,latlng,altitude,velocity_smooth&key_by_type=true",
    { headers: { Authorization: "Bearer " + token } },
  );
  const start = Date.parse(run.start_date) / 1000;
  const points: {
    lat: number;
    lon: number;
    t: number;
    d?: number;
    alt?: number;
    v?: number;
  }[] = [];
  streams.time?.data.forEach((offset: number, i: number) => {
    const [lat, lon] = streams.latlng?.data[i] ?? [];
    if ([lat, lon, offset].every(Number.isFinite))
      points.push({
        lat,
        lon,
        t: start + offset,
        d: streams.distance?.data[i],
        alt: streams.altitude?.data[i],
        v: streams.velocity_smooth?.data[i],
      });
  });
  if (!points.length)
    throw new Failure(
      "No timestamped GPS points available. Try an outdoor run.",
    );
  const mid = points[Math.floor(points.length / 2)];
  return {
    points,
    wind: await weather(
      mid.lat,
      mid.lon,
      points.map((p) => p.t),
    ),
  };
}
