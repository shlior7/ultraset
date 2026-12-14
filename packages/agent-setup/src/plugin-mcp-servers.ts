import { desiredPluginMcpServers } from "@superset/shared/plugins";
import { readEnabledPlugins } from "./installed-plugins";
import {
	type SyncManagedMcpServersOptions,
	syncManagedMcpServers,
} from "./managed-mcp-servers";
import {
	mcpHeadersHelperCommand,
	paradevMcpServer,
} from "./plugin-connections";

/** Every MCP server provisioning materializes: Paradev's own, then the enabled plugins'. */
export function desiredManagedMcpServers(
	enabled: Parameters<typeof desiredPluginMcpServers>[0],
) {
	return {
		...paradevMcpServer(),
		...desiredPluginMcpServers(enabled, {
			headersHelper: mcpHeadersHelperCommand(),
		}),
	};
}

export function syncPluginMcpServers(
	options: SyncManagedMcpServersOptions = {},
): {
	servers: number;
	error: string | null;
} {
	if (process.env.NODE_ENV === "development")
		return { servers: 0, error: null };
	const enabled = readEnabledPlugins();
	// An unreadable ledger is not an empty one; syncing an empty desired set
	// would reap every managed server.
	if (!enabled)
		return { servers: 0, error: "installed_plugins.json is unreadable" };
	const desired = desiredManagedMcpServers(enabled);
	try {
		syncManagedMcpServers(desired, options);
	} catch (error) {
		// A config linked into a read-only store (Nix home-manager and friends)
		// fails here by design. The skills are already materialized and the plugin
		// is installed, so this is reported, not thrown.
		return {
			servers: 0,
			error: error instanceof Error ? error.message : String(error),
		};
	}
	return { servers: Object.keys(desired).length, error: null };
}
