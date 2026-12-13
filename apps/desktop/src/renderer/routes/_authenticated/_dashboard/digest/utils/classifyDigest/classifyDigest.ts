import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import {
	compareWorkspaces,
	workspaceActivityAt,
} from "renderer/routes/_authenticated/_dashboard/workspaces/utils/sortWorkspaces";

/**
 * Why a workspace is in the digest — the "so what do I do about it" line.
 * These double as the group headings: the digest groups by reason rather
 * than by board column, because "CI failed" and "the agent is stuck on a
 * permission prompt" both land in the board's Needs-attention column while
 * asking for completely different things from the user.
 */
export type DigestReasonKey =
	| "permission"
	| "failed"
	| "checksFailed"
	| "changesRequested"
	| "review"
	| "working"
	| "checksPending"
	| "readyToMerge"
	| "merged"
	| "stale";

/** Urgency-first. A digest is read top-down and abandoned halfway. */
export const DIGEST_REASON_ORDER: DigestReasonKey[] = [
	"permission",
	"failed",
	"checksFailed",
	"changesRequested",
	"review",
	"readyToMerge",
	"working",
	"checksPending",
	"merged",
	"stale",
];

export type DigestTier = "needsYou" | "inFlight" | "done";

export const DIGEST_REASON_TIER: Record<DigestReasonKey, DigestTier> = {
	permission: "needsYou",
	failed: "needsYou",
	checksFailed: "needsYou",
	changesRequested: "needsYou",
	review: "needsYou",
	readyToMerge: "needsYou",
	working: "inFlight",
	checksPending: "inFlight",
	merged: "done",
	stale: "done",
};

export const DIGEST_REASON_LABELS: Record<DigestReasonKey, MessageDescriptor> =
	{
		permission: msg({ message: "Waiting on your answer" }),
		failed: msg({ message: "Agent errored" }),
		checksFailed: msg({ message: "CI failed" }),
		changesRequested: msg({ message: "Changes requested" }),
		review: msg({ message: "Finished — needs your review" }),
		readyToMerge: msg({ message: "Approved and green — ready to merge" }),
		working: msg({ message: "Agent still working" }),
		checksPending: msg({ message: "Waiting on CI" }),
		merged: msg({ message: "Merged" }),
		stale: msg({ message: "Untouched — cleanup candidates" }),
	};

/** A merge older than this has stopped being news. */
export const MERGED_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** Idle for longer than this with nothing pending = cleanup candidate. */
export const STALE_AFTER_MS = 14 * 24 * 60 * 60 * 1000;

export interface DigestEntry {
	workspace: AccessibleV2Workspace;
	reason: DigestReasonKey;
	/** Activity landed after the last time the user marked the digest seen. */
	isNew: boolean;
}

export interface DigestGroup {
	reason: DigestReasonKey;
	entries: DigestEntry[];
}

export interface ClassifyDigestOptions {
	/**
	 * Host-clock cutoff from `digestSeenStore` — the newest agent activity the
	 * user has acknowledged. Never a renderer `Date.now()`: `lastAgentEventAt`
	 * comes off the host, and comparing the two clocks marks everything new
	 * (or nothing) the moment they drift.
	 */
	seenAt: number;
	/** Renderer clock, used only for the merged/stale windows, where a few
	 * seconds of drift cannot change the answer. */
	now: number;
}

const OPEN_PR_STATES = new Set(["open", "draft", "queued"]);

/**
 * The reason a workspace belongs in the digest, or null when it has nothing
 * to say. Returning null for most workspaces is the point: the board lists
 * everything, the digest lists what changed and what it wants from you.
 */
function deriveReason(
	workspace: AccessibleV2Workspace,
	now: number,
): DigestReasonKey | null {
	const { agentStatus, pr, archivedAt, archiveReason } = workspace;

	if (archivedAt != null) {
		// A deleted workspace is not news, and a merge ages out of the digest.
		if (archiveReason !== "merged") return null;
		return now - archivedAt <= MERGED_WINDOW_MS ? "merged" : null;
	}

	if (agentStatus === "permission") return "permission";
	if (agentStatus === "failed") return "failed";

	const hasOpenPr = pr != null && OPEN_PR_STATES.has(pr.state);
	if (hasOpenPr && pr.checksStatus === "failure") return "checksFailed";
	if (hasOpenPr && pr.reviewDecision === "changes_requested") {
		return "changesRequested";
	}

	// A finished agent is review-worthy on a project checkout but not on a
	// session workspace — same carve-out as deriveBoardColumn, for the same
	// reason: automation sessions arrive in volume and would bury the rest.
	if (agentStatus === "review" && workspace.type !== "session") return "review";

	if (agentStatus === "working") return "working";

	if (hasOpenPr) {
		if (pr.checksStatus === "success" && pr.reviewDecision === "approved") {
			return "readyToMerge";
		}
		if (pr.checksStatus === "pending") return "checksPending";
		return null;
	}

	if (pr?.state === "merged") {
		const mergedAt = pr.mergedAt ?? workspaceActivityAt(workspace);
		return now - mergedAt <= MERGED_WINDOW_MS ? "merged" : null;
	}

	// Quiet, unowned, and old. Everything else quiet is simply omitted.
	if (now - workspaceActivityAt(workspace) > STALE_AFTER_MS) return "stale";

	return null;
}

/** Groups worth reading, urgency-first, empty groups dropped. */
export function classifyDigest(
	workspaces: AccessibleV2Workspace[],
	{ seenAt, now }: ClassifyDigestOptions,
): DigestGroup[] {
	const byReason = new Map<DigestReasonKey, DigestEntry[]>();
	for (const workspace of workspaces) {
		const reason = deriveReason(workspace, now);
		if (!reason) continue;
		const entry: DigestEntry = {
			workspace,
			reason,
			isNew: workspaceActivityAt(workspace) > seenAt,
		};
		const bucket = byReason.get(reason);
		if (bucket) bucket.push(entry);
		else byReason.set(reason, [entry]);
	}

	const groups: DigestGroup[] = [];
	for (const reason of DIGEST_REASON_ORDER) {
		const entries = byReason.get(reason);
		if (!entries?.length) continue;
		entries.sort((a, b) =>
			compareWorkspaces(a.workspace, b.workspace),
		);
		groups.push({ reason, entries });
	}
	return groups;
}

/** Newest activity across every row — the value to persist as "seen". */
export function newestActivityAt(workspaces: AccessibleV2Workspace[]): number {
	let newest = 0;
	for (const workspace of workspaces) {
		const at = workspaceActivityAt(workspace);
		if (at > newest) newest = at;
	}
	return newest;
}

/** How many rows in a tier — drives the header counts. */
export function countTier(groups: DigestGroup[], tier: DigestTier): number {
	return groups.reduce(
		(total, group) =>
			DIGEST_REASON_TIER[group.reason] === tier
				? total + group.entries.length
				: total,
		0,
	);
}
