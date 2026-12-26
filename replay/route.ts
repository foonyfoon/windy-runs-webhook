import { length, minus, blend, mix, type V } from "./vectors.ts";
export type Fix = V & {
  alt?: number;
  t: number;
  d: number;
  speed: number;
  w: V | null;
};
export function localRoute(
  points: {
    lat: number;
    lon: number;
    alt?: number;
    t: number;
    d?: number;
    v?: number;
  }[],
  winds: (V & { alt?: number; t: number })[],
): Fix[] {
  const byTime = new Map(winds.map(({ x, y, t }) => [t, { x, y }]));
  const start = points[0],
    result: Fix[] = [];
  const east = 111195 * Math.cos((start.lat * Math.PI) / 180);
  for (const p of points) {
    const prev = result.at(-1),
      t = p.t - start.t;
    if (prev && prev.t >= t) continue;
    const q = {
      x: (p.lon - start.lon) * east,
      y: (p.lat - start.lat) * 111195,
    };
    const step = prev ? length(minus(q, prev)) : 0;
    const d =
      p.d != null && start.d != null ? p.d - start.d : (prev?.d ?? 0) + step;
    result.push({
      ...q,
      alt: Number.isFinite(p.alt) ? p.alt : undefined,
      t,
      d,
      speed: 3.6 * (p.v ?? (prev ? step / (t - prev.t) : 0)),
      w: byTime.get(p.t) ?? null,
    });
  }
  return result;
}
// A 400 m stadium with two 100 m straights, starting halfway up the east side.
export function oval() {
  const r = 100 / Math.PI;
  return Array.from({ length: 1201 }, (_, i) => {
    const d = i / 3,
      t = i / 10;
    let x = r,
      y = d;
    if (d > 350) y = d - 400;
    else if (d > 250) {
      x = -r * Math.cos((d - 250) / r);
      y = -50 - r * Math.sin((d - 250) / r);
    } else if (d > 150) {
      x = -r;
      y = 200 - d;
    } else if (d > 50) {
      x = r * Math.cos((d - 50) / r);
      y = 50 + r * Math.sin((d - 50) / r);
    }
    return {
      x,
      y,
      t,
      d,
      alt: 30 + 4 * Math.sin((d * Math.PI) / 200),
      speed: 12,
      w: null,
    };
  });
}
function fixAt(route: Fix[], t: number) {
  let lo = 0,
    hi = route.length - 1;
  while (hi - lo > 1) {
    const m = (hi + lo) >> 1;
    if (route[m].t > t) hi = m;
    else lo = m;
  }
  const a = route[lo],
    b = route[hi],
    f = Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t)));
  return {
    ...blend(a, b, f),
    alt:
      f === 0
        ? a.alt
        : f === 1
          ? b.alt
          : a.alt != null && b.alt != null
            ? mix(a.alt, b.alt, f)
            : undefined,
    speed: mix(a.speed, b.speed, f),
    d: mix(a.d, b.d, f),
    w: f === 0 ? a.w : f === 1 ? b.w : a.w && b.w ? blend(a.w, b.w, f) : null,
  };
}
export function pose(route: Fix[], t: number, demo = false) {
  const p = fixAt(route, t);
  let v = { x: 0, y: 0 };
  for (let span = demo ? 0.1 : 2; span < route.at(-1)!.t * 2 + 4; span *= 2) {
    v = minus(fixAt(route, t + span), fixAt(route, t - span));
    if (length(v) > 0.05) break;
  }
  const n = length(v);
  return { ...p, h: n > 0.05 ? { x: v.x / n, y: v.y / n } : { x: 0, y: 1 } };
}
