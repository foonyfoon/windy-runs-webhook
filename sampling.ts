// Seconds of elapsed activity time, including pauses. Reserve both endpoints.
export function sampleTimes(start: number, end: number) {
  const duration = end - start;
  if (!Number.isFinite(duration) || duration < 0)
    throw new RangeError("Invalid activity duration");
  const gaps = Math.min(999, Math.floor(duration / 300));
  if (!gaps) return [start + Math.floor(duration / 2)];
  return Array.from({ length: gaps + 1 }, (_, i) =>
    i === gaps ? end : start + Math.floor((duration * i) / gaps),
  );
}
export function sampleRoute<P extends { t: number }, T>(
  route: P[],
  interpolate: (a: P, b: P, f: number, t: number) => T,
): T[] {
  if (!route.length) return [];
  let i = 0;
  return sampleTimes(route[0].t, route.at(-1)!.t).map((t) => {
    while (i + 1 < route.length && route[i + 1].t <= t) i++;
    const a = route[i],
      b = route[i + 1] ?? a;
    return interpolate(a, b, a === b ? 0 : (t - a.t) / (b.t - a.t), t);
  });
}
