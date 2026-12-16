import { positional, string } from "@superset/cli-framework";
import { botsInterrupt } from "@superset/tools/operations/bots/interrupt";
import { command } from "../../../lib/command";
import { createCliToolContext, runOperation } from "../../../lib/tool-context";

export default command({
	description: "Stop a bot's running work (main thread and workers)",
	args: [positional("botId").required().desc("Bot id")],
	options: { session: string().desc("Stop only this session id") },
	run: ({ ctx, args, options }) =>
		runOperation(
			botsInterrupt,
			{ botId: args.botId as string, sessionId: options.session },
			createCliToolContext(ctx, { host: undefined, local: undefined }),
		),
});
