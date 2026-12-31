import { describe, expect, it, vi } from "vitest";
import { createEvent } from "./events";

type Db = Parameters<typeof createEvent>[0]["db"];

const input = {
  organizationId: "org1",
  title: "Torneo de Ajedrez",
  descriptionMd: "Ven a jugar con nosotros",
  startsAt: new Date("2026-12-20T18:00:00Z"),
  categoryId: "deportes",
};

function fakeDb({ member = true, taken = 0 } = {}) {
  let left = taken;
  const create = vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
    if (left > 0) {
      left--;
      throw Object.assign(new Error("slug duplicado"), { code: "P2002" });
    }
    return { id: "e1", ...data };
  });
  const db = {
    membership: {
      findUnique: vi.fn(async () => (member ? { role: "OWNER" } : null)),
    },
    event: { create },
  } as unknown as Db;
  return { db, create };
}

describe("createEvent", () => {
  it("crea el evento con slug y autor", async () => {
    const { db, create } = fakeDb();
    const event = await createEvent({ db, userId: "u1", input });
    expect(event).toMatchObject({
      slug: "torneo-de-ajedrez",
      createdById: "u1",
      updatedById: "u1",
    });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("guarda registro e Instagram como links", async () => {
    const { db, create } = fakeDb();
    await createEvent({
      db,
      userId: "u1",
      input: {
        ...input,
        registrationUrl: "https://forms.gle/abc123",
        instagramUrl: "https://www.instagram.com/p/abc",
      },
    });
    const data = create.mock.calls[0]![0].data;
    expect(data.links).toEqual({
      create: [
        { kind: "REGISTRATION", url: "https://forms.gle/abc123" },
        { kind: "INSTAGRAM", url: "https://www.instagram.com/p/abc" },
      ],
    });
    expect(data).not.toHaveProperty("registrationUrl");
    expect(data).not.toHaveProperty("instagramUrl");
  });

  it("rechaza si no es miembro de la organización", async () => {
    const { db, create } = fakeDb({ member: false });
    await expect(
      createEvent({ db, userId: "u1", input }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("reintenta con sufijo si el slug ya existe", async () => {
    const { db, create } = fakeDb({ taken: 1 });
    const event = await createEvent({ db, userId: "u1", input });
    expect(create).toHaveBeenCalledTimes(2);
    expect(event.slug).toMatch(/^torneo-de-ajedrez-[a-z0-9]+$/);
  });

  it("falla con CONFLICT si nunca encuentra slug libre", async () => {
    const { db } = fakeDb({ taken: 99 });
    await expect(
      createEvent({ db, userId: "u1", input }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });
});
