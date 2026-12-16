import { positional } from "@superset/cli-framework";
import { botsReadReply } from "@superset/tools/operations/bots/read-reply";
import { command } from "../../../lib/command";
import { createCliToolContext, runOperation } from "../../../lib/tool-context";

export default command({
	description: "Read a bot's reply to a message you sent",
	args: [
		positional("botId").required().desc("Bot id"),
		positional("turnId").required().desc("Turn id from bots send"),
	],
	run: ({ ctx, args }) =>
		runOperation(
			botsReadReply,
			{ botId: args.botId as string, turnId: args.turnId as string },
			createCliToolContext(ctx, { host: undefined, local: undefined }),
		),
});
