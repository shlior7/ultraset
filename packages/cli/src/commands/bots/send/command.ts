import { positional, string } from "@superset/cli-framework";
import { botsSendMessage } from "@superset/tools/operations/bots/send-message";
import { command } from "../../../lib/command";
import { createCliToolContext, runOperation } from "../../../lib/tool-context";

export default command({
	description: "Send a message to a bot's main thread (does not wait)",
	args: [positional("botId").required().desc("Bot id")],
	options: {
		text: string().required().desc("The message"),
		promptId: string().desc("Id that makes a resend run once"),
	},
	run: ({ ctx, args, options }) =>
		runOperation(
			botsSendMessage,
			{
				botId: args.botId as string,
				text: options.text,
				promptId: options.promptId,
			},
			createCliToolContext(ctx, { host: undefined, local: undefined }),
		),
});
