// Contour intervals are vertical metres. Use an open lower bound to
// avoid drawing an edge twice when a sample falls exactly on a level.
export const indexInterval = 100;
export const contourStep = indexInterval / 4;
export function levels(lo: number, hi: number, step: number) {
  const values: number[] = [];
  if (hi - lo > 500) return values;
  for (let z = (Math.floor(lo / step) + 1) * step; z <= hi; z += step)
    values.push(z);
  return values;
}
