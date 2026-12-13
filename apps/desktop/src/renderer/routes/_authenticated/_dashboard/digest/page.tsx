import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@superset/ui/empty";
import { createFileRoute, useMatchRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { LuCoffee } from "react-icons/lu";
import { useAccessibleWorkspaces } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { WHERE_FILTER_ANYWHERE } from "renderer/routes/_authenticated/_dashboard/workspaces/stores/workspacesFilterStore";
import { DigestGroup } from "./components/DigestGroup";
import { useDigestSeenStore } from "./stores/digestSeenStore";
import {
	classifyDigest,
	countTier,
	newestActivityAt,
} from "./utils/classifyDigest";

export const Route = createFileRoute("/_authenticated/_dashboard/digest/")({
	component: DigestPage,
});

/**
 * "What happened while I was away" — the workspaces the user actually has to
 * do something about, across every project and device, ranked by urgency.
 *
 * Deliberately not another workspace list: `classifyDigest` drops everything
 * quiet, so an account with fifty workspaces and nothing pending shows an
 * empty page. The workspaces board answers "what exists"; this answers "what
 * wants me".
 */
function DigestPage() {
	const { t } = useLingui();
	const matchRoute = useMatchRoute();
	const currentWorkspaceMatch = matchRoute({
		to: "/workspace/$workspaceId",
	});
	const currentWorkspaceId =
		currentWorkspaceMatch !== false ? currentWorkspaceMatch.workspaceId : null;

	// Every device, tombstones included: a merge that landed on another
	// machine is exactly the kind of thing you missed while away.
	const { all, isReady } = useAccessibleWorkspaces({
		whereFilter: WHERE_FILTER_ANYWHERE,
		includeArchived: true,
	});

	const seenAt = useDigestSeenStore((state) => state.seenAt);
	const markSeen = useDigestSeenStore((state) => state.markSeen);

	// `now` is read inside the memo, so it only advances when the rows do.
	// That is deliberate: the merged and stale windows are days wide, and a
	// ticking clock would re-sort the page under the reader for no gain.
	const groups = useMemo(
		() => classifyDigest(all, { seenAt, now: Date.now() }),
		[all, seenAt],
	);
	const newestAt = useMemo(() => newestActivityAt(all), [all]);
	const hasUnseen = groups.some((group) =>
		group.entries.some((entry) => entry.isNew),
	);

	const needsYouCount = countTier(groups, "needsYou");
	const inFlightCount = countTier(groups, "inFlight");
	// Plural macros, not `${n} need you`: at one row English wants "needs",
	// and half the shipped locales want a third form the interpolation
	// cannot express.
	const summary = t({
		message: `${plural(needsYouCount, {
			one: "# needs you",
			other: "# need you",
		})} · ${plural(inFlightCount, {
			one: "# in flight",
			other: "# in flight",
		})}`,
	});

	return (
		<div className="flex h-full w-full flex-1 flex-col overflow-hidden">
			<div className="shrink-0 border-b border-border px-6 pb-3 pt-3">
				{/* `drag` matches the workspaces toolbar: this row spans the top of
				    the window, so it has to stay a window-drag surface. */}
				<div className="drag flex items-center justify-between gap-3">
					<div className="min-w-0">
						<h1 className="text-sm font-semibold">
							<Trans>Digest</Trans>
						</h1>
						<p className="truncate text-xs text-muted-foreground">
							{needsYouCount > 0 || inFlightCount > 0 ? (
								summary
							) : (
								<Trans>Nothing waiting on you</Trans>
							)}
						</p>
					</div>
					<Button
						className="no-drag"
						variant="outline"
						size="sm"
						disabled={!hasUnseen}
						onClick={() => markSeen(newestAt)}
						title={t({
							message: "Clear the new markers up to the latest activity",
						})}
					>
						<Trans>Mark all seen</Trans>
					</Button>
				</div>
			</div>

			{groups.length === 0 ? (
				// A host that hasn't answered yet must not read as "all clear" —
				// same cache-first rule the workspaces list follows.
				!isReady ? (
					<div className="min-h-0 flex-1" />
				) : (
					<Empty className="flex-1 border-0">
						<EmptyHeader>
							<EmptyMedia
								variant="icon"
								className="size-14 [&_svg:not([class*='size-'])]:size-7"
							>
								<LuCoffee />
							</EmptyMedia>
							<EmptyTitle>
								<Trans>All clear</Trans>
							</EmptyTitle>
							<EmptyDescription>
								<Trans>
									No agent is stuck, no review is waiting, and nothing has gone
									red. Come back after your agents have run.
								</Trans>
							</EmptyDescription>
						</EmptyHeader>
					</Empty>
				)
			) : (
				// @container so the shared workspace rows shed metadata as the
				// pane narrows, exactly as they do in the workspaces list.
				<div className="@container min-h-0 flex-1 overflow-y-auto">
					{groups.map((group) => (
						<DigestGroup
							key={group.reason}
							group={group}
							currentWorkspaceId={currentWorkspaceId}
						/>
					))}
				</div>
			)}
		</div>
	);
}
