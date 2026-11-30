# The site: Bun + Hono. Built from the repository root: docker compose build app
FROM oven/bun:1.3.12-alpine AS deps
WORKDIR /app
COPY app/package.json app/bun.lock ./
RUN bun install --frozen-lockfile --production

FROM oven/bun:1.3.12-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=deps /app/node_modules ./node_modules
COPY app/ ./
RUN bun scripts/copy-fonts.ts && chown -R bun:bun public/fonts
USER bun
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["bun", "src/index.tsx"]
