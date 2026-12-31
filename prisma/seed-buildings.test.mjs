import { describe, expect, test } from "vitest";
import {
  classifyCategory,
  loadNamedBuildings,
  toBuildingRecord,
} from "./seed-buildings.mjs";

const VALID_CATEGORIES = new Set([
  "academic",
  "library",
  "sports",
  "dining",
  "services",
]);

describe("seed-buildings", () => {
  test("loads exactly the 48 named buildings from data/buildings.json", () => {
    const named = loadNamedBuildings();
    expect(named).toHaveLength(48);
    expect(
      named.every((b) => typeof b.name === "string" && b.name.length > 0),
    ).toBe(true);
  });

  test("maps center [lon, lat], levels default, osmId, isDirectory, and geometry", () => {
    const sample = {
      id: "way/123",
      name: "Aulas IV",
      code: null,
      levels: null,
      center: [-100.288646, 25.649585],
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-100.289, 25.649],
            [-100.288, 25.649],
            [-100.288, 25.65],
            [-100.289, 25.649],
          ],
        ],
      },
    };

    const record = toBuildingRecord(sample, 3);
    expect(record).toEqual({
      id: "way/123",
      name: "Aulas IV",
      code: null,
      category: "academic",
      levels: 1,
      isDirectory: true,
      osmId: "way/123",
      lat: 25.649585,
      lon: -100.288646,
      geometry: sample.geometry,
      order: 3,
    });
  });

  test("classifies known campus buildings into valid categories", () => {
    expect(classifyCategory("BiblioTEC")).toBe("library");
    expect(classifyCategory("Arena Borregos")).toBe("sports");
    expect(classifyCategory("Wellness Center")).toBe("sports");
    expect(classifyCategory("Centrales")).toBe("dining");
    expect(classifyCategory("Starbucks")).toBe("dining");
    expect(classifyCategory("Señor Latino")).toBe("dining");
    expect(classifyCategory("Estacionamiento E1")).toBe("services");
    expect(classifyCategory("Rectoría del Tecnológico de Monterrey")).toBe(
      "services",
    );
    expect(classifyCategory("Aulas IV")).toBe("academic");
    expect(
      classifyCategory(
        "Centro de Tecnología Avanzada para la Producción (CETEC)",
      ),
    ).toBe("academic");
  });

  test("produces valid records for every named building in data/buildings.json", () => {
    const named = loadNamedBuildings();
    const ids = new Set();

    for (const [index, building] of named.entries()) {
      const record = toBuildingRecord(building, index);
      expect(ids.has(record.id)).toBe(false);
      ids.add(record.id);
      expect(record.osmId).toBe(record.id);
      expect(record.isDirectory).toBe(true);
      expect(record.levels).toBeGreaterThanOrEqual(1);
      expect(VALID_CATEGORIES.has(record.category)).toBe(true);
      // Campus Monterrey / San Pedro bounding sanity check (lat ~25.6, lon ~-100.3)
      expect(record.lat).toBeGreaterThan(25);
      expect(record.lat).toBeLessThan(26);
      expect(record.lon).toBeGreaterThan(-101);
      expect(record.lon).toBeLessThan(-100);
      expect(record.geometry).toEqual(building.geometry);
    }
  });
});
