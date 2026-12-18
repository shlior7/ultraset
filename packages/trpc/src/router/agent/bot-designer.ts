import { db } from "@superset/db/client";
import { agentRoutines, agents, type SelectAgent } from "@superset/db/schema";
import type { BotAvatar } from "@superset/shared/bot-avatar";
import { randomDevAvatar } from "@superset/shared/dev-avatar";
import { and, eq, isNotNull } from "drizzle-orm";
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
 * The person's own Bot Designer, made the first time they open it with its
 * healthcheck routines paused in their DM. Each person gets their own, so its
 * chat, memory and routines are theirs alone.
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
	const existing = await findBotDesigner(organizationId, userId);
	if (!existing) {
		return insertBotDesigner(organizationId, userId, await botAvatar());
	}
	if (!existing.archivedAt) return existing;
	const [restored] = await db
		.update(agents)
		.set({ archivedAt: null })
		.where(eq(agents.id, existing.id))
		.returning();
	if (!restored) return existing;
	announceAgentChanged(restored);
	return restored;
}

async function findBotDesigner(organizationId: string, userId: string) {
	const [designer] = await db
		.select()
		.from(agents)
		.where(
			and(
				eq(agents.organizationId, organizationId),
				eq(agents.createdByUserId, userId),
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
			target: [
				agents.organizationId,
				agents.createdByUserId,
				agents.builtinKey,
			],
			where: isNotNull(agents.builtinKey),
		})
		.returning();
	if (!inserted) {
		const raced = await findBotDesigner(organizationId, userId);
		if (!raced)
			throw new Error("Bot Designer insert conflicted but none found");
		return raced;
	}
	await insertHealthcheckRoutines(inserted, userId);
	announceAgentChanged(inserted);
	return inserted;
}

// Only with a new designer: a routine the person later renames or deletes stays that way.
async function insertHealthcheckRoutines(
	designer: SelectAgent,
	userId: string,
) {
	const { channelId } = await ensureDirectMessage(designer, userId);
	const today = new Date().toISOString().slice(0, 10);
	await db.insert(agentRoutines).values(
		BOT_DESIGNER_ROUTINES.map((routine) => ({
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
}
