import { shelterControls } from "./land-ui.ts";
import { weatherLayer } from "./effects.ts";
import { profile } from "./profile.ts";
import { oval, pose, type Fix } from "./route.ts";
import { from, bearing, windAt, palette, exposure } from "./wind.ts";
import { length } from "./vectors.ts";
import { renderer } from "./render.ts";
const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
function display(id: string, text: string) {
  if (el(id).textContent !== text) el(id).textContent = text;
}
const time = (t: number) =>
  Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
const compass = (a: number) =>
  ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(a / 45) % 8] +
  " " +
  a +
  "°";
const cssColor = (n: number) => "#" + n.toString(16).padStart(6, "0");
function windLegend() {
  const legend = document.createElement("div");
  Object.assign(legend.style, {
    display: "flex",
    justifyContent: "space-between",
    fontSize: "13px",
    flexWrap: "wrap",
    gap: "4px",
  });
  const labels = (["Headwind", "Crosswind", "Tailwind"] as const).map(
    (name) => {
      const item = document.createElement("span");
      item.style.color = cssColor(palette[name]);
      item.textContent = "● " + name;
      legend.append(item);
      return { item, name };
    },
  );
  document.querySelector(".scrub")!.before(legend);
  let previous = "";
  return (head: number, right: number) => {
    const { name, color } = exposure(head, right);
    const longitudinal =
      Math.abs(head) < 0.05 ? "Calm" : head < 0 ? "Tailwind" : "Headwind";
    const lateral = Math.abs(right) < 0.05 ? "Calm" : "Crosswind";
    const key = name + longitudinal + lateral;
    if (previous !== key) {
      for (const { item, name: label } of labels) {
        item.style.fontWeight = label === name ? "700" : "400";
        item.style.opacity = label === name ? "1" : ".78";
        item.style.textDecoration = label === name ? "underline" : "none";
      }
      for (const id of ["ahead", "head"])
        el(id).style.color = cssColor(palette[longitudinal]);
      for (const id of ["side", "cross"])
        el(id).style.color = cssColor(palette[lateral]);
      previous = key;
    }
    return color;
  };
}
async function main() {
  const data = JSON.parse(
    (el("track") as HTMLTemplateElement).content.textContent!,
  ) as Fix[] | null;
  const route = data ?? oval(),
    total = route.at(-1)!.t;
  let dirty = true;
  const chart = profile(route, !data);
  const draw = await renderer(el("map"), route, !data, () => {
    dirty = true;
  });
  const tint = windLegend();
  const seek = input("seek"),
    speed = input("speed"),
    dir = input("direction"),
    auto = input("auto");
  seek.max = String(total);
  display("end", time(total));
  let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  let t = 0,
    prev = performance.now();
  const drift = { x: 0, y: 0 };
  function reset(value: number) {
    t = value;
    drift.x = drift.y = 0;
    dirty = true;
  }
  const shelter = shelterControls(
    total,
    !data,
    (at) => {
      playing = false;
      reset(at);
    },
    () => (dirty = true),
  );
  const effects = weatherLayer(total, !data, reset, () => (dirty = true));
  el("restart").onclick = () => {
    reset(0);
    playing = true;
  };
  el("play").onclick = () => {
    if (t >= total) reset(0);
    playing = !playing;
    dirty = true;
  };
  seek.oninput = () => reset(+seek.value);
  for (const field of [speed, dir, auto])
    if (field)
      field.oninput = () => {
        dirty = true;
      };
  new ResizeObserver(() => (dirty = true)).observe(el("map"));
  document.addEventListener(
    "visibilitychange",
    () => (prev = performance.now()),
  );
  function frame(now: number) {
    const elapsed = Math.max(0, (now - prev) / 1000);
    prev = now;
    if (playing || dirty) {
      dirty = false;
      const dt = playing
        ? Math.min(total - t, elapsed * Number(input("rate").value))
        : 0;
      t += dt;
      if (t >= total) {
        if (!data) reset(0);
        else playing = false;
      }
      const p = pose(route, t, !data);
      display("altitude", p.alt == null ? "—" : Math.round(p.alt) + " m");
      const met = auto?.checked;
      const raw = met ? p.w : from(+speed.value, +dir.value);
      const w = shelter(t, raw, p.h, p.speed);
      chart(t, p.alt, met ? undefined : raw!);
      const v = w ?? { x: 0, y: 0 };
      const deg = bearing({ x: -v.x, y: -v.y });
      if (met && raw) {
        speed.value = String(Math.round(length(raw)));
        dir.value = String(deg);
      }
      speed.disabled = dir.disabled = !!met;
      display("speedOut", speed.value + " km/h");
      display("dirOut", compass(+dir.value));
      drift.x += (v.x * dt) / 3.6;
      drift.y += (v.y * dt) / 3.6;
      const { head, right, apparent, air } = windAt(v, p.h, p.speed);
      effects(t, playing ? elapsed : 0, air);
      draw(p, v, drift, t, tint(head, right));
      display("ahead", head < -0.05 ? "TAILWIND" : "HEADWIND");
      display(
        "side",
        Math.abs(right) < 0.05
          ? "CROSSWIND"
          : right > 0
            ? "FROM RIGHT"
            : "FROM LEFT",
      );
      display("head", w ? Math.abs(head).toFixed(1) + " km/h" : "—");
      display("cross", w ? Math.abs(right).toFixed(1) + " km/h" : "—");
      display(
        "air",
        w
          ? (length(w) < 0.05
              ? "Calm"
              : length(w).toFixed(1) + " km/h from " + compass(deg)) +
              " · Apparent " +
              apparent.toFixed(1) +
              " km/h"
          : "No weather for this time · try manual wind",
      );
      display(
        "distance",
        (p.d / 1000).toFixed(2) + " km · " + p.speed.toFixed(1) + " km/h",
      );
      display("heading", compass(bearing(p.h)));
      display("now", time(t));
      seek.value = String(t);
      display("play", playing ? "Pause" : t >= total ? "Replay" : "Play");
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
main().catch((e) => {
  console.error(e);
  display("ahead", "Map unavailable. Reload or try another browser.");
});
