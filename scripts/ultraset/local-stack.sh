#!/usr/bin/env bash
# Runs the local Ultraset stack (Postgres/Redis in Docker, then API, web and
# relay) in the background, detached from any terminal, so "Ultraset Local.app"
# keeps working after the shell that started it closes.
#
#   scripts/ultraset/local-stack.sh start|stop|restart|status|logs|setup
#
# `setup` is first-run only: start the database, migrate it, and seed the
# local admin account on the pro plan. Safe to re-run.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
STATE_DIR="$ROOT/.ultraset"
PID_FILE="$STATE_DIR/stack.pid"
LOG_FILE="$STATE_DIR/stack.log"
COMPOSE_PROJECT="ultraset"
mkdir -p "$STATE_DIR"
cd "$ROOT"

env_value() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- | tr -d '"'; }
API_PORT="$(env_value API_PORT)"; API_PORT="${API_PORT:-3001}"
WEB_PORT="$(env_value WEB_PORT)"; WEB_PORT="${WEB_PORT:-3000}"

is_running() { [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; }

http_code() { curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$1" || true; }

db_up() { docker compose -p "$COMPOSE_PROJECT" up -d --wait >/dev/null; }

start() {
	if is_running; then echo "Already running (pid $(cat "$PID_FILE"))."; return; fi
	db_up
	# setsid-style detach: own process group, so stop can kill the whole tree.
	nohup bash -c 'exec bunx turbo run dev --filter=@superset/api --filter=@superset/web --filter=@superset/relay --ui=stream --continue' \
		>"$LOG_FILE" 2>&1 &
	echo $! >"$PID_FILE"
	echo -n "Starting (log: $LOG_FILE) "
	for _ in $(seq 1 150); do
		if [[ "$(http_code "http://localhost:$API_PORT/")" != "000" && "$(http_code "http://localhost:$WEB_PORT/")" != "000" ]]; then
			echo; echo "Up: api http://localhost:$API_PORT  web http://localhost:$WEB_PORT"; return
		fi
		if ! is_running; then echo; echo "Stack exited; last log lines:"; tail -20 "$LOG_FILE"; exit 1; fi
		echo -n "."; sleep 2
	done
	echo; echo "Still not answering after 5 minutes; see $LOG_FILE"; exit 1
}

stop() {
	if is_running; then
		local pid; pid="$(cat "$PID_FILE")"
		pkill -TERM -P "$pid" 2>/dev/null || true
		kill -TERM "$pid" 2>/dev/null || true
		echo "Stopped servers (pid $pid)."
	else
		echo "Servers not running."
	fi
	rm -f "$PID_FILE"
	# Next/wrangler children can outlive turbo; free the ports they hold.
	for port in "$API_PORT" "$WEB_PORT" "$(env_value RELAY_PORT)"; do
		[[ -n "$port" ]] && lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null | xargs kill 2>/dev/null || true
	done
	docker compose -p "$COMPOSE_PROJECT" stop >/dev/null && echo "Stopped database containers."
}

status() {
	is_running && echo "servers: running (pid $(cat "$PID_FILE"))" || echo "servers: stopped"
	echo "api:  $(http_code "http://localhost:$API_PORT/")   web: $(http_code "http://localhost:$WEB_PORT/")"
	docker compose -p "$COMPOSE_PROJECT" ps --format '{{.Service}}: {{.Status}}'
}

setup() {
	db_up
	bun run db:migrate
	bun run db:seed-dev
	echo "Seeded admin@local.test (pro). Sign in with \"Sign in as Local Admin (dev)\"."
}

case "${1:-}" in
	start) start ;;
	stop) stop ;;
	restart) stop; start ;;
	status) status ;;
	logs) tail -f "$LOG_FILE" ;;
	setup) setup ;;
	*) echo "usage: $0 start|stop|restart|status|logs|setup"; exit 2 ;;
esac
