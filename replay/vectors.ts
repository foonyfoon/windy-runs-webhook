export type V = { x: number; y: number };
export const length = (v: V) => Math.hypot(v.x, v.y);
export const mix = (a: number, b: number, f: number) => a + (b - a) * f;
export const blend = (a: V, b: V, f: number) => ({
  x: mix(a.x, b.x, f),
  y: mix(a.y, b.y, f),
});
export const minus = (a: V, b: V) => ({ x: a.x - b.x, y: a.y - b.y });
export function project(v: V, h: V) {
  return { x: v.x * h.y - v.y * h.x, y: -(v.x * h.x + v.y * h.y) };
}
export function screen(q: V, p: V, h: V, scale: number) {
  const v = project(minus(q, p), h);
  return { x: v.x * scale, y: v.y * scale };
}
