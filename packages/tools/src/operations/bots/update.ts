import { z } from "zod";
import { defineOperation } from "../../operation";
import { botFieldsInput, toAgentFields } from "./fields";
import { botDetail, botIdInput } from "./view";

export const botsUpdate = defineOperation({
	name: "bots_update",
	cli: ["bots", "update"],
	title: "Update bot",
	description:
		"Change a bot's settings, or pause or resume it, and return it as stored. Only fields you pass change; null clears one.",
	annotations: {
		readOnlyHint: false,
		destructiveHint: false,
		openWorldHint: false,
		idempotentHint: true,
	},
	input: z.object({
		botId: botIdInput,
		name: z.string().trim().min(1).max(80).optional().describe("Bot name."),
		...botFieldsInput,
		paused: z
			.boolean()
			.optional()
			.describe("true pauses it (no turns start); false resumes it."),
	}),
	async run({ botId, paused, ...changes }, ctx) {
		const fields = toAgentFields(changes);
		if (Object.values(fields).some((value) => value !== undefined)) {
			await ctx.api.agent.update.mutate({ agentId: botId, ...fields });
		}
		if (paused === true) await ctx.api.agent.pause.mutate({ agentId: botId });
		if (paused === false) {
			await ctx.api.agent.resume.mutate({ agentId: botId });
		}
		return botDetail(ctx, botId);
	},
	summary: (bot) => `Updated ${bot.name}`,
});
