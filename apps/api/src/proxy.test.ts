import { describe, expect, test } from "bun:test";
import { NextRequest } from "next/server";
import proxy from "./proxy";

function allowedOrigin(origin: string) {
	const response = proxy(
		new NextRequest("https://api.test/api/trpc/user.me", {
			method: "OPTIONS",
			headers: { origin },
		}),
	);
	return response.headers.get("Access-Control-Allow-Origin");
}

describe("API CORS", () => {
	test("admits the configured web origin and its twin on the other root domain", () => {
		expect(allowedOrigin("https://app.superset.sh")).toBe(
			"https://app.superset.sh",
		);
		expect(allowedOrigin("https://app.paradev.com")).toBe(
			"https://app.paradev.com",
		);
	});

	test("refuses a lookalike origin", () => {
		expect(allowedOrigin("https://app.paradev.com.evil.example")).toBe("");
	});
});

function trpcWrite(origin?: string, path = "/api/trpc/user.update") {
	return proxy(
		new NextRequest(`https://api.test${path}`, {
			method: "POST",
			headers: origin ? { origin } : {},
		}),
	).status;
}

describe("API cross-origin writes", () => {
	test("refuses a tRPC write from an origin that is not allowed", () => {
		expect(trpcWrite("https://evil.superset.sh")).toBe(403);
	});

	test("passes writes from the web app, the packaged desktop and clients without an Origin", () => {
		expect(trpcWrite("https://app.superset.sh")).toBe(200);
		expect(trpcWrite("null")).toBe(200);
		expect(trpcWrite()).toBe(200);
	});

	test("leaves auth routes to better-auth's own origin check", () => {
		expect(
			trpcWrite("https://evil.superset.sh", "/api/auth/oauth2/register"),
		).toBe(200);
	});
});
