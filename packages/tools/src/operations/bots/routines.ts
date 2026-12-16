import { z } from "zod";
import { defineOperation } from "../../operation";
import { botIdInput } from "./view";

const scheduleInput = z
	.object({
		start: z
			.string()
			.datetime({ offset: true })
			.describe("First run, ISO 8601 with offset."),
		repeat: z
			.string()
			.min(1)
			.max(500)
			.nullable()
			.describe(
				"RRULE, e.g. FREQ=WEEKLY;BYDAY=MO. Null runs once. At most hourly.",
			),
		timezone: z
			.string()
			.min(1)
			.max(64)
			.describe("IANA zone, e.g. Asia/Jerusalem."),
	})
	.describe("When it runs.");

const toSchedule = (schedule: z.infer<typeof scheduleInput>) => ({
	dtstart: schedule.start,
	rrule: schedule.repeat,
	timezone: schedule.timezone,
});

interface StoredRoutine {
	id: string;
	title: string;
	prompt: string;
	schedule: { dtstart: string; rrule: string | null; timezone: string } | null;
	enabled: boolean;
	nextRunAt: Date | string | null;
	lastRunAt: Date | string | null;
}

const routineView = (routine: StoredRoutine) => ({
	id: routine.id,
	title: routine.title,
	prompt: routine.prompt,
	schedule: routine.schedule
		? {
				start: routine.schedule.dtstart,
				repeat: routine.schedule.rrule,
				timezone: routine.schedule.timezone,
			}
		: null,
	enabled: routine.enabled,
	nextRunAt: routine.nextRunAt,
	lastRunAt: routine.lastRunAt,
});

export const botsRoutinesList = defineOperation({
	name: "bots_routines_list",
	cli: ["bots", "routines", "list"],
	title: "List bot routines",
	description:
		"List a bot's routines, newest first: title, prompt, schedule, whether it is on, and its next and last run.",
	annotations: {
		readOnlyHint: true,
		destructiveHint: false,
		openWorldHint: false,
	},
	input: z.object({ botId: botIdInput }),
	async run(input, ctx) {
		const rows = await ctx.api.agentRoutine.list.query({
			agentId: input.botId,
		});
		return { routines: rows.map(routineView) };
	},
	summary: (output) => `${output.routines.length} routine(s)`,
});

export const botsRoutinesCreate = defineOperation({
	name: "bots_routines_create",
	cli: ["bots", "routines", "create"],
	title: "Create bot routine",
	description:
		"Give a bot a scheduled routine: at each run it gets the prompt in its main thread and answers in your direct messages with it. Use the coarsest schedule that is useful and tell it to stay quiet when there is nothing to report. Pass enabled false to install it paused. List the routines after to confirm.",
	annotations: {
		readOnlyHint: false,
		destructiveHint: false,
		openWorldHint: false,
	},
	input: z.object({
		botId: botIdInput,
		title: z.string().trim().min(1).max(120).describe("Short name."),
		prompt: z
			.string()
			.trim()
			.min(1)
			.max(4000)
			.describe("What the bot is told at each run."),
		schedule: scheduleInput,
		enabled: z.boolean().default(true).describe("false installs it paused."),
	}),
	async run(input, ctx) {
		const routine = await ctx.api.agentRoutine.create.mutate({
			agentId: input.botId,
			title: input.title,
			prompt: input.prompt,
			schedule: toSchedule(input.schedule),
			enabled: input.enabled,
		});
		return routineView(routine);
	},
	summary: (routine) =>
		`Created routine ${routine.title}${routine.enabled ? "" : " (paused)"}`,
});

export const botsRoutinesUpdate = defineOperation({
	name: "bots_routines_update",
	cli: ["bots", "routines", "update"],
	title: "Update bot routine",
	description:
		"Change a routine's title, prompt or schedule, or turn it on or off. Only fields you pass change.",
	annotations: {
		readOnlyHint: false,
		destructiveHint: false,
		openWorldHint: false,
		idempotentHint: true,
	},
	input: z.object({
		botId: botIdInput,
		routineId: z
			.string()
			.uuid()
			.describe("Routine id, from bots_routines_list."),
		title: z.string().trim().min(1).max(120).optional(),
		prompt: z.string().trim().min(1).max(4000).optional(),
		schedule: scheduleInput.nullable().optional(),
		enabled: z.boolean().optional(),
	}),
	async run({ botId, routineId, schedule, ...changes }, ctx) {
		await ctx.api.agentRoutine.update.mutate({
			routineId,
			...changes,
			...(schedule !== undefined
				? { schedule: schedule ? toSchedule(schedule) : null }
				: {}),
		});
		const rows = await ctx.api.agentRoutine.list.query({ agentId: botId });
		const routine = rows.find((row) => row.id === routineId);
		if (!routine) throw new Error("That routine is not one of this bot's.");
		return routineView(routine);
	},
	summary: (routine) => `Updated routine ${routine.title}`,
});
