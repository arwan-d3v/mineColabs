#!/bin/sh
set -e

if [ -d "./prisma/migrations" ] && [ "$(ls -A ./prisma/migrations 2>/dev/null)" ]; then
  echo "Applying Prisma migrations..."
  npx prisma migrate deploy
else
  echo "No migrations directory found — syncing Prisma schema..."
  npx prisma db push
fi

exec node dist/main.js
