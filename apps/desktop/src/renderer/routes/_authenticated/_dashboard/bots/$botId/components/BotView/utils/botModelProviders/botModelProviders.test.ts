import { expect, test } from "bun:test";
import { botModelProviders, providerOfModel } from "./botModelProviders";

test("groups every router model under one provider with an icon", () => {
	const providers = botModelProviders();
	expect(providers.map((provider) => provider.name)).toEqual([
		"Anthropic",
		"OpenAI",
	]);
	expect(providers.every((provider) => provider.iconId)).toBe(true);
	expect(providerOfModel(null)?.name).toBe("Anthropic");
	expect(providerOfModel(providers[1]?.models[0]?.id)?.name).toBe("OpenAI");
});
