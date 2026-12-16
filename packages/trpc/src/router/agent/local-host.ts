import { mintUserJwt } from "@superset/auth/server";
import { buildHostRoutingKey } from "@superset/shared/host-routing";
import { env } from "../../env";
import { TURN_TOKEN_TTL_SECONDS } from "../../lib/agent-turn/turn-token";
import { relayMutation } from "../automation/relay-client";
import { wakeCloudHostFor } from "../cloud-host/wake";
import type { TurnHost } from "./turn-host";

interface LocalHost {
	organizationId: string;
	userId: string;
	hostId: string;
}

async function relayAccess(host: LocalHost, scope: string) {
	await wakeCloudHostFor({
		organizationId: host.organizationId,
		userId: host.userId,
		hostIds: [host.hostId],
		reason: scope,
	});
	return {
		relayUrl: env.RELAY_URL,
		hostId: buildHostRoutingKey(host.organizationId, host.hostId),
		jwt: await mintUserJwt({
			userId: host.userId,
			organizationIds: [host.organizationId],
			scope,
			ttlSeconds: TURN_TOKEN_TTL_SECONDS,
		}),
	};
}

/** A workspace for a local task session, on the person's own host; with no project, a project-less session workspace. */
export async function createLocalTaskWorkspace(
	host: LocalHost & { projectId: string | null; name: string },
): Promise<{ workspaceId: string }> {
	const access = {
		...(await relayAccess(host, "agent-task")),
		timeoutMs: 90_000,
	};
	const name = host.name.slice(0, 100);
	if (!host.projectId) {
		const result = await relayMutation<
			{ name: string },
			{ workspace: { id: string } }
		>(access, "workspaces.createSession", { name });
		return { workspaceId: result.workspace.id };
	}
	const result = await relayMutation<
		{ projectId: string; name: string; branch: string },
		{ workspace: { id: string } }
	>(access, "workspaces.create", {
		projectId: host.projectId,
		name,
		branch: `bot/${name
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-|-$/g, "")
			.slice(0, 40)}-${Date.now().toString(36)}`,
	});
	return { workspaceId: result.workspace.id };
}

/** The relay address of a host workspace, as a turn's tools reach it. */
export async function localTurnHost(
	host: LocalHost & { workspaceId: string },
): Promise<TurnHost> {
	const access = await relayAccess(host, "agent-turn");
	return {
		url: `${access.relayUrl}/hosts/${access.hostId}`,
		bearer: access.jwt,
		workspaceId: host.workspaceId,
	};
}
