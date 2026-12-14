import { useLingui } from "@lingui/react/macro";
import type { SessionConfigOption } from "@superset/chat/protocol";
import { useState } from "react";
import { ModelPicker } from "renderer/routes/_authenticated/components/AgentComposer/components/ModelPicker";
import { useBotUpdate } from "../../../../hooks/useBotUpdate";
import type { Bot } from "../../../../types";
import {
	botModelProviders,
	providerOfModel,
} from "../../../../utils/botModelProviders";

const DEFAULT_OPTION = "default";
const EFFORTS = ["low", "medium", "high", "max"] as const;

/** The chat's model picker, set to the bot's own model and effort. */
export function BotModelPicker({ bot }: { bot: Bot }) {
	const { t } = useLingui();
	const [open, setOpen] = useState(false);
	const save = useBotUpdate(bot.id);
	const effortLabel: Record<(typeof EFFORTS)[number], string> = {
		low: t({ message: "Low" }),
		medium: t({ message: "Medium" }),
		high: t({ message: "High" }),
		max: t({ message: "Max" }),
	};
	const providers = botModelProviders();
	const current = providerOfModel(bot.model) ?? providers[0];
	const routerDefault = current?.name === providers[0]?.name;
	const configOptions: SessionConfigOption[] = [
		{
			id: "model",
			label: t({ message: "Model" }),
			category: "model",
			currentValue: bot.model ?? DEFAULT_OPTION,
			options: [
				...(routerDefault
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
				currentPresetId: current?.name ?? "",
				agents: providers.map((provider) => ({
					presetId: provider.name,
					iconId: provider.iconId,
					label: provider.name,
					models: provider.models.map((model) => ({
						id: model.id,
						label: model.label,
					})),
				})),
				onSwitch: (presetId, model) => {
					const fallback = providers.find(
						(provider) => provider.name === presetId,
					)?.models[0]?.id;
					const next = model?.id ?? fallback;
					if (next) void save({ model: next });
				},
			}}
			onSelect={(configId, value) => {
				const next = value === DEFAULT_OPTION ? null : value;
				void save(configId === "model" ? { model: next } : { effort: next });
			}}
		/>
	);
}
