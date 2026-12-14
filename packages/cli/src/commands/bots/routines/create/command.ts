import { boolean, positional, string } from "@superset/cli-framework";
import { botsRoutinesCreate } from "@superset/tools/operations/bots/routines";
import { command } from "../../../../lib/command";
import {
	createCliToolContext,
	runOperation,
} from "../../../../lib/tool-context";

export default command({
	description: "Give a bot a scheduled routine",
	args: [positional("botId").required().desc("Bot id")],
	options: {
		title: string().required().desc("Short name"),
		prompt: string().required().desc("What the bot is told at each run"),
		start: string().desc("First run, ISO 8601 with offset"),
		repeat: string().desc(
			"RRULE, e.g. FREQ=WEEKLY;BYDAY=MO (omit to run once)",
		),
		timezone: string().desc("IANA time zone (default: this machine's)"),
		paused: boolean().desc("Install it paused"),
	},
	run: ({ ctx, args, options }) =>
		runOperation(
			botsRoutinesCreate,
			{
				botId: args.botId as string,
				title: options.title,
				prompt: options.prompt,
				schedule: {
					start: options.start ?? new Date().toISOString(),
					repeat: options.repeat ?? null,
					timezone:
						options.timezone ??
						Intl.DateTimeFormat().resolvedOptions().timeZone,
				},
				enabled: !options.paused,
			},
			createCliToolContext(ctx, { host: undefined, local: undefined }),
		),
});
