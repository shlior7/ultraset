import { string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { resolveBrowserTarget } from "../shared";

export default command({
	description:
		"Type a bot's vault secret into a field. The app reads it and checks the page's site; the value is never printed",
	options: {
		workspace: string().required().desc("Workspace ID"),
		host: string().desc("Host the workspace lives on (default: this machine)"),
		pane: string().required().desc("Pane ID (from `paradev browser list`)"),
		bot: string().required().desc("Bot ID whose secret allowlist to use"),
		secret: string().required().desc("Secret name from the bot's settings"),
		selector: string().required().desc("CSS selector of the field"),
	},
	run: async ({ ctx, options }) => {
		const { client } = await resolveBrowserTarget(ctx, options);
		const result = await client.browser.fillSecret.mutate({
			workspaceId: options.workspace,
			paneId: options.pane,
			botId: options.bot,
			secret: options.secret,
			selector: options.selector,
		});
		return {
			data: result,
			message: `Filled ${options.selector} with "${options.secret}" on ${result.origin}`,
		};
	},
});
