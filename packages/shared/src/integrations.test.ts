import { describe, expect, test } from "bun:test";
import { isGithubAppConfigured } from "./integrations";

describe("isGithubAppConfigured", () => {
	test("the template's placeholders name no GitHub App", () => {
		for (const appId of [undefined, "", "000000", "fake-github-app-id"]) {
			expect(isGithubAppConfigured(appId)).toBe(false);
		}
	});

	test("a real App id is configured", () => {
		expect(isGithubAppConfigured("1234567")).toBe(true);
	});
});
