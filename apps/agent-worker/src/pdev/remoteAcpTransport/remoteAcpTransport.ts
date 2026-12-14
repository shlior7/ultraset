import type {
	AcpTransport,
	AcpTransportHandlers,
} from "@superset/chat-runtime/acp-client";

/** The host route that runs a registry agent and pipes its ACP lines. */
export function agentAcpUrl(input: {
	hostUrl: string;
	bearer: string;
	workspaceId: string;
	presetId: string;
}): string {
	const url = new URL(`${input.hostUrl.replace(/\/$/, "")}/agent-acp`);
	url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
	url.searchParams.set("workspaceId", input.workspaceId);
	url.searchParams.set("presetId", input.presetId);
	url.searchParams.set("token", input.bearer);
	return url.toString();
}

/** An ACP transport whose agent process runs on a host, reached over a WebSocket. */
export function remoteAcpTransport(
	url: string,
	handlers: AcpTransportHandlers,
): AcpTransport {
	const socket = new WebSocket(url);
	const queued: string[] = [];
	let closed = false;
	socket.onopen = () => {
		for (const line of queued.splice(0)) socket.send(line);
	};
	socket.onmessage = (event) => handlers.onLine(String(event.data));
	socket.onerror = () => handlers.onStderr("agent socket error\n");
	socket.onclose = (event) => {
		if (closed) return;
		closed = true;
		if (event.reason) handlers.onStderr(`${event.reason}\n`);
		handlers.onExit(event.code === 1000 ? 0 : event.code, null);
	};
	return {
		send(line) {
			if (socket.readyState === WebSocket.OPEN) socket.send(line);
			else queued.push(line);
		},
		async close() {
			socket.close(1000);
		},
	};
}
