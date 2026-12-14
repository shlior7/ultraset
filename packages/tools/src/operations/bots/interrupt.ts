import { z } from "zod";
import { defineOperation } from "../../operation";
import { botIdInput } from "./view";

export const botsInterrupt = defineOperation({
	name: "bots_interrupt",
	cli: ["bots", "interrupt"],
	title: "Interrupt bot",
	description:
		"Stop a bot's running work now. Without sessionId it stops its main thread and every running worker, and returns the session ids it stopped as the stop receipt. Use it when the user says stop.",
	annotations: {
		readOnlyHint: false,
		destructiveHint: true,
		openWorldHint: false,
		idempotentHint: true,
	},
	input: z.object({
		botId: botIdInput,
		sessionId: z
			.string()
			.uuid()
			.optional()
			.describe("Stop only this session (the main thread or one worker)."),
	}),
	async run(input, ctx) {
		const sessions = await ctx.api.agent.listSessions.query({
			agentId: input.botId,
		});
		const targets = input.sessionId
			? sessions.filter((session) => session.sessionId === input.sessionId)
			: sessions.filter((session) => session.running);
		if (input.sessionId && targets.length === 0) {
			throw new Error("That session is not one of this bot's.");
		}
		for (const session of targets) {
			await ctx.api.agent.interruptTurn.mutate({
				sessionId: session.sessionId,
			});
		}
		return { interrupted: targets.map((session) => session.sessionId) };
	},
	summary: (output) => `Interrupted ${output.interrupted.length} session(s)`,
});
