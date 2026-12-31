// Seeds the 48 named Campus Monterrey buildings from data/buildings.json.
// Run with: npm run db:seed:buildings  (after `npm run db:push`)
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PrismaClient } from "../generated/prisma/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const buildingsPath = path.join(root, "data/buildings.json");

function loadDotEnvIfNeeded() {
  if (process.env.DATABASE_URL) return;
  const envPath = path.join(root, ".env");
  if (!existsSync(envPath)) return;
  if (typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
    return;
  }
  const lines = readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function normalizeName(name) {
  return String(name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Classify a building into one of the five directory categories by name.
 * Defaults to "academic".
 */
export function classifyCategory(name) {
  const n = normalizeName(name);

  if (/\bbiblio/.test(n)) return "library";

  if (/\b(arena|wellness|deport|gimnasio|estadio)\b/.test(n)) return "sports";

  if (/\b(centrales|starbucks|senor latino|oxxo|cafeteria|comedor)\b/.test(n)) {
    return "dining";
  }

  if (
    /\b(estacionamiento|residencias|casa naranjos|banco|hospital|nucleo|oficinas|rectoria|congresos|auditorio|cultural|pabellon|reflexion|punto blanco)\b/.test(
      n,
    )
  ) {
    return "services";
  }

  return "academic";
}

/**
 * Convert a raw entry from data/buildings.json into the Prisma payload.
 * `center` is GeoJSON `[lon, lat]`.
 */
export function toBuildingRecord(building, order = 0) {
  const [lon, lat] = Array.isArray(building.center)
    ? building.center
    : [null, null];

  return {
    id: building.id,
    name: building.name,
    code: building.code ?? null,
    category: classifyCategory(building.name),
    levels: building.levels ?? 1,
    isDirectory: true,
    osmId: building.id,
    lat: lat ?? null,
    lon: lon ?? null,
    geometry: building.geometry ?? null,
    order,
  };
}

export function loadNamedBuildings(filePath = buildingsPath) {
  const raw = JSON.parse(readFileSync(filePath, "utf8"));
  return raw.buildings.filter((b) => b.name != null);
}

async function main() {
  loadDotEnvIfNeeded();

  const namedBuildings = loadNamedBuildings();
  const prisma = new PrismaClient();

  try {
    console.log(`Upserting ${namedBuildings.length} named buildings…`);

    for (const [order, building] of namedBuildings.entries()) {
      const record = toBuildingRecord(building, order);
      const { id, ...updateData } = record;

      await prisma.building.upsert({
        where: { id },
        update: updateData,
        create: record,
      });
    }

    const total = await prisma.building.count();
    console.log(
      `Seed complete: upserted ${namedBuildings.length} buildings (total in DB: ${total}).`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

const isDirectRun =
  process.argv[1] != null &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
