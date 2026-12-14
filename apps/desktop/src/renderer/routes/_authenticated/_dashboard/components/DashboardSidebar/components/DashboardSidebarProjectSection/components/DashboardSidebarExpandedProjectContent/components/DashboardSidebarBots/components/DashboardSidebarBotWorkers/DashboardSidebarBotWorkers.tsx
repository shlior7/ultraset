import { useLingui } from "@lingui/react/macro";
import type { AppRouter } from "@superset/trpc";
import { cn } from "@superset/ui/utils";
import { Link } from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";
import {
	BotAvatar,
	type BotAvatarBot,
} from "renderer/routes/_authenticated/_dashboard/components/BotAvatar";

type BotSession =
	inferRouterOutputs<AppRouter>["agent"]["listSessions"][number];

/** A bot's open worker threads; each opens inside the bot, never as its own page. */
export function DashboardSidebarBotWorkers({
	bot,
	workers,
	indented,
}: {
	bot: BotAvatarBot;
	workers: BotSession[];
	indented: boolean;
}) {
	const { t } = useLingui();
	return (
		<ul aria-label={t({ message: "Workers" })}>
			{workers.map((worker) => (
				<li key={worker.sessionId}>
					<Link
						to="/bots/$botId"
						params={{ botId: bot.id }}
						search={{ worker: worker.sessionId }}
						className={cn(
							"flex h-7 items-center gap-2 pr-2 text-xs text-muted-foreground transition-colors hover:bg-fill-hover hover:text-foreground",
							indented ? "pl-14" : "pl-10",
						)}
					>
						<span
							className={cn(
								"size-1.5 shrink-0 rounded-full",
								worker.running ? "bg-sky-400" : "bg-muted-foreground",
							)}
						/>
						<BotAvatar bot={bot} size="sm" />
						<span className="min-w-0 flex-1 truncate">
							{worker.title ?? t({ message: "Untitled task" })}
						</span>
					</Link>
				</li>
			))}
		</ul>
	);
}
