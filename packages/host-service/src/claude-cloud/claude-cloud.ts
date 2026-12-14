import {
	type ChildProcessWithoutNullStreams,
	execFile,
	spawn,
} from "node:child_process";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { resolveCommand } from "@superset/shared/resolve-command";
import { type CloudEvent, mergeEvents, parseRunLog } from "./run-log";

const execFileAsync = promisify(execFile);

export const TOKEN_KEYCHAIN_SERVICE = "ultraset-claude-cloud-token";
export const FIRE_URL_KEYCHAIN_SERVICE = "ultraset-claude-cloud-fire-url";

const FIRE_URL =
	/^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/trig_[A-Za-z0-9]+\/fire$/;
const SESSION_ID = /^(?:session|cse)_[A-Za-z0-9]+$/;
const MCP_CALL_TIMEOUT_MS = 60_000;
const MAX_TRACKED_SESSIONS = 100;

export type CloudUnavailableReason =
	| "no_account"
	| "no_routine"
	| "auth"
	| "rate_limited"
	| "failed";

/** The cloud worker cannot run; the Bot falls back to a Mac or VM host. */
export class ClaudeCloudUnavailableError extends Error {
	constructor(
		readonly reason: CloudUnavailableReason,
		message: string,
	) {
		super(message);
		this.name = "ClaudeCloudUnavailableError";
	}
}

export function assertSessionId(sessionId: string): void {
	if (!SESSION_ID.test(sessionId)) {
		throw new ClaudeCloudUnavailableError("failed", "Not a cloud session id.");
	}
}

async function readKeychain(service: string): Promise<string | null> {
	if (process.platform !== "darwin") return null;
	try {
		const { stdout } = await execFileAsync("/usr/bin/security", [
			"find-generic-password",
			"-s",
			service,
			"-w",
		]);
		return stdout.trim() || null;
	} catch {
		return null;
	}
}

export interface StartedCloudWorker {
	sessionId: string;
	url: string;
}

/** Starts a cloud session by firing the "Ultraset cloud worker" routine with the task as its payload. */
export async function startCloudWorker(
	task: string,
	{ fetchImpl = fetch }: { fetchImpl?: typeof fetch } = {},
): Promise<StartedCloudWorker> {
	const [fireUrl, token] = await Promise.all([
		readKeychain(FIRE_URL_KEYCHAIN_SERVICE),
		readKeychain(TOKEN_KEYCHAIN_SERVICE),
	]);
	if (!fireUrl || !token) {
		throw new ClaudeCloudUnavailableError(
			"no_routine",
			"The Ultraset cloud worker routine's fire URL or token is not in the Keychain.",
		);
	}
	if (!FIRE_URL.test(fireUrl)) {
		throw new ClaudeCloudUnavailableError(
			"no_routine",
			"The fire URL in the Keychain is not a Claude Code routine URL.",
		);
	}
	const response = await fetchImpl(fireUrl, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${token}`,
			"anthropic-version": "2023-06-01",
			"anthropic-beta": "experimental-cc-routine-2026-04-01",
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ text: task.slice(0, 65_536) }),
	});
	if (!response.ok) {
		const reason: CloudUnavailableReason =
			response.status === 401 || response.status === 403
				? "auth"
				: response.status === 429
					? "rate_limited"
					: "failed";
		throw new ClaudeCloudUnavailableError(
			reason,
			`The routine fire returned HTTP ${response.status}.`,
		);
	}
	const body = (await response.json()) as {
		claude_code_session_id?: string;
		claude_code_session_url?: string;
	};
	if (!body.claude_code_session_id || !body.claude_code_session_url) {
		throw new ClaudeCloudUnavailableError(
			"failed",
			"The routine fire returned no session.",
		);
	}
	assertSessionId(body.claude_code_session_id);
	return {
		sessionId: body.claude_code_session_id,
		url: body.claude_code_session_url,
	};
}

function claudeEnv(configDir: string): NodeJS.ProcessEnv {
	return { ...process.env, CLAUDE_CONFIG_DIR: configDir };
}

/** Queues a message into a running cloud session; it returns before the session replies. */
export async function sendToCloudWorker(
	configDir: string,
	sessionId: string,
	text: string,
): Promise<void> {
	assertSessionId(sessionId);
	const child = spawn(
		resolveCommand("claude"),
		["-p", "--cloud", sessionId, "--output-format", "json"],
		{ env: claudeEnv(configDir), stdio: ["pipe", "pipe", "pipe"] },
	);
	let stdout = "";
	child.stdout.on("data", (chunk) => {
		stdout += chunk;
	});
	child.stdin.end(text);
	const code = await new Promise<number | null>((resolve, reject) => {
		child.once("error", reject);
		child.once("close", resolve);
	});
	const firstJson = stdout.split("\n").find((line) => line.startsWith("{"));
	const result = firstJson
		? (JSON.parse(firstJson) as { ok?: boolean; error?: string })
		: null;
	if (code !== 0 || !result?.ok) {
		throw new ClaudeCloudUnavailableError(
			"failed",
			result?.error ?? `claude -p --cloud exited with ${code}.`,
		);
	}
}

/**
 * One `claude mcp serve` per account: its RemoteTrigger tool reads a routine
 * run's log through the CLI's own login, so no token leaves the CLI.
 */
class RunLogClient {
	private child: ChildProcessWithoutNullStreams | null = null;
	private nextId = 1;
	private pending = new Map<
		number,
		{ resolve: (value: unknown) => void; reject: (error: Error) => void }
	>();
	private ready: Promise<void> | null = null;

	constructor(private readonly configDir: string) {}

	private start(): Promise<void> {
		const child = spawn(resolveCommand("claude"), ["mcp", "serve"], {
			env: claudeEnv(this.configDir),
			stdio: ["pipe", "pipe", "pipe"],
		});
		this.child = child;
		createInterface({ input: child.stdout }).on("line", (line) => {
			let message: {
				id?: number;
				result?: unknown;
				error?: { message?: string };
			};
			try {
				message = JSON.parse(line);
			} catch {
				return;
			}
			const waiter =
				message.id === undefined ? null : this.pending.get(message.id);
			if (!waiter || message.id === undefined) return;
			this.pending.delete(message.id);
			if (message.error)
				waiter.reject(new Error(message.error.message ?? "MCP error"));
			else waiter.resolve(message.result);
		});
		child.stderr.resume();
		child.once("exit", () => {
			this.child = null;
			this.ready = null;
			for (const waiter of this.pending.values()) {
				waiter.reject(new Error("claude mcp serve exited"));
			}
			this.pending.clear();
		});
		return this.request("initialize", {
			protocolVersion: "2025-06-18",
			capabilities: {},
			clientInfo: { name: "ultraset-host", version: "1" },
		}).then(() => {
			child.stdin.write(
				`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
			);
		});
	}

	private request(method: string, params: unknown): Promise<unknown> {
		const child = this.child;
		if (!child)
			return Promise.reject(new Error("claude mcp serve is not running"));
		const id = this.nextId++;
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new Error(`${method} timed out`));
			}, MCP_CALL_TIMEOUT_MS);
			this.pending.set(id, {
				resolve: (value) => {
					clearTimeout(timer);
					resolve(value);
				},
				reject: (error) => {
					clearTimeout(timer);
					reject(error);
				},
			});
			child.stdin.write(
				`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`,
			);
		});
	}

	async runLog(sessionId: string): Promise<CloudEvent[]> {
		this.ready ??= this.start();
		await this.ready;
		const result = (await this.request("tools/call", {
			name: "RemoteTrigger",
			arguments: { action: "get_run_log", session_id: sessionId },
		})) as { content?: { text?: string }[]; isError?: boolean };
		const text = result.content?.[0]?.text ?? "";
		if (result.isError)
			throw new ClaudeCloudUnavailableError("failed", text.slice(0, 300));
		const { status, summary } = JSON.parse(text) as {
			status?: number;
			summary?: string;
		};
		if (status !== 200) {
			throw new ClaudeCloudUnavailableError(
				status === 401 || status === 403 ? "auth" : "failed",
				`Reading the cloud session returned HTTP ${status}.`,
			);
		}
		return parseRunLog(summary ?? "");
	}
}

const clients = new Map<string, RunLogClient>();
const known = new Map<string, CloudEvent[]>();

/** Every transcript event read so far for a cloud session, oldest first. */
export async function readCloudWorker(
	configDir: string,
	sessionId: string,
): Promise<CloudEvent[]> {
	assertSessionId(sessionId);
	let client = clients.get(configDir);
	if (!client) {
		client = new RunLogClient(configDir);
		clients.set(configDir, client);
	}
	const merged = mergeEvents(
		known.get(sessionId) ?? [],
		await client.runLog(sessionId),
	);
	known.delete(sessionId);
	known.set(sessionId, merged);
	if (known.size > MAX_TRACKED_SESSIONS) {
		known.delete(known.keys().next().value as string);
	}
	return merged;
}
