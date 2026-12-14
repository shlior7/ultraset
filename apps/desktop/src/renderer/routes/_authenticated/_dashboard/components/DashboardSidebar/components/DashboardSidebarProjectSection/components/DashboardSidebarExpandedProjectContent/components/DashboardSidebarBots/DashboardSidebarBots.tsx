import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { Link, useMatchRoute } from "@tanstack/react-router";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import { BotAvatar } from "renderer/routes/_authenticated/_dashboard/components/BotAvatar";
import { DashboardSidebarBotWorkers } from "./components/DashboardSidebarBotWorkers";

/** The bots filed under one project, or the general bots when `projectId` is null. */
export function DashboardSidebarBots({
	projectId,
	indented,
}: {
	projectId: string | null;
	indented: boolean;
}) {
	const { t } = useLingui();
	const organizationId = useActiveOrganizationId();
	const bots =
		cloudTrpc.agent.list.useQuery(
			{ organizationId: organizationId ?? "" },
			{ enabled: !!organizationId },
		).data ?? [];
	const matchRoute = useMatchRoute();
	const mine = bots.filter((bot) => (bot.projectId ?? null) === projectId);
	if (mine.length === 0) return null;

	return (
		<ul aria-label={t({ message: "Bots" })}>
			{mine.map((bot) => {
				const active = !!matchRoute({
					to: "/bots/$botId",
					params: { botId: bot.id },
				});
				return (
					<li key={bot.id}>
						<Link
							to="/bots/$botId"
							params={{ botId: bot.id }}
							className={cn(
								"flex h-7 items-center gap-2 pr-2 text-sm text-muted-foreground transition-colors hover:bg-fill-hover hover:text-foreground",
								indented ? "pl-6" : "pl-2",
								active && "bg-sidebar-accent text-foreground",
							)}
						>
							<BotAvatar name={bot.name} color={bot.chatColor} />
							<span className="min-w-0 flex-1 truncate">{bot.name}</span>
							{bot.nextMove && (
								<span
									className="size-1.5 shrink-0 rounded-full bg-amber-400"
									title={t({ message: "Has a move for you" })}
								/>
							)}
						</Link>
						{organizationId && (
							<DashboardSidebarBotWorkers
								botId={bot.id}
								organizationId={organizationId}
								indented={indented}
							/>
						)}
					</li>
				);
			})}
		</ul>
	);
}
