# Builds the web export of apps/mobile and serves it under /agents, the path
# ultraset-web rewrites to this service.
#   docker build -f deploy/gcp/agents.Dockerfile .
# EXPO_PUBLIC_* values are inlined at build time, so they are build args.
ARG BUN_VERSION=1.4.3

FROM oven/bun:${BUN_VERSION} AS bun

FROM node:24-bookworm AS build
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
# scripts/build-web.ts runs `bunx expo export`.
RUN ln -s bun /usr/local/bin/bunx
ARG EXPO_PUBLIC_API_URL
ARG EXPO_PUBLIC_WEB_URL
ARG EXPO_PUBLIC_RELAY_URL
ARG EXPO_PUBLIC_REALTIME_URL
ARG EXPO_PUBLIC_POSTHOG_KEY
ARG EXPO_PUBLIC_POSTHOG_HOST
ENV EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL \
    EXPO_PUBLIC_WEB_URL=$EXPO_PUBLIC_WEB_URL \
    EXPO_PUBLIC_RELAY_URL=$EXPO_PUBLIC_RELAY_URL \
    EXPO_PUBLIC_REALTIME_URL=$EXPO_PUBLIC_REALTIME_URL \
    EXPO_PUBLIC_POSTHOG_KEY=$EXPO_PUBLIC_POSTHOG_KEY \
    EXPO_PUBLIC_POSTHOG_HOST=$EXPO_PUBLIC_POSTHOG_HOST \
    NODE_ENV=production \
    EXPO_NO_TELEMETRY=1
WORKDIR /repo
COPY . .
RUN bun install --frozen-lockfile --ignore-scripts
RUN bun run --filter=@superset/i18n build
RUN cd apps/mobile && bun run build:web

FROM node:24-bookworm-slim
ENV NODE_ENV=production AGENTS_PORT=8080
WORKDIR /app
COPY --from=build /repo/apps/mobile/scripts/serve-web.ts ./scripts/serve-web.ts
COPY --from=build /repo/apps/mobile/.vercel/output/static ./.vercel/output/static
USER node
EXPOSE 8080
CMD ["node", "scripts/serve-web.ts"]
