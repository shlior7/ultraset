import { describe, expect, test } from "bun:test";
import type { Gce, Instance } from "./gce";
import { startCloudHost, waitUntil } from "./wake";

function fakeClock() {
	let at = 0;
	return {
		now: () => at,
		sleep: async (ms: number) => {
			at += ms;
		},
	};
}

describe("waitUntil", () => {
	test("returns once the host comes online", async () => {
		const clock = fakeClock();
		const online = await waitUntil(async () => clock.now() >= 35_000, {
			...clock,
			pollMs: 3_000,
		});
		expect(online).toBe(true);
		expect(clock.now()).toBe(36_000);
	});

	test("gives up at the timeout", async () => {
		const clock = fakeClock();
		let checks = 0;
		const online = await waitUntil(
			async () => {
				checks++;
				return false;
			},
			{ ...clock, timeoutMs: 10_000, pollMs: 3_000 },
		);
		expect(online).toBe(false);
		expect(clock.now()).toBe(10_000);
		expect(checks).toBe(5);
	});
});

describe("startCloudHost", () => {
	test("waits for a stopping VM to stop, then starts it", async () => {
		const clock = fakeClock();
		let starts = 0;
		const instance = (): Instance => ({
			status: clock.now() < 20_000 ? "STOPPING" : "TERMINATED",
			machineType: "e2-standard-2",
			labels: {},
			labelFingerprint: "x",
		});
		const gce = {
			get: async () => instance(),
			guestAttributes: async () => ({}),
			start: async () => {
				starts++;
			},
		} as unknown as Gce;

		const result = await startCloudHost(gce, {
			userId: "u",
			reason: "test",
			waitForStop: { ...clock, pollMs: 3_000 },
		});

		expect(result.state).toBe("STAGING");
		expect(starts).toBe(1);
		expect(clock.now()).toBe(21_000);
	});
});
