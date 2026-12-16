import { z } from "zod";
import { defineOperation } from "../../operation";
import { botFieldsInput, toAgentFields } from "./fields";
import { botDetail } from "./view";

export const botsCreate = defineOperation({
	name: "bots_create",
	cli: ["bots", "create"],
	title: "Create bot",
	description:
		"Create a bot in the active organization and return it as stored. It gets its own avatar. Nothing else is made: add routines with bots_routines_create. Read the result back and tell the user its name and job.",
	annotations: {
		readOnlyHint: false,
		destructiveHint: false,
		openWorldHint: false,
	},
	input: z.object({
		name: z.string().trim().min(1).max(80).describe("Bot name."),
		...botFieldsInput,
	}),
	async run(input, ctx) {
		const created = await ctx.api.agent.create.mutate({
			organizationId: ctx.organizationId,
			...toAgentFields(input),
		});
		return botDetail(ctx, created.id);
	},
	summary: (bot) => `Created ${bot.name} (${bot.id})`,
});
