import { describe, expect, test } from "bun:test";
import type { Instance } from "./gce";
import { hoursThisMonth, settleUsage } from "./usage";

const base: Instance = {
	status: "TERMINATED",
	machineType: "e2-standard-2",
	labels: {},
	labelFingerprint: "x",
	lastStartTimestamp: "2026-12-10T10:00:00Z",
	lastStopTimestamp: "2026-12-10T12:00:00Z",
};

describe("usage", () => {
	test("adds a finished run once", () => {
		const labels = settleUsage(base);
		expect(labels["usage-2026-12"]).toBe("7200");
		expect(settleUsage({ ...base, labels })).toEqual(labels);
	});

	test("counts the run in progress from the start of the month", () => {
		const running: Instance = {
			...base,
			status: "RUNNING",
			labels: { "usage-2026-12": "7200", "counted-stop": "1797040800" },
			lastStartTimestamp: "2026-11-30T23:00:00Z",
			lastStopTimestamp: "2026-11-30T22:00:00Z",
		};
		expect(hoursThisMonth(running, new Date("2026-12-01T03:00:00Z"))).toBe(5);
	});
});
