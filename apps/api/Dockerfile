FROM node:20-alpine AS builder
WORKDIR /app

RUN apk add --no-cache openssl

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

RUN npm install --workspace=@minecolabs/shared --workspace=@minecolabs/api \
    --fetch-retries=5 \
    --fetch-retry-mintimeout=20000 \
    --fetch-retry-maxtimeout=120000 \
    --maxsockets=5 \
    --no-audit \
    --no-fund

COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN npm run build --workspace=@minecolabs/shared
RUN npx --workspace=@minecolabs/api prisma generate
RUN npm run build --workspace=@minecolabs/api

FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
RUN apk add --no-cache openssl wget

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/tsconfig.base.json ./tsconfig.base.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/tsconfig.json ./apps/api/tsconfig.json
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma
COPY apps/api/docker-entrypoint.sh ./apps/api/docker-entrypoint.sh

RUN mkdir -p /app/uploads && chmod +x ./apps/api/docker-entrypoint.sh && chown -R node:node /app
USER node

WORKDIR /app/apps/api
EXPOSE 4000

ENTRYPOINT ["./docker-entrypoint.sh"]
