import { describe, expect, test } from "bun:test";
import { authorizeJobRequest, hasJobsSecret } from "./authorizeJobRequest";

const SECRET = "s".repeat(40);

const request = (authorization?: string) =>
	new Request("https://api.example.test/api/jobs/scheduled", {
		method: "POST",
		headers: authorization ? { authorization } : {},
	});

describe("authorizeJobRequest", () => {
	test("lets the configured bearer token through", () => {
		expect(authorizeJobRequest(request(`Bearer ${SECRET}`), SECRET)).toBeNull();
	});

	test("refuses a wrong or missing token", () => {
		expect(authorizeJobRequest(request("Bearer nope"), SECRET)?.status).toBe(
			401,
		);
		expect(authorizeJobRequest(request(), SECRET)?.status).toBe(401);
	});

	test("refuses everything while the secret is unset", () => {
		expect(
			authorizeJobRequest(request(`Bearer ${SECRET}`), undefined)?.status,
		).toBe(404);
	});
});

describe("hasJobsSecret", () => {
	test("matches only the exact bearer token", () => {
		expect(hasJobsSecret(request(`Bearer ${SECRET}`), SECRET)).toBe(true);
		expect(hasJobsSecret(request(`Bearer ${SECRET}x`), SECRET)).toBe(false);
		expect(hasJobsSecret(request(), SECRET)).toBe(false);
	});
});
