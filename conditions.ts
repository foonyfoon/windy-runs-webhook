const labels: Record<number, string> = {
  2: "⛅ Partly cloudy",
  3: "☁️ Overcast",
  45: "🌫️ Fog",
  48: "🌫️ Rime fog",
  51: "🌦️ Light drizzle",
  53: "🌧️ Drizzle",
  55: "🌧️ Heavy drizzle",
  56: "🧊 Freezing drizzle",
  57: "🧊 Heavy freezing drizzle",
  61: "🌧️ Light rain",
  63: "🌧️ Rain",
  65: "🌧️ Heavy rain",
  66: "🧊 Freezing rain",
  67: "🧊 Heavy freezing rain",
  71: "🌨️ Light snow",
  73: "❄️ Snow",
  75: "❄️ Heavy snow",
  77: "❄️ Snow grains",
  80: "🌧️ Light showers",
  81: "🌧️ Showers",
  82: "🌧️ Heavy showers",
  85: "🌨️ Snow showers",
  86: "🌨️ Heavy snow showers",
  95: "⛈️ Thunderstorm",
  96: "⛈️ Storm with hail",
  99: "⛈️ Storm with heavy hail",
};
export function condition(code?: number | null, day?: number | null) {
  if (code === 0)
    return day === 1 ? "☀️ Sunny" : day === 0 ? "🌙 Clear night" : "Clear";
  if (code === 1) return day === 1 ? "🌤️ Mostly sunny" : "Mostly clear";
  if (code === 2 && day === 0) return "☁️ Partly cloudy";
  return code == null ? "Unavailable" : (labels[code] ?? "Unavailable");
}
