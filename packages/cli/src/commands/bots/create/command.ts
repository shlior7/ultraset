import { string } from "@superset/cli-framework";
import { botsCreate } from "@superset/tools/operations/bots/create";
import { command } from "../../../lib/command";
import { createCliToolContext, runOperation } from "../../../lib/tool-context";

export default command({
	description: "Create a bot",
	options: {
		name: string().required().desc("Bot name"),
		title: string().desc("One-line role"),
		description: string().desc("What the bot is for (up to 2,000 characters)"),
		instructions: string().desc("Standing instructions"),
		agent: string().desc("Agent it runs on: claude, codex, agy, gemini..."),
		model: string().desc("Model id"),
		effort: string().desc("Reasoning effort"),
		project: string().desc("Project id the bot belongs to"),
		hostId: string().desc("Your machine its workers run on (default: cloud)"),
	},
	run: ({ ctx, options }) =>
		runOperation(
			botsCreate,
			{
				name: options.name,
				title: options.title,
				description: options.description,
				instructions: options.instructions,
				agent: options.agent,
				model: options.model,
				effort: options.effort,
				projectId: options.project,
				localHostId: options.hostId,
			},
			createCliToolContext(ctx, { host: undefined, local: undefined }),
		),
});
