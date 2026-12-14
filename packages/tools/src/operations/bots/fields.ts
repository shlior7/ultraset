import { z } from "zod";

/** The settings bots_create takes and bots_update changes; null clears one. */
export const botFieldsInput = {
	title: z.string().trim().max(120).nullish().describe("One-line role."),
	description: z
		.string()
		.trim()
		.max(2000)
		.nullish()
		.describe("What the bot is for, up to 2,000 characters."),
	instructions: z
		.string()
		.max(8000)
		.nullish()
		.describe(
			"Its standing instructions: one job, what it never does, voice, when it wakes, and how it works.",
		),
	agent: z
		.string()
		.trim()
		.max(40)
		.nullish()
		.describe(
			"The agent it runs on, e.g. claude, codex, agy, gemini. Null runs the built-in agent.",
		),
	model: z.string().trim().max(200).nullish().describe("Model id."),
	effort: z.string().trim().max(40).nullish().describe("Reasoning effort."),
	projectId: z
		.string()
		.trim()
		.min(1)
		.max(200)
		.nullish()
		.describe("Project the bot belongs to; null for a general bot."),
	localHostId: z
		.string()
		.trim()
		.min(1)
		.max(200)
		.nullish()
		.describe("Your machine its workers run on; null runs them in the cloud."),
};

export function toAgentFields<T extends { agent?: string | null }>({
	agent,
	...rest
}: T) {
	return { ...rest, ...(agent !== undefined ? { presetId: agent } : {}) };
}
