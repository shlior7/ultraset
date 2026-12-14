import { describe, expect, test } from "bun:test";
import { chooseMachine } from "./sizing";

describe("chooseMachine", () => {
	test("steps up one size when the VM asked for more memory", () => {
		expect(
			chooseMachine({
				current: "e2-standard-2",
				peakMb: 7000,
				needsBigger: "oom",
			}),
		).toEqual({ machine: "e2-standard-4", reason: "oom" });
	});

	test("never goes past the largest size", () => {
		expect(
			chooseMachine({
				current: "e2-standard-8",
				peakMb: 30000,
				needsBigger: "oom",
			}).machine,
		).toBe("e2-standard-8");
	});

	test("steps down only when the peak fits the smaller size with headroom", () => {
		const down = { current: "e2-standard-4", needsBigger: "" };
		expect(chooseMachine({ ...down, peakMb: 4000 }).machine).toBe(
			"e2-standard-2",
		);
		expect(chooseMachine({ ...down, peakMb: 6000 }).machine).toBe(
			"e2-standard-4",
		);
		expect(chooseMachine({ ...down, peakMb: 0 }).machine).toBe("e2-standard-4");
	});

	test("starts big enough for the workers about to run", () => {
		expect(
			chooseMachine({
				current: "e2-standard-2",
				peakMb: 1000,
				needsBigger: "",
				workers: 4,
			}).machine,
		).toBe("e2-standard-4");
	});

	test("treats a size outside the ladder as the smallest", () => {
		expect(
			chooseMachine({ current: "e2-small", peakMb: 0, needsBigger: "" })
				.machine,
		).toBe("e2-standard-2");
	});
});
