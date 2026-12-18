import { randomUUID } from "node:crypto";
import { MAX_PROMPT_CHARS } from "@superset/agent-harness/session/limits";
import { acpHarnessForPreset } from "@superset/chat/core";
import { db, dbWs } from "@superset/db/client";
import {
	agentMemories,
	agentSessions,
	agents,
	agentTurns,
	channelMembers,
	channelMessages,
	channels,
	members,
	tasks,
	v2UsersHosts,
} from "@superset/db/schema";
import { escapeLikePattern, findOrgMembership } from "@superset/db/utils";
import { type BotAvatar, parseBotAvatar } from "@superset/shared/bot-avatar";
import {
	distinctBotAvatar,
	hasDistinctHue,
} from "@superset/shared/bot-avatar-distinct";
import { parseBotSecrets } from "@superset/shared/bot-secrets";
import {
	type DevAvatar,
	isDevAvatar,
	randomDevAvatar,
} from "@superset/shared/dev-avatar";
import { signAgentSessionTicket } from "@superset/shared/usercontent";
import { TRPCError, type TRPCRouterRecord } from "@trpc/server";
import {
	and,
	asc,
	desc,
	eq,
	exists,
	ilike,
	inArray,
	isNull,
	ne,
	or,
	sql,
} from "drizzle-orm";
import { z } from "zod";
import { env } from "../../env";
import { agentSession, agentTemporal } from "../../lib/agent-runtime";
import { personProcedure } from "../../trpc";
import { agentNotFound, loadAgentAccess, loadManagedAgent } from "./access";
import { announceAgentChanged } from "./agents-changed";
import { ensureBotDesigner } from "./bot-designer";
import { ensureDirectMessage } from "./direct-message";
import { ensureMainSession, eventText, submitPrompt } from "./turns";

const agentIdSchema = z.object({ agentId: z.string().uuid() });
const ACTIVITY_PAGE_SIZE = 50;
const MAX_MEMORIES = 50;
const avatarSchema = z.custom<DevAvatar>(isDevAvatar, "Invalid avatar");
const botAvatarSchema = z.unknown().transform((value, ctx) => {
	const avatar = parseBotAvatar(value);
	if (!avatar) ctx.addIssue({ code: "custom", message: "Invalid avatar" });
	return avatar ?? z.NEVER;
});
const botSecretsSchema = z.unknown().transform((value, ctx) => {
	const secrets = parseBotSecrets(value);
	if (!secrets) ctx.addIssue({ code: "custom", message: "Invalid secrets" });
	return secrets ?? z.NEVER;
});
const nameSchema = z.string().trim().min(1).max(80);
const descriptionSchema = z.string().trim().max(2000).nullish();
const botFieldsSchema = z.object({
	title: z.string().trim().max(120).nullish(),
	presetId: z
		.string()
		.trim()
		.max(40)
		.refine((id) => acpHarnessForPreset(id) !== undefined, "Unknown agent")
		.nullish(),
	model: z.string().trim().max(200).nullish(),
	effort: z.string().trim().max(40).nullish(),
	chatColor: z.string().trim().max(32).nullish(),
	botAvatar: botAvatarSchema.optional(),
	botSecrets: botSecretsSchema.optional(),
	localHostId: z.string().trim().min(1).max(200).nullish(),
	projectId: z.string().trim().min(1).max(200).nullish(),
});

const listColumns = {
	id: agents.id,
	name: agents.name,
	description: agents.description,
	avatar: agents.avatar,
	title: agents.title,
	presetId: agents.presetId,
	model: agents.model,
	effort: agents.effort,
	chatColor: agents.chatColor,
	botAvatar: agents.botAvatar,
	botSecrets: agents.botSecrets,
	nextMove: agents.nextMove,
	nextMoveReason: agents.nextMoveReason,
	nextMoveAt: agents.nextMoveAt,
	localHostId: agents.localHostId,
	projectId: agents.projectId,
	mainSessionId: agents.mainSessionId,
	pausedAt: agents.pausedAt,
	createdByUserId: agents.createdByUserId,
	createdAt: agents.createdAt,
	/** @deprecated Read by desktop 2.0.1; newer clients read `agent.get().working`. */
	isWorking: exists(
		db
			.select({ one: sql`1` })
			.from(agentTurns)
			.where(
				and(
					eq(agentTurns.agentId, agents.id),
					eq(agentTurns.status, "running"),
				),
			),
	).mapWith(Boolean),
};

/** People managing and talking to agents. */
export const agentRouter = {
	list: personProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.query(async ({ ctx, input }) => {
			const membership = await findOrgMembership({
				userId: ctx.session.user.id,
				organizationId: input.organizationId,
			});
			if (!membership) return [];
			const rows = await db
				.select(listColumns)
				.from(agents)
				.where(
					and(
						eq(agents.organizationId, input.organizationId),
						isNull(agents.archivedAt),
						or(
							isNull(agents.builtinKey),
							eq(agents.createdByUserId, ctx.session.user.id),
						),
					),
				)
				.orderBy(asc(agents.createdAt));
			return assignDistinctAvatars(rows);
		}),

	/** One agent with what its page shows: the channels it is in and its recent turns. */
	get: personProcedure.input(agentIdSchema).query(async ({ ctx, input }) => {
		const { agent, canManage } = await loadAgentAccess(
			ctx.session.user.id,
			input.agentId,
		);
		const [[row], grants, [running], recentTurns] = await Promise.all([
			db.select(listColumns).from(agents).where(eq(agents.id, agent.id)),
			db
				.select({ id: channels.id, name: channels.name })
				.from(channelMembers)
				.innerJoin(channels, eq(channels.id, channelMembers.channelId))
				.where(
					and(
						eq(channelMembers.actorId, agent.id),
						eq(channels.kind, "channel"),
						isNull(channels.archivedAt),
					),
				)
				.orderBy(asc(channels.name)),
			db
				.select({ reason: agentTurns.reason })
				.from(agentTurns)
				.where(
					and(
						eq(agentTurns.agentId, agent.id),
						eq(agentTurns.status, "running"),
					),
				)
				.orderBy(desc(agentTurns.startedAt))
				.limit(1),
			db
				.select({
					id: agentTurns.id,
					status: agentTurns.status,
					reason: agentTurns.reason,
					startedAt: agentTurns.startedAt,
					settledAt: agentTurns.settledAt,
				})
				.from(agentTurns)
				.where(
					and(
						eq(agentTurns.agentId, agent.id),
						ne(agentTurns.status, "queued"),
					),
				)
				.orderBy(desc(agentTurns.startedAt))
				.limit(10),
		]);
		if (!row) throw agentNotFound();
		return {
			...row,
			instructions: agent.instructions,
			canManage,
			channels: grants,
			working: running ?? null,
			/** @deprecated Read by desktop 2.0.1; newer clients use `agent.activity`. */
			recentTurns,
		};
	}),

	/** A Dev's turns, newest first, only where the caller can see them: their own DM with it and channels they can read. */
	activity: personProcedure
		.input(
			agentIdSchema.extend({
				/** The id of the last turn on the previous page. */
				cursor: z.string().uuid().nullish(),
			}),
		)
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const { agent } = await loadAgentAccess(userId, input.agentId);
			const rows = await db
				.select({
					id: agentTurns.id,
					status: agentTurns.status,
					reason: agentTurns.reason,
					startedAt: agentTurns.startedAt,
					settledAt: agentTurns.settledAt,
					actingUserId: agentTurns.actingUserId,
					channelId: channels.id,
					channelName: channels.name,
					channelKind: channels.kind,
					threadRootId: sql<
						string | null
					>`case when ${channels.kind} = 'dm' then null else coalesce(${channelMessages.threadRootId}, ${channelMessages.id}, ${agentSessions.threadRootId}) end`,
				})
				.from(agentTurns)
				.innerJoin(agentSessions, eq(agentSessions.id, agentTurns.sessionId))
				.leftJoin(
					channelMessages,
					eq(channelMessages.id, agentTurns.triggerMessageId),
				)
				.innerJoin(
					channels,
					eq(
						channels.id,
						sql`coalesce(${channelMessages.channelId}, ${agentSessions.channelId})`,
					),
				)
				.where(
					and(
						eq(agentTurns.agentId, agent.id),
						ne(agentTurns.status, "queued"),
						input.cursor
							? sql`(${agentTurns.startedAt}, ${agentTurns.id}) < (select t.started_at, t.id from ${agentTurns} t where t.id = ${input.cursor})`
							: undefined,
						or(
							eq(channels.visibility, "public"),
							exists(
								db
									.select({ one: sql`1` })
									.from(channelMembers)
									.where(
										and(
											eq(channelMembers.channelId, channels.id),
											eq(channelMembers.actorId, userId),
										),
									),
							),
						),
					),
				)
				.orderBy(desc(agentTurns.startedAt), desc(agentTurns.id))
				.limit(ACTIVITY_PAGE_SIZE);
			return {
				turns: rows,
				nextCursor:
					rows.length === ACTIVITY_PAGE_SIZE ? (rows.at(-1)?.id ?? null) : null,
			};
		}),

	create: personProcedure
		.input(
			botFieldsSchema.extend({
				organizationId: z.string().uuid(),
				name: nameSchema,
				description: descriptionSchema,
				avatar: avatarSchema.optional(),
				instructions: z.string().max(8000).nullish(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const membership = await findOrgMembership({
				userId: ctx.session.user.id,
				organizationId: input.organizationId,
			});
			if (!membership) throw agentNotFound();
			if (input.localHostId) {
				await assertOwnHost(
					ctx.session.user.id,
					input.organizationId,
					input.localHostId,
				);
			}
			const [agent] = await db
				.insert(agents)
				.values({
					organizationId: input.organizationId,
					name: input.name,
					description: input.description ?? null,
					avatar: input.avatar ?? randomDevAvatar(),
					instructions: input.instructions ?? null,
					title: input.title ?? null,
					presetId: input.presetId ?? null,
					model: input.model ?? null,
					effort: input.effort ?? null,
					chatColor: input.chatColor ?? null,
					botAvatar:
						input.botAvatar ??
						distinctBotAvatar(
							randomUUID(),
							await orgBotAvatars(input.organizationId),
						),
					botSecrets: input.botSecrets ?? null,
					localHostId: input.localHostId ?? null,
					projectId: input.projectId ?? null,
					createdByUserId: ctx.session.user.id,
				})
				.returning();
			if (!agent) throw agentNotFound();
			announceAgentChanged(agent);
			return agent;
		}),

	/** Opens the caller's own Bot Designer, making it the first time. */
	ensureBotDesigner: personProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.mutation(async ({ ctx, input }) => {
			const membership = await findOrgMembership({
				userId: ctx.session.user.id,
				organizationId: input.organizationId,
			});
			if (!membership) throw agentNotFound();
			return ensureBotDesigner({
				organizationId: input.organizationId,
				userId: ctx.session.user.id,
				botAvatar: async () =>
					distinctBotAvatar(
						randomUUID(),
						await orgBotAvatars(input.organizationId),
					),
			});
		}),

	update: personProcedure
		.input(
			agentIdSchema.merge(botFieldsSchema).extend({
				name: nameSchema.optional(),
				description: descriptionSchema,
				avatar: avatarSchema.optional(),
				instructions: z.string().max(8000).nullish(),
			}),
		)
		.mutation(async ({ ctx, input: { agentId, ...changes } }) => {
			const agent = await loadManagedAgent(ctx.session.user.id, agentId);
			if (changes.localHostId) {
				await assertOwnHost(
					ctx.session.user.id,
					agent.organizationId,
					changes.localHostId,
				);
			}
			const [updated] = await db
				.update(agents)
				.set(changes)
				.where(eq(agents.id, agent.id))
				.returning({ id: agents.id });
			if (!updated) throw agentNotFound();
			announceAgentChanged(agent);
			return updated;
		}),

	/** A paused agent starts no turns until it is resumed. */
	pause: personProcedure
		.input(agentIdSchema)
		.mutation(async ({ ctx, input }) => {
			const agent = await loadManagedAgent(ctx.session.user.id, input.agentId);
			await db
				.update(agents)
				.set({ pausedAt: new Date() })
				.where(and(eq(agents.id, agent.id), isNull(agents.pausedAt)));
			announceAgentChanged(agent);
			return { paused: true };
		}),

	resume: personProcedure
		.input(agentIdSchema)
		.mutation(async ({ ctx, input }) => {
			const agent = await loadManagedAgent(ctx.session.user.id, input.agentId);
			await db
				.update(agents)
				.set({ pausedAt: null })
				.where(eq(agents.id, agent.id));
			announceAgentChanged(agent);
			return { paused: false };
		}),

	/** Revokes everything at once: Melange stops seeing an archived agent's grants. */
	archive: personProcedure
		.input(agentIdSchema)
		.mutation(async ({ ctx, input }) => {
			const agent = await loadManagedAgent(ctx.session.user.id, input.agentId);
			await dbWs.transaction(async (tx) => {
				await tx
					.update(agents)
					.set({ archivedAt: new Date() })
					.where(eq(agents.id, agent.id));
				await tx
					.update(agentTurns)
					.set({ status: "interrupted", settledAt: new Date() })
					.where(
						and(
							eq(agentTurns.agentId, agent.id),
							eq(agentTurns.status, "running"),
						),
					);
			});
			announceAgentChanged(agent);
			return { archived: true };
		}),

	/** The caller's DM room with a Dev, made on first open. */
	openDirectMessage: personProcedure
		.input(agentIdSchema)
		.mutation(async ({ ctx, input }) => {
			const { agent } = await loadAgentAccess(
				ctx.session.user.id,
				input.agentId,
			);
			return ensureDirectMessage(agent, ctx.session.user.id);
		}),

	/** Where the person in a DM reads its live session log. */
	sessionStream: personProcedure
		.input(z.object({ sessionId: z.string().uuid() }))
		.mutation(async ({ ctx, input }) => {
			const session = await loadViewableSession(
				ctx.session.user.id,
				input.sessionId,
			);
			const expiresInSeconds = 15 * 60;
			const ticket = await signAgentSessionTicket(env.AGENT_SESSION_SECRET, {
				sessionId: session.id,
				scope: "read",
				userId: ctx.session.user.id,
				exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
			});
			return {
				url: `${env.REALTIME_URL}/v2/agent-runtime/sessions/${session.id}/stream`,
				baseUrl: `${env.REALTIME_URL}/v2/agent-runtime`,
				ticket,
				expiresInSeconds,
			};
		}),

	interruptTurn: personProcedure
		.input(z.object({ sessionId: z.string().uuid() }))
		.mutation(async ({ ctx, input }) => {
			const session = await loadViewableSession(
				ctx.session.user.id,
				input.sessionId,
			);
			const { interruptTurn } = await agentSession();
			await interruptTurn(await agentTemporal(), session.id);
			return { interrupted: true };
		}),

	/**
	 * The main and task sessions of Devs the person manages, newest first; a
	 * cloud workspace narrows them to that box. A main session holds everything
	 * a Dev was told, so only its creator and org admins look inside.
	 */
	listSessions: personProcedure
		.input(
			z.object({
				organizationId: z.string().uuid().optional(),
				cloudWorkspaceId: z.string().uuid().optional(),
				agentId: z.string().uuid().optional(),
			}),
		)
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			return db
				.select({
					sessionId: agentSessions.id,
					agentId: agents.id,
					agentName: agents.name,
					kind: agentSessions.kind,
					title: tasks.title,
					taskStatus: agentSessions.taskStatus,
					cloudWorkspaceId: agentSessions.cloudWorkspaceId,
					hostId: agentSessions.hostId,
					hostWorkspaceId: agentSessions.hostWorkspaceId,
					role: agentSessions.role,
					taskId: agentSessions.taskId,
					createdAt: agentSessions.createdAt,
					lastActivityAt: agentSessions.lastActivityAt,
					running: sql<boolean>`exists (select 1 from ${agentTurns} where ${agentTurns.sessionId} = ${agentSessions.id} and ${agentTurns.status} = 'running')`,
				})
				.from(agentSessions)
				.innerJoin(agents, eq(agents.id, agentSessions.agentId))
				.leftJoin(tasks, eq(tasks.id, agentSessions.taskId))
				.innerJoin(
					members,
					and(
						eq(members.organizationId, agents.organizationId),
						eq(members.userId, userId),
					),
				)
				.where(
					and(
						input.organizationId
							? eq(agentSessions.organizationId, input.organizationId)
							: undefined,
						inArray(agentSessions.kind, ["main", "task"]),
						isNull(agents.archivedAt),
						or(
							eq(agents.createdByUserId, userId),
							inArray(members.role, ["owner", "admin"]),
						),
						input.cloudWorkspaceId
							? eq(agentSessions.cloudWorkspaceId, input.cloudWorkspaceId)
							: undefined,
						input.agentId
							? eq(agentSessions.agentId, input.agentId)
							: undefined,
					),
				)
				.orderBy(desc(agentSessions.lastActivityAt));
		}),

	/** The Dev's main session, made on first use, for people who manage it to chat in. */
	mainSession: personProcedure
		.input(agentIdSchema)
		.mutation(async ({ ctx, input }) => {
			const agent = await loadManagedAgent(ctx.session.user.id, input.agentId);
			return { sessionId: await ensureMainSession(agent) };
		}),

	/** A message in a session the person already has open, as chat sends it. */
	promptSession: personProcedure
		.input(
			z.object({
				sessionId: z.string().uuid(),
				promptId: z.string().min(1).max(200),
				text: z.string().trim().min(1).max(MAX_PROMPT_CHARS),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const session = await loadViewableSession(userId, input.sessionId);
			const [agent] = await db
				.select({ id: agents.id, organizationId: agents.organizationId })
				.from(agents)
				.where(eq(agents.id, session.agentId))
				.limit(1);
			if (!agent) throw agentNotFound();
			const turn = await submitPrompt({
				agent,
				sessionId: session.id,
				actingUserId: userId,
				promptId: input.promptId,
				text: eventText({
					from: ctx.session.user.name,
					where: "the session view",
					replyTo: null,
					body: input.text,
				}),
				reason: "direct_message",
			});
			return { sessionId: session.id, ...turn };
		}),

	/** One turn's outcome, for a caller that sent a prompt and reads the answer later. */
	turn: personProcedure
		.input(z.object({ turnId: z.string().uuid() }))
		.query(async ({ ctx, input }) => {
			const [turn] = await db
				.select({
					id: agentTurns.id,
					sessionId: agentTurns.sessionId,
					status: agentTurns.status,
					reply: agentTurns.reply,
					errorCode: agentTurns.errorCode,
					startedAt: agentTurns.startedAt,
					settledAt: agentTurns.settledAt,
				})
				.from(agentTurns)
				.where(eq(agentTurns.id, input.turnId))
				.limit(1);
			if (!turn) throw agentNotFound();
			await loadViewableSession(ctx.session.user.id, turn.sessionId);
			return turn;
		}),

	addMemory: personProcedure
		.input(
			agentIdSchema.extend({ content: z.string().trim().min(1).max(4_000) }),
		)
		.mutation(async ({ ctx, input }) => {
			const agent = await loadManagedAgent(ctx.session.user.id, input.agentId);
			const [memory] = await db
				.insert(agentMemories)
				.values({
					organizationId: agent.organizationId,
					agentId: agent.id,
					content: input.content,
				})
				.returning({ id: agentMemories.id });
			if (!memory) throw agentNotFound();
			return memory;
		}),

	/** A Dev's notes, newest first; `query` filters by text. Notes can hold anything it was told, so only managers read them. */
	memories: personProcedure
		.input(
			agentIdSchema.extend({ query: z.string().trim().max(200).optional() }),
		)
		.query(async ({ ctx, input }) => {
			const agent = await loadManagedAgent(ctx.session.user.id, input.agentId);
			return db
				.select({
					id: agentMemories.id,
					content: agentMemories.content,
					createdAt: agentMemories.createdAt,
				})
				.from(agentMemories)
				.where(
					and(
						eq(agentMemories.agentId, agent.id),
						input.query
							? ilike(
									agentMemories.content,
									`%${escapeLikePattern(input.query)}%`,
								)
							: undefined,
					),
				)
				.orderBy(desc(agentMemories.createdAt))
				.limit(MAX_MEMORIES);
		}),
} satisfies TRPCRouterRecord;

async function orgBotAvatars(organizationId: string): Promise<BotAvatar[]> {
	const rows = await db
		.select({ botAvatar: agents.botAvatar })
		.from(agents)
		.where(
			and(eq(agents.organizationId, organizationId), isNull(agents.archivedAt)),
		);
	return rows.flatMap((row) => parseBotAvatar(row.botAvatar) ?? []);
}

/**
 * Gives every bot whose avatar predates the distinct hue set a stored one, oldest first, each
 * as far from the others as the picker can. Runs once per bot: the stored avatar then passes.
 */
async function assignDistinctAvatars<
	T extends { id: string; botAvatar: unknown },
>(rows: T[]): Promise<T[]> {
	const parsed = rows.map((row) => parseBotAvatar(row.botAvatar));
	if (parsed.every(hasDistinctHue)) return rows;
	const taken = parsed.filter((avatar): avatar is BotAvatar =>
		hasDistinctHue(avatar),
	);
	const result: T[] = [];
	for (const [index, row] of rows.entries()) {
		const current = parsed[index];
		if (hasDistinctHue(current)) {
			result.push(row);
			continue;
		}
		const botAvatar = distinctBotAvatar(row.id, taken);
		taken.push(botAvatar);
		await db.update(agents).set({ botAvatar }).where(eq(agents.id, row.id));
		result.push({ ...row, botAvatar });
	}
	return result;
}

/** Local workers run code on a machine, so only a host the person themselves uses may be chosen. */
async function assertOwnHost(
	userId: string,
	organizationId: string,
	hostId: string,
) {
	const [own] = await db
		.select({ hostId: v2UsersHosts.hostId })
		.from(v2UsersHosts)
		.where(
			and(
				eq(v2UsersHosts.userId, userId),
				eq(v2UsersHosts.organizationId, organizationId),
				eq(v2UsersHosts.hostId, hostId),
			),
		)
		.limit(1);
	if (!own) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Pick one of your own machines for local workers.",
		});
	}
}

/** A Dev's main or task session, for the people who manage the Dev; anything else reads as not found. */
async function loadViewableSession(userId: string, sessionId: string) {
	const [session] = await db
		.select({ id: agentSessions.id, agentId: agentSessions.agentId })
		.from(agentSessions)
		.where(
			and(
				eq(agentSessions.id, sessionId),
				inArray(agentSessions.kind, ["main", "task"]),
			),
		)
		.limit(1);
	if (!session) throw agentNotFound();
	const { canManage } = await loadAgentAccess(userId, session.agentId);
	if (!canManage) throw agentNotFound();
	return session;
}
