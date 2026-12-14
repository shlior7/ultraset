import { useLingui } from "@lingui/react/macro";
import { LuListChecks, LuSettings2 } from "react-icons/lu";
import {
	SidebarHeader,
	type SidebarTabDefinition,
} from "renderer/routes/_authenticated/_dashboard/components/SidebarHeader";
import type { Bot, BotSession } from "../../types";
import { BotSettingsPanel } from "../BotSettingsPanel";
import { WorkerList } from "../WorkerList";

export type BotPanelTab = "ledger" | "settings";

export function BotSidePanel({
	bot,
	workers,
	activeTab,
	onTabChange,
	openWorkerId,
	onToggleWorker,
}: {
	bot: Bot;
	workers: BotSession[];
	openWorkerId: string | null;
	onToggleWorker: (sessionId: string) => void;
	activeTab: BotPanelTab;
	onTabChange: (tab: BotPanelTab) => void;
}) {
	const { t } = useLingui();
	const tabs: SidebarTabDefinition[] = [
		{
			id: "ledger",
			label: t({ message: "Ledger" }),
			icon: LuListChecks,
			badge: workers.length,
			content: (
				<div className="min-h-0 flex-1 overflow-y-auto py-1">
					<WorkerList
						bot={bot}
						workers={workers}
						openId={openWorkerId}
						onToggle={onToggleWorker}
					/>
				</div>
			),
		},
		{
			id: "settings",
			label: t({ message: "Settings" }),
			icon: LuSettings2,
			content: <BotSettingsPanel bot={bot} />,
		},
	];
	const active = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];
	return (
		<div className="isolate flex h-full w-full min-h-0 flex-col overflow-hidden bg-background">
			<SidebarHeader
				tabs={tabs}
				activeTab={active.id}
				onTabChange={(id) => onTabChange(id as BotPanelTab)}
				compact={false}
			/>
			<div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
				{active.content}
			</div>
		</div>
	);
}
