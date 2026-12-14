import { describe, expect, it } from "bun:test";
import { chooseExecutionTarget } from "./execution-target";

describe("chooseExecutionTarget", () => {
	it("sends a code-only Claude step to the cloud", () => {
		expect(
			chooseExecutionTarget({ agent: "claude", cloudAvailable: true }).target,
		).toBe("claude-cloud");
	});

	it("keeps browser, secret and local-service steps and other agents on a host", () => {
		for (const needs of [
			{ browser: true },
			{ secrets: true },
			{ localServices: true },
		]) {
			expect(
				chooseExecutionTarget({
					agent: "claude",
					needs,
					workerOverride: "claude-cloud",
					cloudAvailable: true,
				}).target,
			).toBe("host");
		}
		expect(
			chooseExecutionTarget({ agent: "codex", cloudAvailable: true }).target,
		).toBe("host");
	});

	it("lets a worker override win over its Bot", () => {
		expect(
			chooseExecutionTarget({
				agent: "claude",
				botOverride: "host",
				workerOverride: "claude-cloud",
				cloudAvailable: true,
			}).target,
		).toBe("claude-cloud");
		expect(
			chooseExecutionTarget({
				agent: "claude",
				botOverride: "host",
				cloudAvailable: true,
			}).target,
		).toBe("host");
	});

	it("falls back to a host when the cloud is unavailable", () => {
		const route = chooseExecutionTarget({
			agent: "claude",
			cloudAvailable: false,
		});
		expect(route.target).toBe("host");
		expect(route.reason).toContain("falls back");
	});
});
