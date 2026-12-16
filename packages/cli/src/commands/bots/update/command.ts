import { boolean, positional, string } from "@superset/cli-framework";
import { botsUpdate } from "@superset/tools/operations/bots/update";
import { command } from "../../../lib/command";
import { createCliToolContext, runOperation } from "../../../lib/tool-context";

export default command({
	description: "Change a bot's settings, or pause or resume it",
	args: [positional("botId").required().desc("Bot id")],
	options: {
		name: string().desc("Bot name"),
		title: string().desc("One-line role"),
		description: string().desc("What the bot is for (up to 2,000 characters)"),
		instructions: string().desc("Standing instructions"),
		agent: string().desc("Agent it runs on: claude, codex, agy, gemini..."),
		model: string().desc("Model id"),
		effort: string().desc("Reasoning effort"),
		project: string().desc("Project id the bot belongs to"),
		hostId: string().desc("Your machine its workers run on (default: cloud)"),
		pause: boolean().desc("Pause the bot"),
		resume: boolean().desc("Resume the bot"),
	},
	run: ({ ctx, args, options }) =>
		runOperation(
			botsUpdate,
			{
				botId: args.botId as string,
				name: options.name,
				title: options.title,
				description: options.description,
				instructions: options.instructions,
				agent: options.agent,
				model: options.model,
				effort: options.effort,
				projectId: options.project,
				localHostId: options.hostId,
				paused: options.pause ? true : options.resume ? false : undefined,
			},
			createCliToolContext(ctx, { host: undefined, local: undefined }),
		),
});
