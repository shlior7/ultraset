import { Trans, useLingui } from "@lingui/react/macro";
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
} from "@superset/ui/sheet";
import { useEffect, useRef, useState } from "react";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { useUserPreferences } from "renderer/hooks/useUserPreferences";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import {
	type PaneArea,
	WorkspaceSplitLayout,
} from "renderer/routes/_authenticated/_dashboard/components/WorkspaceSplitLayout";
import { BotChat } from "./components/BotChat";
import { BotHeader } from "./components/BotHeader";
import { BotSettingsPanel } from "./components/BotSettingsPanel";
import { type BotPanelTab, BotSidePanel } from "./components/BotSidePanel";
import { NextMoveStrip } from "./components/NextMoveStrip";
import { WorkersInline } from "./components/WorkersInline";
import { botAvatarState } from "./utils/botAvatarState";

const REFRESH_MS = 5_000;

export function BotView({
	botId,
	requestedWorkerId,
}: {
	botId: string;
	requestedWorkerId: string | null;
}) {
	const { t } = useLingui();
	const organizationId = useActiveOrganizationId();
	const [panelTab, setPanelTab] = useState<BotPanelTab>("ledger");
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [openWorkerId, setOpenWorkerId] = useState(requestedWorkerId);
	useEffect(() => {
		if (!requestedWorkerId) return;
		setOpenWorkerId(requestedWorkerId);
		setPanelTab("ledger");
	}, [requestedWorkerId]);
	const toggleWorker = (sessionId: string) =>
		setOpenWorkerId((current) => (current === sessionId ? null : sessionId));
	const activeAreaRef = useRef<PaneArea>("center");
	const { preferences, setRightSidebarWidth } = useUserPreferences();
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
		<WorkspaceSplitLayout
			mode="open"
			activeAreaRef={activeAreaRef}
			width={preferences.rightSidebarWidth}
			minWidth={240}
			maxWidth={640}
			defaultWidth={() => 340}
			onWidthChange={setRightSidebarWidth}
			onResizingChange={() => {}}
			keepMounted={false}
			side={
				<BotSidePanel
					bot={bot.data}
					workers={workers}
					activeTab={panelTab}
					onTabChange={setPanelTab}
					openWorkerId={openWorkerId}
					onToggleWorker={toggleWorker}
				/>
			}
		>
			<div className="flex min-h-0 min-w-0 flex-1 flex-col">
				<BotHeader
					bot={bot.data}
					workers={workers}
					state={botAvatarState(workers)}
					onOpenLedger={() => setPanelTab("ledger")}
					onOpenSettings={() => setSettingsOpen(true)}
				/>
				<NextMoveStrip
					move={bot.data.nextMove}
					reason={bot.data.nextMoveReason}
					at={bot.data.nextMoveAt}
				/>
				<WorkersInline
					bot={bot.data}
					workers={workers}
					onOpenWorker={(sessionId) => {
						setOpenWorkerId(sessionId);
						setPanelTab("ledger");
					}}
				/>
				<BotChat bot={bot.data} />
			</div>
			<Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
				<SheetContent
					side="right"
					className="w-[380px] gap-0 p-0 sm:max-w-[380px]"
				>
					<SheetHeader className="px-4 py-3 shadow-[inset_0_-1px_0_var(--border)]">
						<SheetTitle className="text-sm">
							<Trans>Bot settings</Trans>
						</SheetTitle>
					</SheetHeader>
					<BotSettingsPanel bot={bot.data} />
				</SheetContent>
			</Sheet>
		</WorkspaceSplitLayout>
	);
}
