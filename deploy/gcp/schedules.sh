#!/usr/bin/env bash
# Creates or updates one Cloud Scheduler job per schedule in apps/api/vercel.json.
# Each POSTs the API with the schedule's name in ce-vssschedulename and the
# JOBS_SECRET bearer token, as Vercel's schedule triggers do.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PROJECT=epox-ultraset
REGION=europe-west1
API_URL="${API_URL:-https://api.ultraset.epox.ai}"
SECRET="$(gcloud secrets versions access latest --secret jobs-secret --project "$PROJECT")"

python3 -I - "$ROOT/apps/api/vercel.json" <<'PY' | while IFS=$'\t' read -r name cron fn; do
import json, sys
for name, s in json.load(open(sys.argv[1]))["schedules"].items():
    # Cloud workspaces and cloud drives run on Vercel Sandbox, and Gmail watches
    # need a Pub/Sub topic. This deploy has neither.
    if s["function"].startswith("api/cloud-workspaces/") or name in ("cloud-drive-check", "google-renew-watches"):
        continue
    print(f"{name}\t{s['schedule']}\t{s['function']}")
PY
	job="ultraset-${name//[^a-zA-Z0-9-]/-}"
	verb=create; headers=--headers
	if gcloud scheduler jobs describe "$job" --project "$PROJECT" --location "$REGION" >/dev/null 2>&1; then
		verb=update; headers=--update-headers
	fi
	gcloud scheduler jobs "$verb" http "$job" --project "$PROJECT" --location "$REGION" \
		--schedule "$cron" --time-zone UTC --http-method POST \
		--uri "$API_URL/$fn" \
		"$headers" "ce-vssschedulename=$name,Authorization=Bearer $SECRET" \
		--attempt-deadline 300s --format none
	echo "$verb $job ($cron) -> /$fn"
done
