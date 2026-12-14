import { positional, string } from "@superset/cli-framework";
import { botsMemoriesAdd } from "@superset/tools/operations/bots/memories";
import { command } from "../../../../lib/command";
import {
	createCliToolContext,
	runOperation,
} from "../../../../lib/tool-context";

export default command({
	description: "Add a note to a bot's memory",
	args: [positional("botId").required().desc("Bot id")],
	options: { content: string().required().desc("The note") },
	run: ({ ctx, args, options }) =>
		runOperation(
			botsMemoriesAdd,
			{ botId: args.botId as string, content: options.content },
			createCliToolContext(ctx, { host: undefined, local: undefined }),
		),
});
