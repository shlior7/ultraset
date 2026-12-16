import { describe, expect, test } from "bun:test";
import { waitForHostOnline } from "./wake";

function fakeClock() {
	let at = 0;
	return {
		now: () => at,
		sleep: async (ms: number) => {
			at += ms;
		},
	};
}

describe("waitForHostOnline", () => {
	test("returns once the host comes online", async () => {
		const clock = fakeClock();
		const online = await waitForHostOnline(async () => clock.now() >= 35_000, {
			...clock,
			pollMs: 3_000,
		});
		expect(online).toBe(true);
		expect(clock.now()).toBe(36_000);
	});

	test("gives up at the timeout", async () => {
		const clock = fakeClock();
		let checks = 0;
		const online = await waitForHostOnline(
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
