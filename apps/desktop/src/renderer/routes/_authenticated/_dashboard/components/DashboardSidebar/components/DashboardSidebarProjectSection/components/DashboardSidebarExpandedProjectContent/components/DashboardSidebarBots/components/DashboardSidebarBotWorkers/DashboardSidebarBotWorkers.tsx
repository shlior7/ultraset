import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { Link } from "@tanstack/react-router";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import {
	BotAvatar,
	type BotAvatarBot,
} from "renderer/routes/_authenticated/_dashboard/components/BotAvatar";

const REFRESH_MS = 10_000;
const SETTLED = new Set(["done", "failed", "stopped"]);

/** A bot's workers that are still going, one row each under the bot. */
export function DashboardSidebarBotWorkers({
	bot,
	organizationId,
	indented,
}: {
	bot: BotAvatarBot;
	organizationId: string;
	indented: boolean;
}) {
	const { t } = useLingui();
	const sessions = cloudTrpc.agent.listSessions.useQuery(
		{ organizationId, agentId: bot.id },
		{ refetchInterval: REFRESH_MS },
	);
	const workers = (sessions.data ?? []).filter(
		(session) =>
			session.kind === "task" && !SETTLED.has(session.taskStatus ?? ""),
	);
	if (workers.length === 0) return null;

	return (
		<ul aria-label={t({ message: "Workers" })}>
			{workers.map((worker) => (
				<li key={worker.sessionId}>
					<Link
						to="/bots/$botId"
						params={{ botId: bot.id }}
						className={cn(
							"flex h-6 items-center gap-2 pr-2 text-xs text-muted-foreground transition-colors hover:bg-fill-hover hover:text-foreground",
							indented ? "pl-12" : "pl-8",
						)}
					>
						<span
							className={cn(
								"size-1.5 shrink-0 rounded-full",
								worker.running ? "bg-sky-400" : "bg-muted-foreground",
							)}
						/>
						<BotAvatar bot={bot} size="xs" />
						<span className="min-w-0 flex-1 truncate">
							{worker.title ?? t({ message: "Untitled task" })}
						</span>
					</Link>
				</li>
			))}
		</ul>
	);
}
