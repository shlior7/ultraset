import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { getApiUrl, resolveOrganizationId } from "../../../lib/config";
import { pluginMcpHeaders } from "../../../lib/plugins/mcp-client";

export default command({
	description:
		"Serve a Paradev MCP endpoint over stdio, for agents that cannot run a headers helper (Gemini CLI, agy)",
	audience: "public",
	hidden: true,
	sandbox: false,
	args: [
		positional("url").desc(
			"MCP URL to forward to (default: the Paradev MCP server)",
		),
	],
	options: {},
	run: async ({ ctx, args, signal }) => {
		const url = new URL(
			(args.url as string | undefined) ?? `${getApiUrl()}/mcp`,
		);
		// shortcut: headers are read once per process, so a token that expires mid-session fails until the agent restarts the server.
		const upstream = new StreamableHTTPClientTransport(url, {
			requestInit: {
				headers: pluginMcpHeaders(
					ctx.bearer,
					resolveOrganizationId(ctx.config),
				),
			},
		});
		const local = new StdioServerTransport();
		const closed = new Promise<void>((resolve) => {
			local.onclose = resolve;
			upstream.onclose = resolve;
			signal?.addEventListener("abort", () => resolve());
		});
		local.onmessage = (message) => {
			upstream.send(message).catch((error: unknown) => {
				process.stderr.write(`[paradev mcp serve] ${String(error)}\n`);
			});
		};
		upstream.onmessage = (message) => void local.send(message);
		upstream.onerror = (error) => {
			if (error.name === "AbortError") return;
			process.stderr.write(`[paradev mcp serve] ${error.message}\n`);
		};
		await upstream.start();
		await local.start();
		await closed;
		await Promise.allSettled([upstream.close(), local.close()]);
		// stdout carried the protocol; printing anything now would corrupt it.
		return { raw: "" };
	},
});
