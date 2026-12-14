import { useLingui } from "@lingui/react/macro";
import { formatCompactRelativeTime } from "@superset/i18n/format";
import { cn } from "@superset/ui/utils";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { LuMessagesSquare } from "react-icons/lu";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import {
	BotAvatar,
	type BotAvatarBot,
} from "renderer/routes/_authenticated/_dashboard/components/BotAvatar";
import { DashboardSidebarBotWorkers } from "../DashboardSidebarBotWorkers";

const REFRESH_MS = 10_000;
const SETTLED = new Set(["done", "failed", "stopped"]);

/**
 * One bot: the row opens its main thread. The threads button, there only when it has workers,
 * folds its worker threads open under it; they start folded.
 */
export function DashboardSidebarBotRow({
	bot,
	organizationId,
	active,
	indented,
}: {
	bot: BotAvatarBot & {
		title?: string | null;
		description?: string | null;
		nextMove?: string | null;
		nextMoveAt?: string | Date | null;
		createdAt: string | Date;
	};
	organizationId: string;
	active: boolean;
	indented: boolean;
}) {
	const { t } = useLingui();
	const [expanded, setExpanded] = useState(false);
	const sessions = cloudTrpc.agent.listSessions.useQuery(
		{ organizationId, agentId: bot.id },
		{ refetchInterval: REFRESH_MS },
	);
	const workers = (sessions.data ?? []).filter(
		(session) =>
			session.kind === "task" && !SETTLED.has(session.taskStatus ?? ""),
	);
	return (
		<li>
			<div
				className={cn(
					"group flex items-center gap-1 pe-1 transition-colors hover:bg-fill-hover",
					indented ? "ps-5" : "ps-2",
					active && "bg-sidebar-accent",
				)}
			>
				<Link
					to="/bots/$botId"
					params={{ botId: bot.id }}
					className="flex min-w-0 flex-1 items-center gap-2.5 py-2"
				>
					<BotAvatar bot={bot} size="list" badge={bot.nextMove ? 1 : 0} />
					<span className="flex min-w-0 flex-1 flex-col gap-0.5">
						<span className="flex min-w-0 items-center gap-1.5">
							<span className="max-w-[65%] shrink-0 truncate text-sm font-medium text-foreground">
								{bot.name}
							</span>
							{bot.title && (
								<span className="min-w-0 max-w-32 shrink truncate rounded bg-muted px-1.5 text-[11px] leading-[18px] text-muted-foreground">
									{bot.title}
								</span>
							)}
							<span className="ms-auto shrink-0 ps-1 text-[11px] text-muted-foreground tabular-nums">
								{formatCompactRelativeTime(
									new Date(bot.nextMoveAt ?? bot.createdAt),
								)}
							</span>
						</span>
						<span
							className={cn(
								"truncate text-xs",
								bot.nextMove ? "text-foreground/80" : "text-muted-foreground",
							)}
						>
							{bot.nextMove ??
								bot.description ??
								t({ message: "No messages yet" })}
						</span>
					</span>
				</Link>
				{workers.length > 0 && (
					<button
						type="button"
						aria-expanded={expanded}
						aria-label={
							expanded
								? t({ message: "Hide worker threads" })
								: t({ message: "Show worker threads" })
						}
						onClick={() => setExpanded((open) => !open)}
						className={cn(
							"flex h-6 shrink-0 items-center gap-1 self-start mt-2 rounded px-1 text-xs text-muted-foreground tabular-nums hover:bg-fill-hover hover:text-foreground",
							expanded && "text-foreground",
						)}
					>
						<LuMessagesSquare aria-hidden className="size-3.5" />
						{workers.length}
					</button>
				)}
			</div>
			{expanded && (
				<DashboardSidebarBotWorkers
					bot={bot}
					workers={workers}
					indented={indented}
				/>
			)}
		</li>
	);
}
