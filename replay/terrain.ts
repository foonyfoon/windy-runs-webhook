import { sampleRoute } from "../sampling.ts";
import { contourStep, indexInterval, levels } from "./contours.ts";
import { Container, Sprite, Texture } from "pixi.js";
import { screen, type V } from "./vectors.ts";
import { tileOrigin, height } from "./vectors.ts";
// Decode Terrarium RGB heights. Shade from the north-west and draw isolines
// at the selected vertical interval by interpolating between neighbouring pixels.
function relief(image: HTMLImageElement, spacing: number, step: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const c = canvas.getContext("2d")!;
  c.drawImage(image, 0, 0);
  const pixels = c.getImageData(0, 0, 256, 256);
  const h = new Float32Array(256 * 256);
  const rgba = pixels.data;
  for (let i = 0; i < h.length; i++)
    h[i] = height(rgba[4 * i], rgba[4 * i + 1], rgba[4 * i + 2]);
  for (let i = 0; i < h.length; i++) {
    const east = h[i % 256 === 255 ? i : i + 1] - h[i % 256 === 0 ? i : i - 1];
    const south = h[i >= 65280 ? i : i + 256] - h[i < 256 ? i : i - 256];
    const light = Math.tanh(((east + south) * 3) / spacing);
    rgba[4 * i] = 14 + 12 * light;
    rgba[4 * i + 1] = 49 + 32 * light;
    rgba[4 * i + 2] = 60 + 30 * light;
  }
  c.putImageData(pixels, 0, 0);
  const out = document.createElement("canvas");
  out.width = out.height = 2048;
  const ctx = out.getContext("2d")!;
  ctx.drawImage(canvas, 0, 0, 2048, 2048);
  ctx.scale(8, 8);
  ctx.translate(0.5, 0.5);
  const anchors: { x: number; y: number; z: number }[] = [];
  const bins = new Set<string>();
  const thin = new Path2D(),
    major = new Path2D();
  for (let y = 0; y < 255; y++)
    for (let x = 0; x < 255; x++) {
      const i = y * 256 + x;
      const a = h[i],
        b = h[i + 1],
        d = h[i + 256],
        e = h[i + 257];
      const lo = Math.min(a, b, d, e),
        hi = Math.max(a, b, d, e);
      for (const z of levels(lo, hi, step)) {
        const path = z % indexInterval === 0 ? major : thin;
        let startX = 0,
          startY = 0;
        let pen = false;
        function point(u: number, v: number) {
          if (pen) {
            path.lineTo(x + u, y + v);
            if (path === major) {
              const cx = x + 0.5 + (startX + u) / 2,
                cy = y + 0.5 + (startY + v) / 2;
              const key = [
                Math.floor((cx * spacing) / contourStep),
                Math.floor((cy * spacing) / contourStep),
                z,
              ].join("/");
              if (!bins.has(key)) {
                bins.add(key);
                anchors.push({ x: cx, y: cy, z });
              }
            }
          } else {
            startX = u;
            startY = v;
            path.moveTo(x + u, y + v);
          }
          pen = !pen;
        }
        if (a < z !== b < z) point((z - a) / (b - a), 0);
        if (b < z !== e < z) point(1, (z - b) / (e - b));
        if (d < z !== e < z) point((z - d) / (e - d), 1);
        if (a < z !== d < z) point(0, (z - a) / (d - a));
      }
    }
  ctx.lineWidth = 0.09;
  ctx.strokeStyle = "#85cdb594";
  ctx.stroke(thin);
  ctx.lineWidth = 0.14;
  ctx.strokeStyle = "#ffdc8aff";
  ctx.stroke(major);
  return { sprite: new Sprite(Texture.from(out)), h, anchors, image };
}
export function mountTerrain(
  world: Container,
  host: HTMLElement,
  scale: number,
  invalidate: () => void,
  route: (V & { t: number })[],
) {
  const toggle = document.querySelector<HTMLInputElement>("#terrain")!;
  const status = document.querySelector<HTMLElement>("#terrainStatus")!;
  const fine = document.createElement("input");
  fine.type = "checkbox";
  const control = document.createElement("label");
  control.append(fine, " Fine contours every 5 m");
  toggle.parentElement!.after(control);
  const interval = () => (fine.checked ? 5 : contourStep);
  const origin = tileOrigin(
    Number(toggle.dataset.lat),
    Number(toggle.dataset.lon),
  );
  const layer = world.addChild(new Container());
  const loaded = new Map<string, ReturnType<typeof relief>>();
  const pending = new Set<string>(),
    failed = new Set<string>();
  const labels = Array.from({ length: 32 }, () => {
    const el = document.createElement("span");
    el.className = "spot";
    el.hidden = true;
    host.append(el);
    return el;
  });
  const m = origin.metres;
  if (!Number.isFinite(m) || origin.y < 0 || origin.y >= 8192) {
    toggle.disabled = true;
    status.textContent = "Terrain outside coverage";
    return () => false;
  }
  const allowed = new Set(
    sampleRoute(route, (a, b, f) => {
      const x = a.x + (b.x - a.x) * f,
        y = a.y + (b.y - a.y) * f;
      return Math.floor(origin.x + x / m) + "/" + Math.floor(origin.y - y / m);
    }),
  );
  // Retain small source images when discarding off-screen GPU textures.
  const images = new Map<string, HTMLImageElement>();
  let needed = new Set<string>();
  function install(key: string, img: HTMLImageElement) {
    const [x, y] = key.split("/").map(Number);
    const tile = relief(img, m / 256, interval());
    tile.sprite.position.set(
      (x - origin.x) * m * scale,
      (y - origin.y) * m * scale,
    );
    tile.sprite.width = tile.sprite.height = m * scale + 0.5;
    loaded.get(key)?.sprite.destroy({ texture: true, textureSource: true });
    loaded.set(key, tile);
    layer.addChild(tile.sprite);
  }
  fine.onchange = () => {
    for (const [key, tile] of loaded) install(key, tile.image);
    invalidate();
  };
  function load(x: number, y: number, key: string) {
    const cached = images.get(key);
    if (cached) {
      try {
        install(key, cached);
      } catch {
        failed.add(key);
      }
      invalidate();
      return;
    }
    const img = new Image();
    pending.add(key);
    img.onload = () => {
      pending.delete(key);
      images.set(key, img);
      if (!needed.has(key)) return;
      try {
        install(key, img);
      } catch {
        failed.add(key);
      }
      invalidate();
    };
    img.onerror = () => {
      pending.delete(key);
      failed.add(key);
      invalidate();
    };
    img.src = "/terrain/" + x + "/" + y + ".png";
  }
  toggle.onchange = () => {
    invalidate();
  };
  return (p: V & { h: V }, w: number, h: number) => {
    const radius = Math.hypot(w, h) / 2 / scale;
    const x0 = origin.x + p.x / m,
      y0 = origin.y - p.y / m;
    const visible = new Set<string>();
    let used = 0,
      missing = false,
      waiting = false;
    const placed: { a: number; b: number; index: boolean }[] = [];
    const spots: { a: number; b: number; text: string }[] = [];
    function label(a: number, b: number, text: string, index: boolean) {
      if (
        used >= labels.length ||
        a < 32 ||
        a > w - 32 ||
        b < 22 ||
        b > h - 57 ||
        Math.hypot(a - w / 2, b - h / 2) < 46 ||
        (a < 172 && b < 147) ||
        (a > w - 152 && b < 138) ||
        (a < 142 && b > h - 96)
      )
        return;
      if (
        placed.some(
          (q) =>
            (Math.abs(q.a - a) < 72 && Math.abs(q.b - b) < 30) ||
            (index && q.index && Math.hypot(q.a - a, q.b - b) < 100),
        )
      )
        return;
      const el = labels[used++];
      if (el.textContent !== text) el.textContent = text;
      el.style.color = index ? "#ffdf98" : "#defbed";
      el.style.backgroundColor = index ? "#13212d" : "#0c2737b0";
      el.hidden = false;
      el.style.transform =
        "translate(" + a + "px," + b + "px) translate(-50%,-50%)";
      placed.push({ a, b, index });
    }
    if (toggle.checked) {
      for (let y = Math.floor(y0 - radius / m); y <= y0 + radius / m; y++)
        for (let x = Math.floor(x0 - radius / m); x <= x0 + radius / m; x++) {
          const key = x + "/" + y;
          visible.add(key);
          const tile = loaded.get(key);
          if (!tile) {
            if (!allowed.has(key) || failed.has(key)) missing = true;
            else {
              waiting = true;
              if (!pending.has(key)) load(x, y, key);
            }
            continue;
          }
          for (const anchor of tile.anchors) {
            const q = {
              x: (x + anchor.x / 256 - origin.x) * m,
              y: (origin.y - y - anchor.y / 256) * m,
            };
            if (Math.abs(q.x - p.x) > radius || Math.abs(q.y - p.y) > radius)
              continue;
            const point = screen(q, p, p.h, scale);
            label(w / 2 + point.x, h / 2 + point.y, anchor.z + " m", true);
          }
          const spacing = Math.max(1, Math.round(((145 / scale) * 256) / m));
          for (
            let j = Math.max(
              0,
              Math.floor(((y0 - y - radius / m) * 256) / spacing) * spacing,
            );
            j < 256 && j < (y0 - y + radius / m) * 256;
            j += spacing
          )
            for (
              let i = Math.max(
                0,
                Math.floor(((x0 - x - radius / m) * 256) / spacing) * spacing,
              );
              i < 256 && i < (x0 - x + radius / m) * 256;
              i += spacing
            ) {
              const pos = screen(
                {
                  x: (x + (i + 0.5) / 256 - origin.x) * m,
                  y: (origin.y - y - (j + 0.5) / 256) * m,
                },
                p,
                p.h,
                scale,
              );
              const a = pos.x + w / 2,
                b = pos.y + h / 2;
              spots.push({
                a,
                b,
                text: "• " + Math.round(tile.h[j * 256 + i]) + " m",
              });
            }
        }
    }
    for (const spot of spots) label(spot.a, spot.b, spot.text, false);
    needed = visible;
    for (const [k, t] of loaded)
      if (!needed.has(k)) {
        t.sprite.destroy({ texture: true, textureSource: true });
        loaded.delete(k);
      }
    for (let i = used; i < labels.length; i++) labels[i].hidden = true;
    const message = !toggle.checked
      ? "Abstract grid"
      : missing
        ? "Some terrain unavailable"
        : waiting
          ? "Loading terrain…"
          : `Contours ${interval()} m · labels 100 m`;
    if (status.textContent !== message) status.textContent = message;
    return toggle.checked && !missing && !waiting && loaded.size > 0;
  };
}
