# Builds apps/api or apps/web as a Next.js standalone server for Cloud Run.
#   docker build -f deploy/gcp/Dockerfile --build-arg APP=api .
# NEXT_PUBLIC_* values are inlined at build time, so they are build args.
ARG BUN_VERSION=1.4.3

FROM oven/bun:${BUN_VERSION} AS build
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
RUN apt-get update && apt-get install -y --no-install-recommends nodejs ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /repo
COPY . .
# Scripts would rebuild the desktop's native modules, which the server never loads.
RUN bun install --frozen-lockfile --ignore-scripts
RUN bun run --filter=@superset/i18n build
RUN cd apps/${APP} && bun run build && mkdir -p public

FROM node:24-bookworm-slim
ARG APP
ENV NODE_ENV=production PORT=8080 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 APP=${APP}
WORKDIR /app
COPY --from=build /repo/apps/${APP}/.next/standalone ./
COPY --from=build /repo/apps/${APP}/.next/static ./apps/${APP}/.next/static
COPY --from=build /repo/apps/${APP}/public ./apps/${APP}/public
USER node
EXPOSE 8080
CMD ["sh", "-c", "exec node apps/${APP}/server.js"]
