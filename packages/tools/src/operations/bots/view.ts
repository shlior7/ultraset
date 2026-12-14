import type { RouterOutputs } from "@superset/trpc";
import { z } from "zod";
import type { ToolContext } from "../../context";

type BotRow = RouterOutputs["agent"]["list"][number];

export const botIdInput = z.string().uuid().describe("Bot id, from bots_list.");

export function botSummary(bot: BotRow & { working?: unknown }) {
	return {
		id: bot.id,
		name: bot.name,
		title: bot.title,
		description: bot.description,
		agent: bot.presetId,
		model: bot.model,
		effort: bot.effort,
		projectId: bot.projectId,
		host: bot.localHostId ? { hostId: bot.localHostId } : ("cloud" as const),
		paused: bot.pausedAt !== null,
		working: "working" in bot ? Boolean(bot.working) : bot.isWorking,
		nextMove: bot.nextMove,
	};
}

/** What bots_get, bots_create and bots_update return: the bot as it is stored now. */
export async function botDetail(ctx: ToolContext, botId: string) {
	const [bot, sessions] = await Promise.all([
		ctx.api.agent.get.query({ agentId: botId }),
		ctx.api.agent.listSessions.query({ agentId: botId }),
	]);
	const [routines, memories] = bot.canManage
		? await Promise.all([
				ctx.api.agentRoutine.list.query({ agentId: botId }),
				ctx.api.agent.memories.query({ agentId: botId }),
			])
		: [[], []];
	return {
		...botSummary(bot),
		instructions: bot.instructions,
		canManage: bot.canManage,
		workers: sessions
			.filter((session) => session.kind === "task")
			.map((session) => ({
				sessionId: session.sessionId,
				title: session.title,
				status: session.taskStatus,
				running: session.running,
				lastActivityAt: session.lastActivityAt,
			})),
		routines: routines.length,
		memories: memories.length,
	};
}
