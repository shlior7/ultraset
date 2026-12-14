import path from "node:path";
import type { PluginMcpServerConfig } from "@superset/shared/plugins";
import { readPublicEnv } from "@superset/shared/public-env";
import { getBinDir } from "./paths";

/**
 * The managed shim rather than a bare `superset`: the agent runs this in its own
 * environment, which need not carry our bin dir on PATH. Absent on a cloud box —
 * the firewall adds a credential there and the CLI's own bearer is empty, so a
 * helper would print `Bearer ` and fail every call.
 */
export function mcpHeadersHelperCommand(): string | undefined {
	if (readPublicEnv("SANDBOX_WORKSPACE_ID")) return undefined;
	return `${path.join(getBinDir(), "superset")} auth mcp-headers`;
}

/**
 * Paradev's own MCP server (bots, workspaces, tasks...) for every agent, as the CLI's
 * stdio bridge so it reaches whichever API the CLI is signed in to. None on a cloud box,
 * for the same reason as the headers helper.
 */
export function paradevMcpServer(): Record<string, PluginMcpServerConfig> {
	if (readPublicEnv("SANDBOX_WORKSPACE_ID")) return {};
	return {
		paradev: {
			command: path.join(getBinDir(), "superset"),
			args: ["mcp", "serve"],
		},
	};
}
