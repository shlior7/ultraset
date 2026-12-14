import { positional, string } from "@superset/cli-framework";
import { botsMemoriesSearch } from "@superset/tools/operations/bots/memories";
import { command } from "../../../../lib/command";
import {
	createCliToolContext,
	runOperation,
} from "../../../../lib/tool-context";

export default command({
	description: "Read a bot's memory, newest first",
	args: [positional("botId").required().desc("Bot id")],
	options: { query: string().desc("Text to look for") },
	run: async ({ ctx, args, options }) => {
		const { data } = await runOperation(
			botsMemoriesSearch,
			{ botId: args.botId as string, query: options.query },
			createCliToolContext(ctx, { host: undefined, local: undefined }),
		);
		return data.memories;
	},
});
