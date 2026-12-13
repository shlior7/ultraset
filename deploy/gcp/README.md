# Ultraset on Google Cloud

The API and web apps run on Cloud Run in project `epox-ultraset`, region
`europe-west1`, against Cloud SQL Postgres 18. Durable-Object workers
(`usercontent`, `realtime`, `relay`) and R2 stay on Cloudflare (EPOX account).

| Piece | Where |
|---|---|
| web | Cloud Run `ultraset-web` → `https://ultraset.epox.ai` |
| api | Cloud Run `ultraset-api` → `https://api.ultraset.epox.ai` |
| Postgres | Cloud SQL `ultraset-db` (`epox-ultraset:europe-west1:ultraset-db`), db `main`, user `ultraset` |
| Images | Artifact Registry `europe-west1-docker.pkg.dev/epox-ultraset/ultraset/{api,web}` |
| Secrets | Secret Manager in `epox-ultraset` (never in the repo or images) |
| Page files | R2 `ultraset-private`, `ultraset-public` (EPOX Cloudflare account) |
| Shared pages | content domain `ultraset.page` (Cloudflare) |
| Crons | Cloud Scheduler → `POST /api/jobs/scheduled` with `ce-vssschedulename` and `Authorization: Bearer $JOBS_SECRET` |

## Build an image

```bash
gcloud builds submit --project epox-ultraset --region europe-west1 \
  --config deploy/gcp/cloudbuild.yaml \
  --service-account=projects/epox-ultraset/serviceAccounts/ultraset-build@epox-ultraset.iam.gserviceaccount.com \
  --substitutions=_APP=api,_TAG=$(git rev-parse --short HEAD) .
```

`NEXT_PUBLIC_*` URLs are baked in at build time (see `cloudbuild.yaml`
substitutions); changing a domain means rebuilding both images.

## Migrate the database

```bash
cloud-sql-proxy --gcloud-auth --port 6543 epox-ultraset:europe-west1:ultraset-db &
PW=$(gcloud secrets versions access latest --secret db-app-password --project epox-ultraset)
cd packages/db && DATABASE_URL="postgres://ultraset:$PW@127.0.0.1:6543/main" \
  DATABASE_URL_UNPOOLED="postgres://ultraset:$PW@127.0.0.1:6543/main" bunx drizzle-kit migrate
```

## Not ported from Vercel

- Cloud workspaces (Vercel Sandbox) and their `cloud-workspace-cleanup` queue.
- Vercel Workflow (`workflow` package): chat turns and environment builds.
- `x-vercel-*` request headers (geo region hint, request id) are absent.

`VERCEL_ENV=production` is set on the services so production-only code paths
behave as on Vercel.
