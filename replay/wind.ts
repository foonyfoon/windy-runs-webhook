import { length, minus, project, type V } from "./vectors.ts";
export function from(speed: number, degrees: number) {
  const a = (degrees * Math.PI) / 180;
  return { x: -speed * Math.sin(a), y: -speed * Math.cos(a) };
}
export const bearing = (v: V) =>
  Math.round((Math.atan2(v.x, v.y) * 180) / Math.PI + 360) % 360;
export function windAt(w: V, h: V, speed: number) {
  const air = project(w, h);
  const apparent = minus(w, { x: h.x * speed, y: h.y * speed });
  return { air, head: air.y, right: -air.x, apparent: length(apparent) };
}

export const palette = {
  Headwind: 0xff797e,
  Crosswind: 0x65caff,
  Tailwind: 0x62efaa,
  Calm: 0xb4c6cf,
};
export function exposure(head: number, right: number) {
  const along = Math.abs(head),
    side = Math.abs(right);
  const longitudinal = head < 0 ? "Tailwind" : "Headwind";
  if (Math.hypot(head, right) < 0.05)
    return { name: "Calm", color: palette.Calm };
  // Blend only near the diagonals so nearly equal components don't flash between colours.
  const ratio = along / (along + side);
  const f = Math.max(0, Math.min(1, (ratio - 0.4) / 0.2));
  const channel = (shift: number) =>
    Math.round(
      ((palette.Crosswind >> shift) & 255) * (1 - f) +
        ((palette[longitudinal] >> shift) & 255) * f,
    );
  return {
    name: ratio >= 0.5 ? longitudinal : "Crosswind",
    color: (channel(16) << 16) | (channel(8) << 8) | channel(0),
  };
}
