import type { BotSession } from "../../../../types";

export type WorkerStage =
	| "starting"
	| "working"
	| "reviewing"
	| "done"
	| "failed"
	| "stopped";

export function workerStage(
	worker: Pick<BotSession, "taskStatus" | "running" | "role">,
): WorkerStage {
	switch (worker.taskStatus) {
		case "done":
			return "done";
		case "failed":
			return "failed";
		case "stopped":
			return "stopped";
		case "running":
			return worker.role === "reviewer" ? "reviewing" : "working";
		default:
			return worker.running ? "working" : "starting";
	}
}
