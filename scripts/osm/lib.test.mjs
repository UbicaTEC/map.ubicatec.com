import { describe, expect, test } from "vitest";
import {
  ENTRANCE_SNAP_METERS,
  GATE_BARRIER_REGEX,
  buildDatasets,
  distanceToPolygon,
  elementToGeometry,
  extractCode,
  labelPoint,
  parseLevels,
  pointInRing,
  stitchRings,
  toLineJson,
} from "./lib.mjs";

// ---- fixtures -------------------------------------------------------------------------

/** Closed Overpass `geometry` ([{lat, lon}]) for an axis-aligned rectangle. */
const rect = (lon, lat, w = 1, h = w) => [
  { lat, lon },
  { lat, lon: lon + w },
  { lat: lat + h, lon: lon + w },
  { lat: lat + h, lon },
  { lat, lon },
];
const way = (id, geometry, tags = {}, nodes = []) => ({
  type: "way",
  id,
  nodes,
  tags: { building: "yes", ...tags },
  geometry,
});
const relation = (id, members, tags = {}) => ({
  type: "relation",
  id,
  tags: { building: "yes", ...tags },
  members: members.map(([role, geometry]) => ({ type: "way", role, geometry })),
});
const node = (id, lon, lat, tags) => ({ type: "node", id, lon, lat, tags });

// ~11 m square on Campus Monterrey, and the metres per 0.0001° of longitude there.
const CAMPUS = [-100.29, 25.65];
const M_PER_LON = 111_320 * Math.cos((CAMPUS[1] * Math.PI) / 180) * 1e-4; // ≈10.04 m
const campusSquare = () => rect(CAMPUS[0], CAMPUS[1], 0.0001);

// ---- tags ----------------------------------------------------------------------------

describe("extractCode", () => {
  test.each([
    [{ ref: "A1", name: "Aulas I" }, "A1"],
    [{ "building:ref": "B2" }, "B2"],
    [{ short_name: "CIAP" }, "CIAP"],
    [
      { name: "Centro de Tecnología Avanzada para la Producción (CETEC)" },
      "CETEC",
    ],
    [{ name: "Auditorio Luis Elizondo (ALE)" }, "ALE"],
    [{ name: "Oficinas Administrativas (Campus Norte)" }, null],
    [{ name: "BiblioTEC" }, null],
    [{}, null],
  ])("%o → %s", (tags, code) => expect(extractCode(tags)).toBe(code));
});

describe("parseLevels (free-text building:levels)", () => {
  test.each([
    ["3", 3],
    ["3;4", 3],
    ["2-3", 2],
    ["dos", null],
    ["0", null],
    [undefined, null],
  ])("%s → %s", (raw, levels) => expect(parseLevels(raw)).toBe(levels));
});

test("GATE_BARRIER_REGEX is built from the single GATE_BARRIERS set", () => {
  const re = new RegExp(GATE_BARRIER_REGEX);
  expect(
    ["gate", "lift_gate", "entrance", "turnstile"].every((v) => re.test(v)),
  ).toBe(true);
  expect(re.test("fence")).toBe(false);
  expect(re.test("gate_house")).toBe(false);
});

// ---- geometry ------------------------------------------------------------------------

describe("stitchRings", () => {
  test("joins unordered and reversed segments into one closed ring", () => {
    const rings = stitchRings([
      [
        [1, 0],
        [1, 1],
      ],
      [
        [0, 0],
        [1, 0],
      ],
      [
        [0, 0],
        [0, 1],
        [1, 1],
      ], // reversed relative to the walk
    ]);
    expect(rings).toHaveLength(1);
    expect(rings[0][0]).toEqual(rings[0].at(-1));
    expect(rings[0]).toHaveLength(5);
  });

  test("drops segments that never close", () => {
    expect(
      stitchRings([
        [
          [0, 0],
          [1, 0],
          [1, 1],
        ],
      ]),
    ).toEqual([]);
  });
});

describe("elementToGeometry", () => {
  test("closed way → Polygon", () => {
    const g = elementToGeometry(way(1, rect(0, 0)));
    expect(g.type).toBe("Polygon");
    expect(g.coordinates[0]).toHaveLength(5);
  });

  test("open way tagged building=* is rejected", () => {
    expect(elementToGeometry(way(1, rect(0, 0).slice(0, 4)))).toBeNull();
    expect(elementToGeometry(way(1, rect(0, 0).slice(0, 2)))).toBeNull();
  });

  test("relation with one outer keeps its inner rings as holes", () => {
    const g = elementToGeometry(
      relation(1, [
        ["outer", rect(0, 0, 10)],
        ["inner", rect(2, 2, 2)],
      ]),
    );
    expect(g.type).toBe("Polygon");
    expect(g.coordinates).toHaveLength(2);
  });

  test("relation with 2 outers assigns each hole to the outer that contains it", () => {
    const g = elementToGeometry(
      relation(1, [
        ["outer", rect(0, 0, 10)],
        ["outer", rect(20, 0, 10)],
        ["inner", rect(22, 2, 2)], // inside the second outer
      ]),
    );
    expect(g.type).toBe("MultiPolygon");
    expect(g.coordinates.map((poly) => poly.length)).toEqual([1, 2]);
  });
});

describe("labelPoint", () => {
  test("rectangle → its centre", () => {
    expect(labelPoint(elementToGeometry(way(1, rect(0, 0, 2))))).toEqual([
      1, 1,
    ]);
  });

  test("U shape: the centroid falls in the notch, the label still lands inside", () => {
    // 0..3 wide, 0..3 tall, notch x∈[1,2], y∈[1,3] cut from the top.
    const u = [
      [0, 0],
      [3, 0],
      [3, 3],
      [2, 3],
      [2, 1],
      [1, 1],
      [1, 3],
      [0, 3],
      [0, 0],
    ];
    const g = { type: "Polygon", coordinates: [u] };
    const p = labelPoint(g);
    expect(pointInRing(p, u)).toBe(true);
    expect(p[0] > 1 && p[0] < 2).toBe(false); // not in the notch
  });

  test("courtyard: the label avoids the hole", () => {
    const g = elementToGeometry(
      relation(1, [
        ["outer", rect(0, 0, 9)],
        ["inner", rect(3, 3, 3)], // hole around the centroid
      ]),
    );
    const p = labelPoint(g);
    expect(pointInRing(p, g.coordinates[0])).toBe(true);
    expect(pointInRing(p, g.coordinates[1])).toBe(false);
  });

  test("MultiPolygon: uses the largest part", () => {
    const g = elementToGeometry(
      relation(1, [
        ["outer", rect(0, 0, 1)],
        ["outer", rect(10, 10, 4)],
      ]),
    );
    expect(labelPoint(g)).toEqual([12, 12]);
  });
});

describe("distanceToPolygon", () => {
  const g = elementToGeometry(way(1, campusSquare()));

  test("0 inside", () => {
    expect(
      distanceToPolygon([CAMPUS[0] + 0.00005, CAMPUS[1] + 0.00005], g),
    ).toBe(0);
  });

  test("real metres outside", () => {
    const d = distanceToPolygon([CAMPUS[0] + 0.0003, CAMPUS[1] + 0.00005], g); // 0.0002° east
    expect(d).toBeCloseTo(2 * M_PER_LON, 0);
  });

  test("a point in a courtyard is outside, at its distance to the hole's edge", () => {
    const court = elementToGeometry(
      relation(1, [
        ["outer", rect(CAMPUS[0], CAMPUS[1], 0.0009)],
        ["inner", rect(CAMPUS[0] + 0.0003, CAMPUS[1] + 0.0003, 0.0003)],
      ]),
    );
    const d = distanceToPolygon(
      [CAMPUS[0] + 0.00045, CAMPUS[1] + 0.00045],
      court,
    );
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThan(20);
  });
});

// ---- datasets ------------------------------------------------------------------------

describe("buildDatasets", () => {
  test("links doors by way node, relation coordinate and 25 m snap; gates never link", () => {
    const { buildings, entrances } = buildDatasets([
      way(10, rect(0, 0), { name: "Aulas I" }, [1, 2, 3, 4, 1]),
      relation(20, [["outer", rect(5, 5)]], { name: "Aulas IV" }),
      way(30, rect(9, 9), {}, [50, 51, 52, 53, 50]),
      node(2, 1, 0, { entrance: "main" }), // vertex of way/10
      node(99, 6, 5, { entrance: "yes" }), // vertex of relation/20
      node(100, 50, 50, { entrance: "yes" }), // nowhere near anything
      node(50, 9, 9, { barrier: "gate" }), // gate that IS a vertex of way/30
      node(101, 9.5, 9.5, { barrier: "gate" }), // gate inside way/30
      node(102, 9.5, 9.5, { barrier: "fence" }), // not an access point
    ]);

    // Stable order by OSM type then id, not by name.
    expect(buildings.map((b) => b.id)).toEqual([
      "relation/20",
      "way/10",
      "way/30",
    ]);
    expect(Object.keys(buildings[0])).toEqual([
      "id",
      "name",
      "code",
      "building",
      "levels",
      "center",
      "geometry",
    ]);
    expect(entrances.map((e) => [e.id, e.kind, e.buildingId])).toEqual([
      ["node/2", "building", "way/10"],
      ["node/50", "campus", null],
      ["node/99", "building", "relation/20"],
      ["node/100", "building", null],
      ["node/101", "campus", null],
    ]);
  });

  test(`snaps a loose door only within ${ENTRANCE_SNAP_METERS} m`, () => {
    const b = way(1, campusSquare());
    const east = (m) =>
      node(
        m,
        CAMPUS[0] + 0.0001 + (m / M_PER_LON) * 1e-4,
        CAMPUS[1] + 0.00005,
        {
          entrance: "yes",
        },
      );
    const { entrances } = buildDatasets([
      b,
      east(5),
      east(24),
      east(26),
      east(40),
    ]);
    expect(entrances.map((e) => e.buildingId)).toEqual([
      "way/1",
      "way/1",
      null,
      null,
    ]);
  });

  test("skips buildings without a valid polygon and parses free-text levels", () => {
    const { buildings } = buildDatasets([
      way(1, rect(0, 0).slice(0, 4)), // open way
      way(2, rect(0, 0), { "building:levels": "3;4" }),
      way(3, rect(2, 2), { "building:levels": "dos" }),
    ]);
    expect(buildings.map((b) => [b.id, b.levels])).toEqual([
      ["way/2", 3],
      ["way/3", null],
    ]);
  });
});

test("toLineJson writes valid JSON with one item per line", () => {
  const out = toLineJson({ source: "osm" }, "items", [{ a: 1 }, { a: [1, 2] }]);
  expect(JSON.parse(out)).toEqual({
    source: "osm",
    count: 2,
    items: [{ a: 1 }, { a: [1, 2] }],
  });
  expect(out.trimEnd().split("\n")).toEqual([
    '{"source":"osm","count":2,"items":[',
    '{"a":1},',
    '{"a":[1,2]}',
    "]}",
  ]);
  expect(JSON.parse(toLineJson({}, "items", []))).toEqual({
    count: 0,
    items: [],
  });
});
