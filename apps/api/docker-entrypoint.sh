#!/bin/sh
set -e

if [ "${PRISMA_USE_MIGRATIONS:-false}" = "true" ] && [ -d "./prisma/migrations" ] && [ "$(ls -A ./prisma/migrations 2>/dev/null)" ]; then
  echo "Applying Prisma migrations (migrate deploy)..."
  npx prisma migrate deploy
else
  echo "Syncing Prisma schema (db push)..."
  npx prisma db push
fi

exec node dist/main.js
