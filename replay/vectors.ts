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
const tiles = 8192;
export function tileOrigin(lat: number, lon: number) {
  const rad = (lat * Math.PI) / 180;
  return {
    x: ((lon + 180) / 360) * tiles,
    y: ((1 - Math.asinh(Math.tan(rad)) / Math.PI) * tiles) / 2,
    metres: (360 * 111195 * Math.cos(rad)) / tiles,
  };
}
export const height = (r: number, g: number, b: number) =>
  r * 256 + g + b / 256 - 32768;
