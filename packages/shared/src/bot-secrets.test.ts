import { describe, expect, test } from "bun:test";
import {
	parseBotSecret,
	parseBotSecrets,
	secretAllowedAt,
	secretReadCommand,
} from "./bot-secrets";

const login = {
	name: "shop-login",
	provider: "gcp",
	ref: "projects/my-project/secrets/shop-password",
	origins: ["https://shop.example.com/login"],
};

describe("bot secrets", () => {
	test("keeps references and normalizes origins", () => {
		expect(parseBotSecret(login)).toEqual({
			...login,
			provider: "gcp",
			origins: ["https://shop.example.com"],
		});
		expect(
			parseBotSecret({
				...login,
				provider: "1password",
				ref: "op://Private/Shop/password",
			}),
		).not.toBeNull();
	});

	test("rejects bad names, refs, origins and duplicates", () => {
		expect(parseBotSecret({ ...login, name: "Bad Name" })).toBeNull();
		expect(parseBotSecret({ ...login, ref: "shop-password" })).toBeNull();
		expect(
			parseBotSecret({ ...login, provider: "1password", ref: login.ref }),
		).toBeNull();
		expect(
			parseBotSecret({ ...login, origins: ["javascript:alert(1)"] }),
		).toBeNull();
		expect(parseBotSecret({ ...login, origins: [] })).toBeNull();
		expect(parseBotSecrets([login, login])).toBeNull();
	});

	test("allows only the listed origins", () => {
		const secret = parseBotSecret(login);
		if (!secret) throw new Error("expected a secret");
		expect(secretAllowedAt(secret, "https://shop.example.com/account")).toBe(
			true,
		);
		expect(secretAllowedAt(secret, "http://shop.example.com/account")).toBe(
			false,
		);
		expect(secretAllowedAt(secret, "https://shop.example.com.evil.io/")).toBe(
			false,
		);
	});

	test("reads each provider with its own CLI", () => {
		const gcp = parseBotSecret({
			...login,
			ref: "projects/my-project/secrets/shop-password/versions/3",
		});
		const op = parseBotSecret({
			...login,
			provider: "1password",
			ref: "op://Private/Shop/password",
		});
		if (!gcp || !op) throw new Error("expected secrets");
		expect(secretReadCommand(gcp)).toEqual([
			"gcloud",
			[
				"secrets",
				"versions",
				"access",
				"3",
				"--secret=shop-password",
				"--project=my-project",
			],
		]);
		expect(secretReadCommand(op)).toEqual([
			"op",
			["read", "--no-newline", "op://Private/Shop/password"],
		]);
	});
});
