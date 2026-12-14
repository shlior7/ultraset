import { string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { resolveBrowserTarget } from "../shared";

export default command({
	description:
		"Click an element in a browser pane. Pass --consequential for a purchase, send or delete: the user is asked first",
	options: {
		workspace: string().required().desc("Workspace ID"),
		host: string().desc("Host the workspace lives on (default: this machine)"),
		pane: string().required().desc("Pane ID (from `paradev browser list`)"),
		selector: string().required().desc("CSS selector of the element"),
		consequential: string().desc(
			'What the click does, asked of the user first, e.g. "place the order"',
		),
	},
	run: async ({ ctx, options }) => {
		const { client } = await resolveBrowserTarget(ctx, options);
		const result = await client.browser.click.mutate({
			workspaceId: options.workspace,
			paneId: options.pane,
			selector: options.selector,
			consequential: options.consequential,
		});
		return { data: result, message: `Clicked ${options.selector}` };
	},
});
