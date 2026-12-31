import { z } from "zod";

import { CATEGORY_IDS } from "~/lib/categories";
import { EVENT_LIMITS } from "~/lib/event-limits";

// z.string().url() acepta "javascript:...", así que se limita a http y https.
const httpUrl = z
  .string()
  .trim()
  .max(EVENT_LIMITS.urlMax)
  .url()
  .refine((u) => /^https?:\/\//i.test(u), {
    message: "El link debe empezar con http:// o https://",
  });

export const createEventInput = z
  .object({
    organizationId: z.string().min(1),
    title: z
      .string()
      .trim()
      .min(EVENT_LIMITS.titleMin)
      .max(EVENT_LIMITS.titleMax),
    descriptionMd: z
      .string()
      .trim()
      .min(EVENT_LIMITS.descriptionMin)
      .max(EVENT_LIMITS.descriptionMax),
    coverUrl: httpUrl.optional(),
    startsAt: z.date(),
    endsAt: z.date().optional(),
    categoryId: z.enum(CATEGORY_IDS),
    buildingId: z.string().min(1).optional(),
    place: z.string().trim().max(EVENT_LIMITS.placeMax).optional(),
    registrationUrl: httpUrl.optional(),
    instagramUrl: httpUrl.optional(),
    contact: z.string().trim().max(EVENT_LIMITS.contactMax).optional(),
  })
  .refine((e) => !e.endsAt || e.endsAt > e.startsAt, {
    message: "La fecha de fin debe ser después de la de inicio",
    path: ["endsAt"],
  });

export type CreateEventInput = z.infer<typeof createEventInput>;
