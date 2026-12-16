import { readFileSync } from "node:fs";
import { PrismaClient } from "../generated/prisma/client.js";

const categories = JSON.parse(
  readFileSync(new URL("./categories.json", import.meta.url), "utf8"),
);

const db = new PrismaClient();

try {
  for (const c of categories) {
    await db.eventCategory.upsert({
      where: { id: c.id },
      update: { label: c.label },
      create: c,
    });
  }
  console.log(`Categorías cargadas: ${categories.length}`);
} finally {
  await db.$disconnect();
}
