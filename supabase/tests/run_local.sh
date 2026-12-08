#!/usr/bin/env bash
# Sobe um Postgres temporário, aplica stub + migrations e roda os testes de RLS (supabase/tests/rls/*.sql).
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
DIR=${PGTEST_DIR:-/tmp/pgtest-caronas}
PORT=${PGTEST_PORT:-54329}
rm -rf "$DIR"; mkdir -p "$DIR"; chown postgres "$DIR" 2>/dev/null || true
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
run "$PGBIN/initdb -D $DIR/data -A trust >/dev/null"
run "$PGBIN/pg_ctl -D $DIR/data -o '-p $PORT -k $DIR' -l $DIR/log -w start >/dev/null"
trap 'run "$PGBIN/pg_ctl -D $DIR/data -m immediate stop >/dev/null" || true' EXIT
PSQL="psql -h $DIR -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$PSQL -c "create database app" >/dev/null
export PGDATABASE=app
$PSQL -d app -f tests/00_stub_supabase.sql
for f in migrations/*.sql; do echo "→ $f"; $PSQL -d app -f "$f"; done
fail=0
for f in tests/rls/*.sql; do
  echo "== $f"
  $PSQL -d app -f "$f" > /tmp/pgtest.out 2>&1 || true
  grep -E "NOTICE:  (ok|FALHOU|──)|ERROR" /tmp/pgtest.out | sed 's/^psql:[^ ]* //' || true
  if grep -qE "FALHOU|ERROR" /tmp/pgtest.out; then fail=1; fi
done
n_ok=$(grep -c "NOTICE:  ok" /tmp/pgtest.out || true)
echo "RESULTADO: $([ $fail = 0 ] && echo PASSOU || echo FALHOU)"
exit $fail
