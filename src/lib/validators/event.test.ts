import { describe, expect, it } from "vitest";

import { createEventInput } from "./event";

const valid = {
  organizationId: "org1",
  title: "Taller de Figma",
  descriptionMd: "Aprende lo básico de Figma en una tarde.",
  startsAt: new Date("2026-12-10T18:00:00.000Z"),
  categoryId: "tecnologia",
};

describe("createEventInput", () => {
  it("acepta un evento válido", () => {
    const result = createEventInput.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.startsAt).toBeInstanceOf(Date);
    }
  });

  it("rechaza una categoría que no existe", () => {
    const result = createEventInput.safeParse({
      ...valid,
      categoryId: "memes",
    });
    expect(result.success).toBe(false);
  });

  it("rechaza un fin anterior al inicio", () => {
    const result = createEventInput.safeParse({
      ...valid,
      endsAt: new Date("2026-12-10T17:00:00.000Z"),
    });
    expect(result.success).toBe(false);
  });

  it("rechaza links que no son http o https", () => {
    const result = createEventInput.safeParse({
      ...valid,
      registrationUrl: "javascript:alert(1)",
    });
    expect(result.success).toBe(false);
  });

  it("acepta links https", () => {
    const result = createEventInput.safeParse({
      ...valid,
      registrationUrl: "https://forms.gle/abc123",
    });
    expect(result.success).toBe(true);
  });

  it("rechaza un título vacío", () => {
    const result = createEventInput.safeParse({ ...valid, title: "  " });
    expect(result.success).toBe(false);
  });

  it.each([null, "2026-02-30", "2026-12-10T18:00", new Date("x")])(
    "rechaza una fecha que no es un Date válido: %s",
    (startsAt) => {
      const result = createEventInput.safeParse({ ...valid, startsAt });
      expect(result.success).toBe(false);
    },
  );
});
