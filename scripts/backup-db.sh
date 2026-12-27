#!/bin/bash
# Local rotating Postgres backup (run on server via cron, e.g. daily 04:30).
set -euo pipefail
cd /root/pokenerds
mkdir -p /root/backups
ts=$(date +%Y%m%d-%H%M%S)
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T db \
  pg_dump -U pokemon -Fc pokemon_battle > "/root/backups/pokenerds-$ts.dump.tmp"
mv "/root/backups/pokenerds-$ts.dump.tmp" "/root/backups/pokenerds-$ts.dump"
# keep newest 14
ls -1t /root/backups/pokenerds-*.dump | tail -n +15 | xargs -r rm -f
