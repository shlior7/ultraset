#!/usr/bin/env bash
# Runs an always-on Ultraset host on a Compute Engine VM and registers it
# with `paradev hosts add`, the same path as any SSH host.
#
#   deploy/gcp/host-vm.sh create|update|delete
#
# create and update are the same idempotent run: APIs, IAP SSH firewall rule,
# Cloud NAT (the VM has no public IP), the VM and its watch timer (idle stop,
# memory report), the waker service account the API uses to start and resize
# it, then `hosts add` over an IAP tunnel. delete runs `hosts remove`, then
# deletes the VM, NAT, rule and waker.
#
# Settings: NAME (ultraset-host), MACHINE (e2-standard-2, only at create),
# ZONE (europe-west1-b), CLI_TARBALL (a fork CLI build to install).
#
# The Mac's `paradev` must be signed in to Ultraset, not Paradev. Its config
# lives apart from the Paradev one (CLI_HOME); sign in once with:
#   env -u PARADEV_ORGANIZATION_ID -u SUPERSET_ORGANIZATION_ID \
#     SUPERSET_HOME_DIR=~/.paradev-ultraset-cli PARADEV_HOME_DIR=~/.paradev-ultraset-cli \
#     PARADEV_API_URL=https://api.ultraset.epox.ai SUPERSET_WEB_URL=https://ultraset.epox.ai paradev auth login
set -euo pipefail

ACTION="${1:-}"
[[ "$ACTION" =~ ^(create|update|delete)$ ]] || { echo "usage: $0 create|update|delete"; exit 2; }
PROJECT=epox-ultraset
REGION=europe-west1
ZONE="${ZONE:-$REGION-b}"
NAME="${NAME:-ultraset-host}"
MACHINE="${MACHINE:-e2-standard-2}"
DISK_GB=50
API_SA="ultraset-run@$PROJECT.iam.gserviceaccount.com"
WAKER="$NAME-waker"
WAKER_SA="$WAKER@$PROJECT.iam.gserviceaccount.com"
WAKER_ROLE=ultrasetHostWaker
HERE="$(cd "$(dirname "$0")" && pwd)"
ORG=cbb0c36d-588d-4b8f-b37f-ae37aa142cdd
API_URL=https://api.ultraset.epox.ai
WEB_URL=https://ultraset.epox.ai
RELAY_URL=https://relay.ultraset.epox.ai
IAP_RANGE=35.235.240.0/20

# A Paradev terminal exports its own org and CLI home, which beat the config.
unset PARADEV_ORGANIZATION_ID SUPERSET_ORGANIZATION_ID
export SUPERSET_HOME_DIR="${CLI_HOME:-$HOME/.paradev-ultraset-cli}" PARADEV_HOME_DIR="${CLI_HOME:-$HOME/.paradev-ultraset-cli}"
export PARADEV_API_URL="$API_URL" SUPERSET_API_URL="$API_URL" SUPERSET_WEB_URL="$WEB_URL"
G=(--project "$PROJECT" --quiet)
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

# `hosts add` runs plain `ssh`; this puts an ssh first on PATH that reaches the VM through IAP.
ssh_via_iap() {
	local dir="$TMP" id user
	user="$(gcloud compute ssh "$NAME" "${G[@]}" --zone "$ZONE" --tunnel-through-iap --command whoami | tr -d '\r')"
	id="$(gcloud compute instances describe "$NAME" "${G[@]}" --zone "$ZONE" --format='value(id)')"
	cat >"$dir/config" <<EOF
Host $NAME
	User $user
	IdentityFile ~/.ssh/google_compute_engine
	UserKnownHostsFile ~/.ssh/google_compute_known_hosts
	HostKeyAlias compute.$id
	ProxyCommand gcloud compute start-iap-tunnel $NAME 22 --listen-on-stdin --project $PROJECT --zone $ZONE --verbosity=warning
EOF
	printf '#!/bin/sh\nexec %s -F %s "$@"\n' "$(command -v ssh)" "$dir/config" >"$dir/ssh"
	chmod +x "$dir/ssh"
	export PATH="$dir:$PATH"
}

# True if found, false if not found, and exits on any other error.
exists() {
	local err
	if err=$("$@" 2>&1 >/dev/null); then return 0; fi
	grep -qiE 'not found|NOT_FOUND|was not found|does not exist' <<<"$err" && return 1
	echo "$err" >&2
	exit 1
}
instance_exists() { exists gcloud compute instances describe "$NAME" "${G[@]}" --zone "$ZONE"; }
status() { gcloud compute instances describe "$NAME" "${G[@]}" --zone "$ZONE" --format='value(status)'; }
role_active() {
	exists gcloud iam roles describe "$WAKER_ROLE" --project "$PROJECT" &&
		[[ "$(gcloud iam roles describe "$WAKER_ROLE" --project "$PROJECT" --format='value(deleted)')" != True ]]
}

# Polls until the command succeeds on the VM, for at most 10 minutes.
wait_for_vm() {
	local deadline=$((SECONDS + 600))
	until gcloud compute ssh "$NAME" "${G[@]}" --zone "$ZONE" --tunnel-through-iap \
		--ssh-flag=-oConnectTimeout=10 --command "$1" >/dev/null 2>&1; do
		if ((SECONDS > deadline)); then
			echo "Timed out waiting for '$1' on $NAME. Startup log:"
			echo "  gcloud compute instances get-serial-port-output $NAME --project $PROJECT --zone $ZONE"
			exit 1
		fi
		sleep 10
	done
}

# The NAT of another host on this network serves this one too; only one may
# translate every subnet.
nat_router() {
	gcloud compute routers list "${G[@]}" --regions "$REGION" --format=json | python3 -Ic '
import json, sys
for r in json.load(sys.stdin):
    if r["network"].endswith("/networks/default") and any(
        n.get("sourceSubnetworkIpRangesToNat") == "ALL_SUBNETWORKS_ALL_IP_RANGES" for n in r.get("nats", [])
    ):
        print(r["name"])
        break'
}

if [[ "$ACTION" == delete ]]; then
	if instance_exists; then
		paradev auth whoami >/dev/null || { echo "Sign the CLI in to Ultraset first; see the top of $0"; exit 1; }
		[[ "$(status)" == RUNNING ]] || gcloud compute instances start "$NAME" "${G[@]}" --zone "$ZONE"
		wait_for_vm true
		ssh_via_iap
		if ! paradev hosts remove "$NAME" --org "$ORG" --yes; then
			[[ "${FORCE:-}" == 1 ]] || {
				echo "hosts remove failed, so the VM and its API key are kept. Fix it and run delete again,"
				echo "or FORCE=1 to delete anyway and revoke the key named \"Host … $NAME\" in the web app."
				exit 1
			}
		fi
		gcloud compute instances delete "$NAME" "${G[@]}" --zone "$ZONE"
	fi
	if exists gcloud iam service-accounts describe "$WAKER_SA" "${G[@]}"; then
		gcloud iam service-accounts delete "$WAKER_SA" "${G[@]}"
	fi
	if role_active; then gcloud iam roles delete "$WAKER_ROLE" "${G[@]}" >/dev/null; fi
	if exists gcloud compute routers describe "$NAME-router" "${G[@]}" --region "$REGION"; then
		gcloud compute routers delete "$NAME-router" "${G[@]}" --region "$REGION"
	fi
	if exists gcloud compute firewall-rules describe "$NAME-iap-ssh" "${G[@]}"; then
		gcloud compute firewall-rules delete "$NAME-iap-ssh" "${G[@]}"
	fi
	echo "The host stays listed, offline, until you delete it in Settings → Hosts."
	exit 0
fi

gcloud services enable compute.googleapis.com iap.googleapis.com iamcredentials.googleapis.com "${G[@]}"

exists gcloud compute firewall-rules describe "$NAME-iap-ssh" "${G[@]}" ||
	gcloud compute firewall-rules create "$NAME-iap-ssh" "${G[@]}" --network default \
		--direction INGRESS --allow tcp:22 --source-ranges "$IAP_RANGE" --target-tags "$NAME"

if [[ -z "$(nat_router)" ]]; then
	exists gcloud compute routers describe "$NAME-router" "${G[@]}" --region "$REGION" ||
		gcloud compute routers create "$NAME-router" "${G[@]}" --region "$REGION" --network default
	gcloud compute routers nats create "$NAME-nat" --router "$NAME-router" "${G[@]}" --region "$REGION" \
		--auto-allocate-nat-external-ips --nat-all-subnet-ip-ranges
fi

# Runs as root on every boot. The released CLI defaults to Paradev's API, so
# both SSH sessions (pam_env) and the systemd user service get Ultraset's URLs.
STARTUP="$TMP/startup.sh"
cat >"$STARTUP" <<EOF
#!/bin/sh
set -e
cat >/etc/environment <<'ENV'
SUPERSET_API_URL=$API_URL
SUPERSET_WEB_URL=$WEB_URL
RELAY_URL=$RELAY_URL
SUPERSET_HOST_BUSY_STAMP=/var/lib/ultraset-host/stamp/busy
ENV
mkdir -p /etc/systemd/user.conf.d
printf '[Manager]\nDefaultEnvironment=SUPERSET_API_URL=$API_URL SUPERSET_WEB_URL=$WEB_URL RELAY_URL=$RELAY_URL SUPERSET_HOST_BUSY_STAMP=/var/lib/ultraset-host/stamp/busy\n' \
	>/etc/systemd/user.conf.d/ultraset.conf
curl -sf -H 'Metadata-Flavor: Google' \
	http://metadata.google.internal/computeMetadata/v1/instance/attributes/ultraset-watch \
	>/usr/local/sbin/ultraset-host-watch
chmod 755 /usr/local/sbin/ultraset-host-watch
printf '[Service]\nType=oneshot\nExecStart=/usr/local/sbin/ultraset-host-watch\n' \
	>/etc/systemd/system/ultraset-host-watch.service
printf '[Timer]\nOnBootSec=1min\nOnUnitActiveSec=1min\n[Install]\nWantedBy=timers.target\n' \
	>/etc/systemd/system/ultraset-host-watch.timer
systemctl daemon-reload
systemctl enable --now ultraset-host-watch.timer
[ -f /swapfile ] || { fallocate -l 2G /swapfile; chmod 600 /swapfile; mkswap /swapfile; }
swapon /swapfile 2>/dev/null || true
command -v gh >/dev/null || { apt-get update -q; apt-get install -yq git curl gh; }
EOF

if instance_exists; then
	# The API owns the size after create; only a size outside its ladder moves.
	machine="$(gcloud compute instances describe "$NAME" "${G[@]}" --zone "$ZONE" --format='value(machineType.basename())')"
	if [[ ! "$machine" =~ ^e2-standard-[248]$ ]]; then
		gcloud compute instances stop "$NAME" "${G[@]}" --zone "$ZONE"
		gcloud compute instances set-machine-type "$NAME" "${G[@]}" --zone "$ZONE" --machine-type "$MACHINE"
	fi
	gcloud compute instances add-metadata "$NAME" "${G[@]}" --zone "$ZONE" \
		--metadata enable-guest-attributes=TRUE \
		--metadata-from-file "startup-script=$STARTUP,ultraset-watch=$HERE/host-vm/watch.sh"
	disk_gb="$(gcloud compute disks describe "$NAME" "${G[@]}" --zone "$ZONE" --format='value(sizeGb)')"
	[ "$disk_gb" -ge "$DISK_GB" ] || gcloud compute disks resize "$NAME" "${G[@]}" --zone "$ZONE" --size "${DISK_GB}GB"
	# A boot runs the new startup script; a running VM runs it now.
	if [[ "$(status)" == RUNNING ]]; then
		gcloud compute ssh "$NAME" "${G[@]}" --zone "$ZONE" --tunnel-through-iap \
			--command 'sudo google_metadata_script_runner startup'
	else
		gcloud compute instances start "$NAME" "${G[@]}" --zone "$ZONE"
		wait_for_vm true
	fi
else
	gcloud compute instances create "$NAME" "${G[@]}" --zone "$ZONE" \
		--machine-type "$MACHINE" \
		--image-family debian-12 --image-project debian-cloud \
		--boot-disk-size "${DISK_GB}GB" --boot-disk-type pd-balanced \
		--no-address --no-service-account --no-scopes \
		--shielded-secure-boot --tags "$NAME" \
		--metadata enable-guest-attributes=TRUE \
		--metadata-from-file "startup-script=$STARTUP,ultraset-watch=$HERE/host-vm/watch.sh"
	echo "Waiting for the startup script"
	wait_for_vm 'command -v gh'
fi

# The API starts and resizes the VM as this account and nothing else: its role
# is bound on the instance, not the project, and only the API's runtime
# account may mint its tokens. No setMetadata: a startup script is root on the VM.
WAKER_PERMISSIONS=compute.instances.get,compute.instances.start,compute.instances.setMachineType,compute.instances.setLabels,compute.instances.getGuestAttributes
if ! exists gcloud iam roles describe "$WAKER_ROLE" --project "$PROJECT"; then
	gcloud iam roles create "$WAKER_ROLE" "${G[@]}" --title "Ultraset host waker" --permissions "$WAKER_PERMISSIONS"
else
	role_active || gcloud iam roles undelete "$WAKER_ROLE" "${G[@]}" >/dev/null
	gcloud iam roles update "$WAKER_ROLE" "${G[@]}" --permissions "$WAKER_PERMISSIONS" --quiet >/dev/null
fi
exists gcloud iam service-accounts describe "$WAKER_SA" "${G[@]}" ||
	gcloud iam service-accounts create "$WAKER" "${G[@]}" --display-name "Starts and resizes $NAME"
gcloud compute instances add-iam-policy-binding "$NAME" "${G[@]}" --zone "$ZONE" \
	--member "serviceAccount:$WAKER_SA" --role "projects/$PROJECT/roles/$WAKER_ROLE" >/dev/null
gcloud iam service-accounts add-iam-policy-binding "$WAKER_SA" "${G[@]}" \
	--member "serviceAccount:$API_SA" --role roles/iam.serviceAccountTokenCreator >/dev/null

paradev auth whoami >/dev/null || { echo "Sign the CLI in to Ultraset first; see the top of $0"; exit 1; }
ssh_via_iap
paradev hosts add "$NAME" --org "$ORG" --name "$NAME" --yes

# The released CLI that hosts add installs does not write the busy stamp, so
# the VM never stops itself. CLI_TARBALL (superset-linux-x64.tar.gz from the
# "Build CLI" CI job) replaces it with a fork build that does.
if [[ -n "${CLI_TARBALL:-}" ]]; then
	gcloud compute scp "$CLI_TARBALL" "$NAME:/tmp/superset-cli.tar.gz" "${G[@]}" --zone "$ZONE" --tunnel-through-iap
	gcloud compute ssh "$NAME" "${G[@]}" --zone "$ZONE" --tunnel-through-iap --command \
		'set -e; tar -xzf /tmp/superset-cli.tar.gz -C ~/superset; rm /tmp/superset-cli.tar.gz
		ln -sfn superset ~/superset/bin/paradev'
fi
# The user manager reads its environment only when it starts.
gcloud compute ssh "$NAME" "${G[@]}" --zone "$ZONE" --tunnel-through-iap --command \
	'systemctl --user daemon-reexec && systemctl --user restart superset-host'
if ! gcloud compute ssh "$NAME" "${G[@]}" --zone "$ZONE" --tunnel-through-iap --command \
	'grep -q SUPERSET_HOST_BUSY_STAMP ~/superset/lib/host-service.js'; then
	echo "Note: this host-service does not write the busy stamp, so $NAME stays on until stopped."
	echo "Run again with CLI_TARBALL set to enable idle stop."
fi
