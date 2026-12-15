#!/bin/sh
set -eu

# PRODUCTION deploy, runs inside the PHP container as the pool user of the site (see README.md, 2.3).
# Usage: sh scripts/deploy.sh [--reindex] [<ref>]
#   <ref>       branch, tag or commit to deploy, default origin/main; a previous commit makes it a rollback
#   --reindex   rebuild the search index even if the search code did not change
# The database backup before the deploy and the smoke test after it belong to the host wrapper (scripts/server/kmmi-deploy).

ROOT="$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)"
SITE="$ROOT/site"

note() { printf '== %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

reindex="0"
ref="origin/main"
for arg in "$@"; do
  case "$arg" in
    --reindex) reindex="1" ;;
    -*) die "unknown option: $arg" ;;
    *) ref="$arg" ;;
  esac
done
case "$ref" in
  *[!A-Za-z0-9._/-]*) die "invalid ref: $ref" ;;
esac

[ -f "$SITE/.env.local" ] || die "site/.env.local is missing"
grep -q '^APP_ENV=prod$' "$SITE/.env.local" || die "APP_ENV is not prod in site/.env.local"
[ -z "$(git -C "$ROOT" status --porcelain --untracked-files=no)" ] || die "the working tree has local changes"

old="$(git -C "$ROOT" rev-parse HEAD)"
failed="1"
trap 'if [ "$failed" = "1" ]; then printf "FAILED. Previous commit: %s (roll back: sh scripts/deploy.sh %s)\n" "$old" "$old" >&2; fi' EXIT

note "fetching"
git -C "$ROOT" fetch --prune --tags --quiet origin
new="$(git -C "$ROOT" rev-parse --verify --quiet "$ref^{commit}")" || die "unknown ref: $ref"
git -C "$ROOT" checkout --detach --quiet "$new"
changed="$(git -C "$ROOT" diff --name-only "$old" "$new")"
if [ "$old" = "$new" ]; then note "no code change ($new)"; else note "$old -> $new"; fi

cd "$SITE"
note "composer install"
composer install --no-dev -o --no-interaction --quiet
note "assets"
rm -rf public/assets
php bin/console asset-map:compile --env=prod
note "cache"
php bin/console cache:clear --env=prod
php bin/console cache:pool:clear cache.app --env=prod
note "migrations"
php bin/console doctrine:migrations:migrate --no-interaction --allow-no-migration --env=prod
note "schema check (the entities must match the live schema)"
php bin/console doctrine:schema:validate --skip-mapping --env=prod || die "the database schema differs from the entities"

if printf '%s\n' "$changed" | grep -qE '^site/(config/packages/liip_imagine\.yaml|src/Imagine/)'; then
  note "image filters changed: clearing public/media/cache"
  rm -rf public/media/cache
fi
if [ "$reindex" = "1" ] || printf '%s\n' "$changed" | grep -q '^site/src/Search/'; then
  note "search index"
  php bin/console app:search:reindex --env=prod
fi

failed="0"
note "deployed $new (previous: $old)"
