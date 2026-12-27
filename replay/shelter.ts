export const terrain = {
  forest: ["Forest", 0.4, "#57ca93"],
  city: ["Dense buildings", 0.4, "#bc9bfa"],
  suburban: ["Mixed shelter", 0.3, "#f2ae79"],
  park: ["Park", 0.16, "#a7db6c"],
  open: ["Open land", 0.16, "#e6d274"],
  water: ["Waterfront", 0.16, "#59c9ff"],
  unknown: ["Unclassified", null, "#768990"],
  unavailable: ["Unavailable", null, "#52646e"],
} as const;
export type Kind = keyof typeof terrain;
export type Stop = { t: number; kind: Kind };
export function factor(kind: Kind) {
  const alpha = terrain[kind][1];
  return alpha === null ? null : 0.15 ** alpha;
}
export function terrainSections(stops: Stop[], total: number) {
  const sections: { start: number; end: number; kind: Kind }[] = [];
  for (const [i, p] of stops.entries()) {
    const end = i === stops.length - 1 ? total : (p.t + stops[i + 1].t) / 2;
    const last = sections.at(-1);
    if (last?.kind === p.kind) last.end = end;
    else sections.push({ start: last?.end ?? 0, end, kind: p.kind });
  }
  return sections;
}
// Running Writings model. Inputs in km/h, output in seconds per km.
// Relative air speed determines drag magnitude. Only its forward projection
// affects metabolic cost. Include self-generated drag in the calm baseline.
const mass = 68;
const area = 0.266 * 0.1173 * mass ** 0.6466;
const drag = (0.5 * 1.225 * 0.8 * area * 6.13) / (mass * 9.80665);
function cost(v: number, head = 0, cross = 0) {
  const forward = v + head;
  return (
    (8.09986 - 1.13918 + 0.1291 * v + 0.48105 * v * v) *
    (1 + drag * forward * Math.hypot(forward, cross))
  );
}
export function calmPace(speed: number, head: number, cross: number) {
  if (![speed, head, cross].every(Number.isFinite) || speed < 6 || speed > 43.2)
    return null;
  const target = cost(speed / 3.6, head / 3.6, cross / 3.6);
  let low = 0,
    high = 12;
  if (target <= cost(low) || target > cost(high)) return null;
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    if (cost(mid) < target) low = mid;
    else high = mid;
  }
  return 3600 / (1.8 * (low + high));
}
