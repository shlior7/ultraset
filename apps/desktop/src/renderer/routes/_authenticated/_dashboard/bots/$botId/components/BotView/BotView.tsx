import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import { BotChat } from "./components/BotChat";
import { BotHeader } from "./components/BotHeader";
import { BotLedger } from "./components/BotLedger";
import { BotSettingsPanel } from "./components/BotSettingsPanel";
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
		<div className="flex h-full min-h-0 flex-col">
			<BotHeader bot={bot.data} onOpenSettings={() => setSettingsOpen(true)} />
			<NextMoveStrip
				move={bot.data.nextMove}
				reason={bot.data.nextMoveReason}
				at={bot.data.nextMoveAt}
			/>
			<div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
				<BotLedger workers={workers} isLoading={sessions.isLoading} />
				<BotChat bot={bot.data} />
			</div>
			<BotSettingsPanel
				bot={bot.data}
				open={settingsOpen}
				onOpenChange={setSettingsOpen}
			/>
		</div>
	);
}
