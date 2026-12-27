import {
  terrain,
  terrainSections,
  calmPace,
  factor,
  type Kind,
  type Stop,
} from "./shelter.ts";
import { length, type V } from "./vectors.ts";
import { windAt } from "./wind.ts";
const get = (id: string) => document.getElementById(id)!;
function clock(seconds: number) {
  const n = Math.round(seconds);
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
}
export function shelterControls(
  total: number,
  demo: boolean,
  seek: (t: number) => void,
  refresh: () => void,
) {
  const load = get("loadLand") as HTMLButtonElement;
  const adjust = get("adjustLand") as HTMLInputElement;
  const select = get("landChoice") as HTMLSelectElement;
  const status = get("landStatus");
  const strip = get("landStrip");
  const info = get("landInfo");
  const pace = get("pace");
  const wap = get("wap");
  function showPace(scaled: V | null, h: V, speed: number, available: boolean) {
    if (pace) {
      const wind = scaled && windAt(scaled, h, speed);
      const calm =
        wind && available ? calmPace(speed, wind.head, wind.right) : null;
      const reading = calm === null ? "—" : clock(calm) + " /km";
      const mapText = "WAP " + reading;
      if (wap.textContent !== mapText) wap.textContent = mapText;
      const msg =
        speed < 6
          ? "Pace estimate starts at 6 km/h"
          : "Pace " + clock(3600 / speed) + " · Calm equivalent " + reading;
      if (pace.textContent !== msg) pace.textContent = msg;
    }
  }
  let sections = terrainSections([{ t: 0, kind: "unknown" }], total);
  const edits = new Map<number, Kind>();
  const split = get("splitLand") as HTMLButtonElement;
  const reset = get("resetLand") as HTMLButtonElement;
  let original = sections.slice();
  let cursor = 0;
  let active = -1;
  for (const kind of Object.keys(terrain) as Kind[]) {
    if (factor(kind) !== null) select.add(new Option(terrain[kind][0], kind));
  }
  function paint() {
    reset.disabled = edits.size === 0 && sections.length === original.length;
    strip.replaceChildren();
    for (const [i, s] of sections.entries()) {
      const [name, , color] = terrain[edits.get(s.start) ?? s.kind];
      const b = document.createElement("button");
      b.style.flexGrow = String(s.end - s.start);
      b.style.backgroundColor = color;
      b.title = clock(s.start) + " – " + clock(s.end) + " · " + name;
      b.setAttribute("aria-label", b.title);
      b.onclick = () => seek(s.start);
      strip.append(b);
    }
    active = -1;
    refresh();
  }
  reset.onclick = () => {
    sections = original.slice();
    edits.clear();
    paint();
  };
  split.onclick = () => {
    const current = sections[active];
    if (!current || cursor <= current.start || cursor >= current.end) return;
    const prior = edits.get(current.start);
    if (prior) edits.set(cursor, prior);
    sections.splice(
      active,
      1,
      { ...current, end: cursor },
      { ...current, start: cursor },
    );
    seek(cursor);
    paint();
  };
  select.onchange = () => {
    if (active < 0) return;
    const start = sections[active].start;
    if (select.value) edits.set(start, select.value as Kind);
    else edits.delete(start);
    paint();
  };
  adjust.onchange = refresh;
  function accept(stops: Stop[]) {
    sections = terrainSections(stops, total);
    original = sections.slice();
    edits.clear();
    const failed = stops.filter((s) => s.kind === "unavailable").length;
    status.textContent = demo
      ? "Simulated surroundings · enable shelter to apply"
      : failed
        ? failed +
          " of " +
          stops.length +
          " lookups unavailable. Choose a profile manually."
        : stops.length + " OSM checkpoints · tap a segment to seek";
    load.hidden = true;
    get("landControls").hidden = false;
    adjust.checked = !demo;
    paint();
  }
  if (demo)
    accept([
      { t: 0, kind: "forest" },
      { t: 40, kind: "park" },
      { t: 80, kind: "water" },
      { t: 120, kind: "city" },
    ]);
  load.onclick = async () => {
    load.disabled = true;
    status.textContent = "Checking mapped surroundings…";
    try {
      const res = await fetch(location.pathname + "?land=1", {
        method: "POST",
      });
      if (!res.ok) throw Error();
      const stops: Stop[] = await res.json();
      if (!stops.length || stops.every((s) => s.kind === "unavailable"))
        throw Error();
      accept(stops);
    } catch {
      status.textContent =
        "Map lookup unavailable. Retry or select a profile for the whole route.";
      load.disabled = false;
      get("landControls").hidden = false;
      adjust.checked = true;
      paint();
    }
  };
  return (t: number, raw: V | null, h: V, speed: number) => {
    if (get("landControls").hidden) {
      showPace(raw, h, speed, true);
      return raw;
    }
    const index = sections.findIndex((s) => t < s.end);
    const i = index < 0 ? sections.length - 1 : index;
    const section = sections[i];
    cursor = Math.round(t);
    split.disabled = cursor <= section.start || cursor >= section.end;
    const kind = edits.get(section.start) ?? section.kind;
    const [name, , color] = terrain[kind];
    if (active !== i) {
      strip.children[active]?.removeAttribute("aria-current");
      strip.children[i]?.setAttribute("aria-current", "true");
      select.options[0].text = "Auto · " + terrain[section.kind][0];
      select.value = edits.get(section.start) ?? "";
      active = i;
      info.style.color = color;
    }
    const k = adjust.checked ? factor(kind) : 1;
    const scaled = raw && k !== null ? { x: raw.x * k, y: raw.y * k } : raw;
    const label =
      name + " · " + clock(section.start) + "–" + clock(section.end);
    const weather = !raw
      ? "Wind missing"
      : k === null
        ? "Using 10 m wind"
        : adjust.checked
          ? length(raw).toFixed(1) +
            " → " +
            length(scaled!).toFixed(1) +
            " km/h at 1.5 m"
          : "10 m wind";
    const text = label + " · " + weather;
    if (info.textContent !== text) info.textContent = text;
    showPace(scaled, h, speed, k !== null);
    return scaled;
  };
}
