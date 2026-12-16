import { describe, expect, test } from "bun:test";
import { agentTemporal } from "./temporal";

describe("agentTemporal", () => {
	test("without TEMPORAL_ADDRESS, refuses with a message that names the missing runtime", () => {
		expect(() => agentTemporal()).toThrow(
			"Bots cannot run on this server yet: its agent runtime (Temporal) is not set up.",
		);
	});
});
