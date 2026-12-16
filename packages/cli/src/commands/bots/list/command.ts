import { boolean, string, table } from "@superset/cli-framework";
import { botsList } from "@superset/tools/operations/bots/list";
import { command } from "../../../lib/command";
import { createCliToolContext, runOperation } from "../../../lib/tool-context";

export default command({
	description: "List bots in the organization",
	options: {
		project: string().desc("Only bots of this project id"),
		active: boolean().desc("Leave out paused bots"),
	},
	run: async ({ ctx, options }) => {
		const { data } = await runOperation(
			botsList,
			{ projectId: options.project, includePaused: !options.active },
			createCliToolContext(ctx, { host: undefined, local: undefined }),
		);
		return data.bots;
	},
	display: (data) =>
		table(
			(data as Record<string, unknown>[]).map((bot) => ({
				...bot,
				agent: bot.agent ?? "pdev",
				state: bot.paused ? "paused" : bot.working ? "working" : "idle",
			})),
			["name", "title", "agent", "state", "id"],
			["NAME", "TITLE", "AGENT", "STATE", "ID"],
		),
});
