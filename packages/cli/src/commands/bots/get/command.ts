import { positional } from "@superset/cli-framework";
import { botsGet } from "@superset/tools/operations/bots/get";
import { command } from "../../../lib/command";
import { createCliToolContext, runOperation } from "../../../lib/tool-context";

export default command({
	description: "Read a bot: settings, instructions and workers",
	args: [positional("botId").required().desc("Bot id")],
	run: ({ ctx, args }) =>
		runOperation(
			botsGet,
			{ botId: args.botId as string },
			createCliToolContext(ctx, { host: undefined, local: undefined }),
		),
});
