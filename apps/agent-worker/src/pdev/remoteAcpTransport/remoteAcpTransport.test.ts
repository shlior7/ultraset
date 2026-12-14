import { expect, test } from "bun:test";
import { agentAcpUrl } from "./remoteAcpTransport";

test("points at the host's agent route over ws, with the bearer as the token", () => {
	const url = new URL(
		agentAcpUrl({
			hostUrl: "http://localhost:3013/hosts/abc/",
			bearer: "jwt",
			workspaceId: "w1",
			presetId: "agy",
		}),
	);
	expect(url.protocol).toBe("ws:");
	expect(url.pathname).toBe("/hosts/abc/agent-acp");
	expect(Object.fromEntries(url.searchParams)).toEqual({
		workspaceId: "w1",
		presetId: "agy",
		token: "jwt",
	});
});
