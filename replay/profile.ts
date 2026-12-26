import { pose, type Fix } from "./route.ts";
import { exposure, palette, windAt } from "./wind.ts";
import type { V } from "./vectors.ts";
export function profileColour(p: ReturnType<typeof pose>, manual?: V) {
  const w = manual ?? p.w;
  if (!w) return palette.Calm;
  const { head, right } = windAt(w, p.h, p.speed);
  return exposure(head, right).color;
}
export function profile(route: Fix[], demo: boolean) {
  const canvas = document.querySelector<HTMLCanvasElement>("#profile")!;
  const c = canvas.getContext("2d")!;
  let lo = Infinity,
    hi = -Infinity;
  for (const p of route)
    if (p.alt != null) {
      lo = Math.min(lo, p.alt);
      hi = Math.max(hi, p.alt);
    }
  if (!Number.isFinite(lo)) {
    canvas.hidden = true;
    return () => {};
  }
  lo = Math.floor(lo);
  hi = Math.ceil(hi);
  if (lo === hi) {
    lo--;
    hi++;
  }
  const range = hi - lo;
  const x = (t: number) => 8 + (570 * t) / route.at(-1)!.t;
  const y = (z: number) => 60 - (68 * (z - (lo + hi) / 2)) / range;
  c.font = "21px system-ui";
  c.fillStyle = "#c1d5de";
  c.strokeStyle = "#29434e";
  for (const [z, b] of [
    [hi, 26],
    [lo, 94],
  ]) {
    c.fillText(Math.round(z) + " m", 590, b + 5);
    c.beginPath();
    c.moveTo(8, b);
    c.lineTo(578, b);
    c.stroke();
  }
  canvas.setAttribute(
    "aria-label",
    "Elevation in metres over time. Red headwind, blue crosswind, green tailwind, grey calm or missing wind.",
  );
  const axes = c.getImageData(0, 0, canvas.width, canvas.height);
  const line = new Path2D(),
    area = new Path2D();
  let lastX: number | undefined;
  function closeArea() {
    if (lastX != null) {
      area.lineTo(lastX, 108);
      area.closePath();
      lastX = undefined;
    }
  }
  for (const p of route) {
    if (p.alt == null) {
      closeArea();
      continue;
    }
    const px = x(p.t),
      py = y(p.alt);
    if (lastX == null) {
      line.moveTo(px, py);
      area.moveTo(px, 108);
    } else line.lineTo(px, py);
    area.lineTo(px, py);
    lastX = px;
  }
  closeArea();
  // Sample by elapsed time, once per chart pixel. Keep the full elevation
  // geometry, even when multiple GPS points occupy a single column.
  const samples = Array.from({ length: 571 }, (_, i) =>
    pose(route, (route.at(-1)!.t * i) / 570, demo),
  );
  let base: ImageData, previous: string;
  return (t: number, z: number | undefined, manual?: V) => {
    const key = manual ? manual.x + "," + manual.y : "weather";
    if (key !== previous) {
      c.putImageData(axes, 0, 0);
      const paint = c.createLinearGradient(8, 0, 578, 0);
      samples.forEach((sample, i) => {
        const color = profileColour(sample, manual);
        paint.addColorStop(i / 570, "#" + color.toString(16).padStart(6, "0"));
      });
      c.save();
      c.fillStyle = paint;
      c.globalAlpha = 0.22;
      c.fill(area);
      c.globalAlpha = 1;
      c.strokeStyle = paint;
      c.lineWidth = 5;
      c.lineJoin = "round";
      c.stroke(line);
      c.restore();
      base = c.getImageData(0, 0, canvas.width, canvas.height);
      previous = key;
    }
    c.putImageData(base, 0, 0);
    c.strokeStyle = "#fff";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x(t), 4);
    c.lineTo(x(t), 108);
    c.stroke();
    if (z != null) {
      c.fillStyle = "#ff763c";
      c.beginPath();
      c.arc(x(t), y(z), 7, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
  };
}
