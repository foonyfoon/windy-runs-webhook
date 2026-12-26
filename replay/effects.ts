import { icons, segments, type Effect, type Section } from "./weather.ts";
import type { V } from "./vectors.ts";
const wrap = (n: number, size: number) => ((n % size) + size) % size;
export function weatherLayer(
  total: number,
  demo: boolean,
  seek: (t: number) => void,
  invalidate: () => void,
) {
  const canvas = document.querySelector<HTMLCanvasElement>("#effects")!;
  const c = canvas.getContext("2d")!;
  const toggle = document.querySelector<HTMLInputElement>("#showWeather")!;
  const mode = document.querySelector<HTMLSelectElement>("#effectMode")!;
  const strip = document.getElementById("weatherStrip")!;
  const status = document.getElementById("weatherNow")!;
  const rows: Section[] = JSON.parse(
    (document.querySelector("#forecast") as HTMLTemplateElement).content
      .textContent!,
  );
  let active: Section[] = [],
    clock = 0,
    dx = 0,
    dy = 0;
  function refresh() {
    mode.disabled = !toggle.checked;
    const manual = toggle.checked && mode.value !== "auto";
    active = manual
      ? [{ start: 0, end: total, kind: mode.value as Effect, level: 1 }]
      : rows;
    strip.replaceChildren();
    for (const { start, end, kind } of segments(active)) {
      if (!kind) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = icons[kind];
      btn.title =
        kind +
        " · " +
        Math.floor(start / 60) +
        "m " +
        Math.floor(start % 60) +
        "s";
      btn.setAttribute("aria-label", "Jump to " + btn.title);
      btn.style.left = (100 * start) / total + "%";
      btn.style.width = (100 * (end - start)) / total + "%";
      btn.onclick = () => seek(start);
      strip.append(btn);
    }
    strip.hidden = !strip.childElementCount;
    invalidate();
  }
  toggle.onchange = mode.onchange = refresh;
  refresh();
  const dots = Array.from({ length: 210 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    z: 0.5 + Math.random() * 0.65,
    phase: i * 2.41,
  }));
  return (t: number, dt: number, air: V) => {
    const current = active.find(
      (s) => t >= s.start && (t < s.end || (t === total && s.end === total)),
    );
    const kind = current?.kind;
    const text =
      (demo || (mode.value !== "auto" && toggle.checked)
        ? "Simulated"
        : rows.length
          ? "Open-Meteo"
          : "No weather data") + (kind ? " · " + icons[kind] + " " + kind : "");
    if (status.textContent !== text) status.textContent = text;
    const enabled = toggle.checked && !!kind;
    canvas.hidden = !enabled;
    if (!enabled || !current) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    c.clearRect(0, 0, w, h);
    const step = Math.min(dt, 0.08);
    clock += step;
    dx += air.x * step * 3;
    dy += air.y * step * 1.4;
    const storm = kind === "Thunderstorm",
      snow = kind === "Snow";
    if (kind === "Fog" || kind === "Heat wave" || storm) {
      const heat = kind === "Heat wave";
      const rgb = heat ? "255,146,51" : storm ? "35,32,72" : "201,223,236";
      c.fillStyle =
        "rgba(" + rgb + "," + (heat ? 0.1 : storm ? 0.29 : 0.2) + ")";
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 12; i++) {
        const x =
          wrap(dots[i].x * (w + 320) + dx * 0.4 + clock * 12, w + 320) - 160;
        const y = heat
          ? h - wrap(dots[i].y * h + clock * 23, h)
          : dots[i].y * h + Math.sin(clock * 0.6 + i) * 25;
        const r = heat ? 95 : 200;
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(
          0,
          "rgba(" + rgb + "," + (heat ? 0.19 : storm ? 0.3 : 0.33) + ")",
        );
        g.addColorStop(1, "rgba(" + rgb + ",0)");
        c.fillStyle = g;
        c.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
      if (!storm) return;
    }
    const vy = snow ? 55 : storm ? 460 : 335;
    const count = Math.floor(current.level * (snow ? 110 : storm ? 210 : 145));
    c.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const d = dots[i];
      const x =
        wrap(
          d.x * (w + 60) +
            dx * d.z +
            (snow ? 12 * Math.sin(clock * 1.7 + d.phase) : 0),
          w + 60,
        ) - 30;
      const y = wrap(d.y * (h + 60) + (clock * vy + dy) * d.z, h + 60) - 30;
      c.beginPath();
      if (snow) {
        c.fillStyle = "rgba(242,251,255," + d.z * 0.81 + ")";
        c.arc(x, y, d.z * 2.2, 0, Math.PI * 2);
        c.fill();
      } else {
        c.strokeStyle = "rgba(179,214,255," + d.z * 0.55 + ")";
        c.lineWidth = d.z * 1.35;
        const duration = (storm ? 0.055 : 0.04) * d.z;
        c.moveTo(x, y);
        c.lineTo(x + air.x * 3 * duration, y + (vy + air.y * 1.4) * duration);
        c.stroke();
      }
    }
  };
}
