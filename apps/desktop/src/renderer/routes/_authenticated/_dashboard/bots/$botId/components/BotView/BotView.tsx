import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import { BotChat } from "./components/BotChat";
import { BotHeader } from "./components/BotHeader";
import { BotSettingsPanel } from "./components/BotSettingsPanel";
import { BotSidePanel } from "./components/BotSidePanel";
import { NextMoveStrip } from "./components/NextMoveStrip";

const REFRESH_MS = 5_000;

export function BotView({ botId }: { botId: string }) {
	const { t } = useLingui();
	const organizationId = useActiveOrganizationId();
	const [settingsOpen, setSettingsOpen] = useState(false);
	const bot = cloudTrpc.agent.get.useQuery(
		{ agentId: botId },
		{ refetchInterval: REFRESH_MS },
	);
	const sessions = cloudTrpc.agent.listSessions.useQuery(
		{ organizationId: organizationId ?? undefined, agentId: botId },
		{ enabled: !!organizationId, refetchInterval: REFRESH_MS },
	);

	if (bot.isError) {
		return (
			<div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">
				<Trans>This bot is gone, or you cannot open it.</Trans>
			</div>
		);
	}
	if (!bot.data) {
		return (
			<output
				className="block h-full"
				aria-busy
				aria-label={t({ message: "Loading bot" })}
			/>
		);
	}
	const workers = (sessions.data ?? []).filter(
		(session) => session.kind === "task",
	);

	return (
		<div className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col">
			<BotHeader
				bot={bot.data}
				workers={workers}
				onOpenSettings={() => setSettingsOpen(true)}
			/>
			<NextMoveStrip
				move={bot.data.nextMove}
				reason={bot.data.nextMoveReason}
				at={bot.data.nextMoveAt}
			/>
			<div className="flex min-h-0 flex-1">
				<BotChat bot={bot.data} />
				<BotSidePanel workers={workers} />
			</div>
			<BotSettingsPanel
				bot={bot.data}
				open={settingsOpen}
				onOpenChange={setSettingsOpen}
			/>
		</div>
	);
}
