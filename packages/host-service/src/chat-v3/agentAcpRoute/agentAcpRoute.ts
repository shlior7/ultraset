import { randomUUID } from "node:crypto";
import type { NodeWebSocket } from "@hono/node-ws";
import { spawnAcpTransport } from "@superset/chat-runtime/acp-client";
import type { Hono } from "hono";
import type { HostDb } from "../../db";
import { acpHarnessForPreset } from "../acpCatalogue";
import { resolveAcpLaunch } from "../acpLaunch";

export const AGENT_ACP_PATH = "/agent-acp";

/**
 * Runs a registry agent (codex, agy, gemini...) in a workspace and pipes its ACP JSON-RPC lines
 * over the socket, so a bot turn elsewhere can drive it as if it were local.
 */
export function registerAgentAcpRoute({
	app,
	upgradeWebSocket,
	db,
	resolveWorkspaceRoot,
}: {
	app: Hono;
	upgradeWebSocket: NodeWebSocket["upgradeWebSocket"];
	db: HostDb;
	resolveWorkspaceRoot: (workspaceId: string) => string;
}) {
	app.get(
		AGENT_ACP_PATH,
		upgradeWebSocket((c) => {
			const workspaceId = c.req.query("workspaceId") ?? "";
			const presetId = c.req.query("presetId") ?? "";
			let transport: ReturnType<typeof spawnAcpTransport> | null = null;
			const pending: string[] = [];
			return {
				onOpen: async (_event, ws) => {
					const harness = acpHarnessForPreset(presetId);
					if (!harness) {
						ws.close(1008, "unknown agent");
						return;
					}
					try {
						const cwd = resolveWorkspaceRoot(workspaceId);
						const launch = await resolveAcpLaunch(db, {
							sessionId: randomUUID(),
							scopeId: workspaceId,
							harness,
							cwd,
						});
						transport = spawnAcpTransport(
							{
								command: launch.command,
								args: launch.args,
								cwd,
								env: launch.env,
							},
							{
								onLine: (line) => ws.send(line),
								onStderr: () => {},
								onExit: () => ws.close(1000, "agent exited"),
							},
						);
						for (const line of pending.splice(0)) transport.send(line);
					} catch (error) {
						ws.close(
							1011,
							error instanceof Error
								? error.message.slice(0, 120)
								: "launch failed",
						);
					}
				},
				onMessage: (event) => {
					const line = String(event.data);
					if (transport) transport.send(line);
					else pending.push(line);
				},
				onClose: () => void transport?.close(),
				onError: () => void transport?.close(),
			};
		}),
	);
}
