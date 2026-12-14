#!/usr/bin/env bash
# Deploys ultraset-api, ultraset-web and ultraset-agents to Cloud Run from
# images built by cloudbuild.yaml.
#
#   deploy/gcp/deploy.sh api|web|agents [TAG]        (TAG defaults to git HEAD)
#
# Builds the image first, from a clean `git archive` of TAG, when the
# registry does not have it yet.
#
# Settings: every key in .env.local.example (fake values for services this
# deploy doesn't use), overridden by the production values below, and real
# secrets from Secret Manager. External-service secrets that are not set up
# yet are created with the template's fake value; replace them with
# `gcloud secrets versions add NAME --data-file=-` and redeploy.
set -euo pipefail

APP="${1:-}"; [[ "$APP" =~ ^(api|web|agents)$ ]] || { echo "usage: $0 api|web|agents [TAG]"; exit 2; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TAG="${2:-$(git -C "$ROOT" rev-parse --short HEAD)}"
PROJECT=epox-ultraset
REGION=europe-west1
SQL_INSTANCE="$PROJECT:$REGION:ultraset-db"
IMAGE="$REGION-docker.pkg.dev/$PROJECT/ultraset/$APP:$TAG"
WEB_URL=https://ultraset.epox.ai
API_URL=https://api.ultraset.epox.ai
# The Cloud Run URL of ultraset-agents; web proxies /agents to it.
AGENTS_URL=https://ultraset-agents-595596680614.$REGION.run.app
CONTENT_DOMAIN=ultraset.page
CF_ACCOUNT=547d6457f67d94abe7af9e22c200d523

case "$APP" in
	web) BUILD_ARGS="_AGENTS_URL=$AGENTS_URL" ;;
	agents) BUILD_ARGS="_DOCKERFILE=agents.Dockerfile" ;;
	*) BUILD_ARGS="" ;;
esac

if ! gcloud artifacts docker images describe "$IMAGE" --project "$PROJECT" >/dev/null 2>&1; then
	SRC="$(mktemp -d)"
	git -C "$ROOT" archive "$TAG" | tar -x -C "$SRC"
	gcloud builds submit "$SRC" --project "$PROJECT" --region "$REGION" \
		--config "$SRC/deploy/gcp/cloudbuild.yaml" \
		--gcs-source-staging-dir "gs://${PROJECT}_cloudbuild/source" \
		--service-account="projects/$PROJECT/serviceAccounts/ultraset-build@$PROJECT.iam.gserviceaccount.com" \
		--substitutions="_APP=$APP,_TAG=$TAG${BUILD_ARGS:+,$BUILD_ARGS}" || { rm -rf "$SRC"; exit 1; }
	rm -rf "$SRC"
fi

# Static files only: no database, secrets or settings.
if [[ "$APP" == agents ]]; then
	gcloud run deploy ultraset-agents \
		--project "$PROJECT" --region "$REGION" \
		--image "$IMAGE" \
		--service-account "ultraset-run@$PROJECT.iam.gserviceaccount.com" \
		--port 8080 --cpu 1 --memory 256Mi \
		--min-instances 0 --max-instances 2 \
		--cpu-throttling \
		--no-invoker-iam-check
	exit 0
fi

# env name -> Secret Manager secret
SECRETS=(
	DATABASE_URL=database-url
	DATABASE_URL_UNPOOLED=database-url
	BETTER_AUTH_SECRET=better-auth-secret
	JOBS_SECRET=jobs-secret
	AGENT_SESSION_SECRET=agent-session-secret
	AGENT_TURN_SIGNING_SECRET=agent-turn-signing-secret
	AGENT_WORKER_SECRET=agent-worker-secret
	USERCONTENT_TOKEN_SECRET=usercontent-token-secret
	REALTIME_NUDGE_SECRET=realtime-nudge-secret
	SANDBOX_GATE_SECRET=sandbox-gate-secret
	R2_ACCESS_KEY_ID=r2-access-key-id
	R2_SECRET_ACCESS_KEY=r2-secret-access-key
	GOOGLE_CLIENT_ID=google-client-id
	GOOGLE_CLIENT_SECRET=google-client-secret
	KV_REST_API_TOKEN=kv-token
	QSTASH_URL=qstash-url
	QSTASH_TOKEN=qstash-token
	QSTASH_CURRENT_SIGNING_KEY=qstash-current-signing-key
	QSTASH_NEXT_SIGNING_KEY=qstash-next-signing-key
	LINEAR_CLIENT_ID=linear-client-id
	LINEAR_CLIENT_SECRET=linear-client-secret
	LINEAR_WEBHOOK_SECRET=linear-webhook-secret
	SLACK_CLIENT_ID=slack-client-id
	SLACK_CLIENT_SECRET=slack-client-secret
	SLACK_SIGNING_SECRET=slack-signing-secret
)

# Production values that replace the template's local ones.
OVERRIDES=(
	NODE_ENV=production
	VERCEL_ENV=production
	DATABASE_DRIVER=pg
	STRIPE_DISABLED=1
	CLOUD_TASKS_QUEUE=projects/$PROJECT/locations/$REGION/queues/ultraset-jobs
	KV_REST_API_URL=https://ultraset-kv-595596680614.europe-west1.run.app
	KV_URL=redis://unused.invalid:6379
	DATABASE_POOL_MAX=5
	NEXT_PUBLIC_API_URL=$API_URL
	NEXT_PUBLIC_WEB_URL=$WEB_URL
	NEXT_PUBLIC_ADMIN_URL=$WEB_URL
	NEXT_PUBLIC_MARKETING_URL=$WEB_URL
	NEXT_PUBLIC_DOCS_URL=$WEB_URL
	NEXT_PUBLIC_COOKIE_DOMAIN=ultraset.epox.ai
	MOBILE_WEB_ORIGINS=$WEB_URL
	EXPO_PUBLIC_API_URL=$API_URL
	RELAY_URL=https://relay.ultraset.epox.ai
	NEXT_PUBLIC_RELAY_URL=https://relay.ultraset.epox.ai
	EXPO_PUBLIC_RELAY_URL=https://relay.ultraset.epox.ai
	REALTIME_URL=https://realtime.ultraset.epox.ai
	NEXT_PUBLIC_REALTIME_URL=https://realtime.ultraset.epox.ai
	EXPO_PUBLIC_REALTIME_URL=https://realtime.ultraset.epox.ai
	CLOUDFLARE_ACCOUNT_ID=$CF_ACCOUNT
	R2_ENDPOINT=https://$CF_ACCOUNT.r2.cloudflarestorage.com
	R2_PRIVATE_BUCKET=ultraset-private
	R2_PUBLIC_BUCKET=ultraset-public
	USERCONTENT_URL=https://frame.$CONTENT_DOMAIN
	MEDIA_URL=https://media.$CONTENT_DOMAIN
	STATIC_URL=https://static.$CONTENT_DOMAIN
	SLACK_BILLING_WEBHOOK_URL=https://hooks.slack.invalid/disabled
	DURABLE_STREAMS_URL=https://streams.invalid
	SANDBOX_GATE_ORIGIN=https://gate.invalid
	CLOUD_HOST_INSTANCE=projects/$PROJECT/zones/$REGION-b/instances/ultraset-host
	CLOUD_HOST_WAKER=ultraset-host-waker@$PROJECT.iam.gserviceaccount.com
	CLOUD_HOST_ORGANIZATION_ID=cbb0c36d-588d-4b8f-b37f-ae37aa142cdd
)
# web's proxy rewrites /agents at runtime too; api has no agents route.
DROP=(PORT)
if [[ "$APP" == web ]]; then OVERRIDES+=(AGENTS_URL="$AGENTS_URL"); else DROP+=(AGENTS_URL); fi

secret_names() { printf '%s\n' "${SECRETS[@]}" | cut -d= -f2 | sort -u; }

# Create any external-service secret that doesn't exist yet from the template's fake value.
for pair in "${SECRETS[@]}"; do
	key="${pair%%=*}"; name="${pair#*=}"
	gcloud secrets describe "$name" --project "$PROJECT" >/dev/null 2>&1 && continue
	value="$(grep -E "^$key=" "$ROOT/.env.local.example" | head -1 | cut -d= -f2-)"
	[[ -n "$value" ]] || value="unset-$name"
	printf '%s' "$value" | gcloud secrets create "$name" --project "$PROJECT" \
		--replication-policy=automatic --data-file=- >/dev/null
	echo "Created placeholder secret $name"
done

ENV_FILE="$(mktemp)"; trap 'rm -f "$ENV_FILE"' EXIT
python3 -I - "$ROOT/.env.local.example" "$ENV_FILE" \
	"$(printf '%s\n' "${OVERRIDES[@]}")" \
	"$(printf '%s\n' "${SECRETS[@]}" | cut -d= -f1)" \
	"$(printf '%s\n' "${DROP[@]}")" <<'EOF'
import json, re, sys
template, out, overrides, secret_keys, drop = sys.argv[1:6]
env = {}
for line in open(template):
    m = re.match(r'^([A-Z][A-Z0-9_]*)=(.*)$', line.rstrip("\n"))
    if m and m.group(2) != "":
        env[m.group(1)] = m.group(2).strip('"')
for line in overrides.splitlines():
    k, _, v = line.partition("=")
    env[k] = v
for k in secret_keys.splitlines() + drop.splitlines():
    env.pop(k, None)
with open(out, "w") as f:
    for k, v in sorted(env.items()):
        f.write(f"{k}: {json.dumps(v)}\n")
EOF

# Request-based billing: an instance costs nothing between requests. Queued
# work runs as its own Cloud Tasks request, not after a response.
CPU_BILLING=--cpu-throttling
SECRET_FLAGS="$(printf '%s:latest,' "${SECRETS[@]}")"
gcloud run deploy "ultraset-$APP" \
	--project "$PROJECT" --region "$REGION" \
	--image "$IMAGE" \
	--service-account "ultraset-run@$PROJECT.iam.gserviceaccount.com" \
	--add-cloudsql-instances "$SQL_INSTANCE" \
	--env-vars-file "$ENV_FILE" \
	--set-secrets "${SECRET_FLAGS%,}" \
	--port 8080 --cpu 1 --memory 1Gi \
	--min-instances 0 --max-instances 3 \
	--timeout 300 \
	"$CPU_BILLING" \
	--cpu-boost \
	--no-invoker-iam-check
