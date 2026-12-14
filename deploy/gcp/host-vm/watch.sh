#!/bin/bash
# Runs every minute as root on the host VM. Stops the VM once the host has
# been idle, and reports memory use as guest attributes, which the API reads
# when it next starts the VM and picks its size. Guest attributes outlive a
# stop, so the VM needs no credentials of its own.
set -u
DIR=/var/lib/ultraset-host
IDLE_SECONDS="${IDLE_SECONDS:-1800}"
PRESSURE_MINUTES=10
SAMPLES=1440
MD=http://metadata.google.internal/computeMetadata/v1/instance

mkdir -p "$DIR"
chmod 1777 "$DIR"
now=$(date +%s)
boot=$((now - $(cut -d. -f1 /proc/uptime)))

put() {
	curl -sf -X PUT -H 'Metadata-Flavor: Google' --data "$2" \
		"$MD/guest-attributes/ultraset/$1" >/dev/null || true
}
event() {
	echo "$(date -Is) $*" >>"$DIR/events.log"
	logger -t ultraset-host "$*"
	put last-event "$(date -Is) $*"
}

# A new machine type starts a new memory history.
machine=$(curl -sf -H 'Metadata-Flavor: Google' "$MD/machine-type" | sed 's#.*/##')
if [ -n "$machine" ] && [ "$machine" != "$(cat "$DIR/machine" 2>/dev/null)" ]; then
	echo "$machine" >"$DIR/machine"
	: >"$DIR/samples"
	rm -f "$DIR/needs-bigger" "$DIR/pressure-minutes"
	put needs-bigger ""
	event "machine type is $machine"
fi

# The host-service writes the busy stamp (epoch ms) while it is in use; an
# open SSH session counts as use too.
stamp=$(cat "$DIR/busy" 2>/dev/null || echo 0)
last=$((${stamp:-0} / 1000))
[ "$last" -lt "$boot" ] && last=$boot
[ -n "$(who)" ] && last=$now

total_kb=$(awk '/^MemTotal:/{print $2}' /proc/meminfo)
avail_kb=$(awk '/^MemAvailable:/{print $2}' /proc/meminfo)
used_mb=$(((total_kb - avail_kb) / 1024))
if [ $((now - last)) -lt 600 ]; then
	echo "$now $used_mb" >>"$DIR/samples"
	tail -n "$SAMPLES" "$DIR/samples" >"$DIR/samples.tmp" && mv "$DIR/samples.tmp" "$DIR/samples"
fi
peak_mb=$(awk '$2 > max { max = $2 } END { print max + 0 }' "$DIR/samples")

some60=$(awk '/^some/ { sub("avg60=", "", $3); print $3 }' /proc/pressure/memory)
swap_pct=$(awk '/^SwapTotal:/{t=$2} /^SwapFree:/{f=$2} END { print (t ? int((t - f) * 100 / t) : 0) }' /proc/meminfo)
minutes=$(cat "$DIR/pressure-minutes" 2>/dev/null || echo 0)
if awk -v p="$some60" -v s="$swap_pct" 'BEGIN { exit !(p >= 20 || s >= 50) }'; then
	minutes=$((minutes + 1))
else
	minutes=0
fi
echo "$minutes" >"$DIR/pressure-minutes"
oom=$(awk '/^oom_kill /{print $2}' /proc/vmstat)
if [ ! -f "$DIR/needs-bigger" ]; then
	reason=""
	[ "${oom:-0}" -gt 0 ] && reason="out-of-memory kill"
	[ "$minutes" -ge "$PRESSURE_MINUTES" ] && reason="memory pressure for $minutes minutes"
	if [ -n "$reason" ]; then
		echo "$reason" >"$DIR/needs-bigger"
		event "needs a bigger machine: $reason"
	fi
fi

put peak-mb "$peak_mb"
put total-mb "$((total_kb / 1024))"
put busy-at "$last"
put needs-bigger "$(cat "$DIR/needs-bigger" 2>/dev/null)"

idle=$((now - last))
if [ "$idle" -ge "$IDLE_SECONDS" ]; then
	event "stopping: idle for $((idle / 60)) minutes"
	systemctl poweroff
fi
