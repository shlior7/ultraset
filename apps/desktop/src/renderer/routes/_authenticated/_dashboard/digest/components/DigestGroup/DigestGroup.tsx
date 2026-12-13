import { Trans } from "@lingui/react/macro";
import { i18n } from "@superset/i18n";
import { cn } from "@superset/ui/utils";
import type { IconType } from "react-icons";
import {
	LuArchive,
	LuCircleAlert,
	LuCircleDot,
	LuCircleX,
	LuClock,
	LuEye,
	LuGitMerge,
	LuHand,
	LuLoader,
	LuMessageSquare,
} from "react-icons/lu";
import {
	DIGEST_REASON_LABELS,
	DIGEST_REASON_TIER,
	type DigestGroup as DigestGroupData,
	type DigestReasonKey,
} from "renderer/routes/_authenticated/_dashboard/digest/utils/classifyDigest";
import { WorkspaceRow } from "renderer/routes/_authenticated/_dashboard/workspaces/components/WorkspacesList/components/WorkspaceRow";

const REASON_ICONS: Record<DigestReasonKey, IconType> = {
	permission: LuHand,
	failed: LuCircleAlert,
	checksFailed: LuCircleX,
	changesRequested: LuMessageSquare,
	review: LuEye,
	readyToMerge: LuGitMerge,
	working: LuLoader,
	checksPending: LuClock,
	merged: LuGitMerge,
	stale: LuArchive,
};

interface DigestGroupProps {
	group: DigestGroupData;
	currentWorkspaceId: string | null;
}

/**
 * One reason, its rows underneath. Rows are the workspaces-list rows verbatim
 * so the two views can never disagree about what a workspace looks like; the
 * digest adds only the heading and the unseen dot.
 */
export function DigestGroup({ group, currentWorkspaceId }: DigestGroupProps) {
	const Icon = REASON_ICONS[group.reason];
	const tier = DIGEST_REASON_TIER[group.reason];

	return (
		<section>
			{/* Same tinted band as the workspaces list's status headers, so the
			    two pages read as one product. */}
			<h2
				className={cn(
					"sticky top-0 z-[5] flex items-center gap-2 border-b border-border/60 bg-muted/70 px-6 py-1.5 text-xs font-medium uppercase tracking-wide backdrop-blur",
					tier === "needsYou" ? "text-foreground" : "text-muted-foreground",
				)}
			>
				<Icon className="size-3.5 shrink-0" aria-hidden />
				{i18n._(DIGEST_REASON_LABELS[group.reason])}
				<span className="tabular-nums text-muted-foreground">
					{group.entries.length}
				</span>
			</h2>
			{group.entries.map((entry) => (
				<div key={entry.workspace.id} className="relative">
					{entry.isNew ? (
						// Absolute so the shared row keeps its exact geometry: the
						// digest must not fork WorkspaceRow just to add a dot.
						<>
							<LuCircleDot
								aria-hidden
								className="pointer-events-none absolute left-1.5 top-1/2 size-2.5 -translate-y-1/2 text-sky-500"
							/>
							<span className="sr-only">
								<Trans>New since you last looked</Trans>
							</span>
						</>
					) : null}
					<WorkspaceRow
						workspace={entry.workspace}
						isCurrentRoute={entry.workspace.id === currentWorkspaceId}
					/>
				</div>
			))}
		</section>
	);
}
