import { describe, expect, test } from "bun:test";
import type { BotSession } from "../../types";
import { botAvatarState } from "./botAvatarState";

const worker = (taskStatus: string, createdAt: string) =>
	({
		taskStatus,
		running: false,
		role: "worker",
		createdAt,
	}) as unknown as BotSession;

describe("botAvatarState", () => {
	test("working while any worker runs, else the newest outcome, else idle", () => {
		expect(botAvatarState([])).toBe("idle");
		expect(
			botAvatarState([
				worker("done", "2026-01-01"),
				worker("running", "2025-01-01"),
			]),
		).toBe("working");
		expect(
			botAvatarState([
				worker("failed", "2026-01-02"),
				worker("done", "2026-01-01"),
			]),
		).toBe("blocked");
		expect(
			botAvatarState([
				worker("done", "2026-01-02"),
				worker("failed", "2026-01-01"),
			]),
		).toBe("done");
	});
});
