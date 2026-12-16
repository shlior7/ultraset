import { randomUUID } from "node:crypto";
import { z } from "zod";
import { defineOperation } from "../../operation";
import { botIdInput } from "./view";

export const botsSendMessage = defineOperation({
	name: "bots_send_message",
	cli: ["bots", "send"],
	title: "Message bot",
	description:
		"Send a message to a bot's main thread, as you. It returns at once with the turn id; read the answer later with bots_read_reply. Write a message that stands alone: who it is from, the goal, the context, the limits, and what done looks like.",
	annotations: {
		readOnlyHint: false,
		destructiveHint: false,
		openWorldHint: true,
	},
	input: z.object({
		botId: botIdInput,
		text: z.string().trim().min(1).describe("The message."),
		promptId: z
			.string()
			.min(1)
			.max(200)
			.optional()
			.describe("Pass the same id to resend without sending twice."),
	}),
	async run(input, ctx) {
		const { sessionId } = await ctx.api.agent.mainSession.mutate({
			agentId: input.botId,
		});
		const turn = await ctx.api.agent.promptSession.mutate({
			sessionId,
			promptId: input.promptId ?? randomUUID(),
			text: input.text,
		});
		return { sessionId, turnId: turn.turnId, outcome: turn.outcome };
	},
	summary: (output) => `Sent (turn ${output.turnId}, ${output.outcome})`,
});
