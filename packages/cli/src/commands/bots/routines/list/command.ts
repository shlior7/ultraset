import { positional } from "@superset/cli-framework";
import { botsRoutinesList } from "@superset/tools/operations/bots/routines";
import { command } from "../../../../lib/command";
import {
	createCliToolContext,
	runOperation,
} from "../../../../lib/tool-context";

export default command({
	description: "List a bot's routines",
	args: [positional("botId").required().desc("Bot id")],
	run: async ({ ctx, args }) => {
		const { data } = await runOperation(
			botsRoutinesList,
			{ botId: args.botId as string },
			createCliToolContext(ctx, { host: undefined, local: undefined }),
		);
		return data.routines;
	},
});
