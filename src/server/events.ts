import { TRPCError } from "@trpc/server";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { EVENT_LIMITS } from "~/lib/event-limits";
import { slugify } from "~/lib/slug";
import type { CreateEventInput } from "~/lib/validators/event";

type Db = Pick<PrismaClient, "membership" | "event">;

const randomSuffix = () => Math.random().toString(36).slice(2, 6);

const isSlugTaken = (e: unknown) =>
  typeof e === "object" && e !== null && "code" in e && e.code === "P2002";

export async function createEvent({
  db,
  userId,
  input,
}: {
  db: Db;
  userId: string;
  input: CreateEventInput;
}) {
  const membership = await db.membership.findUnique({
    where: {
      userId_organizationId: { userId, organizationId: input.organizationId },
    },
  });
  if (!membership) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "No perteneces a esta organización",
    });
  }

  const base = slugify(input.title);
  for (let i = 0; i < EVENT_LIMITS.slugTries; i++) {
    const slug = i === 0 ? base : `${base}-${randomSuffix()}`;
    try {
      return await db.event.create({
        data: { ...input, slug, createdById: userId, updatedById: userId },
      });
    } catch (e) {
      if (!isSlugTaken(e)) throw e;
    }
  }

  throw new TRPCError({
    code: "CONFLICT",
    message: "No se pudo generar un slug único",
  });
}
