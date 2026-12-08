// Pure helpers for scripts/osm/fetch-osm.mjs (kept separate so they can be unit-tested
// without touching the network). Coordinates are GeoJSON order: [lon, lat].

/** `barrier=*` values exported as campus access points. Single source of truth. */
export const GATE_BARRIERS = new Set([
  "gate",
  "lift_gate",
  "entrance",
  "turnstile",
]);

/** Overpass regex matching GATE_BARRIERS, e.g. `^(gate|lift_gate|…)$`. */
export const GATE_BARRIER_REGEX = `^(${[...GATE_BARRIERS].join("|")})$`;

/** Max distance (m) to attach a free-standing `entrance=*` node to a building outline. */
export const ENTRANCE_SNAP_METERS = 25;

/** 6 decimals ≈ 11 cm: plenty for building footprints. */
const round = (n) => Math.round(n * 1e6) / 1e6;
const toCoord = (p) => [round(p.lon), round(p.lat)];
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const isClosedRing = (ring) => ring.length >= 4 && same(ring[0], ring.at(-1));

/**
 * Pull a short building code out of OSM tags.
 * Priority: ref → building:ref → short_name → trailing "(CODE)" in the name, e.g.
 * "Centro de Tecnología Avanzada para la Producción (CETEC)" → "CETEC".
 * @param {Record<string, string>} tags
 * @returns {string | null}
 */
export function extractCode(tags) {
  const direct = tags.ref ?? tags["building:ref"] ?? tags.short_name;
  if (direct?.trim()) return direct.trim();
  const m = /\(([A-ZÁÉÍÓÚÑ0-9][A-ZÁÉÍÓÚÑ0-9 .&-]{1,15})\)\s*$/.exec(
    tags.name ?? "",
  );
  return m ? m[1].trim() : null;
}

/**
 * Parse OSM `building:levels`, which is free text ("3", "3;4", "2-3", "dos").
 * Takes the leading integer; anything unparseable or ≤ 0 becomes null.
 * @param {string | undefined} value
 * @returns {number | null}
 */
export function parseLevels(value) {
  const n = Number.parseInt(value ?? "", 10);
  return n > 0 ? n : null;
}

/**
 * Stitch an unordered list of ways (arrays of [lon, lat]) into closed rings.
 * Used to assemble the outer/inner rings of multipolygon relations; segments that
 * cannot be closed are dropped.
 * @param {Array<Array<[number, number]>>} segments
 * @returns {Array<Array<[number, number]>>}
 */
export function stitchRings(segments) {
  const pending = segments.filter((s) => s.length > 1).map((s) => [...s]);
  const rings = [];
  while (pending.length) {
    let ring = pending.shift();
    let grew = true;
    while (!same(ring[0], ring.at(-1)) && grew) {
      grew = false;
      for (let i = 0; i < pending.length; i++) {
        const seg = pending[i];
        if (same(ring.at(-1), seg[0])) ring = ring.concat(seg.slice(1));
        else if (same(ring.at(-1), seg.at(-1)))
          ring = ring.concat([...seg].reverse().slice(1));
        else if (same(ring[0], seg.at(-1))) ring = seg.concat(ring.slice(1));
        else if (same(ring[0], seg[0]))
          ring = [...seg].reverse().concat(ring.slice(1));
        else continue;
        pending.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (isClosedRing(ring)) rings.push(ring);
  }
  return rings;
}

/**
 * Even-odd point-in-ring test.
 * @param {[number, number]} pt
 * @param {Array<[number, number]>} ring  closed ring
 */
export function pointInRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}

/** Inside the outer ring and not inside any hole. `poly` = [outer, ...holes]. */
const pointInPolygon = (pt, poly) =>
  pointInRing(pt, poly[0]) &&
  !poly.slice(1).some((hole) => pointInRing(pt, hole));

/** Polygons of a geometry as a list of [outer, ...holes]. */
const polygonsOf = (geometry) =>
  geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;

/** Signed shoelace area of a ring (degrees², only used for comparisons/weights). */
const ringArea = (ring) => {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return a / 2;
};

/**
 * Convert an Overpass element (way or relation, fetched with `out geom`) into a GeoJSON
 * Polygon / MultiPolygon geometry. Returns null when no closed ring can be built
 * (e.g. an open way mistakenly tagged `building=*`).
 * @param {any} el
 */
export function elementToGeometry(el) {
  if (el.type === "way") {
    const ring = (el.geometry ?? []).map(toCoord);
    return isClosedRing(ring) ? { type: "Polygon", coordinates: [ring] } : null;
  }
  if (el.type === "relation") {
    const ways = (role) =>
      (el.members ?? [])
        .filter(
          (m) => m.type === "way" && m.geometry && (m.role || "outer") === role,
        )
        .map((m) => m.geometry.map(toCoord));
    const outers = stitchRings(ways("outer"));
    if (!outers.length) return null;
    // Each hole belongs to the outer ring that contains its first vertex.
    const polys = outers.map((outer) => [outer]);
    for (const inner of stitchRings(ways("inner"))) {
      const owner = polys.find(([outer]) => pointInRing(inner[0], outer));
      if (owner) owner.push(inner);
    }
    return polys.length === 1
      ? { type: "Polygon", coordinates: polys[0] }
      : { type: "MultiPolygon", coordinates: polys };
  }
  return null;
}

/**
 * A point guaranteed to lie on the building (for pins/labels), on its largest part.
 * Uses the area-weighted centroid when it falls inside; for L/U shapes or courtyards
 * it falls back to the middle of the widest inside span of a horizontal line through
 * the centroid.
 * @param {{type: string, coordinates: any}} geometry
 * @returns {[number, number]}
 */
export function labelPoint(geometry) {
  const poly = polygonsOf(geometry).reduce((a, b) =>
    Math.abs(ringArea(b[0])) > Math.abs(ringArea(a[0])) ? b : a,
  );
  const outer = poly[0];
  const area = ringArea(outer);
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = outer.length - 1; i < outer.length; j = i++) {
    const f = outer[j][0] * outer[i][1] - outer[i][0] * outer[j][1];
    cx += (outer[j][0] + outer[i][0]) * f;
    cy += (outer[j][1] + outer[i][1]) * f;
  }
  const c = area ? [cx / (6 * area), cy / (6 * area)] : outer[0];
  if (pointInPolygon(c, poly)) return [round(c[0]), round(c[1])];

  // Scanline fallback: crossings of y = c[1] with every ring, paired into inside spans.
  const y = c[1];
  const xs = [];
  for (const ring of poly) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y) xs.push(xi + ((y - yi) * (xj - xi)) / (yj - yi));
    }
  }
  xs.sort((a, b) => a - b);
  let best = null;
  for (let k = 0; k + 1 < xs.length; k += 2) {
    if (!best || xs[k + 1] - xs[k] > best[1] - best[0])
      best = [xs[k], xs[k + 1]];
  }
  return best ? [round((best[0] + best[1]) / 2), round(y)] : outer[0];
}

/**
 * Approximate distance in metres from a point to a polygon: 0 if inside (holes are not
 * inside), otherwise the distance to the nearest edge, holes included. Equirectangular
 * projection, accurate to well under 1% at campus scale.
 * @param {[number, number]} pt  [lon, lat]
 * @param {{type: string, coordinates: any}} geometry
 */
export function distanceToPolygon(pt, geometry) {
  const kx = 111_320 * Math.cos((pt[1] * Math.PI) / 180);
  const ky = 110_540;
  const xy = ([lon, lat]) => [(lon - pt[0]) * kx, (lat - pt[1]) * ky]; // pt at origin
  let best = Infinity;
  for (const poly of polygonsOf(geometry)) {
    if (pointInPolygon(pt, poly)) return 0;
    for (const ring of poly) {
      const r = ring.map(xy);
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [xi, yi] = r[i];
        const dx = r[j][0] - xi;
        const dy = r[j][1] - yi;
        const len2 = dx * dx + dy * dy;
        const t = len2
          ? Math.max(0, Math.min(1, -(xi * dx + yi * dy) / len2))
          : 0;
        best = Math.min(best, Math.hypot(xi + t * dx, yi + t * dy));
      }
    }
  }
  return best;
}

/** Stable order for diffs: by OSM type, then numeric id (renames don't reshuffle). */
const byOsmId = (a, b) => {
  const [ta, ia] = a.id.split("/");
  const [tb, ib] = b.id.split("/");
  return ta.localeCompare(tb) || Number(ia) - Number(ib);
};

/**
 * Turn raw Overpass elements into the two output datasets.
 * @param {any[]} elements  buildings (ways/relations with geom) + entrance/gate nodes
 */
export function buildDatasets(elements) {
  const buildingEls = elements.filter(
    (e) => (e.type === "way" || e.type === "relation") && e.tags?.building,
  );
  const entranceNodes = elements.filter(
    (e) =>
      e.type === "node" &&
      (e.tags?.entrance || GATE_BARRIERS.has(e.tags?.barrier)),
  );

  const buildings = [];
  const nodeOwner = new Map(); // way node id → building id
  const coordOwner = new Map(); // "lon,lat" on a relation outline → building id
  for (const el of buildingEls) {
    const geometry = elementToGeometry(el);
    if (!geometry) continue;
    const id = `${el.type}/${el.id}`;
    if (el.type === "way") {
      for (const n of el.nodes ?? []) nodeOwner.set(n, id);
    } else {
      // Relation members come back without node ids under `out geom`: match by coordinate.
      for (const poly of polygonsOf(geometry))
        for (const ring of poly)
          for (const c of ring) coordOwner.set(c.join(","), id);
    }
    buildings.push({
      id,
      name: el.tags.name ?? null,
      code: extractCode(el.tags),
      building: el.tags.building,
      levels: parseLevels(el.tags["building:levels"]),
      center: labelPoint(geometry),
      geometry,
    });
  }

  const nearestBuilding = (coord) => {
    let best = null;
    for (const b of buildings) {
      const d = distanceToPolygon(coord, b.geometry);
      if (d <= ENTRANCE_SNAP_METERS && (!best || d < best.d))
        best = { id: b.id, d };
    }
    return best?.id ?? null;
  };

  const entrances = entranceNodes.map((n) => {
    const coord = toCoord(n);
    // "building": a door (entrance=*). "campus": a gate in the campus fence, which never
    // belongs to a building even if it happens to be a vertex of one.
    const kind = n.tags.entrance ? "building" : "campus";
    const buildingId =
      kind === "building"
        ? (nodeOwner.get(n.id) ??
          coordOwner.get(coord.join(",")) ??
          nearestBuilding(coord))
        : null;
    return {
      id: `node/${n.id}`,
      kind,
      buildingId,
      entrance: n.tags.entrance ?? null,
      barrier: n.tags.barrier ?? null,
      access: n.tags.access ?? null,
      name: n.tags.name ?? null,
      ref: n.tags.ref ?? null,
      wheelchair: n.tags.wheelchair ?? null,
      coordinates: coord,
    };
  });

  return {
    buildings: buildings.sort(byOsmId),
    entrances: entrances.sort(byOsmId),
  };
}

/**
 * Serialize as JSON with one array item per line, so a 2,000-vertex file stays ~180
 * lines and diffs show exactly which building changed.
 * @param {Record<string, unknown>} meta
 * @param {string} key
 * @param {unknown[]} items
 */
export function toLineJson(meta, key, items) {
  const head = JSON.stringify({ ...meta, count: items.length }).slice(0, -1);
  const rows = items.map((i) => JSON.stringify(i)).join(",\n");
  return `${head},${JSON.stringify(key)}:[\n${rows}\n]}\n`;
}
