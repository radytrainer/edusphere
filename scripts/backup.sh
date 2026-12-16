#!/bin/sh
# Saves the database and uploaded files of the Docker deployment. Usage: scripts/backup.sh [folder]
# Keeps 30 days of backups; set KEEP_DAYS to change this.
set -eu
umask 077
dir=${1:-backups}
stamp=$(date +%Y%m%d-%H%M%S)
mkdir -p "$dir"
# Written to a temporary name first, so an interrupted backup never looks complete.
docker compose exec -T db pg_dump -U edusphere -Fc edusphere > "$dir/.db.part"
docker compose exec -T app tar -C /data/uploads -czf - . > "$dir/.uploads.part"
docker compose exec -T db pg_restore --list < "$dir/.db.part" > /dev/null
mv "$dir/.db.part" "$dir/edusphere-$stamp.dump"
mv "$dir/.uploads.part" "$dir/edusphere-$stamp.uploads.tar.gz"
find "$dir" -name 'edusphere-*' -type f -mtime "+${KEEP_DAYS:-30}" -delete
echo "Saved $dir/edusphere-$stamp.dump and $dir/edusphere-$stamp.uploads.tar.gz"
