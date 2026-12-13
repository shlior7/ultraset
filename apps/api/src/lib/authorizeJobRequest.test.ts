import { describe, expect, mock, test } from "bun:test";

const SECRET = "s".repeat(40);
const fakeEnv: { JOBS_SECRET?: string } = { JOBS_SECRET: SECRET };
mock.module("@/env", () => ({ env: fakeEnv }));

const { authorizeJobRequest } = await import("./authorizeJobRequest");

const request = (authorization?: string) =>
	new Request("https://api.example.test/api/jobs/scheduled", {
		method: "POST",
		headers: authorization ? { authorization } : {},
	});

describe("authorizeJobRequest", () => {
	test("lets the configured bearer token through", () => {
		expect(authorizeJobRequest(request(`Bearer ${SECRET}`))).toBeNull();
	});

	test("refuses a wrong or missing token", () => {
		expect(authorizeJobRequest(request("Bearer nope"))?.status).toBe(401);
		expect(authorizeJobRequest(request())?.status).toBe(401);
	});

	test("refuses everything while the secret is unset", () => {
		fakeEnv.JOBS_SECRET = undefined;
		expect(authorizeJobRequest(request(`Bearer ${SECRET}`))?.status).toBe(404);
		fakeEnv.JOBS_SECRET = SECRET;
	});
});

describe("hasJobsSecret", () => {
	test("matches only the exact bearer token", async () => {
		const { hasJobsSecret } = await import("./authorizeJobRequest");
		expect(hasJobsSecret(request(`Bearer ${SECRET}`), SECRET)).toBe(true);
		expect(hasJobsSecret(request(`Bearer ${SECRET}x`), SECRET)).toBe(false);
		expect(hasJobsSecret(request(), SECRET)).toBe(false);
	});
});
