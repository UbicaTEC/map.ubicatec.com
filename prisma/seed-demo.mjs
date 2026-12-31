import { PrismaClient } from "../generated/prisma/client.js";

const { hostname } = new URL(process.env.DATABASE_URL ?? "postgresql://falta");

if (!["localhost", "127.0.0.1"].includes(hostname)) {
  console.error("El seed de prueba solo corre en una base local");
  process.exit(1);
}

const db = new PrismaClient();

const DAY = 24 * 60 * 60 * 1000;

function at(daysFromNow, hour, minute = 0) {
  const date = new Date(Date.now() + daysFromNow * DAY);
  date.setHours(hour, minute, 0, 0);
  return date;
}

const events = [
  {
    slug: "demo-taller-git-github",
    title: "Taller de Git y GitHub",
    categoryId: "tecnologia",
    startsAt: at(-3, 18),
    endsAt: at(-3, 20),
    place: "Aula 3, piso 2",
    featured: false,
    descriptionMd: "Aprende **Git** desde cero. Este evento ya pasó.",
  },
  {
    slug: "demo-feria-servicio-social",
    title: "Feria de servicio social",
    categoryId: "servicio-social",
    startsAt: at(0, 8),
    endsAt: at(0, 23, 59),
    place: "Explanada del campus",
    featured: true,
    descriptionMd:
      "Conoce proyectos de servicio social. Este evento está en curso.",
  },
  {
    slug: "demo-torneo-ajedrez",
    title: "Torneo de ajedrez",
    categoryId: "deportes",
    startsAt: at(1, 17),
    endsAt: at(1, 20),
    place: "Biblioteca, piso 2",
    featured: true,
    links: [{ kind: "REGISTRATION", url: "https://example.com/ajedrez" }],
    descriptionMd:
      "Ven a jugar con nosotros.\n\n- Todos los niveles\n- Premios para los tres primeros lugares",
  },
  {
    slug: "demo-posada-distrito",
    title: "Posada del Distrito de Innovación",
    categoryId: "distrito-innovacion",
    startsAt: at(3, 19),
    endsAt: at(3, 22),
    place: "Distrito Tec",
    featured: true,
    descriptionMd: "Posada con música, comida y rifas para toda la comunidad.",
  },
  {
    slug: "demo-charla-inteligencia-artificial",
    title: "Charla de inteligencia artificial",
    categoryId: "tecnologia",
    startsAt: at(4, 18),
    endsAt: at(4, 19, 30),
    place: "Auditorio",
    featured: true,
    contact: "ia@example.com",
    links: [
      { kind: "REGISTRATION", url: "https://example.com/charla-ia" },
      { kind: "INSTAGRAM", url: "https://www.instagram.com/example" },
    ],
    descriptionMd: "Una charla sobre cómo se usa la **IA** en la industria.",
  },
  {
    slug: "demo-cine-al-aire-libre",
    title: "Noche de cine al aire libre",
    categoryId: "arte-cultura",
    startsAt: at(5, 19),
    place: "Jardín central",
    featured: true,
    descriptionMd: "Trae tu cobija. Este evento no tiene hora de fin.",
  },
  {
    slug: "demo-convivencia-primer-semestre",
    title: "Convivencia de primer semestre",
    categoryId: "social",
    startsAt: at(6, 16),
    endsAt: at(6, 18),
    place: "Cafetería",
    featured: true,
    descriptionMd: "Conoce gente de tu generación.",
  },
  {
    slug: "demo-conferencia-emprendimiento",
    title: "Conferencia de emprendimiento",
    categoryId: "academico",
    startsAt: at(10, 10),
    endsAt: at(10, 12),
    place: "Auditorio",
    featured: false,
    descriptionMd: "Este evento cae fuera de los próximos 7 días.",
  },
];

async function main() {
  const user = await db.user.upsert({
    where: { email: "demo@tec.mx" },
    update: {},
    create: { email: "demo@tec.mx", name: "Usuario Demo", isAdmin: true },
  });

  const organization = await db.organization.upsert({
    where: { slug: "grupo-demo" },
    update: {},
    create: {
      name: "Grupo Demo",
      slug: "grupo-demo",
      description: "Organización de prueba",
    },
  });

  await db.membership.upsert({
    where: {
      userId_organizationId: {
        userId: user.id,
        organizationId: organization.id,
      },
    },
    update: { role: "OWNER" },
    create: { userId: user.id, organizationId: organization.id, role: "OWNER" },
  });

  for (const { links = [], ...event } of events) {
    const data = {
      ...event,
      organizationId: organization.id,
      createdById: user.id,
      updatedById: user.id,
    };
    await db.event.upsert({
      where: { slug: event.slug },
      update: { ...data, links: { deleteMany: {}, create: links } },
      create: { ...data, links: { create: links } },
    });
  }

  console.log(`Datos de prueba cargados: ${events.length} eventos`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
