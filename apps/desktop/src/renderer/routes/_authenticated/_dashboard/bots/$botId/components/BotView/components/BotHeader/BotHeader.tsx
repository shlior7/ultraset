import { Trans, useLingui } from "@lingui/react/macro";
import { SUPERSET_CHAT_MODELS } from "@superset/shared/agent-models";
import { Button } from "@superset/ui/button";
import { LuCloud, LuLaptop, LuSettings2 } from "react-icons/lu";
import { BotAvatar } from "renderer/routes/_authenticated/_dashboard/components/BotAvatar";
import type { Bot } from "../../types";

const CHIP =
	"inline-flex h-6 items-center gap-1.5 rounded-full border border-border px-2.5 text-xs text-muted-foreground";

export function BotHeader({
	bot,
	onOpenSettings,
}: {
	bot: Bot;
	onOpenSettings: () => void;
}) {
	const { t } = useLingui();
	const modelLabel =
		SUPERSET_CHAT_MODELS.find((option) => option.id === bot.model)?.label ??
		t({ message: "Default model" });
	return (
		<header className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-4">
			<BotAvatar name={bot.name} color={bot.chatColor} size="md" />
			<h1 className="truncate font-semibold">{bot.name}</h1>
			{bot.title && (
				<span className="truncate text-sm text-muted-foreground">
					{bot.title}
				</span>
			)}
			<span className="ml-auto flex items-center gap-2">
				<span className={CHIP}>
					{bot.localHostId ? (
						<>
							<LuLaptop className="size-3.5" />
							<Trans>Workers on this machine</Trans>
						</>
					) : (
						<>
							<LuCloud className="size-3.5" />
							<Trans>Workers in the cloud</Trans>
						</>
					)}
				</span>
				<span className={CHIP}>{modelLabel}</span>
				<Button variant="outline" size="sm" onClick={onOpenSettings}>
					<LuSettings2 className="size-4" />
					<Trans>Settings</Trans>
				</Button>
			</span>
		</header>
	);
}
