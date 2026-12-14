import { boolean, positional, string } from "@superset/cli-framework";
import { botsRoutinesUpdate } from "@superset/tools/operations/bots/routines";
import { command } from "../../../../lib/command";
import {
	createCliToolContext,
	runOperation,
} from "../../../../lib/tool-context";

export default command({
	description: "Change a bot routine, or turn it on or off",
	args: [
		positional("botId").required().desc("Bot id"),
		positional("routineId").required().desc("Routine id"),
	],
	options: {
		title: string().desc("Short name"),
		prompt: string().desc("What the bot is told at each run"),
		start: string().desc("First run, ISO 8601 with offset"),
		repeat: string().desc(
			"RRULE, e.g. FREQ=WEEKLY;BYDAY=MO (omit to run once)",
		),
		timezone: string().desc("IANA time zone (default: this machine's)"),
		enable: boolean().desc("Turn it on"),
		disable: boolean().desc("Turn it off"),
	},
	run: ({ ctx, args, options }) =>
		runOperation(
			botsRoutinesUpdate,
			{
				botId: args.botId as string,
				routineId: args.routineId as string,
				title: options.title,
				prompt: options.prompt,
				schedule: options.start
					? {
							start: options.start,
							repeat: options.repeat ?? null,
							timezone:
								options.timezone ??
								Intl.DateTimeFormat().resolvedOptions().timeZone,
						}
					: undefined,
				enabled: options.enable ? true : options.disable ? false : undefined,
			},
			createCliToolContext(ctx, { host: undefined, local: undefined }),
		),
});
