import { describe, expect, test } from "bun:test";
import { configuredSocialProviders } from "./social-providers";

describe("configuredSocialProviders", () => {
	test("leaves out providers with a missing or template placeholder credential", () => {
		expect(
			configuredSocialProviders({
				GH_CLIENT_ID: "fake-github-client-id",
				GH_CLIENT_SECRET: "fake-github-client-secret",
				GOOGLE_CLIENT_ID: "123.apps.googleusercontent.com",
				GOOGLE_CLIENT_SECRET: "real-secret",
				APPLE_CLIENT_ID: "sh.superset.mobile",
				APPLE_CLIENT_SECRET: "",
			}),
		).toEqual(["google"]);
	});

	test("keeps every provider with real credentials", () => {
		expect(
			configuredSocialProviders({
				GH_CLIENT_ID: "Iv1.abc",
				GH_CLIENT_SECRET: "s1",
				GOOGLE_CLIENT_ID: "g",
				GOOGLE_CLIENT_SECRET: "s2",
				APPLE_CLIENT_ID: "a",
				APPLE_CLIENT_SECRET: "s3",
			}),
		).toEqual(["github", "google", "apple"]);
	});
});
