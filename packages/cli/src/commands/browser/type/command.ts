import { string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { resolveBrowserTarget } from "../shared";

export default command({
	description:
		"Type text into a field of a browser pane as real input, replacing what is there",
	options: {
		workspace: string().required().desc("Workspace ID"),
		host: string().desc("Host the workspace lives on (default: this machine)"),
		pane: string().required().desc("Pane ID (from `paradev browser list`)"),
		selector: string().required().desc("CSS selector of the field"),
		text: string().required().desc("Text to type"),
	},
	run: async ({ ctx, options }) => {
		const { client } = await resolveBrowserTarget(ctx, options);
		const result = await client.browser.type.mutate({
			workspaceId: options.workspace,
			paneId: options.pane,
			selector: options.selector,
			text: options.text,
		});
		return { data: result, message: `Typed into ${options.selector}` };
	},
});
