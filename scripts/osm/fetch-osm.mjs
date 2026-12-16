#!/usr/bin/env node
// Precompute Campus Monterrey buildings + entrances from OpenStreetMap.
//
//   npm run osm:fetch
//
// Queries the Overpass API ONCE, at dev time, and writes:
//   data/buildings.json   every building inside the campus polygon
//                         (id, name, code, levels, label point, GeoJSON polygon)
//   data/entrances.json   building doors (`entrance=*`, linked to the building they sit on
//                         or within 25 m of) + campus gates (`barrier=gate|lift_gate|…`)
//
// Both files are committed, one array item per line. They are meant to be loaded by the
// seed (prisma/seed.mjs) so the web never calls Overpass at runtime; nothing reads them
// yet. Don't import them into the client bundle.

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GATE_BARRIER_REGEX, buildDatasets, toLineJson } from "./lib.mjs";

// OSM relation "Tecnológico de Monterrey" (alt_name "Campus Monterrey", amenity=university).
// Override with OSM_CAMPUS_RELATION=<id> if it ever gets re-mapped.
const CAMPUS_RELATION = Number(process.env.OSM_CAMPUS_RELATION ?? 21104322);
// Informational only (written to the files' metadata as the map's default centre); the
// query itself is scoped by CAMPUS_RELATION.
const MAP_CENTER = [-100.2895, 25.6515];

const ENDPOINTS = (
  process.env.OVERPASS_URL ??
  "https://overpass-api.de/api/interpreter,https://overpass.private.coffee/api/interpreter"
).split(",");
const MAX_ATTEMPTS = 4;

const outDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../data",
);

const query = `
[out:json][timeout:120];
rel(${CAMPUS_RELATION});
map_to_area->.campus;
(
  way[building](area.campus);
  relation[building](area.campus);
);
out body geom;
(
  node[entrance](area.campus);
  node[barrier~"${GATE_BARRIER_REGEX}"](area.campus);
);
out body;
`;

class HttpError extends Error {
  constructor(status, body) {
    super(`HTTP ${status}: ${body.slice(0, 120)}`);
    this.status = status;
  }
}

/** Only transient failures are worth retrying: network/timeout, 429 and 5xx. */
const isRetryable = (err) =>
  err instanceof HttpError
    ? err.status === 429 || err.status >= 500
    : !(err instanceof SyntaxError);

async function overpass(q) {
  for (let attempt = 1; ; attempt++) {
    const url = ENDPOINTS[(attempt - 1) % ENDPOINTS.length];
    try {
      const res = await fetch(url, {
        method: "POST",
        // overpass-api.de rejects requests without a User-Agent (HTTP 406).
        headers: {
          "User-Agent": "ubicatec-osm-precompute/1.0",
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: new URLSearchParams({ data: q }),
        signal: AbortSignal.timeout(180_000),
      });
      const text = await res.text();
      if (!res.ok) throw new HttpError(res.status, text);
      return JSON.parse(text);
    } catch (err) {
      if (attempt >= MAX_ATTEMPTS || !isRetryable(err)) throw err;
      const wait = 5_000 * attempt;
      console.warn(
        `  ${url} failed (${err.message}). Retrying in ${wait / 1000}s…`,
      );
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

console.log(`Querying Overpass for OSM relation ${CAMPUS_RELATION}…`);
const json = await overpass(query);

const { buildings, entrances } = buildDatasets(json.elements);
if (!buildings.length)
  throw new Error("Overpass returned no buildings; check CAMPUS_RELATION.");

const meta = {
  source: "OpenStreetMap contributors (ODbL) via Overpass API",
  osmTimestamp: json.osm3s?.timestamp_osm_base ?? null,
  campusRelation: CAMPUS_RELATION,
  mapCenter: MAP_CENTER,
  coordinateOrder: "[lon, lat] (GeoJSON)",
};

mkdirSync(outDir, { recursive: true });
writeFileSync(
  path.join(outDir, "buildings.json"),
  toLineJson(meta, "buildings", buildings),
);
writeFileSync(
  path.join(outDir, "entrances.json"),
  toLineJson(meta, "entrances", entrances),
);

const named = buildings.filter((b) => b.name).length;
const doors = entrances.filter((e) => e.kind === "building");
const linked = doors.filter((e) => e.buildingId).length;
console.log(
  `✔ data/buildings.json  ${buildings.length} buildings (${named} named)`,
);
console.log(
  `✔ data/entrances.json  ${entrances.length} entrances: ${doors.length} doors ` +
    `(${linked} linked to a building), ${entrances.length - doors.length} campus gates`,
);
