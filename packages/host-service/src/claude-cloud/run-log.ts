export type CloudEventKind =
	| "user"
	| "assistant"
	| "tool_use"
	| "tool_result"
	| "result"
	| "env"
	| "init";

export interface CloudEvent {
	at: string;
	kind: CloudEventKind;
	/** The tool name, for `tool_use`. */
	tool?: string;
	text: string;
}

export type CloudWorkerState = "starting" | "working" | "idle" | "needs_host";

export interface CloudWorkerView {
	state: CloudWorkerState;
	events: CloudEvent[];
	/** What the worker asked its Bot to run on a Mac or VM host. */
	needsHost: string | null;
	pullRequestUrl: string | null;
}

const LINE = /^\[(\d{4}-\d\d-\d\dT[^\]]+)\] ([^:]+?): (.*)$/;
const PULL_REQUEST = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+/g;
const NEEDS_HOST = /(?:^|\s)NEEDS_HOST:\s*(.+?)(?=\s+RESULT:|$)/;

function kindOf(label: string): Pick<CloudEvent, "kind" | "tool"> | null {
	if (label.startsWith("tool_use ")) {
		return { kind: "tool_use", tool: label.slice("tool_use ".length) };
	}
	if (label.startsWith("env[")) return { kind: "env" };
	if (
		label === "user" ||
		label === "assistant" ||
		label === "tool_result" ||
		label === "result" ||
		label === "init"
	) {
		return { kind: label };
	}
	return null;
}

/** Parses the condensed run log that `RemoteTrigger get_run_log` returns as `summary`. */
export function parseRunLog(summary: string): CloudEvent[] {
	const events: CloudEvent[] = [];
	for (const line of summary.split("\n")) {
		const match = LINE.exec(line);
		if (!match) continue;
		const [, at, label, text] = match as unknown as [
			string,
			string,
			string,
			string,
		];
		const kind = kindOf(label);
		if (!kind) continue;
		if (kind.kind === "assistant" && text === "[thinking]") continue;
		events.push({ at, ...kind, text });
	}
	return events;
}

const eventKey = (event: CloudEvent) =>
	`${event.at}|${event.kind}|${event.tool ?? ""}|${event.text.slice(0, 200)}`;

/** Adds a newly read page to what the reader already has, oldest first, without repeats. */
export function mergeEvents(
	known: CloudEvent[],
	page: CloudEvent[],
): CloudEvent[] {
	const seen = new Set(known.map(eventKey));
	const merged = [
		...known,
		...page.filter((event) => !seen.has(eventKey(event))),
	];
	return merged.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

export function viewOf(events: CloudEvent[]): CloudWorkerView {
	const transcript = events.filter(
		(event) => event.kind !== "env" && event.kind !== "init",
	);
	const last = transcript.at(-1);
	const needsHost =
		last?.kind === "result"
			? (NEEDS_HOST.exec(last.text)?.[1]?.trim() ?? null)
			: null;
	const pullRequestUrl =
		transcript
			.flatMap((event) => event.text.match(PULL_REQUEST) ?? [])
			.at(-1) ?? null;
	let state: CloudWorkerState = "starting";
	if (needsHost) state = "needs_host";
	else if (last?.kind === "result") state = "idle";
	else if (transcript.some((event) => event.kind !== "user")) state = "working";
	return { state, events, needsHost, pullRequestUrl };
}
