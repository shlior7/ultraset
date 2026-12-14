import type { Instance } from "./gce";

// shortcut: usage lives in instance labels, so it counts only runs whose stop
// the API saw at the next wake; move it to a table if the host count grows.
const COUNTED_STOP = "counted-stop";

const monthKey = (at: Date) =>
	`usage-${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, "0")}`;

/** Labels with the last finished run added to the month it ended in. */
export function settleUsage(instance: Instance): Record<string, string> {
	const start = Date.parse(instance.lastStartTimestamp ?? "");
	const stop = Date.parse(instance.lastStopTimestamp ?? "");
	const stopSeconds = String(Math.floor(stop / 1000));
	if (!(stop > start) || instance.labels[COUNTED_STOP] === stopSeconds) {
		return instance.labels;
	}
	const key = monthKey(new Date(stop));
	const seconds =
		Number(instance.labels[key] ?? 0) + Math.round((stop - start) / 1000);
	return {
		...instance.labels,
		[key]: String(seconds),
		[COUNTED_STOP]: stopSeconds,
	};
}

/** Hours the VM ran this month, including the run in progress. */
export function hoursThisMonth(instance: Instance, now: Date): number {
	const labels = settleUsage(instance);
	let seconds = Number(labels[monthKey(now)] ?? 0);
	const start = Date.parse(instance.lastStartTimestamp ?? "");
	if (instance.status === "RUNNING" && start) {
		const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
		seconds += (now.getTime() - Math.max(start, monthStart)) / 1000;
	}
	return Math.round((seconds / 3600) * 10) / 10;
}
