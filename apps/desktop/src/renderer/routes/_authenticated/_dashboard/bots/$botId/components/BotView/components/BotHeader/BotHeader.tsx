import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { SUPERSET_CHAT_MODELS } from "@superset/shared/agent-models";
import { Button } from "@superset/ui/button";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@superset/ui/hover-card";
import { LuSettings2 } from "react-icons/lu";
import { BotAvatar } from "renderer/routes/_authenticated/_dashboard/components/BotAvatar";
import type { Bot, BotSession } from "../../types";
import { WorkerList } from "../WorkerList";

export function BotHeader({
	bot,
	workers,
	onOpenSettings,
}: {
	bot: Bot;
	workers: BotSession[];
	onOpenSettings: () => void;
}) {
	const { t } = useLingui();
	const modelLabel =
		SUPERSET_CHAT_MODELS.find((option) => option.id === bot.model)?.label ??
		t({ message: "Default model" });
	const count = workers.length;
	return (
		<header className="flex h-11 shrink-0 items-center gap-2.5 px-4">
			<BotAvatar name={bot.name} color={bot.chatColor} size="md" />
			<h1 className="truncate text-sm font-medium">{bot.name}</h1>
			{bot.title && (
				<span className="truncate text-sm text-muted-foreground">
					{bot.title}
				</span>
			)}
			<span className="ml-auto flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
				<HoverCard openDelay={150}>
					<HoverCardTrigger asChild>
						<button
							type="button"
							className="rounded px-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
						>
							<Plural value={count} one="# worker" other="# workers" />
						</button>
					</HoverCardTrigger>
					<HoverCardContent align="end" className="w-80 p-0 py-1">
						<WorkerList workers={workers} />
					</HoverCardContent>
				</HoverCard>
				<span>
					{bot.localHostId ? <Trans>This machine</Trans> : <Trans>Cloud</Trans>}
				</span>
				<span>{modelLabel}</span>
				<Button
					variant="ghost"
					size="icon"
					className="size-7"
					aria-label={t({ message: "Settings" })}
					onClick={onOpenSettings}
				>
					<LuSettings2 className="size-4" />
				</Button>
			</span>
		</header>
	);
}
