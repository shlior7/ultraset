import {
	SUPERSET_CHAT_MODELS,
	type SupersetChatModel,
} from "@superset/shared/agent-models";

/** The preset icon each router provider shows with, from the app's agent icon set. */
const PROVIDER_ICON: Record<string, string> = {
	Anthropic: "claude",
	OpenAI: "codex",
};

export interface BotModelProvider {
	name: string;
	iconId: string | undefined;
	models: SupersetChatModel[];
}

/** The router's models, one group per provider, in catalog order. */
export function botModelProviders(): BotModelProvider[] {
	const byName = new Map<string, SupersetChatModel[]>();
	for (const model of SUPERSET_CHAT_MODELS) {
		byName.set(model.provider, [...(byName.get(model.provider) ?? []), model]);
	}
	return [...byName].map(([name, models]) => ({
		name,
		iconId: PROVIDER_ICON[name],
		models,
	}));
}

export function providerOfModel(modelId: string | null | undefined) {
	const model = SUPERSET_CHAT_MODELS.find((entry) => entry.id === modelId);
	return botModelProviders().find(
		(provider) => provider.name === (model?.provider ?? "Anthropic"),
	);
}
