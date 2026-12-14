import { expect, test } from "bun:test";
import type { AcpTransportHandlers } from "@superset/chat-runtime/acp-client";
import { PdevSession } from "./pdevSession";

test("a standard ACP agent's turn ends when it answers the prompt", async () => {
	const updates: string[] = [];
	const configs: string[] = [];
	let handlers: AcpTransportHandlers | null = null;
	const session = new PdevSession({
		command: "unused",
		cwd: "/tmp",
		env: {},
		model: "gemini-4-carbon-medium",
		endsOnPromptReply: true,
		onUpdate: (update) => updates.push(update.sessionUpdate),
		transport: (next) => {
			handlers = next;
			return {
				send(line) {
					const message = JSON.parse(line) as {
						id?: number;
						method: string;
						params: { configId?: string };
					};
					const reply = (result: unknown) =>
						queueMicrotask(() =>
							handlers?.onLine(
								JSON.stringify({ jsonrpc: "2.0", id: message.id, result }),
							),
						);
					if (message.method === "session/new") reply({ sessionId: "s1" });
					else if (message.method === "session/set_config_option") {
						configs.push(message.params.configId ?? "");
						reply({});
					} else if (message.method === "session/prompt") {
						handlers?.onLine(
							JSON.stringify({
								jsonrpc: "2.0",
								method: "session/update",
								params: {
									sessionId: "s1",
									update: { sessionUpdate: "agent_message_chunk" },
								},
							}),
						);
						reply({ stopReason: "end_turn" });
					} else reply({});
				},
				close: async () => {},
			};
		},
	});
	await session.open(null);
	await session.prompt("hi");
	expect(session.idle).toBe(false);
	await session.waitForChange(1000);
	expect(session.idle).toBe(true);
	expect(session.lastStopReason).toBe("end_turn");
	expect(updates).toEqual(["agent_message_chunk"]);
	expect(configs).toEqual(["model"]);
	await session.close();
});
