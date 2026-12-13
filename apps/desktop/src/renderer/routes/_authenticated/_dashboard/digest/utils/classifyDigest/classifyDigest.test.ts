import { describe, expect, test } from "bun:test";
import type {
	AccessibleV2Workspace,
	WorkspacePrChecksStatus,
	WorkspacePrReviewDecision,
	WorkspacePrState,
} from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces/types";
import type { PaneStatus } from "shared/tabs-types";
import {
	classifyDigest,
	countTier,
	MERGED_WINDOW_MS,
	newestActivityAt,
	STALE_AFTER_MS,
} from "./classifyDigest";

const NOW = 1_700_000_000_000;

function make(overrides: {
	id?: string;
	agentStatus?: PaneStatus;
	lastAgentEventAt?: number | null;
	type?: "local" | "worktree" | "session";
	archivedAt?: number | null;
	archiveReason?: "merged" | "deleted" | null;
	prState?: WorkspacePrState;
	checksStatus?: WorkspacePrChecksStatus;
	reviewDecision?: WorkspacePrReviewDecision;
	mergedAt?: number | null;
}): AccessibleV2Workspace {
	return {
		id: overrides.id ?? "ws-1",
		name: "workspace",
		branch: "feature",
		type: overrides.type ?? "worktree",
		// Activity is max(lastAgentEventAt, createdAt), so a test that backdates
		// the agent event must backdate creation with it or the row never ages.
		createdAt: new Date(overrides.lastAgentEventAt ?? NOW - 1000),
		createdByUserId: null,
		createdByName: null,
		createdByImage: null,
		isCreatedByCurrentUser: true,
		projectId: "p1",
		projectName: "project",
		projectIconUrl: null,
		hostId: "h1",
		hostName: "this mac",
		hostIsOnline: true,
		hostType: "local-device",
		isInSidebar: true,
		sandboxStatus: null,
		seenMarks: { terminals: [], reportedAt: null },
		pr: overrides.prState
			? {
					prNumber: 1,
					title: "pr",
					url: "https://example.test/1",
					state: overrides.prState,
					checksStatus: overrides.checksStatus ?? "none",
					reviewDecision: overrides.reviewDecision ?? "pending",
					checks: [],
					mergedAt: overrides.mergedAt ?? null,
				}
			: null,
		agentStatus: overrides.agentStatus ?? ("idle" as PaneStatus),
		lastAgentEventAt:
			overrides.lastAgentEventAt === undefined
				? NOW - 1000
				: overrides.lastAgentEventAt,
		diffStats: null,
		archivedAt: overrides.archivedAt ?? null,
		archiveReason: overrides.archiveReason ?? null,
	};
}

function reasons(workspaces: AccessibleV2Workspace[], seenAt = 0) {
	return classifyDigest(workspaces, { seenAt, now: NOW }).map(
		(group) => group.reason,
	);
}

describe("classifyDigest", () => {
	test("a quiet workspace with nothing pending is omitted entirely", () => {
		expect(reasons([make({})])).toEqual([]);
	});

	test("a permission prompt outranks every other signal", () => {
		expect(
			reasons([
				make({
					agentStatus: "permission",
					prState: "open",
					checksStatus: "failure",
				}),
			]),
		).toEqual(["permission"]);
	});

	test("a red build on an open PR needs you even while the agent works", () => {
		expect(
			reasons([
				make({
					agentStatus: "working",
					prState: "open",
					checksStatus: "failure",
				}),
			]),
		).toEqual(["checksFailed"]);
	});

	test("requested changes beat a finished agent", () => {
		expect(
			reasons([
				make({
					agentStatus: "review",
					prState: "open",
					reviewDecision: "changes_requested",
				}),
			]),
		).toEqual(["changesRequested"]);
	});

	test("a finished agent is review-worthy on a worktree but not a session", () => {
		expect(reasons([make({ agentStatus: "review" })])).toEqual(["review"]);
		expect(reasons([make({ agentStatus: "review", type: "session" })])).toEqual(
			[],
		);
	});

	test("green and approved reads as ready to merge", () => {
		expect(
			reasons([
				make({
					prState: "open",
					checksStatus: "success",
					reviewDecision: "approved",
				}),
			]),
		).toEqual(["readyToMerge"]);
	});

	test("an open PR that is merely pending review says nothing", () => {
		expect(reasons([make({ prState: "open", checksStatus: "none" })])).toEqual(
			[],
		);
	});

	test("a merge ages out of the digest", () => {
		const fresh = make({ prState: "merged", mergedAt: NOW - 1000 });
		const old = make({
			prState: "merged",
			mergedAt: NOW - MERGED_WINDOW_MS - 1,
		});
		expect(reasons([fresh])).toEqual(["merged"]);
		expect(reasons([old])).toEqual([]);
	});

	test("an archived merge is news, an archived deletion never is", () => {
		expect(
			reasons([make({ archivedAt: NOW - 1000, archiveReason: "merged" })]),
		).toEqual(["merged"]);
		expect(
			reasons([make({ archivedAt: NOW - 1000, archiveReason: "deleted" })]),
		).toEqual([]);
	});

	test("long-idle workspaces surface as cleanup candidates", () => {
		expect(
			reasons([make({ lastAgentEventAt: NOW - STALE_AFTER_MS - 1 })]),
		).toEqual(["stale"]);
	});

	test("groups come back urgency-first regardless of input order", () => {
		expect(
			reasons([
				make({ id: "a", agentStatus: "working" }),
				make({ id: "b", agentStatus: "failed" }),
				make({ id: "c", agentStatus: "permission" }),
			]),
		).toEqual(["permission", "failed", "working"]);
	});

	test("isNew tracks the seen cutoff, not the wall clock", () => {
		const workspaces = [
			make({ id: "old", agentStatus: "review", lastAgentEventAt: 100 }),
			make({ id: "new", agentStatus: "review", lastAgentEventAt: 300 }),
		];
		const entries = classifyDigest(workspaces, { seenAt: 200, now: NOW })[0]
			?.entries;
		expect(entries?.map((entry) => [entry.workspace.id, entry.isNew])).toEqual([
			["new", true],
			["old", false],
		]);
	});

	test("countTier totals rows, not groups", () => {
		const groups = classifyDigest(
			[
				make({ id: "a", agentStatus: "permission" }),
				make({ id: "b", agentStatus: "failed" }),
				make({ id: "c", agentStatus: "working" }),
			],
			{ seenAt: 0, now: NOW },
		);
		expect(countTier(groups, "needsYou")).toBe(2);
		expect(countTier(groups, "inFlight")).toBe(1);
		expect(countTier(groups, "done")).toBe(0);
	});
});

describe("newestActivityAt", () => {
	test("is 0 for no workspaces and the max otherwise", () => {
		expect(newestActivityAt([])).toBe(0);
		expect(
			newestActivityAt([
				make({ id: "a", lastAgentEventAt: 100 }),
				make({ id: "b", lastAgentEventAt: 900 }),
			]),
		).toBe(900);
	});
});
