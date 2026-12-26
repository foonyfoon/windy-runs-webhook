import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
process.env.STRAVA_CLIENT_ID = "123456";
delete process.env.STRAVA_CLIENT_SECRET;
const { server, origin } = await import("./server.ts");
import { match, weather } from "./data.ts";
test("wind vectors cross north, calm and missing endpoints", () => {
  const s = {
    time: [0, 900],
    wind_speed_10m: [10, 10],
    wind_direction_10m: [350, 10],
  };
  assert.equal(match(s, 450, 900)?.from, 0);
  assert.equal(match(s, 900, 900)?.estimated, false);
  assert.equal(match(s, 901, 900), null);
  s.wind_direction_10m = [0, 180];
  assert.equal(match(s, 450, 900)?.from, null);
  assert.equal(match(s, 0, 900)?.y, -10);
});
test("fallback when quarter-hour service unavailable", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) =>
    url.includes("minutely")
      ? new Response("", { status: 400 })
      : Response.json({
          hourly: {
            time: [0, 3600],
            wind_speed_10m: [0, 20],
            wind_direction_10m: [270, 270],
          },
        }),
  );
  const w = await weather(0, 0, [0, 1800, 3600]);
  assert.equal(w?.minutes, 60);
  assert.equal(w?.samples[1].x, 10);
});
test("private OAuth, run selection, wind and logout", async (t) => {
  const real = fetch;
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") throw Error();
  const call = (path: string, cookie = "", body?: string) =>
    real("http://127.0.0.1:" + addr.port + path, {
      headers: { cookie, origin },
      redirect: "manual",
      method: body ? "POST" : "GET",
      body,
    });
  const cookie = (r: Response) => r.headers.get("set-cookie")!.split(";")[0];
  const landing = await call("/");
  assert.equal(landing.headers.get("referrer-policy"), "same-origin");
  assert.doesNotMatch(await landing.text(), /type="password"/);
  const check = await call("/check", "", "check=1");
  assert.equal(check.status, 303);
  assert.equal((await call("/ready")).status, 400);
  assert.match(
    await (await call("/ready", cookie(check))).text(),
    /type="password"/,
  );
  const start = await call("/connect", "", "secret=mock-secret");
  const auth = new URL(start.headers.get("location")!);
  assert.equal(auth.searchParams.get("redirect_uri"), origin + "/callback");
  assert.ok(!auth.href.includes("mock-secret"));
  const callback =
    "/callback?code=test&scope=read,activity:read_all&state=" +
    auth.searchParams.get("state");
  assert.equal((await call(callback)).status, 400);
  const seen: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    seen.push(url);
    if (url.endsWith("/token")) {
      assert.match(String(init.body), /client_secret=mock-secret/);
      return Response.json({
        access_token: "mock-token",
        expires_at: Date.now() / 1000 + 3600,
      });
    }
    if (url.includes("open-meteo"))
      return Response.json({
        minutely_15: {
          time: [0, 900],
          wind_speed_10m: [10, 20],
          wind_direction_10m: [270, 270],
        },
      });
    assert.equal(
      new Headers(init.headers).get("authorization"),
      "Bearer mock-token",
    );
    if (url.includes("/streams"))
      return Response.json({
        time: { data: [0, 450] },
        latlng: {
          data: [
            [51, 0],
            [51.12345, 0],
          ],
        },
      });
    return Response.json(
      new URL(url).searchParams.get("page") === "1"
        ? Array.from({ length: 12 }, (_, id) => ({
            id,
            type: id === 11 ? "Hike" : "Run",
            sport_type: id === 11 ? "Hike" : "Run",
            name: "<run>",
            start_date_local: "1970-01-01",
            start_date: "1970-01-01T00:00:00Z",
            distance: 1000,
            moving_time: 300,
          }))
        : [],
    );
  });
  const ok = await call(callback, cookie(start));
  assert.equal(ok.status, 303);
  assert.equal((await call(callback, cookie(start))).status, 400);
  const session = cookie(ok);
  const html = await (await call("/", session)).text();
  assert.equal(html.match(/&lt;run&gt;/g)?.length, 10);
  assert.ok(!html.includes("mock-token"));
  const report = await (await call("/runs/1", session)).text();
  assert.match(report, /2 of 2 timestamps/);
  assert.match(report, /15.0/);
  assert.match(seen.at(-1)!, /latitude=51.12&/);
  assert.ok(html.includes('href="/?page=2"'));
  const older = await (await call("/?page=2", session)).text();
  assert.match(older, /· HIKE/);
  assert.match(older, /· RUN/);
  assert.equal(older.match(/&lt;run&gt;/g)?.length, 2);
  assert.ok(older.includes('href="/?page=1"'));
  assert.ok(!older.includes('rel="next"'));
  const detail = await (await call("/runs/11", session)).text();
  assert.match(detail, /id="replay"/);
  assert.ok(detail.includes('href="/?page=2"'));
  assert.equal((await call("/?page=999999", session)).status, 303);
  assert.equal(await (await call("/", session)).text(), html);
  assert.equal(seen.filter((u) => u.includes("/athlete/activities")).length, 2);
  await call("/logout", session, "end=1");
  assert.match(await (await call("/", session)).text(), /Check private access/);
});
import { condition } from "./conditions.ts";
test("daylight, fog, rain, snow and unknown codes", () => {
  assert.match(condition(0, 1), /Sunny/);
  assert.match(condition(0, 0), /night/);
  assert.match(condition(45), /Fog/);
  assert.match(condition(63), /Rain/);
  assert.match(condition(73), /Snow/);
  assert.equal(condition(null), "Unavailable");
});
test("keep actual weather timestamps around a partial interval", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      minutely_15: {
        time: [0, 900, 1800],
        weather_code: [45, 73, 0],
        wind_speed_10m: [12, 11, 9],
        wind_direction_10m: [0, 10, 20],
      },
    }),
  );
  const w = await weather(0, 0, [300, 600]);
  assert.deepEqual(
    w?.readings.map((r) => r.t),
    [0, 900],
  );
  assert.match(w!.readings[1].label, /Snow/);
});
import { checkpoints, compare } from "./route-weather.ts";
test("4km comparison batches 5 points, keeps shared cells and uses hour ending at or after passage", async (t) => {
  const ps = [
    { lat: 51, lon: 0, d: 0, t: 2400 },
    { lat: 51, lon: 0.04, d: 4000, t: 4000 },
  ];
  assert.deepEqual(
    checkpoints(ps).map((p) => p.t),
    [2400, 2800, 3200, 3600, 4000],
  );
  assert.equal(
    checkpoints([
      { lat: 51, lon: 0, t: 0 },
      { lat: 51.036, lon: 0, t: 100 },
    ]).length,
    5,
  );
  const fetcher = t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(
      new URL(url).searchParams.get("longitude")?.split(",").length,
      5,
    );
    return Response.json(
      ps
        .concat(ps, ps)
        .slice(0, 5)
        .map((p) => ({
          latitude: p.lat,
          longitude: p.lon,
          hourly: {
            time: [0, 3600, 7200],
            wind_speed_10m: [10, 10, 10],
            wind_direction_10m: [90, 90, 90],
            rain: [0, 1, 3],
          },
        })),
    );
  });
  const rows = await compare(ps);
  assert.deepEqual(
    rows.map((r) => r.cell),
    [1, 2, 1, 2, 1],
  );
  assert.deepEqual(
    rows.map((r) => r.rain),
    [1, 1, 1, 1, 3],
  );
  assert.equal(fetcher.mock.callCount(), 1);
});
import { localRoute, oval, pose } from "./replay/route.ts";
import { screen, length } from "./replay/vectors.ts";
import { windAt, from } from "./replay/wind.ts";
test("400 m oval at constant speed, centred with correct north wind on every quarter", () => {
  const route = oval();
  const expected = [
    [12, 0],
    [0, 12],
    [-12, 0],
    [0, -12],
  ];
  for (let i = 0; i < 4; i++) {
    const p = pose(route, i * 30, true);
    assert.equal(p.d, i * 100);
    const w = windAt(from(12, 0), p.h, p.speed);
    assert.ok(Math.abs(w.head - expected[i][0]) < 1e-6);
    assert.ok(Math.abs(w.right - expected[i][1]) < 1e-6);
    assert.ok(
      Math.abs(w.apparent - [24, Math.sqrt(288), 0, Math.sqrt(288)][i]) < 1e-5,
    );
  }
  for (let i = 0; i < 120; i++) {
    const p = pose(route, i, true);
    assert.equal(length(screen(p, p, p.h, 4)), 0);
    const forward = screen({ x: p.x + p.h.x, y: p.y + p.h.y }, p, p.h, 4);
    assert.ok(Math.abs(forward.y + 4) < 1e-8);
    assert.ok(Math.abs(p.d - (i * 400) / 120) < 1e-6);
  }
});
test("GPS interpolation uses timestamps, wind vectors and metres per second", () => {
  const route = localRoute(
    [
      { lat: 51, lon: 0, t: 50, v: 3 },
      { lat: 51, lon: 0.001, t: 60, v: 5 },
    ],
    [
      { t: 50, x: 2, y: 4 },
      { t: 60, x: -2, y: 6 },
    ],
  );
  const p = pose(route, 5);
  assert.equal(p.speed, 14.4);
  assert.equal(p.h.x, 1);
  assert.deepEqual(p.w, { x: 0, y: 5 });
  assert.equal(p.d, route[1].d / 2);
  assert.equal(windAt(from(0, 0), p.h, 10).apparent, 10);
});

import { exposure, palette } from "./replay/wind.ts";
test("wind tint follows the dominant geographic component through both sides and calm", () => {
  const route = oval();
  for (const [t, key] of [
    [0, "Headwind"],
    [30, "Crosswind"],
    [60, "Tailwind"],
    [90, "Crosswind"],
  ] as const) {
    const { head, right } = windAt(from(12, 0), pose(route, t, true).h, 12);
    assert.deepEqual(exposure(head, right), { name: key, color: palette[key] });
  }
  assert.equal(exposure(0, 0).color, palette.Calm);
  assert.equal(exposure(-8, 2).color, palette.Tailwind);
  assert.equal(exposure(1, -7).color, palette.Crosswind);
  assert.notEqual(exposure(4, 4).color, palette.Crosswind);
  assert.notEqual(exposure(4, 4).color, palette.Headwind);
});

import { RunHistory } from "./data.ts";
test("mixed sports, duplicate IDs, concurrent requests and exact last page", async (t) => {
  const history = new RunHistory();
  const batches = [
    Array.from({ length: 10 }, (_, id) => ({ id, type: "Run" })),
    [
      { id: 10, type: "Ride" },
      { id: 9, type: "Run" },
    ],
    Array.from({ length: 10 }, (_, id) => ({
      id: id + 11,
      sport_type: "TrailRun",
    })),
    [],
  ];
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json(batches.shift()),
  );
  const [a, b] = await Promise.all([
    history.page("mock", 1),
    history.page("mock", 1),
  ]);
  assert.deepEqual(a, b);
  assert.equal(a?.older, true);
  const last = await history.page("mock", 2);
  assert.equal(last?.items[0].id, 11);
  assert.equal(last?.items.length, 10);
  assert.equal(last?.older, false);
  assert.equal(mock.mock.callCount(), 4);
});

test("hikes are recognised in both Strava type fields", async (t) => {
  const batches = [
    [
      { id: 1, type: "Hike" },
      { id: 2, sport_type: "Hike" },
      { id: 3, type: "Walk" },
      { id: 4, type: "Ride" },
    ],
    [],
  ];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(batches.shift()),
  );
  const result = await new RunHistory().page("mock", 1);
  assert.deepEqual(
    result?.items.map((a) => a.id),
    [1, 2],
  );
});

import { tileOrigin, height } from "./replay/vectors.ts";
test("Strava altitude stays in metres, preserves flats and gaps", () => {
  const route = localRoute(
    [0, 0, 12, undefined, -3].map((alt, i) => ({
      alt,
      t: i * 10,
      lat: 51,
      lon: i / 10000,
    })),
    [],
  );
  assert.equal(pose(route, 5).alt, 0);
  assert.equal(pose(route, 15).alt, 6);
  assert.equal(pose(route, 20).alt, 12);
  assert.equal(pose(route, 25).alt, undefined);
  assert.equal(pose(route, 40).alt, -3);
});
test("terrain decodes fractional metres and locates grid in Web Mercator", () => {
  assert.equal(height(128, 42, 128), 42.5);
  assert.equal(height(127, 255, 0), -1);
  const origin = tileOrigin(0, 0);
  assert.equal(origin.x, 4096);
  assert.equal(origin.y, 4096);
  assert.ok(tileOrigin(51, 0).y < origin.y);
});

import { contourStep, indexInterval, levels } from "./replay/contours.ts";
test("every fourth 25 m contour is a labelled 100 m index", () => {
  const heights = levels(0, 200, contourStep);
  assert.deepEqual(heights, [25, 50, 75, 100, 125, 150, 175, 200]);
  assert.deepEqual(
    heights.filter((z) => z % indexInterval === 0),
    [100, 200],
  );
  assert.deepEqual(levels(-101, 0, 25), [-100, -75, -50, -25, 0]);
  assert.deepEqual(levels(99, 100, 25), [100]);
  assert.deepEqual(levels(100, 100, 25), []);
  assert.deepEqual(levels(40, 51, 5), [45, 50]);
});

import { profileColour } from "./replay/profile.ts";
test("elevation profile follows recorded wind and manual overrides across the lap", () => {
  const lap = oval();
  const north = from(12, 0);
  assert.deepEqual(
    [0, 30, 60, 90, 120].map((t) => profileColour(pose(lap, t, true), north)),
    [
      palette.Headwind,
      palette.Crosswind,
      palette.Tailwind,
      palette.Crosswind,
      palette.Headwind,
    ],
  );
  const p = pose(lap, 0, true);
  assert.equal(profileColour(p), palette.Calm);
  const measured = { ...p, w: from(12, 180) };
  assert.equal(profileColour(measured), palette.Tailwind);
  assert.equal(profileColour(measured, north), palette.Headwind);
  assert.equal(profileColour(measured, from(0, 0)), palette.Calm);
});

import { sections, segments, weatherKind } from "./replay/weather.ts";
test("weather overlays use nearest readings and merge adjacent icons", () => {
  const rows = sections(
    [61, 65, 45, 75, 95, 0].map((code, i) => ({ code, t: i * 900 })),
    100,
    4500,
    15,
  );
  assert.deepEqual(
    segments(rows).map((s) => [s.start, s.end, s.kind]),
    [
      [0, 1250, "Rain"],
      [1250, 2150, "Fog"],
      [2150, 3050, "Snow"],
      [3050, 3950, "Thunderstorm"],
      [3950, 4500, null],
    ],
  );
  assert.ok(rows[0].level < rows[1].level);
  assert.equal(weatherKind(null), null);
  assert.equal(weatherKind(3), null);
});
