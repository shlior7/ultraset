import { useLingui } from "@lingui/react/macro";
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
	bot: BotAvatarBot & { nextMove?: string | null };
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
					"group flex h-10 items-center gap-2 pr-1 text-sm text-muted-foreground transition-colors hover:bg-fill-hover hover:text-foreground",
					indented ? "pl-6" : "pl-2",
					active && "bg-sidebar-accent text-foreground",
				)}
			>
				<Link
					to="/bots/$botId"
					params={{ botId: bot.id }}
					className="flex min-w-0 flex-1 items-center gap-2"
				>
					<BotAvatar bot={bot} size="nav" />
					<span className="min-w-0 flex-1 truncate">{bot.name}</span>
					{bot.nextMove && (
						<span
							className="size-1.5 shrink-0 rounded-full bg-amber-400"
							title={t({ message: "Has a move for you" })}
						/>
					)}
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
							"flex h-5 shrink-0 items-center gap-1 rounded px-1 text-xs tabular-nums hover:bg-fill-hover hover:text-foreground",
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
