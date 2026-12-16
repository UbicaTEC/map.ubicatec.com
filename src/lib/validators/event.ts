import { z } from "zod";

import { CATEGORY_IDS } from "../categories";

// z.string().url() acepta "javascript:...", así que se limita a http y https.
const httpUrl = z
  .string()
  .trim()
  .max(500)
  .url()
  .refine((u) => /^https?:\/\//i.test(u), {
    message: "El link debe empezar con http:// o https://",
  });

export const createEventInput = z
  .object({
    organizationId: z.string().min(1),
    title: z.string().trim().min(3).max(120),
    descriptionMd: z.string().trim().min(10).max(10000),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date().optional(),
    categoryId: z.enum(CATEGORY_IDS),
    buildingId: z.string().min(1).optional(),
    place: z.string().trim().max(200).optional(),
    registrationUrl: httpUrl.optional(),
    instagramUrl: httpUrl.optional(),
    contact: z.string().trim().max(200).optional(),
  })
  .refine((e) => !e.endsAt || e.endsAt > e.startsAt, {
    message: "La fecha de fin debe ser después de la de inicio",
    path: ["endsAt"],
  });

export type CreateEventInput = z.infer<typeof createEventInput>;
