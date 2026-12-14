import { Plural, useLingui } from "@lingui/react/macro";
import { SUPERSET_CHAT_MODELS } from "@superset/shared/agent-models";
import { Badge } from "@superset/ui/badge";
import { Button } from "@superset/ui/button";
import { LuCloud, LuLaptop, LuSettings2 } from "react-icons/lu";
import { BotAvatar } from "renderer/routes/_authenticated/_dashboard/components/BotAvatar";
import type { Bot, BotSession } from "../../types";

export function BotHeader({
	bot,
	workers,
	onOpenLedger,
	onOpenSettings,
}: {
	bot: Bot;
	workers: BotSession[];
	onOpenLedger: () => void;
	onOpenSettings: () => void;
}) {
	const { t } = useLingui();
	const modelLabel =
		SUPERSET_CHAT_MODELS.find((option) => option.id === bot.model)?.label ??
		t({ message: "Default model" });
	const count = workers.length;
	return (
		<header className="flex h-10 shrink-0 items-center gap-2 px-3 shadow-[inset_0_-1px_0_var(--border)]">
			<BotAvatar name={bot.name} color={bot.chatColor} size="sm" />
			<h1 className="truncate text-sm font-medium">{bot.name}</h1>
			{bot.title && (
				<span className="truncate text-sm text-muted-foreground">
					{bot.title}
				</span>
			)}
			<div className="ml-auto flex shrink-0 items-center gap-1.5">
				<Button
					variant="ghost"
					size="sm"
					className="h-7 px-2 text-xs font-normal text-muted-foreground"
					onClick={onOpenLedger}
				>
					<Plural value={count} one="# worker" other="# workers" />
				</Button>
				<span className="text-xs text-muted-foreground">{modelLabel}</span>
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
