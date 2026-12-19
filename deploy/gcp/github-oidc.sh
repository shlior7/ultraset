#!/usr/bin/env bash
# Lets .github/workflows/deploy-gcp.yml run deploy.sh as ultraset-deploy through
# Workload Identity Federation, with no JSON key. Only pushes to main of
# shlior7/ultraset can get a token. Safe to run again: it creates what is
# missing and resets the provider condition and the roles.
#
#   deploy/gcp/github-oidc.sh
set -euo pipefail

PROJECT=epox-ultraset
REPO=shlior7/ultraset
REF=refs/heads/main
POOL=github
PROVIDER=github-actions
SA_NAME=ultraset-deploy
SA="$SA_NAME@$PROJECT.iam.gserviceaccount.com"
CONDITION="assertion.repository == '$REPO' && assertion.ref == '$REF'"
NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"

gcloud iam workload-identity-pools describe "$POOL" --project "$PROJECT" --location global >/dev/null 2>&1 ||
	gcloud iam workload-identity-pools create "$POOL" --project "$PROJECT" --location global \
		--display-name "GitHub Actions"

PROVIDER_FLAGS=(--project "$PROJECT" --location global --workload-identity-pool "$POOL"
	--attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref"
	--attribute-condition "$CONDITION")
if gcloud iam workload-identity-pools providers describe "$PROVIDER" --project "$PROJECT" \
	--location global --workload-identity-pool "$POOL" >/dev/null 2>&1; then
	gcloud iam workload-identity-pools providers update-oidc "$PROVIDER" "${PROVIDER_FLAGS[@]}"
else
	gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" "${PROVIDER_FLAGS[@]}" \
		--issuer-uri https://token.actions.githubusercontent.com
fi

gcloud iam service-accounts describe "$SA" --project "$PROJECT" >/dev/null 2>&1 ||
	gcloud iam service-accounts create "$SA_NAME" --project "$PROJECT" \
		--display-name "GitHub Actions deploy"

gcloud iam service-accounts add-iam-policy-binding "$SA" --project "$PROJECT" --condition=None \
	--role roles/iam.workloadIdentityUser \
	--member "principalSet://iam.googleapis.com/projects/$NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.repository/$REPO" >/dev/null

# What deploy.sh calls: images describe, builds submit (uploads the source and
# streams the build log), secrets describe, run deploy.
for role in roles/artifactregistry.reader roles/cloudbuild.builds.editor roles/logging.viewer \
	roles/serviceusage.serviceUsageConsumer roles/secretmanager.viewer roles/run.developer; do
	gcloud projects add-iam-policy-binding "$PROJECT" --condition=None \
		--member "serviceAccount:$SA" --role "$role" >/dev/null
done
for role in roles/storage.objectAdmin roles/storage.legacyBucketReader; do
	gcloud storage buckets add-iam-policy-binding "gs://${PROJECT}_cloudbuild" \
		--member "serviceAccount:$SA" --role "$role" >/dev/null
done
# The deploy's migrate job reads the database URL and connects through the Cloud SQL proxy.
gcloud projects add-iam-policy-binding "$PROJECT" --condition=None \
	--member "serviceAccount:$SA" --role roles/cloudsql.client >/dev/null
gcloud secrets add-iam-policy-binding database-url --project "$PROJECT" --condition=None \
	--member "serviceAccount:$SA" --role roles/secretmanager.secretAccessor >/dev/null
# actAs: the build runs as ultraset-build, the services run as ultraset-run.
for target in ultraset-build ultraset-run; do
	gcloud iam service-accounts add-iam-policy-binding "$target@$PROJECT.iam.gserviceaccount.com" \
		--project "$PROJECT" --condition=None \
		--member "serviceAccount:$SA" --role roles/iam.serviceAccountUser >/dev/null
done

echo "workload_identity_provider: projects/$NUMBER/locations/global/workloadIdentityPools/$POOL/providers/$PROVIDER"
echo "service_account: $SA"
