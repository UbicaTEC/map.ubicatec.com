import { describe, expect, it } from "vitest";

import { slugify } from "./slug";

describe("slugify", () => {
  it("quita acentos y pasa a minúsculas", () => {
    expect(slugify("Taller de Introducción a Figma")).toBe(
      "taller-de-introduccion-a-figma",
    );
  });

  it("colapsa símbolos y espacios en un solo guion", () => {
    expect(slugify("  ¡Hackathon  2026!!  ")).toBe("hackathon-2026");
  });

  it("usa 'evento' si no queda nada", () => {
    expect(slugify("???")).toBe("evento");
  });

  it("limita el largo y no termina en guion", () => {
    const slug = slugify("a".repeat(59) + " " + "b".repeat(20));
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith("-")).toBe(false);
  });
});
