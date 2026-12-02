#!/usr/bin/env bash
# Rebuilds the throwaway "tour" accounts the manual's screenshots are taken from, with today's dates.
#
# It runs a copy of supabase/seed.sql with its own user ids and @tour.local.test addresses, so nothing
# else in the local database is touched: no reset, and the seed's own demo accounts stay as they are.
#   demo@tour.local.test   "Sam Carter": 8 weeks of history, this week planned, saved workouts, a program
#   coach@tour.local.test  "Coach Casey": coaches Sam, Alex, Jordan and Taylor (all @tour.local.test)
set -euo pipefail
cd "$(dirname "$0")/../.."

project_id=$(sed -n 's/^project_id *= *"\(.*\)"/\1/p' supabase/config.toml)
container="supabase_db_${project_id}"
docker inspect "$container" >/dev/null 2>&1 || {
  echo "The local database ($container) isn't running. Start it with: pnpm db:start" >&2
  exit 1
}

psql() { docker exec -i "$container" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q "$@"; }

echo "Removing the previous tour accounts…"
psql <<'SQL'
-- Workouts first: a block won't let its exercise go (on delete restrict). Everything else cascades.
delete from public.workouts where owner_id in (select id from auth.users where email like '%@tour.local.test');
delete from auth.users where email like '%@tour.local.test';
SQL

echo "Creating the tour accounts from supabase/seed.sql…"
sed \
  -e 's/11111111-1111-4111-8111-111111111111/a0000000-0000-4000-8000-000000000001/g' \
  -e 's/22222222-2222-4222-8222-222222222222/a0000000-0000-4000-8000-000000000002/g' \
  -e 's/33333333-3333-4333-8333-33333333333\([1-3]\)/a0000000-0000-4000-8000-00000000003\1/g' \
  -e 's/@local\.test/@tour.local.test/g' \
  -e 's/JOINDEMO/JOINTOUR/g' \
  -e 's/{"display_name":"Demo"}/{"display_name":"Sam Carter"}/' \
  -e "s/'Demo invite'/'Team invite'/" \
  supabase/seed.sql | psql

echo "Adding what the seed doesn't have (coach notes, comments, effort)…"
psql < scripts/manual-shots/fixture-extra.sql

echo "Done. Tour accounts: demo@tour.local.test, coach@tour.local.test (sign in with an emailed code)."
