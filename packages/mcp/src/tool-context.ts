import {
	createApiClient,
	createHostClient,
	type ToolContext,
} from "@superset/tools";
import { wakeCloudHostFor } from "@superset/trpc/cloud-host-wake";
import type { McpContext } from "./auth";
import { createMcpCaller } from "./caller";
import { hostServiceCall } from "./host-service-client";
import { workspaceServiceCall } from "./workspace-service-target";

type Procedure = (input: unknown) => Promise<unknown>;

export function createToolContext(
	ctx: McpContext,
	signal?: AbortSignal,
): ToolContext {
	return {
		organizationId: ctx.organizationId,
		signal,
		api: createApiClient(async (path, _type, input) => {
			const procedure = path
				.split(".")
				.reduce<unknown>(
					(node, key) => (node as Record<string, unknown>)[key],
					createMcpCaller(ctx),
				) as Procedure;
			return procedure(input);
		}),
		workspaceHost: async (workspaceId, hostId) => {
			if (hostId) await wakeHost(ctx, hostId);
			return createHostClient((path, type, input) =>
				workspaceServiceCall({ hostId, workspaceId }, ctx, path, type, input),
			);
		},
		host: async (hostId) => {
			await wakeHost(ctx, hostId);
			return createHostClient((path, type, input) =>
				hostServiceCall(
					{
						relayUrl: ctx.relayUrl,
						organizationId: ctx.organizationId,
						hostId,
						jwt: ctx.bearerToken,
					},
					path,
					type,
					input,
				),
			);
		},
		realtime: async () => ({ url: ctx.realtimeUrl, jwt: ctx.bearerToken }),
	};
}

const wakeHost = (ctx: McpContext, hostId: string) =>
	wakeCloudHostFor({
		organizationId: ctx.organizationId,
		userId: ctx.userId,
		hostIds: [hostId],
		reason: "mcp",
	});
