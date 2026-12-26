export const icons = {
  Rain: "🌧️",
  Fog: "🌫️",
  Snow: "🌨️",
  Thunderstorm: "⛈️",
  "Heat wave": "🌡️",
};
export type Effect = keyof typeof icons;
export type Section = {
  start: number;
  end: number;
  kind: Effect | null;
  level: number;
};
export function weatherKind(code?: number | null): Effect | null {
  if (code == null) return null;
  if ([45, 48].includes(code)) return "Fog";
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code))
    return "Rain";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return null;
}
export function sections(
  readings: { t: number; code?: number | null }[],
  start: number,
  total: number,
  minutes: number,
) {
  const result: Section[] = [];
  for (const { t, code } of readings) {
    const left = Math.max(0, t - start - minutes * 30),
      right = Math.min(total, t - start + minutes * 30);
    if (right <= left) continue;
    const kind = weatherKind(code);
    const level = [55, 57, 65, 67, 75, 82, 86, 95, 96, 99].includes(code ?? -1)
      ? 1
      : [51, 56, 61, 66, 71, 80, 85].includes(code ?? -1)
        ? 0.38
        : 0.68;
    result.push({ start: left, end: right, kind, level });
  }
  return result;
}
export function segments(rows: Section[]) {
  const result: Section[] = [];
  for (const row of rows) {
    const last = result.at(-1);
    if (last && last.kind === row.kind && last.end === row.start)
      last.end = row.end;
    else result.push({ ...row });
  }
  return result;
}
