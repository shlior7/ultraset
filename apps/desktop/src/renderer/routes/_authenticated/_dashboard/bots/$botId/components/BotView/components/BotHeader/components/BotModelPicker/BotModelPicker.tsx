import { useLingui } from "@lingui/react/macro";
import { acpHarnessForPreset } from "@superset/chat/core";
import type { SessionConfigOption } from "@superset/chat/protocol";
import { getAgentModelSupport } from "@superset/shared/agent-models";
import { useMemo, useState } from "react";
import { useAgentChoices } from "renderer/hooks/useAgentChoices";
import { useAgentModelCatalog } from "renderer/hooks/useAgentModelCatalog";
import { ModelPicker } from "renderer/routes/_authenticated/components/AgentComposer/components/ModelPicker";
import type { AgentChoice } from "renderer/routes/_authenticated/components/AgentComposer/components/ModelPicker/types";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { useBotUpdate } from "../../../../hooks/useBotUpdate";
import type { Bot } from "../../../../types";
import {
	botModelProviders,
	providerOfModel,
} from "../../../../utils/botModelProviders";

const DEFAULT_OPTION = "default";
const EFFORTS = ["low", "medium", "high", "max"] as const;
const ROUTER_TAB = "router:";
const AGENT_TAB = "agent:";

/**
 * The chat's model picker, set to the bot's agent, model and effort. Its rail has the model
 * router's providers (the bot runs pdev) and, for a bot on this machine, every registry agent
 * this host can run as a chat (the bot runs that agent).
 */
export function BotModelPicker({ bot }: { bot: Bot }) {
	const { t } = useLingui();
	const [open, setOpen] = useState(false);
	const save = useBotUpdate(bot.id);
	const { activeHostUrl } = useLocalHostService();
	const hostUrl = bot.localHostId ? activeHostUrl : null;
	const { agents: hostAgents } = useAgentChoices(hostUrl);
	const registryAgents = useMemo(
		() =>
			hostAgents.filter((agent) =>
				acpHarnessForPreset(agent.launchPresetId ?? agent.presetId),
			),
		[hostAgents],
	);
	const catalogs = useAgentModelCatalog(
		open ? hostUrl : null,
		registryAgents,
		"chat",
	);
	const effortLabel: Record<(typeof EFFORTS)[number], string> = {
		low: t({ message: "Low" }),
		medium: t({ message: "Medium" }),
		high: t({ message: "High" }),
		max: t({ message: "Max" }),
	};

	const providers = botModelProviders();
	const routerTabs: AgentChoice[] = providers.map((provider) => ({
		presetId: `${ROUTER_TAB}${provider.name}`,
		iconId: provider.iconId,
		label: provider.name,
		models: provider.models.map((model) => ({
			id: model.id,
			label: model.label,
		})),
	}));
	const agentTabs: AgentChoice[] = registryAgents.map((agent) => {
		const presetId = agent.launchPresetId ?? agent.presetId ?? agent.id;
		const catalog = catalogs[agent.id];
		return {
			presetId: `${AGENT_TAB}${presetId}`,
			iconId: agent.iconId ?? presetId,
			label: agent.label,
			loading: catalog?.loading,
			onLoad: catalog?.load,
			catalogKey: catalog?.key,
			defaultModelLabel: catalog?.defaultModel?.label,
			models: (
				catalog?.models ??
				getAgentModelSupport(presetId)?.models ??
				[]
			).map((model) => ({ ...model })),
		};
	});
	const currentTab = bot.presetId
		? `${AGENT_TAB}${bot.presetId}`
		: `${ROUTER_TAB}${(providerOfModel(bot.model) ?? providers[0])?.name ?? ""}`;
	const tabs = [...routerTabs, ...agentTabs];
	const current = tabs.find((tab) => tab.presetId === currentTab);
	const routerDefault = currentTab === routerTabs[0]?.presetId;

	const configOptions: SessionConfigOption[] = [
		{
			id: "model",
			label: t({ message: "Model" }),
			category: "model",
			currentValue: bot.model ?? DEFAULT_OPTION,
			options: [
				...(routerDefault || bot.presetId
					? [{ id: DEFAULT_OPTION, label: t({ message: "Default model" }) }]
					: []),
				...(current?.models ?? []).map((model) => ({
					id: model.id,
					label: model.label,
				})),
			],
		},
		{
			id: "effort",
			label: t({ message: "Effort" }),
			category: "thought_level",
			currentValue: bot.effort ?? DEFAULT_OPTION,
			options: [
				{ id: DEFAULT_OPTION, label: t({ message: "Default" }) },
				...EFFORTS.map((effort) => ({
					id: effort,
					label: effortLabel[effort],
				})),
			],
		},
	];
	return (
		<ModelPicker
			configOptions={configOptions}
			open={open}
			onOpenChange={setOpen}
			agentSwitcher={{
				currentPresetId: currentTab,
				agents: tabs,
				onSwitch: (tab, model) => {
					if (tab.startsWith(AGENT_TAB)) {
						void save({
							presetId: tab.slice(AGENT_TAB.length),
							model: model?.id ?? null,
						});
						return;
					}
					const fallback = tabs.find((entry) => entry.presetId === tab)
						?.models[0]?.id;
					const next = model?.id ?? fallback;
					if (next) void save({ presetId: null, model: next });
				},
			}}
			onSelect={(configId, value) => {
				const next = value === DEFAULT_OPTION ? null : value;
				void save(configId === "model" ? { model: next } : { effort: next });
			}}
		/>
	);
}
