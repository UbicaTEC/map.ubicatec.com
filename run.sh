#!/bin/sh
# Local Postgres in Docker. Data persists in the named volume `ubicatec_pgdata`.
# Written for the IEEE Std 1003.1-2001 (POSIX) shell; run ./run.sh to see usage.
set -eu
CDPATH='' cd -- "$(dirname -- "$0")"

NAME=ubicatec-postgres
VOLUME=ubicatec_pgdata
PORT=5433 # not 5432, to avoid clashing with a local Postgres
URL="postgresql://postgres:postgres@localhost:$PORT/ubicatec"

usage() {
  cat >&2 <<'USAGE'
Usage: ./run.sh <command>

Environments:
  dev              start DB, sync schema, seed if empty, run the dev server
  release          same DB steps, then build and serve the production app locally

Standalone commands:
  -db, --database  only start the DB
  --init           start DB, sync schema, seed if empty
  --quick-setup    install packages, prepare .env, then --init
  --host           like dev, to open from other devices on your network
  stop             stop the DB (data is kept)
  reset            stop and DELETE all data
USAGE
}

# set_env KEY VALUE: replace KEY in .env, or append it.
set_env() {
  KEY=$1 VALUE=$2 awk '
    BEGIN { prefix = ENVIRON["KEY"] "="; line = prefix "\"" ENVIRON["VALUE"] "\"" }
    index($0, prefix) == 1 { if (!found) print line; found = 1; next }
    { print }
    END { if (!found) print line }
  ' .env >.env.tmp.local # .env*.local is gitignored; cat keeps .env's permissions
  cat .env.tmp.local >.env
  rm -f .env.tmp.local
}

if [ $# -eq 0 ]; then
  usage
  exit 255 # "exit -1": POSIX only defines statuses 0 to 255
fi

INSTALL=0 INIT=0 MODE=''
for arg in "$@"; do
  case $arg in
    -db | --database) ;; # the DB always starts
    --init) INIT=1 ;;
    --quick-setup) INSTALL=1 INIT=1 ;;
    dev | release) INIT=1 MODE=$arg ;;
    # No `-H 0.0.0.0` for --host: next dev already listens on every interface,
    # and that flag turns the Google callback into http://0.0.0.0:3000.
    --host) INIT=1 MODE=${MODE:-dev} ;;
    stop)
      docker stop "$NAME" 2>/dev/null || true
      exit 0
      ;;
    reset)
      docker rm -f "$NAME" 2>/dev/null || true
      docker volume rm "$VOLUME" 2>/dev/null || true
      exit 0
      ;;
    *)
      printf 'Unknown argument: %s\n' "$arg" >&2
      usage
      exit 1
      ;;
  esac
done

if ! docker ps -a --format '{{.Names}}' | grep -x "$NAME" >/dev/null; then
  docker run -d --name "$NAME" -p "$PORT:5432" -v "$VOLUME:/var/lib/postgresql/data" \
    -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=ubicatec postgres:16 >/dev/null
else
  docker start "$NAME" >/dev/null
fi

# -h: on first start Postgres runs a temporary socket-only server, then restarts.
until docker exec "$NAME" pg_isready -h localhost -U postgres -d ubicatec >/dev/null 2>&1; do sleep 1; done

# Point the app at the container (npm run dev reads .env).
[ -f .env ] || cp .env.example .env
set_env DATABASE_URL "$URL"
export DATABASE_URL="$URL"

if [ "$INSTALL" -eq 1 ]; then
  if ! grep -E '^AUTH_SECRET="?[^"]' .env >/dev/null; then
    secret=$(openssl rand -base64 32)
    set_env AUTH_SECRET "$secret"
  fi
  npm ci
fi

if [ "$INIT" -eq 1 ]; then
  if ! npx prisma db push; then
    echo "Schema sync failed. If your local data is from an older schema, './run.sh reset' DELETES it; then run './run.sh --init'." >&2
    exit 1
  fi
  npm run db:seed:categories
  count=$(docker exec "$NAME" psql -U postgres -d ubicatec -Atc 'select count(*) from "Building"')
  if [ "$count" = 0 ]; then
    if [ -d docs/research/ubicatec ]; then
      npm run db:seed
    else
      echo "Seed skipped: docs/research/ubicatec is not in the repo. The map will be empty." >&2
    fi
  fi
fi

echo "Postgres ready at $URL"
case $MODE in
  dev) exec npm run dev ;;
  release)
    # Outside Vercel, Auth.js rejects requests to `next start` without this.
    export AUTH_TRUST_HOST=true
    exec npm run preview
    ;;
esac
