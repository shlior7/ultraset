import { interruptTurn } from "@superset/agent-harness/session";
import { db } from "@superset/db/client";
import { agentSessions, agents, agentTurns } from "@superset/db/schema";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { agentTemporal } from "../../lib/agent-runtime";
import type { DevPrincipal } from "../../principal";
import { devProcedure } from "../../trpc";
import { loadAgentAccess } from "./access";
import { ensureMainSession, eventText, submitPrompt } from "./turns";

const botIdSchema = z.object({ botId: z.string().uuid() });

const noSuchBot = () =>
	new TRPCError({ code: "NOT_FOUND", message: "No teammate bot has that id." });

const running = sql<boolean>`exists (select 1 from ${agentTurns} where ${agentTurns.agentId} = ${agents.id} and ${agentTurns.status} = 'running')`;

const teammateColumns = {
	id: agents.id,
	name: agents.name,
	title: agents.title,
	description: agents.description,
	agent: agents.presetId,
	model: agents.model,
	projectId: agents.projectId,
	pausedAt: agents.pausedAt,
	nextMove: agents.nextMove,
	mainSessionId: agents.mainSessionId,
	working: running,
};

function teammateView(
	principal: DevPrincipal,
	row: {
		id: string;
		pausedAt: Date | null;
		mainSessionId: string | null;
	} & Record<string, unknown>,
) {
	const { pausedAt, mainSessionId: _, ...rest } = row;
	return {
		...rest,
		paused: pausedAt !== null,
		self: row.id === principal.agentId,
	};
}

/** Another live bot in the Dev's organization that the person this turn works for may manage. */
async function loadTeammate(principal: DevPrincipal, botId: string) {
	if (botId === principal.agentId) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "That is you. Use your own tools instead.",
		});
	}
	const access = await loadAgentAccess(principal.askerId, botId).catch(() => {
		throw noSuchBot();
	});
	if (access.agent.organizationId !== principal.organizationId)
		throw noSuchBot();
	if (!access.canManage) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message:
				"The person you work for cannot manage that bot, so you cannot message or stop it.",
		});
	}
	return access.agent;
}

/** Tools a Dev uses to work with the other bots of its organization. */
export const devTeammateTools = {
	listBots: devProcedure.query(async ({ ctx }) => {
		const rows = await db
			.select(teammateColumns)
			.from(agents)
			.where(
				and(
					eq(agents.organizationId, ctx.principal.organizationId),
					isNull(agents.archivedAt),
				),
			)
			.orderBy(asc(agents.createdAt));
		return { bots: rows.map((row) => teammateView(ctx.principal, row)) };
	}),

	getBot: devProcedure.input(botIdSchema).query(async ({ ctx, input }) => {
		const [row] = await db
			.select({ ...teammateColumns, instructions: agents.instructions })
			.from(agents)
			.where(
				and(
					eq(agents.id, input.botId),
					eq(agents.organizationId, ctx.principal.organizationId),
					isNull(agents.archivedAt),
				),
			)
			.limit(1);
		if (!row) throw noSuchBot();
		const workers = await db
			.select({
				sessionId: agentSessions.id,
				status: agentSessions.taskStatus,
				lastActivityAt: agentSessions.lastActivityAt,
			})
			.from(agentSessions)
			.where(
				and(eq(agentSessions.agentId, row.id), eq(agentSessions.kind, "task")),
			);
		return { ...teammateView(ctx.principal, row), workers };
	}),

	messageBot: devProcedure
		.input(
			botIdSchema.extend({
				text: z.string().trim().min(1).max(20_000),
				promptId: z.string().min(1).max(200).optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const target = await loadTeammate(ctx.principal, input.botId);
			const [self] = await db
				.select({ name: agents.name })
				.from(agents)
				.where(eq(agents.id, ctx.principal.agentId))
				.limit(1);
			const sessionId = await ensureMainSession(target);
			const turn = await submitPrompt({
				agent: target,
				sessionId,
				actingUserId: ctx.principal.askerId,
				promptId:
					input.promptId ?? `teammate:${ctx.principal.turnId}:${input.botId}`,
				text: eventText({
					from: `${self?.name ?? "A teammate"} (bot)`,
					where: "a teammate bot",
					replyTo: null,
					body: input.text,
				}),
				reason: "direct_message",
			});
			return { sessionId, turnId: turn.turnId, outcome: turn.outcome };
		}),

	botReply: devProcedure
		.input(botIdSchema.extend({ turnId: z.string().uuid() }))
		.query(async ({ ctx, input }) => {
			const target = await loadTeammate(ctx.principal, input.botId);
			const [turn] = await db
				.select({
					status: agentTurns.status,
					reply: agentTurns.reply,
					error: agentTurns.errorCode,
					settledAt: agentTurns.settledAt,
				})
				.from(agentTurns)
				.where(
					and(
						eq(agentTurns.id, input.turnId),
						eq(agentTurns.agentId, target.id),
					),
				)
				.limit(1);
			if (!turn) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "No turn of that bot has that id.",
				});
			}
			return turn;
		}),

	interruptBot: devProcedure
		.input(botIdSchema)
		.mutation(async ({ ctx, input }) => {
			const target = await loadTeammate(ctx.principal, input.botId);
			const rows = await db
				.select({ sessionId: agentTurns.sessionId })
				.from(agentTurns)
				.where(
					and(
						eq(agentTurns.agentId, target.id),
						eq(agentTurns.status, "running"),
					),
				);
			if (rows.length > 0) {
				const temporal = await agentTemporal();
				for (const { sessionId } of rows) {
					await interruptTurn(temporal, sessionId);
				}
			}
			return { interrupted: rows.map((row) => row.sessionId) };
		}),
};
