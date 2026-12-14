#!/bin/bash
# Runs every minute as root on the host VM. Stops the VM once the host has
# been idle, and reports memory use as guest attributes, which the API reads
# when it next starts the VM and picks its size. Guest attributes outlive a
# stop, so the VM needs no credentials of its own.
set -u
DIR=/var/lib/ultraset-host
# The host-service writes only here; everything else in $DIR is root's.
STAMP="$DIR/stamp/busy"
IDLE_SECONDS="${IDLE_SECONDS:-1800}"
PRESSURE_MINUTES=10
SAMPLES=1440
MD=http://metadata.google.internal/computeMetadata/v1/instance

mkdir -p "$DIR/stamp"
chmod 755 "$DIR"
chmod 1777 "$DIR/stamp"
now=$(date +%s)
boot=$((now - $(cut -d. -f1 /proc/uptime)))

# Prints the file's number, or 0 if it holds anything else. Never pass file
# content to $(( )) unchecked: bash evaluates subscripts there.
number() {
	local value
	value=$(head -c 32 "$1" 2>/dev/null | tr -d '[:space:]')
	[[ "$value" =~ ^[0-9]{1,16}$ ]] && echo "$value" || echo 0
}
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

# The host-service writes the stamp (epoch ms) when it starts and while it is
# in use. With no stamp since boot it cannot report use, so the VM stays up.
stamp_seconds=$(($(number "$STAMP") / 1000))
reporting=0
[ "$stamp_seconds" -ge "$boot" ] && reporting=1
[ -n "$(who)" ] && echo "$now" >"$DIR/ssh-last"
last=$boot
for at in "$stamp_seconds" "$(number "$DIR/ssh-last")"; do
	[ "$at" -gt "$last" ] && last=$at
done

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
minutes=$(number "$DIR/pressure-minutes")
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
put idle-stop "$([ "$reporting" = 1 ] && echo on || echo "off: no busy stamp since boot")"

idle=$((now - last))
if [ "$reporting" = 1 ] && [ "$idle" -ge "$IDLE_SECONDS" ]; then
	event "stopping: idle for $((idle / 60)) minutes"
	systemctl poweroff
fi
