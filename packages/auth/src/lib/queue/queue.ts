import { createHash } from "node:crypto";
import { Client } from "@upstash/qstash";

type QueueClient = Pick<Client, "publishJSON" | "batchJSON">;
type PublishMessage = Parameters<Client["publishJSON"]>[0];

const METADATA_TOKEN_URL =
	"http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";

/**
 * QStash by default. A deploy that sets CLOUD_TASKS_QUEUE
 * (`projects/<p>/locations/<l>/queues/<q>`) sends the same messages through
 * Google Cloud Tasks instead, authorized to the job routes by JOBS_SECRET.
 */
export function createQueueClient(
	config: ConstructorParameters<typeof Client>[0],
): QueueClient {
	const queue = process.env.CLOUD_TASKS_QUEUE;
	if (!queue) return new Client(config);
	const publishJSON = (message: PublishMessage) =>
		enqueueCloudTask(queue, message);
	return {
		publishJSON,
		batchJSON: (messages: PublishMessage[]) =>
			Promise.all(messages.map(publishJSON)),
	} as unknown as QueueClient;
}

let cachedToken: { value: string; expiresAt: number } | undefined;

async function accessToken(): Promise<string> {
	if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
		return cachedToken.value;
	}
	const response = await fetch(METADATA_TOKEN_URL, {
		headers: { "Metadata-Flavor": "Google" },
	});
	if (!response.ok) {
		throw new Error(`metadata token request failed: ${response.status}`);
	}
	const { access_token, expires_in } = (await response.json()) as {
		access_token: string;
		expires_in: number;
	};
	cachedToken = {
		value: access_token,
		expiresAt: Date.now() + expires_in * 1000,
	};
	return access_token;
}

function delaySeconds(delay: unknown): number {
	if (typeof delay === "number") return delay;
	if (typeof delay !== "string") return 0;
	const match = /^(\d+)(s|m|h|d)?$/.exec(delay);
	if (!match) return 0;
	const unit = { s: 1, m: 60, h: 3600, d: 86400 }[match[2] ?? "s"] ?? 1;
	return Number(match[1]) * unit;
}

export async function enqueueCloudTask(
	queue: string,
	message: PublishMessage,
): Promise<{ messageId: string }> {
	const { url, body, headers, deduplicationId, delay, notBefore } =
		message as PublishMessage & {
			url?: string;
			deduplicationId?: string;
			notBefore?: number;
		};
	if (!url) throw new Error("Cloud Tasks messages need a url");
	const secret = process.env.JOBS_SECRET;
	if (!secret)
		throw new Error("JOBS_SECRET is required with CLOUD_TASKS_QUEUE");

	const task: Record<string, unknown> = {
		httpRequest: {
			url,
			httpMethod: "POST",
			headers: {
				...Object.fromEntries(
					new Headers(headers as ConstructorParameters<typeof Headers>[0]),
				),
				"content-type": "application/json",
				authorization: `Bearer ${secret}`,
			},
			body: Buffer.from(JSON.stringify(body ?? null)).toString("base64"),
		},
	};
	if (deduplicationId) {
		const id = createHash("sha256").update(deduplicationId).digest("hex");
		task.name = `${queue}/tasks/${id}`;
	}
	const startAt = notBefore
		? notBefore * 1000
		: Date.now() + delaySeconds(delay) * 1000;
	if (startAt > Date.now()) task.scheduleTime = new Date(startAt).toISOString();

	const response = await fetch(
		`https://cloudtasks.googleapis.com/v2/${queue}/tasks`,
		{
			method: "POST",
			headers: {
				authorization: `Bearer ${await accessToken()}`,
				"content-type": "application/json",
			},
			body: JSON.stringify({ task }),
		},
	);
	// A task with this name already exists: the message was deduplicated.
	if (response.status === 409) return { messageId: String(task.name) };
	if (!response.ok) {
		throw new Error(
			`Cloud Tasks enqueue failed: ${response.status} ${await response.text()}`,
		);
	}
	const created = (await response.json()) as { name: string };
	return { messageId: created.name };
}
