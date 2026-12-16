# Builds apps/api or apps/web as a Next.js standalone server for Cloud Run.
#   docker build -f deploy/gcp/Dockerfile --build-arg APP=api .
# NEXT_PUBLIC_* values are inlined at build time, so they are build args.
ARG BUN_VERSION=1.4.3

FROM oven/bun:${BUN_VERSION} AS bun

# Next needs a current Node; Debian's apt nodejs is v18.
FROM node:24-bookworm AS build
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
# apps/mobile/scripts/build-web.ts runs `bunx expo export`.
RUN ln -s bun /usr/local/bin/bunx
ARG APP
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_WEB_URL
ARG NEXT_PUBLIC_RELAY_URL
ARG NEXT_PUBLIC_REALTIME_URL
ARG NEXT_PUBLIC_MARKETING_URL
ARG NEXT_PUBLIC_DOCS_URL
ARG NEXT_PUBLIC_ADMIN_URL
ARG NEXT_PUBLIC_ROOT_DOMAIN
ARG NEXT_PUBLIC_POSTHOG_KEY
ARG NEXT_PUBLIC_POSTHOG_HOST
ARG EXPO_PUBLIC_API_URL
ARG EXPO_PUBLIC_WEB_URL
ARG EXPO_PUBLIC_RELAY_URL
ARG EXPO_PUBLIC_REALTIME_URL
ARG EXPO_PUBLIC_POSTHOG_KEY
ARG EXPO_PUBLIC_POSTHOG_HOST
# Read by next.config.ts at build time for the Content-Security-Policy.
ARG RELAY_URL
ARG RELAY_BACKUP_URL
ARG USERCONTENT_URL
ARG R2_ENDPOINT
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_WEB_URL=$NEXT_PUBLIC_WEB_URL \
    NEXT_PUBLIC_RELAY_URL=$NEXT_PUBLIC_RELAY_URL \
    NEXT_PUBLIC_REALTIME_URL=$NEXT_PUBLIC_REALTIME_URL \
    NEXT_PUBLIC_MARKETING_URL=$NEXT_PUBLIC_MARKETING_URL \
    NEXT_PUBLIC_DOCS_URL=$NEXT_PUBLIC_DOCS_URL \
    NEXT_PUBLIC_ADMIN_URL=$NEXT_PUBLIC_ADMIN_URL \
    NEXT_PUBLIC_ROOT_DOMAIN=$NEXT_PUBLIC_ROOT_DOMAIN \
    NEXT_PUBLIC_POSTHOG_KEY=$NEXT_PUBLIC_POSTHOG_KEY \
    NEXT_PUBLIC_POSTHOG_HOST=$NEXT_PUBLIC_POSTHOG_HOST \
    NODE_ENV=production \
    NEXT_OUTPUT=standalone \
    SKIP_ENV_VALIDATION=1 \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /repo
COPY . .
# Scripts would rebuild the desktop's native modules, which the server never loads.
RUN bun install --frozen-lockfile --ignore-scripts
RUN bun run --filter=@superset/i18n build
# web serves the Expo web export of apps/mobile at /agents from public/.
RUN if [ "$APP" = web ]; then \
      cd apps/mobile && EXPO_NO_TELEMETRY=1 bun run build:web \
      && cp -r .vercel/output/static/agents ../web/public/agents; \
    fi
# Modules build their clients on import, so next build needs every key set.
# The template's fake values serve; real secrets come from Cloud Run at runtime.
RUN grep -E '^[A-Z][A-Z0-9_]*=' .env.local.example | grep -vE '^(NEXT_PUBLIC_|NODE_ENV=|AGENTS_URL=|RELAY_URL=|RELAY_BACKUP_URL=|USERCONTENT_URL=|R2_ENDPOINT=)' > /tmp/build.env \
 && set -a && . /tmp/build.env && set +a \
 && cd apps/${APP} && NODE_OPTIONS=--max-old-space-size=12288 bun run build && mkdir -p public

FROM node:24-bookworm-slim
ARG APP
ENV NODE_ENV=production PORT=8080 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 APP=${APP}
WORKDIR /app
COPY --from=build /repo/apps/${APP}/.next/standalone ./
COPY --from=build /repo/apps/${APP}/.next/static ./apps/${APP}/.next/static
COPY --from=build /repo/apps/${APP}/public ./apps/${APP}/public
# Next writes its image and ISR cache here at runtime, as the node user.
RUN mkdir -p apps/${APP}/.next/cache && chown node:node apps/${APP}/.next/cache
USER node
EXPOSE 8080
CMD ["sh", "-c", "exec node apps/${APP}/server.js"]
