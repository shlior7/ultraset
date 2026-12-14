import { Plural, useLingui } from "@lingui/react/macro";
import { SUPERSET_CHAT_MODELS } from "@superset/shared/agent-models";
import { Badge } from "@superset/ui/badge";
import { Button } from "@superset/ui/button";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@superset/ui/hover-card";
import type { AvatarState } from "open-bot-avatar";
import { LuCloud, LuLaptop, LuSettings2 } from "react-icons/lu";
import { BotAvatar } from "renderer/routes/_authenticated/_dashboard/components/BotAvatar";
import type { Bot, BotSession } from "../../types";
import { WorkerList } from "../WorkerList";

export function BotHeader({
	bot,
	workers,
	state,
	onOpenLedger,
	onOpenSettings,
}: {
	bot: Bot;
	workers: BotSession[];
	state: AvatarState;
	onOpenLedger: () => void;
	onOpenSettings: () => void;
}) {
	const { t } = useLingui();
	const modelLabel =
		SUPERSET_CHAT_MODELS.find((option) => option.id === bot.model)?.label ??
		t({ message: "Default model" });
	const count = workers.length;
	return (
		<header className="@container flex h-10 shrink-0 items-center gap-2 px-3 shadow-[inset_0_-1px_0_var(--border)]">
			<BotAvatar bot={bot} size="md" live state={state} />
			<h1 className="min-w-0 truncate text-sm font-medium">{bot.name}</h1>
			{bot.title && (
				<span className="hidden truncate text-sm text-muted-foreground @md:inline">
					{bot.title}
				</span>
			)}
			<div className="ml-auto flex shrink-0 items-center gap-1.5">
				<HoverCard openDelay={200}>
					<HoverCardTrigger asChild>
						<Button
							variant="ghost"
							size="sm"
							className="h-7 px-2 text-xs font-normal text-muted-foreground"
							onClick={onOpenLedger}
						>
							<Plural value={count} one="# worker" other="# workers" />
						</Button>
					</HoverCardTrigger>
					<HoverCardContent align="end" className="w-80 p-0 py-1">
						<WorkerList bot={bot} workers={workers} />
					</HoverCardContent>
				</HoverCard>
				<span className="hidden text-xs text-muted-foreground @md:inline">
					{modelLabel}
				</span>
				<Badge variant="secondary">
					{bot.localHostId ? <LuLaptop /> : <LuCloud />}
					{bot.localHostId
						? t({ message: "This machine" })
						: t({ message: "Cloud" })}
				</Badge>
				<Button
					variant="ghost"
					size="icon"
					className="size-7"
					aria-label={t({ message: "Settings" })}
					onClick={onOpenSettings}
				>
					<LuSettings2 className="size-4" />
				</Button>
			</div>
		</header>
	);
}
