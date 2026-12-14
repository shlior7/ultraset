import { useLingui } from "@lingui/react/macro";
import type { SessionConfigOption } from "@superset/chat/protocol";
import { SUPERSET_CHAT_MODELS } from "@superset/shared/agent-models";
import { useState } from "react";
import { ModelPicker } from "renderer/routes/_authenticated/components/AgentComposer/components/ModelPicker";
import { useBotUpdate } from "../../../../hooks/useBotUpdate";
import type { Bot } from "../../../../types";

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
	const configOptions: SessionConfigOption[] = [
		{
			id: "model",
			label: t({ message: "Model" }),
			category: "model",
			currentValue: bot.model ?? DEFAULT_OPTION,
			options: [
				{ id: DEFAULT_OPTION, label: t({ message: "Default model" }) },
				...SUPERSET_CHAT_MODELS.map((model) => ({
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
			onSelect={(configId, value) => {
				const next = value === DEFAULT_OPTION ? null : value;
				void save(configId === "model" ? { model: next } : { effort: next });
			}}
		/>
	);
}
