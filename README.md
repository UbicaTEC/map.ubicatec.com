# UbicaTec — Mapa del Tec de Monterrey

**UbicaTec** es el mapa interactivo del Campus Monterrey del Tec y un hub de
eventos para estudiantes: buscas un edificio, ves sus entradas, te traza la ruta
caminando y te enteras de lo que pasa en el campus. Esta versión es un remake con
el [T3 stack](https://create.t3.gg/) y todo el contenido vive en una base de
datos con Prisma.

## Stack

- **Next.js 15** (App Router) + **TypeScript**
- **tRPC 11** + React Query: `src/server/api/routers/campus.ts`
- **Prisma 6**: `prisma/schema.prisma`, con **PostgreSQL** (en local corre en Docker)
- **Auth.js** con Google: `src/server/auth.ts`
- **Tailwind CSS v4**: `src/styles/globals.css`

## Requisitos

- [Node.js](https://nodejs.org/) **20 o más nuevo** (`node -v`)
- npm (viene con Node)
- Git
- [Docker Desktop](https://www.docker.com/products/docker-desktop/), abierto antes de correr el proyecto

No necesitas instalar Postgres: `run.sh` lo levanta en Docker por ti.

## Levantarlo en local

```bash
# 1. Clonar
git clone https://github.com/UbicaTEC/map.ubicatec.com.git
cd map.ubicatec.com

# 2. Instalar dependencias (también corre `prisma generate`)
npm install

# 3. Crear tu .env a partir del ejemplo
cp .env.example .env          # Windows (PowerShell): Copy-Item .env.example .env

# 4. Levantar la base, aplicar el schema y correr el proyecto
bash run.sh dev               # http://localhost:3000
```

En Windows corre el paso 4 desde Git Bash o WSL.

El script aplica el schema y carga automáticamente los 48 edificios con nombre
desde `data/buildings.json` mediante `npm run db:seed:buildings`.

`bash run.sh release` hace el build y sirve la versión de producción en local. Sin
argumentos, `bash run.sh` muestra todos los comandos.

Para apagar la base usa `bash run.sh stop`. Con `bash run.sh reset` se borran
todos tus datos locales.

### Variables de entorno

| Variable | Para qué | Valor en local |
| --- | --- | --- |
| `DATABASE_URL` | Conexión de Prisma | La pone `run.sh` solo |
| `AUTH_SECRET` | Firma y cifra datos del login | Genera la tuya con `openssl rand -base64 32` |
| `AUTH_GOOGLE_ID` | Login con Google | Pídela por mensaje privado |
| `AUTH_GOOGLE_SECRET` | Login con Google | Pídela por mensaje privado |

Las tres de `AUTH_` solo hacen falta para probar el login; sin ellas la página
corre igual.

Si agregas una variable nueva, ponla en `.env.example` **y** en `src/env.js`.
Nunca subas tu `.env` (está en `.gitignore`).

### Cambios de base en producción

Vercel publica el código, pero no toca la base. Si un PR cambia el schema, antes
del merge hay que correr `npm run db:push` contra producción. Si cambia
`prisma/categories.json`, también `npm run db:seed:categories`.

### Datos de prueba (seed)

`npm run db:seed:buildings` ejecuta `prisma/seed-buildings.mjs` y carga en la
base local los 48 edificios con nombre de `data/buildings.json` (generado con
`npm run osm:fetch`). Usa `upsert` por `id`, así que puedes correrlo varias
veces sin duplicar ni borrar datos; `run.sh` lo ejecuta automáticamente.

## Problemas comunes

| Síntoma | Solución |
| --- | --- |
| `npm ci` dice que `package.json` y `package-lock.json` no están sincronizados | Usa `npm install` |
| `Invalid environment variables` al arrancar | Te falta el `.env`; repite el paso 3 |
| `Cannot connect to the Docker daemon` | Abre Docker Desktop y vuelve a correr `bash run.sh dev` |
| Error de Prisma `The table ... does not exist` | Corre `npm run db:push` |
| Next avisa de *multiple lockfiles* | Tienes un `package-lock.json` en una carpeta padre (por ejemplo en tu usuario). Es solo un aviso, pero puedes borrar ese otro lockfile |

## Scripts

| Script | Qué hace |
| --- | --- |
| `bash run.sh dev` | Levanta la base en Docker y el servidor de desarrollo |
| `bash run.sh release` | Levanta la base, hace el build y sirve producción en local |
| `bash run.sh --quick-setup` | Instala paquetes, prepara `.env`, sincroniza la base |
| `bash run.sh --init` | Levanta la base, aplica el schema y carga los edificios |
| `bash run.sh -db` | Solo levanta la base (también `--database`) |
| `bash run.sh --host` | Como `dev`, para abrirlo desde otros dispositivos de tu red |
| `bash run.sh stop` | Apaga la base; los datos se conservan |
| `bash run.sh reset` | Apaga la base y **borra** todos los datos |
| `npm run dev` | Solo el servidor de desarrollo (Turbopack) |
| `npm run build` / `npm run start` | Build y servidor de producción |
| `npm run check` | Lint + typecheck. Córrelo antes de abrir un PR |
| `npm test` | Corre las pruebas |
| `npm run db:push` | Aplica `prisma/schema.prisma` a la base local |
| `npm run db:seed:buildings` | Carga los 48 edificios con nombre desde `data/buildings.json` |
| `npm run db:studio` | Abre Prisma Studio para ver la base |
| `npm run format:write` | Formatea el código con Prettier |

## Estructura

```
prisma/
  schema.prisma        modelos: Building, Entrance, Event, Post, FoodPlace, …
  seed-buildings.mjs   carga los edificios desde data/buildings.json
src/
  app/                 rutas (App Router): /, /mapa, /api/trpc, /api/auth
  app/_components/     map-app.tsx, el shell del mapa
  components/          mapa SVG, paneles, modal de edificio, UI
  lib/                 utilidades del campus, rutas a pie (Dijkstra), navegación
  server/api/          routers de tRPC
  server/auth.ts       configuración del login
scripts/               herramientas de verificación y generación de datos
```

## Cómo contribuir

1. Toma un issue del [project board](https://github.com/orgs/UbicaTEC/projects/2) y asígnatelo.
2. Crea una rama desde `main`: `git switch main && git pull && git switch -c feature/nombre-corto`.
3. Haz commits chicos y corre `npm run check` antes de subir.
4. Abre **un PR por issue**. La plantilla te pide qué cambia, `Closes #numero` y cómo probarlo.
5. Otra persona revisa y aprueba antes del merge. `main` está protegida.

¿Nuevo en Git? Revisa el [git-crash-course](https://github.com/UbicaTEC/git-crash-course).