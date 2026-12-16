import { z } from "zod";
import { defineOperation } from "../../operation";
import { botSummary } from "./view";

export const botsList = defineOperation({
	name: "bots_list",
	cli: ["bots", "list"],
	title: "List bots",
	description:
		"List the bots in the active organization, oldest first: id, name, title, the agent and model each runs on, its project (null for a general bot), host, and whether it is paused or working. Use this to find a teammate bot before bots_get or bots_send_message.",
	annotations: {
		readOnlyHint: true,
		destructiveHint: false,
		openWorldHint: false,
	},
	input: z.object({
		projectId: z
			.string()
			.min(1)
			.nullish()
			.describe("Only bots of this project."),
		includePaused: z
			.boolean()
			.default(true)
			.describe("Include paused bots (default true)."),
	}),
	async run(input, ctx) {
		const rows = await ctx.api.agent.list.query({
			organizationId: ctx.organizationId,
		});
		const bots = rows
			.map(botSummary)
			.filter(
				(bot) =>
					(!input.projectId || bot.projectId === input.projectId) &&
					(input.includePaused || !bot.paused),
			);
		return { bots };
	},
	summary: (output) => `${output.bots.length} bot(s)`,
});
