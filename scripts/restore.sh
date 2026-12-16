#!/bin/sh
# Replaces ALL current data with a backup. Usage: scripts/restore.sh backups/edusphere-<stamp>.dump
set -eu
dump=${1:?Give the path of a .dump file}
uploads="${dump%.dump}.uploads.tar.gz"
[ -s "$dump" ] && [ -s "$uploads" ] || { echo "Missing $dump or $uploads" >&2; exit 1; }
if [ "${CONFIRM:-}" != "yes" ]; then
  printf 'This replaces every current record and file. Type "yes" to continue: '
  read -r answer
  [ "$answer" = "yes" ] || { echo "Cancelled"; exit 1; }
fi
docker compose stop app
docker compose exec -T db dropdb -U edusphere --force --if-exists edusphere
docker compose exec -T db createdb -U edusphere edusphere
docker compose exec -T db pg_restore -U edusphere -d edusphere --exit-on-error < "$dump"
docker compose run --rm -T --no-deps --entrypoint sh app -c 'find /data/uploads -mindepth 1 -delete && tar -C /data/uploads -xzf -' < "$uploads"
docker compose up -d
echo "Restored $dump"
