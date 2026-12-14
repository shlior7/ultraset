import { Trans, useLingui } from "@lingui/react/macro";
import { formatClockTime } from "@superset/i18n/format";
import { cn } from "@superset/ui/utils";
import { LuCloud, LuLaptop } from "react-icons/lu";
import type { BotSession } from "../../types";
import { type WorkerStage, workerStage } from "./utils/workerStage";

const STAGE_TONE: Record<WorkerStage, string> = {
	starting: "text-sidebar-primary",
	working: "text-sky-400",
	reviewing: "text-amber-400",
	done: "text-emerald-400",
	failed: "text-red-400",
	stopped: "text-muted-foreground",
};

export function BotLedger({
	workers,
	isLoading,
}: {
	workers: BotSession[];
	isLoading: boolean;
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
	const numbered = [...workers]
		.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
		.map((worker, index) => ({ worker, number: index + 1 }))
		.reverse();

	return (
		<section className="flex min-h-0 flex-col overflow-y-auto">
			<h2 className="flex items-baseline gap-2 px-4 pt-4 pb-2 text-sm font-semibold">
				<Trans>Ledger</Trans>
				<span className="text-xs font-normal tabular-nums text-muted-foreground">
					{workers.length}
				</span>
			</h2>
			{!isLoading && workers.length === 0 && (
				<p className="max-w-prose px-4 py-6 text-sm text-muted-foreground">
					<Trans>
						No workers yet. Ask the bot for something that needs code, and it
						starts one. Each worker shows up here with its stage.
					</Trans>
				</p>
			)}
			<ol aria-label={t({ message: "Workers" })}>
				{numbered.map(({ worker, number }) => {
					const stage = workerStage(worker);
					const isLocal = !!worker.hostId;
					return (
						<li
							key={worker.sessionId}
							className="grid grid-cols-[48px_28px_minmax(0,1fr)_96px_20px] items-center gap-3 border-t border-border/60 px-4 py-2.5 hover:bg-fill-hover"
						>
							<span className="font-mono text-xs tabular-nums text-muted-foreground">
								{formatClockTime(new Date(worker.createdAt))}
							</span>
							<span className="grid size-6 place-items-center rounded-md bg-muted font-mono text-[11px] font-semibold text-muted-foreground">
								{`w${number}`}
							</span>
							<span className="min-w-0">
								<span className="block truncate font-medium">
									{worker.title ?? t({ message: "Untitled task" })}
								</span>
								<span className="block truncate text-xs text-muted-foreground">
									{worker.role === "reviewer" ? (
										<Trans>reviewer</Trans>
									) : (
										<Trans>writer</Trans>
									)}
								</span>
							</span>
							<span
								className={cn(
									"flex items-center gap-1.5 text-xs font-medium",
									STAGE_TONE[stage],
								)}
							>
								<span className="size-1.5 rounded-full bg-current" />
								{stageLabel[stage]}
							</span>
							<span
								className="text-muted-foreground"
								title={
									isLocal
										? t({ message: "Runs on this machine" })
										: t({ message: "Runs on a cloud box" })
								}
							>
								{isLocal ? (
									<LuLaptop className="size-3.5" />
								) : (
									<LuCloud className="size-3.5" />
								)}
							</span>
						</li>
					);
				})}
			</ol>
		</section>
	);
}
