import { request } from "./data.ts";
import { checkpoints } from "./route-weather.ts";
import type { Kind, Stop } from "./replay/shelter.ts";
type Tags = Record<string, string>;
export function classify(tags: Tags[]): Kind {
  const buildings = tags.filter(
    (t) => t.building && !["no", "roof", "shed", "garage"].includes(t.building),
  );
  const trees = tags.filter(
    (t) => t.natural === "tree" || t.natural === "tree_row",
  ).length;
  if (tags.some((t) => t.natural === "wood" || t.landuse === "forest"))
    return "forest";
  // Containment is stronger evidence than a nearby feature count.
  if (
    tags.some((t) => t.leisure === "park" || t.leisure === "recreation_ground")
  )
    return "park";
  if (
    tags.some(
      (t) =>
        t.natural === "coastline" ||
        (t.natural === "water" &&
          !["pond", "pool", "swimming_pool", "basin"].includes(t.water)) ||
        t.waterway === "canal" ||
        t.waterway === "river" ||
        t.waterway === "riverbank",
    )
  )
    return "water";
  if (
    buildings.length >= 12 ||
    buildings.filter((t) => Number(t["building:levels"]) >= 5).length >= 3
  )
    return "city";
  if (buildings.length >= 4 || trees >= 6) return "suburban";
  if (
    tags.some((t) =>
      ["residential", "commercial", "industrial", "retail"].includes(t.landuse),
    )
  )
    return "suburban";
  if (
    tags.some(
      (t) =>
        ["grass", "meadow", "farmland"].includes(t.landuse) ||
        t.natural === "grassland",
    )
  )
    return "open";
  return "unknown";
}
function query(loc: string) {
  return `is_in(${loc})->.a;
 (area.a["natural"~"^(wood|grassland)$"];
 area.a["leisure"~"^(park|recreation_ground)$"];
 area.a["landuse"~"^(forest|residential|commercial|industrial|retail|grass|meadow|farmland)$"];
 way(around:80,${loc})["building"];
 nwr(around:60,${loc})["natural"~"^(tree|tree_row)$"];
 wr(around:60,${loc})["natural"~"^(water|coastline)$"];
 wr(around:60,${loc})["waterway"~"^(river|riverbank|canal)$"];);
 out tags;out count;`;
}
export async function landscapes(
  points: Parameters<typeof checkpoints>[0],
): Promise<Stop[]> {
  const stops = checkpoints(points);
  const locations = stops.map((p) => p.lat.toFixed(4) + "," + p.lon.toFixed(4));
  const keys = [...new Set(locations)];
  const kinds = new Map<string, Kind>();
  for (let i = 0; i < keys.length; i += 25) {
    const batch = keys.slice(i, i + 25);
    try {
      const data = await request("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: { "User-Agent": "WindyRuns/1.0 (route environment analysis)" },
        body: new URLSearchParams({
          data: "[out:json][timeout:12];" + batch.map(query).join("\n"),
        }),
      });
      if (data.remark) throw Error();
      let tags: Tags[] = [];
      const results: Kind[] = [];
      for (const item of data.elements) {
        if (item.type === "count") {
          results.push(classify(tags));
          tags = [];
        } else if (item.tags) tags.push(item.tags);
      }
      if (results.length !== batch.length) throw Error();
      batch.forEach((key, j) => kinds.set(key, results[j]));
    } catch {
      break;
    } // Stop on throttling or partial replies, keep completed batches.
  }
  return stops.map((p, i) => ({
    t: p.t - points[0].t,
    kind: kinds.get(locations[i]) ?? "unavailable",
  }));
}
