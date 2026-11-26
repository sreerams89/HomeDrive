# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=47310 \
    HOSTNAME=0.0.0.0 \
    UV_THREADPOOL_SIZE=16 \
    HOMEDRIVE_ROOT=/drive \
    HOMEDRIVE_DATA=/data
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY scripts/admin-recover.mjs ./scripts/admin-recover.mjs
RUN mkdir -p /data /drive && chmod 755 /data /drive
USER node
EXPOSE 47310
CMD ["node", "server.js"]
