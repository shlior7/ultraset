import { describe, expect, it } from "bun:test";
import { mergeEvents, parseRunLog, viewOf } from "./run-log";

const LOG = [
	"(10 non-transcript event(s) on this page skipped: system/status ×2)",
	"[2026-12-14T09:09:15.968602Z] user: Fix the flaky test",
	"[2026-12-14T09:09:16.055783Z] env[info]: Allocating sandbox",
	"[2026-12-14T09:09:29.323560Z] init: model=claude-opus-5-5 cwd=/home/user/ultraset",
	'[2026-12-14T09:09:32.065197Z] tool_use Bash: {"command":"bun test"}',
	"[2026-12-14T09:09:33.389699Z] tool_result: 1 pass [exit 0]",
	"[2026-12-14T09:09:40.776554Z] assistant: [thinking]",
	"[2026-12-14T09:10:07.396861Z] assistant: Opened https://github.com/shlior7/ultraset/pull/42",
	"[2026-12-14T09:10:09.626187Z] result: success is_error=false turns=2 duration=40s — RESULT: https://github.com/shlior7/ultraset/pull/42",
].join("\n");

describe("parseRunLog", () => {
	it("keeps transcript lines, names the tool and drops thinking placeholders", () => {
		const events = parseRunLog(LOG);
		expect(events.map((event) => event.kind)).toEqual([
			"user",
			"env",
			"init",
			"tool_use",
			"tool_result",
			"assistant",
			"result",
		]);
		expect(events[3]?.tool).toBe("Bash");
	});
});

describe("viewOf", () => {
	it("is idle with the pull request once the turn ends", () => {
		const view = viewOf(parseRunLog(LOG));
		expect(view.state).toBe("idle");
		expect(view.pullRequestUrl).toBe(
			"https://github.com/shlior7/ultraset/pull/42",
		);
	});

	it("reports what the worker needs a host for when the turn ends on NEEDS_HOST", () => {
		const view = viewOf(
			parseRunLog(
				"[2026-12-14T09:10:09Z] result: success — Stopped. NEEDS_HOST: screenshot /settings signed in as the test user",
			),
		);
		expect(view.state).toBe("needs_host");
		expect(view.needsHost).toBe(
			"screenshot /settings signed in as the test user",
		);
	});

	it("is working while the newest line is not a turn end", () => {
		expect(
			viewOf(parseRunLog(LOG.split("\n").slice(0, 6).join("\n"))).state,
		).toBe("working");
	});
});

describe("mergeEvents", () => {
	it("adds only new events and keeps them oldest first", () => {
		const first = parseRunLog(LOG.split("\n").slice(0, 5).join("\n"));
		const merged = mergeEvents(first, parseRunLog(LOG));
		expect(merged).toEqual(parseRunLog(LOG));
	});
});
