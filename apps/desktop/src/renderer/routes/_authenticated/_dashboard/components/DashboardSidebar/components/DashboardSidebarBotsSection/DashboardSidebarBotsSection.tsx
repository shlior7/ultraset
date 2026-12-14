import { Trans, useLingui } from "@lingui/react/macro";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { Link, useMatchRoute } from "@tanstack/react-router";
import { useState } from "react";
import { LuPlus, LuStore } from "react-icons/lu";
import { useBots } from "../../../../hooks/useBots";
import { BotAvatar } from "../../../BotAvatar";
import { CreateBotDialog } from "../../../CreateBotDialog";
import { DashboardSidebarSectionHeader } from "../DashboardSidebarSectionHeader";

const ROW =
	"flex h-7 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-fill-hover hover:text-foreground";

export function DashboardSidebarBotsSection() {
	const { t } = useLingui();
	const { bots, organizationId } = useBots();
	const matchRoute = useMatchRoute();
	const [isCollapsed, setIsCollapsed] = useState(false);
	const [creating, setCreating] = useState(false);

	return (
		<>
			<DashboardSidebarSectionHeader
				label={t({ message: "Bots" })}
				isCollapsed={isCollapsed}
				onToggle={() => setIsCollapsed((value) => !value)}
			>
				<Tooltip delayDuration={700}>
					<TooltipTrigger asChild>
						<button
							type="button"
							aria-label={t({ message: "New bot" })}
							onClick={(event) => {
								event.stopPropagation();
								setCreating(true);
							}}
							onKeyDown={(event) => event.stopPropagation()}
							className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-fill-hover hover:text-foreground"
						>
							<LuPlus className="size-3.5" />
						</button>
					</TooltipTrigger>
					<TooltipContent side="bottom">
						<Trans>New bot</Trans>
					</TooltipContent>
				</Tooltip>
			</DashboardSidebarSectionHeader>
			{!isCollapsed && (
				<nav
					aria-label={t({ message: "Bots" })}
					className="flex flex-col gap-0.5 px-2 pb-2"
				>
					{bots.map((bot) => {
						const active = !!matchRoute({
							to: "/bots/$botId",
							params: { botId: bot.id },
						});
						return (
							<Link
								key={bot.id}
								to="/bots/$botId"
								params={{ botId: bot.id }}
								className={cn(
									ROW,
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
						);
					})}
					<Link
						to="/bots"
						activeOptions={{ exact: true }}
						className={ROW}
						activeProps={{ className: "bg-sidebar-accent text-foreground" }}
					>
						<LuStore className="size-4 shrink-0" />
						<span className="truncate">
							<Trans>All bots</Trans>
						</span>
					</Link>
				</nav>
			)}
			<CreateBotDialog
				open={creating}
				onOpenChange={setCreating}
				organizationId={organizationId}
			/>
		</>
	);
}
