#!/usr/bin/env bash
# Builds an Ultraset desktop app and installs it in /Applications, beside the
# stable Paradev app.
#
#   scripts/ultraset/build-app.sh remote   # Ultraset.app       -> Paradev's servers
#   scripts/ultraset/build-app.sh local    # Ultraset Local.app -> scripts/ultraset/local-stack.sh
#   scripts/ultraset/build-app.sh epox     # Ultraset Epox.app  -> ultraset.epox.ai (deploy/gcp)
#
# Unsigned (ad-hoc), arm64, for this Mac only. The root .env and node_modules
# are restored on exit, whether the build succeeds or not.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TARGET="${1:-}"
case "$TARGET" in
	remote) WORKSPACE="ultraset"; DISPLAY_NAME="Ultraset"; NOTIFY_PORT="3966" ;;
	local) WORKSPACE="ultraset-local"; DISPLAY_NAME="Ultraset Local"; NOTIFY_PORT="3977" ;;
	epox) WORKSPACE="ultraset-epox"; DISPLAY_NAME="Ultraset Epox"; NOTIFY_PORT="3988" ;;
	*) echo "usage: $0 remote|local|epox"; exit 2 ;;
esac
APP="/Applications/$DISPLAY_NAME.app"

if pgrep -f "$APP/Contents/MacOS" >/dev/null; then
	echo "Quit $DISPLAY_NAME first; it is running."; exit 1
fi

cd "$ROOT"
BACKUP="$(mktemp -d)"
cp "$ROOT/.env" "$BACKUP/env"
# The repo pins adm-zip 0.6.1 (#11080); electron-chrome-web-store still asks for
# ^0.5.16, and electron-builder's dependency walk rejects the mismatch.
# shortcut: patches the installed manifest for the build only; drop once upstream bumps it.
ECWS_PKG="$(ls -d "$ROOT"/node_modules/.bun/electron-chrome-web-store@*/node_modules/electron-chrome-web-store/package.json | head -1)"
cp "$ECWS_PKG" "$BACKUP/ecws.json"
restore() { cp "$BACKUP/env" "$ROOT/.env"; cp "$BACKUP/ecws.json" "$ECWS_PKG"; rm -rf "$BACKUP"; }
trap restore EXIT
sed -i '' 's#"adm-zip": "^0.5.16"#"adm-zip": "^0.6.1"#' "$ECWS_PKG"

# electron.vite.config.ts loads the root .env with override, so the build env
# is written there. Remote drops every localhost URL so the app falls back to
# Paradev's production defaults.
grep -vE '^(SUPERSET_WORKSPACE_NAME|DESKTOP_NOTIFICATIONS_PORT|DESKTOP_DISPLAY_NAME)=' "$BACKUP/env" >"$BACKUP/build.env"
if [[ "$TARGET" == "remote" || "$TARGET" == "epox" ]]; then
	grep -vE '^[A-Z0-9_]+=.*(localhost|127\.0\.0\.1|localtest\.me)' "$BACKUP/build.env" \
		| grep -v '^SAZABI_OTLP_URL_HOST_SERVICE=' >"$BACKUP/remote.env"
	mv "$BACKUP/remote.env" "$BACKUP/build.env"
	echo "SAZABI_OTLP_URL_HOST_SERVICE=https://otlp.intake.sazabi.invalid" >>"$BACKUP/build.env"
fi
if [[ "$TARGET" == "epox" ]]; then
	grep -vE '^(NEXT_PUBLIC_(API|WEB|MARKETING|DOCS|ROOT_DOMAIN)[A-Z_]*|RELAY_URL|REALTIME_URL)=' "$BACKUP/build.env" >"$BACKUP/epox.env"
	mv "$BACKUP/epox.env" "$BACKUP/build.env"
	cat >>"$BACKUP/build.env" <<-'URLS'
		NEXT_PUBLIC_API_URL=https://api.ultraset.epox.ai
		NEXT_PUBLIC_WEB_URL=https://ultraset.epox.ai
		NEXT_PUBLIC_MARKETING_URL=https://ultraset.epox.ai
		NEXT_PUBLIC_DOCS_URL=https://ultraset.epox.ai
		RELAY_URL=https://relay.ultraset.epox.ai
		REALTIME_URL=https://realtime.ultraset.epox.ai
	URLS
fi
{
	echo "SUPERSET_WORKSPACE_NAME=$WORKSPACE"
	echo "DESKTOP_NOTIFICATIONS_PORT=$NOTIFY_PORT"
	echo "DESKTOP_DISPLAY_NAME=$DISPLAY_NAME"
} >>"$BACKUP/build.env"
cp "$BACKUP/build.env" .env
export SUPERSET_WORKSPACE_NAME="$WORKSPACE" DESKTOP_DISPLAY_NAME="$DISPLAY_NAME"

cd apps/desktop
rm -rf release
bun run clean:dev
bun run generate:icons
bun run compile:app
# The ad-hoc signing inside electron-builder fails on --timestamp; the bundle is
# complete by then and gets re-signed below.
CSC_IDENTITY_AUTO_DISCOVERY=false bun run package -- --publish never \
	--config electron-builder.ultraset.ts --arm64 --mac dir || true

BUILT="$(ls -d release/mac-arm64/*.app | head -1)"
[[ -d "$BUILT" ]] || { echo "No app bundle produced."; exit 1; }
codesign --force --deep --sign - "$BUILT"
codesign --verify --deep --strict "$BUILT"

rm -rf "$APP"
ditto "$BUILT" "$APP"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP"
echo "Installed $APP"
