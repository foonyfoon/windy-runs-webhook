import "pixi.js/unsafe-eval";
import { mountTerrain } from "./terrain.ts";
import { Application, Graphics, Sprite, Texture, Container } from "pixi.js";
import { length, screen, type V } from "./vectors.ts";
import { type Fix, type pose } from "./route.ts";
type Runner = ReturnType<typeof pose>;
function texture(
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  return Texture.from(canvas);
}
// A seamless, abstract contour grid. No map tiles or GPS requests.
function terrain() {
  return texture(1024, 1024, (c) => {
    c.fillStyle = "#09232f";
    c.fillRect(0, 0, 1024, 1024);
    for (let i = -80; i < 90; i++) {
      c.beginPath();
      for (let x = 0; x <= 1024; x += 4) {
        const a = (x * Math.PI) / 512,
          b = (i * Math.PI) / 32;
        const y =
          i * 16 +
          72 * Math.sin(a + b * 0.5 * 2) +
          22 * Math.cos(3 * a - b) +
          42 * Math.sin(2 * a + b);
        c.lineTo(x, y);
      }
      c.strokeStyle = i % 4 === 0 ? "#194251" : "#103443";
      c.lineWidth = 1.5;
      c.stroke();
    }
    for (let i = 0; i < 1024; i += 128) {
      c.fillStyle = "#b4e0ff12";
      c.fillRect(0, i, 1024, 1);
      c.fillRect(i, 0, 1, 1024);
      for (let j = 0; j < 1024; j += 128) {
        c.fillStyle = "#a0cfda44";
        c.fillRect(i - 4, j, 9, 2);
        c.fillRect(i, j - 4, 2, 9);
      }
    }
  });
}
function overview(canvas: HTMLCanvasElement, route: Fix[]) {
  const c = canvas.getContext("2d")!;
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const p of route) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const k = 150 / Math.max(maxX - minX, maxY - minY, 1);
  const x = (p: V) => 110 + k * (p.x - (maxX + minX) / 2),
    y = (p: V) => 118 - k * (p.y - (maxY + minY) / 2);
  const path = new Path2D();
  for (const p of route) path.lineTo(x(p), y(p));
  return (p: Runner) => {
    c.clearRect(0, 0, 220, 220);
    c.lineJoin = "round";
    c.lineWidth = 5;
    c.strokeStyle = "#ff9267";
    c.stroke(path);
    c.fillStyle = "#defaf9";
    c.font = "bold 22px system-ui";
    c.fillText("N", 14, 30);
    c.save();
    c.translate(x(p), y(p));
    c.rotate(Math.atan2(p.h.x, p.h.y));
    c.beginPath();
    c.moveTo(0, -22);
    c.lineTo(13, 12);
    c.lineTo(0, 7);
    c.lineTo(-13, 12);
    c.closePath();
    c.fillStyle = "#77ffe5";
    c.strokeStyle = "#061823";
    c.stroke();
    c.fill();
    c.restore();
  };
}
export async function renderer(
  host: HTMLElement,
  route: Fix[],
  demo: boolean,
  invalidate: () => void,
) {
  const app = new Application();
  await app.init({
    preference: "webgl",
    background: "#09232f",
    antialias: true,
    resolution: Math.min(devicePixelRatio, 2),
    autoDensity: true,
    autoStart: false,
  });
  host.prepend(app.canvas);
  const mini = overview(
    document.querySelector<HTMLCanvasElement>("#overview")!,
    route,
  );
  const ground = app.stage.addChild(new Container()),
    tile = terrain();
  const tiles = Array.from({ length: 9 }, () => {
    const s = ground.addChild(new Sprite(tile));
    s.scale.set(0.5);
    return s;
  });
  const world = app.stage.addChild(new Container());
  const scale = demo ? 3.5 : 1.8;
  const relief = mountTerrain(world, host, scale, invalidate, route);
  const track = world.addChild(new Graphics());
  document.getElementById("scale")!.style.width = 25 * scale + "px";
  for (const [width, color, alpha] of [
    [18, 0xff703c, 0.11],
    [9, 0x081621, 1],
    [4, 0xff7943, 1],
  ]) {
    track.moveTo(route[0].x * scale, -route[0].y * scale);
    for (const p of route) track.lineTo(p.x * scale, -p.y * scale);
    track.stroke({ width, color, alpha, join: "round", cap: "round" });
  }
  let marker = demo ? 25 : 100;
  for (const p of route)
    if (p.d >= marker) {
      track.circle(p.x * scale, -p.y * scale, 3).fill(0xffebcd);
      marker += demo ? 25 : 100;
    }
  const streak = texture(96, 8, (c) => {
    const g = c.createLinearGradient(0, 0, 96, 0);
    g.addColorStop(0, "#ffffff00");
    g.addColorStop(1, "#ffffff");
    c.fillStyle = g;
    c.fillRect(0, 1, 96, 6);
  });
  const arrow = texture(96, 54, (c) => {
    c.strokeStyle = "#ffffff";
    c.lineWidth = 7;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(6, 27);
    c.lineTo(90, 27);
    c.moveTo(68, 6);
    c.lineTo(90, 27);
    c.lineTo(68, 48);
    c.stroke();
  });
  const particles = Array.from({ length: 760 }, (_, i) => {
    const tip = i % 26 === 0,
      s = app.stage.addChild(new Sprite(tip ? arrow : streak));
    s.anchor.set(0.5);
    return { s, tip, x: Math.random(), y: Math.random(), seed: Math.random() };
  });
  let width = 0,
    height = 0;
  const wrap = (v: number, size: number) => v - size * Math.round(v / size);
  return (p: Runner, w: V, drift: V, t: number, tint: number) => {
    if (width !== host.clientWidth || height !== host.clientHeight) {
      width = host.clientWidth;
      height = host.clientHeight;
      app.renderer.resize(width, height);
    }
    ground.visible = !relief(p, width, height);
    const angle = -Math.atan2(p.h.x, p.h.y);
    const px = p.x * scale,
      py = -p.y * scale;
    for (const layer of [ground, world]) {
      layer.position.set(width / 2, height / 2);
      layer.rotation = angle;
    }
    world.pivot.set(px, py);
    ground.pivot.set(
      px - 512 * Math.floor(px / 512),
      py - 512 * Math.floor(py / 512),
    );
    tiles.forEach((s, i) =>
      s.position.set(((i % 3) - 1) * 512, (Math.floor(i / 3) - 1) * 512),
    );
    const size = Math.hypot(width, height) + 80,
      speed = length(w);
    const direction = Math.atan2(-w.y, w.x) + angle;
    for (const { s, tip, x, y, seed } of particles) {
      const q = {
        x: p.x + wrap(x * size + (drift.x - p.x) * scale, size) / scale,
        y: p.y + wrap(y * size + (drift.y - p.y) * scale, size) / scale,
      };
      const loc = screen(q, p, p.h, scale);
      const a = width / 2 + loc.x,
        b = height / 2 + loc.y;
      s.visible =
        speed > 0.05 && a > -40 && b > -40 && a < width + 40 && b < height + 40;
      if (!s.visible) continue;
      s.position.set(a, b);
      if (s.tint !== tint) s.tint = tint;
      s.rotation = direction;
      s.width = tip ? 25 : Math.min(56, 9 + speed * (0.45 + seed));
      s.height = tip ? 14 : 1 + seed * 1.8;
      s.alpha = tip
        ? 0.89
        : 0.12 + 0.6 * Math.pow(Math.sin(t * 0.45 + seed * 14), 2);
    }
    app.render();
    mini(p);
  };
}
