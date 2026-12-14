import { Trans, useLingui } from "@lingui/react/macro";
import { formatClockTime } from "@superset/i18n/format";
import { cn } from "@superset/ui/utils";
import { LuChevronRight } from "react-icons/lu";
import { BotAvatar } from "renderer/routes/_authenticated/_dashboard/components/BotAvatar";
import type { Bot, BotSession } from "../../types";
import { WorkerTranscript } from "./components/WorkerTranscript";
import { type WorkerStage, workerStage } from "./utils/workerStage";

const STAGE_DOT: Record<WorkerStage, string> = {
	starting: "bg-muted-foreground",
	working: "bg-sky-400",
	reviewing: "bg-amber-400",
	done: "bg-emerald-400",
	failed: "bg-red-400",
	stopped: "bg-muted-foreground/50",
};

/**
 * One plain row per worker, newest first: status dot, name, stage, time. With `onToggle`, a row
 * expands in place to that worker's own transcript; every row starts collapsed.
 */
export function WorkerList({
	bot,
	workers,
	openId = null,
	onToggle,
}: {
	bot: Bot;
	workers: BotSession[];
	openId?: string | null;
	onToggle?: (sessionId: string) => void;
}) {
	const { t } = useLingui();
	const stageLabel: Record<WorkerStage, string> = {
		starting: t({ message: "Starting" }),
		working: t({ message: "Working" }),
		reviewing: t({ message: "Reviewing" }),
		done: t({ message: "Done" }),
		failed: t({ message: "Failed" }),
		stopped: t({ message: "Stopped" }),
	};
	if (workers.length === 0) {
		return (
			<p className="px-3 py-2 text-xs text-muted-foreground">
				<Trans>
					No workers yet. The bot starts one when a task needs code.
				</Trans>
			</p>
		);
	}
	const newestFirst = [...workers].sort(
		(a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
	);
	return (
		<ul aria-label={t({ message: "Workers" })}>
			{newestFirst.map((worker) => {
				const stage = workerStage(worker);
				const title = worker.title ?? t({ message: "Untitled task" });
				const open = openId === worker.sessionId;
				const row = (
					<>
						{onToggle && (
							<LuChevronRight
								aria-hidden
								className={cn(
									"size-3.5 shrink-0 text-muted-foreground transition-transform",
									open && "rotate-90",
								)}
							/>
						)}
						<span
							aria-hidden
							className={cn("size-1.5 shrink-0 rounded-full", STAGE_DOT[stage])}
						/>
						<BotAvatar bot={bot} size="list" />
						<span className="min-w-0 flex-1 truncate text-left">{title}</span>
						<span className="shrink-0 text-xs text-muted-foreground">
							{stageLabel[stage]}
						</span>
						<span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
							{formatClockTime(new Date(worker.createdAt))}
						</span>
					</>
				);
				return (
					<li key={worker.sessionId}>
						{onToggle ? (
							<button
								type="button"
								aria-expanded={open}
								onClick={() => onToggle(worker.sessionId)}
								className="flex h-12 w-full items-center gap-2.5 px-3 text-sm hover:bg-fill-hover"
							>
								{row}
							</button>
						) : (
							<div className="flex h-12 items-center gap-2.5 px-3 text-sm">
								{row}
							</div>
						)}
						{open && (
							<div className="flex h-[28rem] min-h-0 flex-col border-y border-border/60">
								<WorkerTranscript sessionId={worker.sessionId} title={title} />
							</div>
						)}
					</li>
				);
			})}
		</ul>
	);
}
