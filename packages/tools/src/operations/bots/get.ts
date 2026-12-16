import { z } from "zod";
import { defineOperation } from "../../operation";
import { botDetail, botIdInput } from "./view";

export const botsGet = defineOperation({
	name: "bots_get",
	cli: ["bots", "get"],
	title: "Read bot",
	description:
		"Read one bot: its settings and instructions, its workers (task sessions) with their status, and how many routines and memories it has.",
	annotations: {
		readOnlyHint: true,
		destructiveHint: false,
		openWorldHint: false,
	},
	input: z.object({ botId: botIdInput }),
	run: (input, ctx) => botDetail(ctx, input.botId),
	summary: (bot) => `${bot.name}${bot.title ? ` (${bot.title})` : ""}`,
});
