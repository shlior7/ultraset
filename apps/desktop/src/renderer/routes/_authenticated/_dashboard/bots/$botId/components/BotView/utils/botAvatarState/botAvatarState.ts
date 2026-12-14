import type { AvatarState } from "open-bot-avatar";
import { workerStage } from "../../components/WorkerList/utils/workerStage";
import type { BotSession } from "../../types";

/** The avatar shows the bot's work: busy while a worker runs, else the newest worker's outcome. */
export function botAvatarState(workers: BotSession[]): AvatarState {
	const stages = workers.map(workerStage);
	if (
		stages.some((s) => s === "starting" || s === "working" || s === "reviewing")
	)
		return "working";
	const newest = [...workers].sort(
		(a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
	)[0];
	if (!newest) return "idle";
	const stage = workerStage(newest);
	if (stage === "failed") return "blocked";
	if (stage === "done") return "done";
	return "idle";
}
