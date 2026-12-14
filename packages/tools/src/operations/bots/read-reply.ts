import { z } from "zod";
import { defineOperation } from "../../operation";
import { botIdInput } from "./view";

export const botsReadReply = defineOperation({
	name: "bots_read_reply",
	cli: ["bots", "reply"],
	title: "Read bot reply",
	description:
		"Read the answer to a message you sent with bots_send_message: the turn's status and the bot's reply once it settles. It does not wait. If the turn is still running, tell the user you are waiting and read again later; do not call it in a loop.",
	annotations: {
		readOnlyHint: true,
		destructiveHint: false,
		openWorldHint: false,
	},
	input: z.object({
		botId: botIdInput,
		turnId: z.string().uuid().describe("turnId from bots_send_message."),
	}),
	async run(input, ctx) {
		const [bot, turn] = await Promise.all([
			ctx.api.agent.get.query({ agentId: input.botId }),
			ctx.api.agent.turn.query({ turnId: input.turnId }),
		]);
		if (bot.mainSessionId !== turn.sessionId) {
			throw new Error("That turn is not in this bot's main thread.");
		}
		return {
			status: turn.status,
			reply: turn.reply,
			error: turn.errorCode,
			settledAt: turn.settledAt,
		};
	},
	summary: (output) => output.reply ?? `(${output.status})`,
});
