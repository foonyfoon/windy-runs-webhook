import { landscapes } from "./landscape.ts";
import { isHike } from "./data.ts";
import { sampleTimes } from "./sampling.ts";
import { sections } from "./replay/weather.ts";
import { localRoute } from "./replay/route.ts";
import { panel } from "./replay/panel.ts";
import { comparisonPanel } from "./route-weather.ts";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { RunHistory, analyse, Failure, request, weather } from "./data.ts";
import { page, home, list, report } from "./view.ts";

const cloud = process.argv.includes("--cloud");
const port = Number(process.env.PORT || 3000);
export const origin = cloud
  ? process.env.PUBLIC_ORIGIN?.replace(/\/$/, "") || ""
  : "http://localhost:" + port;
const id = process.env.STRAVA_CLIENT_ID || "";
const enabled = /^\d+$/.test(id) && (!cloud || origin.startsWith("https://"));
const random = () => randomBytes(32).toString("hex");
type Session = {
  until: number;
  state?: string;
  secret?: string;
  token?: string;
  activities?: RunHistory;
  lastAnalysis?: {
    path: string;
    land?: ReturnType<typeof landscapes>;
    result: Awaited<ReturnType<typeof analyse>>;
  };
};
const sessions = new Map<string, Session>();
setInterval(() => {
  for (const [key, s] of sessions)
    if (s.until < Date.now()) sessions.delete(key);
}, 60000).unref();
const css = readFileSync(new URL("./style.css", import.meta.url));
export const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  // A no-referrer policy makes browser POST requests send Origin: null.
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; connect-src 'self'; img-src 'self'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'self' https://www.strava.com https://strava.com",
  );
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const show = (html: string) => res.end(page(html));
  const redirect = (to: string) => res.writeHead(303, { Location: to }).end();
  const cookie = (key: string) =>
    res.setHeader(
      "Set-Cookie",
      "wind_session=" +
        key +
        "; Path=/; HttpOnly; SameSite=Lax; Max-Age=10800" +
        (cloud ? "; Secure" : ""),
    );
  const sid =
    req.headers.cookie?.match(/(?:^|; *)wind_session=([a-f0-9]{64})/)?.[1] ??
    "";
  const session = sessions.get(sid);
  const s = session && session.until > Date.now() ? session : undefined;
  try {
    const { pathname: path, searchParams: q } = new URL(
      req.url!,
      origin || "http://localhost",
    );
    const tile = /^\/terrain\/(\d{1,4})\/(\d{1,4})\.png$/.exec(path);
    if (tile && req.method === "GET") {
      if (+tile[1] >= 8192 || +tile[2] >= 8192)
        return void res.writeHead(404).end();
      const image = await fetch(
        "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/" +
          tile[1] +
          "/" +
          tile[2] +
          ".png",
        { signal: AbortSignal.timeout(10000), redirect: "error" },
      );
      if (
        !image.ok ||
        !image.headers.get("content-type")?.startsWith("image/png")
      )
        return void res.writeHead(502).end();
      const bytes = Buffer.from(await image.arrayBuffer());
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "private, max-age=1800");
      return void res.end(bytes);
    }
    if (path === "/replay.js") {
      res.setHeader("Content-Type", "application/javascript");
      return void res.end(
        readFileSync(new URL("./replay.js", import.meta.url)),
      );
    }
    if (path === "/replay")
      return void show(
        '<a href="/">← Dashboard</a><h1>Oval replay</h1>' + panel(),
      );
    if (path === "/style.css") {
      res.setHeader("Content-Type", "text/css");
      return void res.end(css);
    }
    if (req.method === "POST") {
      if (!enabled)
        throw new Failure("Set up your own Strava application first.");
      if (req.headers.origin !== origin)
        throw new Failure("Please start from the dashboard.");
      if (q.has("land")) {
        const analysis = s?.lastAnalysis;
        if (!s?.token || !analysis || analysis.path !== path)
          return void res.writeHead(409).end();
        const pending = (analysis.land ??= landscapes(analysis.result.points));
        const stops = await pending;
        if (stops.every((p) => p.kind === "unavailable")) delete analysis.land;
        res.setHeader("Content-Type", "application/json");
        return void res.end(JSON.stringify(stops));
      }
      if (path === "/check") {
        const probe = random();
        res.setHeader(
          "Set-Cookie",
          "wind_check=" +
            probe +
            "; Path=/; HttpOnly; SameSite=Lax; Max-Age=600" +
            (cloud ? "; Secure" : ""),
        );
        return void redirect("/ready");
      }
      sessions.delete(sid);
      if (path === "/logout") {
        cookie("");
        return void redirect("/");
      }
      if (path !== "/connect") throw new Failure("Unknown action.");
      let body = "";
      for await (const part of req) {
        body += part;
        if (body.length > 1024) throw new Failure("Invalid input.");
      }
      const secret =
        process.env.STRAVA_CLIENT_SECRET ||
        new URLSearchParams(body).get("secret")?.trim();
      if (!secret) throw new Failure("Enter your Strava Client Secret.");
      const state = random(),
        key = random();
      sessions.set(key, { state, secret, until: Date.now() + 600000 });
      cookie(key);
      return void redirect(
        "https://www.strava.com/oauth/authorize?" +
          new URLSearchParams({
            client_id: id,
            response_type: "code",
            redirect_uri: origin + "/callback",
            approval_prompt: "force",
            scope: "read,activity:read_all",
            state,
          }),
      );
    }
    if (path === "/callback") {
      if (!s?.state || s.state !== q.get("state"))
        throw new Failure(
          "Connection expired. Start again in the same browser.",
        );
      sessions.delete(sid);
      if (
        !q.get("code") ||
        !q.get("scope")?.split(",").includes("activity:read_all")
      )
        throw new Failure(
          "Connection cancelled or private activity permission missing.",
        );
      const result = await request("https://www.strava.com/oauth/token", {
        method: "POST",
        body: new URLSearchParams({
          client_id: id,
          client_secret: s.secret!,
          code: q.get("code")!,
          grant_type: "authorization_code",
        }),
      });
      if (!result.access_token || !Number.isFinite(result.expires_at))
        throw new Failure("Strava did not return a usable token.");
      const key = random();
      sessions.set(key, {
        token: result.access_token,
        until: Math.min(result.expires_at * 1000, Date.now() + 10800000),
      });
      cookie(key);
      return void redirect("/");
    }
    if (path === "/sample/route") {
      const start = Date.parse("2026-12-26T15:36:00Z") / 1000;
      return void show(
        '<a href="/">← Dashboard</a><h1>London · 4 km demo</h1><p>Synthetic route · 26 Dec 2026</p>' +
          (await comparisonPanel(
            Array.from({ length: 5 }, (_, i) => ({
              lat: 51.51,
              lon: -0.15 + i * 0.01445,
              d: i * 1000,
              t: start + i * 375,
            })),
          )),
      );
    }
    if (path === "/sample") {
      const start = Date.parse("2025-06-01T10:00:00Z") / 1000;
      const times = Array.from({ length: 61 }, (_, i) => start + i * 60);
      return void show(
        report(
          "London · sample hour",
          await weather(51.507, -0.128, times),
          times.length,
        ),
      );
    }
    if (!s?.token) {
      const checked = /(?:^|; *)wind_check=[a-f0-9]{64}(?:;|$)/.test(
        req.headers.cookie ?? "",
      );
      if (path === "/ready" && !checked)
        throw new Failure(
          "Session cookies unavailable. Open the dashboard directly in Safari and sign in with the account that owns the preview.",
        );
      return void show(
        home(!!process.env.STRAVA_CLIENT_SECRET, checked, enabled),
      );
    }
    const history = (s.activities ??= new RunHistory());
    if (path === "/") {
      const page = Number(q.get("page") ?? 1);
      const result = await history.page(s.token, page);
      if (!result) return void redirect("/");
      return void show(list(result.items, page, result.older));
    }
    const selection = history.find(path);
    if (!selection)
      throw new Failure("Select a run or hike from the dashboard.");
    const { run, page: runPage } = selection;
    const result =
      q.has("compare") && s.lastAnalysis?.path === path
        ? s.lastAnalysis.result
        : await analyse(run, s.token);
    if (s.lastAnalysis?.result !== result) s.lastAnalysis = { path, result };
    const { points, wind } = result;
    const times = sampleTimes(points[0].t, points.at(-1)!.t);
    const plan =
      times.length === 1
        ? "1 midpoint"
        : times.length +
          " checkpoints about every " +
          ((times.at(-1)! - times[0]) / (times.length - 1) / 60).toFixed(1) +
          " min";
    const extra = q.has("compare")
      ? await comparisonPanel(points)
      : `<a class="run" href="?compare=1">Compare weather along route →</a><p>${plan}. Sends these locations rounded to 3 decimal places with dates to Open-Meteo for UKV estimates.</p>`;
    show(
      report(
        run.name,
        wind,
        points.length,
        points,
        panel(
          localRoute(points, wind?.samples ?? []),
          points[0],
          sections(
            wind?.readings ?? [],
            points[0].t,
            points.at(-1)!.t - points[0].t,
            wind?.minutes ?? 60,
          ),
          isHike(run),
          plan,
        ) + extra,
        runPage,
      ),
    );
  } catch (error) {
    res.statusCode = 400;
    show(
      "<h1>Connection paused</h1><p>" +
        (error instanceof Failure
          ? error.message
          : "Service unavailable. Please try again.") +
        '</p><a href="/">Back to dashboard</a>' +
        (s?.token
          ? '<form method="post" action="/logout"><button>End session</button></form>'
          : ""),
    );
  }
});
if (import.meta.main) server.listen(port, cloud ? "0.0.0.0" : "127.0.0.1");
