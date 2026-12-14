import { describe, expect, test } from "bun:test";
import { workerStage } from "./workerStage";

describe("workerStage", () => {
	test("a queued worker with no running turn is starting", () => {
		expect(
			workerStage({ taskStatus: "queued", running: false, role: "writer" }),
		).toBe("starting");
	});
	test("a running reviewer is reviewing, a running writer is working", () => {
		expect(
			workerStage({ taskStatus: "running", running: true, role: "reviewer" }),
		).toBe("reviewing");
		expect(
			workerStage({ taskStatus: "running", running: true, role: "writer" }),
		).toBe("working");
	});
	test("settled statuses map through", () => {
		expect(
			workerStage({ taskStatus: "failed", running: false, role: "writer" }),
		).toBe("failed");
		expect(
			workerStage({ taskStatus: "done", running: false, role: null }),
		).toBe("done");
	});
});
