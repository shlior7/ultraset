import { afterEach, describe, expect, test } from "bun:test";
import { enqueueCloudTask } from "./queue";

const QUEUE = "projects/p/locations/l/queues/q";
const realFetch = globalThis.fetch;

function captureFetch(status = 200) {
	const calls: { url: string; body?: unknown }[] = [];
	globalThis.fetch = (async (
		input: string | URL | Request,
		init?: RequestInit,
	) => {
		const url = String(input);
		if (url.startsWith("http://metadata")) {
			return Response.json({ access_token: "t", expires_in: 3600 });
		}
		calls.push({ url, body: JSON.parse(String(init?.body)) });
		return Response.json({ name: `${QUEUE}/tasks/x` }, { status });
	}) as typeof fetch;
	return calls;
}

afterEach(() => {
	globalThis.fetch = realFetch;
});

describe("enqueueCloudTask", () => {
	test("posts the message with the jobs secret, a stable dedup name and its delay", async () => {
		process.env.JOBS_SECRET = "secret";
		const calls = captureFetch();
		const before = Date.now();
		await enqueueCloudTask(QUEUE, {
			url: "https://api.example.test/job",
			body: { a: 1 },
			deduplicationId: "same",
			delay: "2m",
		});
		const { task } = calls[0]?.body as {
			task: {
				name: string;
				scheduleTime: string;
				httpRequest: { headers: Record<string, string>; body: string };
			};
		};
		expect(calls[0]?.url).toBe(
			`https://cloudtasks.googleapis.com/v2/${QUEUE}/tasks`,
		);
		expect(task.httpRequest.headers.authorization).toBe("Bearer secret");
		expect(
			JSON.parse(Buffer.from(task.httpRequest.body, "base64").toString()),
		).toEqual({ a: 1 });
		expect(task.name).toStartWith(`${QUEUE}/tasks/`);
		expect(Date.parse(task.scheduleTime) - before).toBeGreaterThanOrEqual(
			119_000,
		);
	});

	test("treats an existing task name as a deduplicated success", async () => {
		process.env.JOBS_SECRET = "secret";
		captureFetch(409);
		const result = await enqueueCloudTask(QUEUE, {
			url: "https://api.example.test/job",
			body: {},
			deduplicationId: "dup",
		});
		expect(result.messageId).toStartWith(`${QUEUE}/tasks/`);
	});
});
