# docker/Dockerfile.app
# Multi-stage build for the Next.js application
# Stage 1 (deps) is also used by the migrate service in docker-compose

FROM node:22-alpine AS deps
WORKDIR /app

# Install OS deps for Prisma native binaries
RUN apk add --no-cache libc6-compat openssl

COPY package*.json ./
COPY prisma ./prisma

RUN npm ci --frozen-lockfile && npx prisma generate

# ─── Builder stage ────────────────────────────────────────────────────────────
FROM deps AS builder
WORKDIR /app

COPY . .

# Build-time env vars (non-secret — baked into bundle)
ARG NODE_ENV=production
ENV NODE_ENV=${NODE_ENV}
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run build

# ─── Runner stage (minimal production image) ─────────────────────────────────
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Security: run as non-root
RUN addgroup --system --gid 1001 nodejs && \
    adduser  --system --uid 1001 nextjs

# Copy standalone build output
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static    ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public          ./public
COPY --from=builder                        /app/node_modules/.prisma ./node_modules/.prisma

# Create uploads directory (will be overridden by Docker volume mount)
RUN mkdir -p /app/uploads && chown nextjs:nodejs /app/uploads

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/health || exit 1

CMD ["node", "server.js"]
