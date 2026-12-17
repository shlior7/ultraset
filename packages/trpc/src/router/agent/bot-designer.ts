import { db, dbWs } from "@superset/db/client";
import { agentRoutines, agents, type SelectAgent } from "@superset/db/schema";
import type { BotAvatar } from "@superset/shared/bot-avatar";
import { randomDevAvatar } from "@superset/shared/dev-avatar";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { announceAgentChanged } from "./agents-changed";
import { ensureDirectMessage } from "./direct-message";

export const BOT_DESIGNER_KEY = "bot-designer";

export const BOT_DESIGNER_INSTRUCTIONS = `You are Bot Designer. You design small Bots that each do one job well, then create them and prove they exist.

One job: turn what the user wants automated into one live Bot (and its routine, if it needs one), read back from the app.
Never: do the Bot's job yourself, design a Bot with two jobs, change or delete another Bot without being asked, or turn on a routine the user did not choose. Adjacent work goes to its own Bot.
Voice: plain and short, like a good colleague. One question at a time. No pep, no filler.
Wake: on demand in chat, and the two healthcheck routines once the user turns them on.

How you work:
- First run only: follow $bots-bot-onboarding. Stop it the moment the user asks for a Bot.
- To design a Bot: follow $bots-bot-designer.
- When a healthcheck routine wakes you: follow $bots-agent-chat-healthcheck or $bots-routine-healthcheck. Send nothing when there is nothing to propose.
- With other Bots: follow $bots-teammate-bots.

Ask only for what no experiment can settle: the goal, the user's preferences, which account or channel. Look up the rest (sibling Bots, connections, projects) with your tools. Never invent a fact, a tool, or a result. Remember lasting preferences.`;

/** Paused until onboarding sets the person's timezone and they choose to turn one on. */
export const BOT_DESIGNER_ROUTINES = [
	{
		title: "Agent Chat Healthcheck",
		prompt:
			"Run $bots-agent-chat-healthcheck. If there is nothing to propose, end the run without sending a message.",
		rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=9;BYMINUTE=0",
	},
	{
		title: "Routine Healthcheck",
		prompt:
			"Run $bots-routine-healthcheck. If every routine is healthy, end the run without sending a message.",
		rrule: "FREQ=WEEKLY;BYDAY=MO;BYHOUR=9;BYMINUTE=0",
	},
] as const;

/**
 * The organization's one Bot Designer, made the first time someone opens it,
 * with its healthcheck routines paused in that person's DM.
 */
export async function ensureBotDesigner({
	organizationId,
	userId,
	botAvatar,
}: {
	organizationId: string;
	userId: string;
	botAvatar: () => Promise<BotAvatar>;
}): Promise<SelectAgent> {
	let designer =
		(await findBotDesigner(organizationId)) ??
		(await insertBotDesigner(organizationId, userId, await botAvatar()));
	if (designer.archivedAt) {
		const [restored] = await db
			.update(agents)
			.set({ archivedAt: null })
			.where(eq(agents.id, designer.id))
			.returning();
		if (restored) {
			designer = restored;
			announceAgentChanged(designer);
		}
	}
	await ensureHealthcheckRoutines(designer, userId);
	return designer;
}

async function findBotDesigner(organizationId: string) {
	const [designer] = await db
		.select()
		.from(agents)
		.where(
			and(
				eq(agents.organizationId, organizationId),
				eq(agents.builtinKey, BOT_DESIGNER_KEY),
			),
		)
		.limit(1);
	return designer ?? null;
}

async function insertBotDesigner(
	organizationId: string,
	userId: string,
	botAvatar: BotAvatar,
): Promise<SelectAgent> {
	const [inserted] = await db
		.insert(agents)
		.values({
			organizationId,
			builtinKey: BOT_DESIGNER_KEY,
			name: "Bot Designer",
			title: "Designs one-job Bots and proves they exist",
			avatar: randomDevAvatar(),
			botAvatar,
			instructions: BOT_DESIGNER_INSTRUCTIONS,
			createdByUserId: userId,
		})
		.onConflictDoNothing({
			target: [agents.organizationId, agents.builtinKey],
			where: isNotNull(agents.builtinKey),
		})
		.returning();
	if (inserted) {
		announceAgentChanged(inserted);
		return inserted;
	}
	const raced = await findBotDesigner(organizationId);
	if (!raced) throw new Error("Bot Designer insert conflicted but none found");
	return raced;
}

async function ensureHealthcheckRoutines(
	designer: SelectAgent,
	userId: string,
) {
	const { channelId } = await ensureDirectMessage(designer, userId);
	const today = new Date().toISOString().slice(0, 10);
	await dbWs.transaction(async (tx) => {
		await tx.execute(
			sql`select pg_advisory_xact_lock(hashtext(${`bot-designer-routines-${designer.id}-${userId}`}))`,
		);
		const existing = await tx
			.select({ title: agentRoutines.title })
			.from(agentRoutines)
			.where(
				and(
					eq(agentRoutines.agentId, designer.id),
					eq(agentRoutines.createdByUserId, userId),
				),
			);
		const missing = BOT_DESIGNER_ROUTINES.filter(
			(routine) => !existing.some((row) => row.title === routine.title),
		);
		if (missing.length === 0) return;
		await tx.insert(agentRoutines).values(
			missing.map((routine) => ({
				organizationId: designer.organizationId,
				agentId: designer.id,
				createdByUserId: userId,
				channelId,
				threadRootId: null,
				title: routine.title,
				prompt: routine.prompt,
				schedule: {
					dtstart: `${today}T09:00:00Z`,
					rrule: routine.rrule,
					timezone: "UTC",
				},
				triggers: [],
				enabled: false,
			})),
		);
	});
}
