# Ultraset on Google Cloud

The API and web apps run on Cloud Run in project `epox-ultraset`, region
`europe-west1`, against Cloud SQL Postgres 18. Durable-Object workers
(`usercontent`, `realtime`, `relay`) and R2 stay on Cloudflare (EPOX account).

| Piece | Where |
|---|---|
| web | Cloud Run `ultraset-web` → `https://ultraset.epox.ai` |
| api | Cloud Run `ultraset-api` → `https://api.ultraset.epox.ai` |
| agents | Cloud Run `ultraset-agents`: the web export of `apps/mobile`, which web proxies at `https://ultraset.epox.ai/agents` |
| Postgres | Cloud SQL `ultraset-db` (`epox-ultraset:europe-west1:ultraset-db`), db `main`, user `ultraset` |
| Images | Artifact Registry `europe-west1-docker.pkg.dev/epox-ultraset/ultraset/{api,web,agents}` |
| Secrets | Secret Manager in `epox-ultraset` (never in the repo or images) |
| Page files | R2 `ultraset-private`, `ultraset-public` (EPOX Cloudflare account) |
| Shared pages | content domain `ultraset.page` (Cloudflare) |
| Crons | Cloud Scheduler → `POST /api/jobs/scheduled` with `ce-vssschedulename` and `Authorization: Bearer $JOBS_SECRET` |

## Build and deploy

```bash
deploy/gcp/deploy.sh api   # or web, agents; builds HEAD's image first if the registry lacks it
```

The build uses a clean `git archive` of the tag, so uncommitted work never ships.

`NEXT_PUBLIC_*` and `EXPO_PUBLIC_*` URLs are baked in at build time (see
`cloudbuild.yaml` substitutions); changing a domain means rebuilding every image.

`/agents` is the Expo web export, built by `agents.Dockerfile` and served by
`apps/mobile/scripts/serve-web.ts`. Web gets `AGENTS_URL` (the `ultraset-agents`
run.app URL in `deploy.sh`) both as a build arg, which builds in the
`next.config.ts` rewrite and the sidebar link, and at runtime, where its proxy
rewrites `/agents` with the agents CSP. The template's localhost value never
reaches an image. `ultraset-agents` has no database or secrets and scales to zero.

The deploy workflow cannot create `ultraset-agents`: a public service needs
`run.services.setIamPolicy`, which `ultraset-deploy` (`run.developer`) lacks.
An owner creates it once, with Google's sample image; the next deploy replaces it:

```bash
gcloud run deploy ultraset-agents --project epox-ultraset --region europe-west1 \
  --image us-docker.pkg.dev/cloudrun/container/hello \
  --service-account ultraset-run@epox-ultraset.iam.gserviceaccount.com \
  --port 8080 --cpu 1 --memory 256Mi --min-instances 0 --max-instances 2 \
  --cpu-throttling --no-invoker-iam-check
```

## Domains

Both apps use Cloud Run domain mappings in `europe-west1`. Each name is a CNAME
to `ghs.googlehosted.com` in the EPOX Cloudflare zone `epox.ai`, with the proxy
off (DNS only):

| Name | Service |
|---|---|
| `ultraset.epox.ai` | `ultraset-web` |
| `api.ultraset.epox.ai` | `ultraset-api` |

Keep the Cloudflare proxy off on both. Google issues the certificate only after
the name resolves to Google, so a proxied record leaves it pending.

To map a new name:

```bash
gcloud beta run domain-mappings create --service ultraset-web \
  --domain NAME --region europe-west1 --project epox-ultraset
# add the CNAME NAME -> ghs.googlehosted.com, proxy off, then wait for both to be True:
gcloud beta run domain-mappings describe --domain NAME \
  --region europe-west1 --project epox-ultraset \
  --format='value(status.conditions[].type,status.conditions[].status)'
```

The site fails TLS from the DNS change until the certificate is issued:
usually 15–60 minutes, at most 24 hours.

A new web name also needs the API to accept it. Add it to `MOBILE_WEB_ORIGINS` in
`deploy.sh` (or change `WEB_URL`), or the API answers its tRPC writes with 403.
Sign-in cookies are set for `NEXT_PUBLIC_COOKIE_DOMAIN` (`ultraset.epox.ai`), so
only `ultraset.epox.ai` and names under it keep the session.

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

## Deploy on push

`.github/workflows/deploy-gcp.yml` runs `deploy.sh <app> <short sha>` on every
push to `main`. A change under `apps/api`, `packages`, `deploy/gcp`, `bun.lock`
or `package.json` deploys api; the same paths with `apps/web` in place of
`apps/api` deploy web, and with `apps/mobile` (plus `patches`) deploy agents.
Each app has one deploy at a time; a new push waits for the running one and
never cancels it. After the deploy the job checks that
`https://api.ultraset.epox.ai/api/health`, `https://ultraset.epox.ai` (after
redirects) or the agents service's `/agents` returns 200. Run it by hand from
the Actions tab (`app`: api, web, agents or all).

The job signs in to Google Cloud with Workload Identity Federation, with no
JSON key. `deploy/gcp/github-oidc.sh` sets it up and can run again:

- Pool `github`, OIDC provider `github-actions`, condition
  `assertion.repository == 'shlior7/ultraset' && assertion.ref == 'refs/heads/main'`.
  A run on any other branch fails at sign-in.
- Service account `ultraset-deploy`, which only that provider can impersonate.
  Its roles: `artifactregistry.reader`, `cloudbuild.builds.editor`,
  `logging.viewer` (streams the build log), `serviceusage.serviceUsageConsumer`,
  `secretmanager.viewer`, `run.developer` on the project;
  `storage.objectAdmin` and `storage.legacyBucketReader` on bucket `epox-ultraset_cloudbuild` (build source
  upload); `iam.serviceAccountUser` on `ultraset-build` and `ultraset-run`.

It cannot create secrets, so a secret that `deploy.sh` adds to `SECRETS` must
exist before the push: create it by hand first. Database migrations are not
part of the deploy.

## Always-on host VM

`deploy/gcp/host-vm.sh` runs a host on a Compute Engine VM (`ultraset-host`,
`europe-west1-b`, 50 GB pd-balanced) next to the Macs of the org, so a
workspace or a moved chat keeps running while the Mac sleeps. The VM stops
itself when idle. Until the API's wake call ships, start it by hand:
`gcloud compute instances start ultraset-host --project epox-ultraset --zone europe-west1-b`.

```bash
# once; a Paradev terminal's own org and CLI home would override these
env -u PARADEV_ORGANIZATION_ID -u SUPERSET_ORGANIZATION_ID \
  SUPERSET_HOME_DIR=~/.paradev-ultraset-cli PARADEV_HOME_DIR=~/.paradev-ultraset-cli \
  PARADEV_API_URL=https://api.ultraset.epox.ai SUPERSET_WEB_URL=https://ultraset.epox.ai \
  paradev auth login
deploy/gcp/host-vm.sh create   # or update; delete removes the VM and revokes its key
```

It registers the VM with `paradev hosts add` over an IAP tunnel, as for any SSH
host. The VM has no public IP and no service account: SSH comes in through IAP
(firewall rule `ultraset-host-iap-ssh`), traffic goes out through Cloud NAT
(`ultraset-host-router`).

- The released CLI defaults to Paradev's API. The startup script writes
  Ultraset's URLs to `/etc/environment` (SSH sessions) and
  `/etc/systemd/user.conf.d/ultraset.conf` (the `superset-host` user service).
- `paradev auth login` needs the `superset-cli` row in `auth.oauth_clients`
  (redirect URIs `http://127.0.0.1:51789-51793/callback` and
  `https://ultraset.epox.ai/cli/auth/code`). Only the dev seed creates it;
  without it the authorize step fails with `invalid_client` and the browser
  lands on the home page.
- Idle stop: `host-vm/watch.sh` runs every minute as root (timer
  `ultraset-host-watch`). The host-service touches
  `/var/lib/ultraset-host/stamp/busy` when it starts and while an agent turn or
  job runs, a watched terminal prints, or the CLI calls it
  (`SUPERSET_HOST_BUSY_STAMP`); an SSH login also counts. After 30 minutes with
  none, the VM powers off. The disk stays. Only a fork build of the CLI writes
  the stamp: pass `CLI_TARBALL=…/superset-linux-x64.tar.gz` (artifact of the
  CI job "Build CLI"). With no stamp since boot the VM stays on, and guest
  attribute `ultraset/idle-stop` says so.
- Memory: the same script samples memory while the host is busy and writes
  guest attributes `ultraset/peak-mb` (last 24 busy hours) and
  `ultraset/needs-bigger` (an OOM kill, or 10 minutes of memory pressure or
  swap over half full). Guest attributes outlive a stop, so the VM needs no
  credentials to report.
- Wake and size (planned, in the API's `cloudHost.wake`): it picks the size at start, from
  e2-standard-2 (8 GB) to e2-standard-4 (16 GB) to e2-standard-8 (32 GB): one
  step up when the VM asked, one step down when the peak fits the smaller size
  with 40% headroom. It never resizes a running VM. It acts as
  `ultraset-host-waker`, whose custom role `ultrasetHostWaker` (get, start,
  setMachineType, setLabels, getGuestAttributes) is bound on this instance
  only, and only `ultraset-run` may mint its tokens. No setMetadata: a startup
  script is root on the VM.
- Not spot: a preemption would kill running sessions.
- Cost: e2-standard-2 $0.074/hour while running, disk $5.5/month, Cloud NAT
  $1.0/month plus $0.045/GB. At 4 hours a working day, about $13/month.
- `delete` starts a stopped VM so `hosts remove` can stop its service and
  revoke its API key over SSH. If that fails it keeps the VM; `FORCE=1`
  deletes it anyway, and then revoke the key in the web app. The host stays
  listed, offline, until you delete it in Settings → Hosts.
- One host per project and region: a second host uses the first one's NAT, so
  delete the first one last.
- A host needs its own credentials for what runs on it. Sign in `gh` (private
  repos) and the agent CLI (`claude`) there:
  `gcloud compute ssh ultraset-host --project epox-ultraset --zone europe-west1-b --tunnel-through-iap -- -t gh auth login`
  (use your `NAME` and `ZONE` if you changed them).
