import { useLingui } from "@lingui/react/macro";
import { headerTabClassName } from "@superset/ui/lib/header-controls";
import type { BotSession } from "../../types";
import { WorkerList } from "../WorkerList";

/** The bot's right panel. Ledger is its only tab for now; lessons, mail and memory join it later. */
export function BotSidePanel({ workers }: { workers: BotSession[] }) {
	const { t } = useLingui();
	return (
		<aside
			aria-label={t({ message: "Bot details" })}
			className="flex w-80 shrink-0 flex-col border-l border-border/60"
		>
			<div
				role="tablist"
				className="flex h-10 shrink-0 items-center gap-1 px-1.5"
			>
				<button
					type="button"
					role="tab"
					aria-selected
					className={`${headerTabClassName(true)} gap-1.5 px-2.5`}
				>
					{t({ message: "Ledger" })}
					<span className="tabular-nums text-muted-foreground">
						{workers.length}
					</span>
				</button>
			</div>
			<div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto">
				<WorkerList workers={workers} />
			</div>
		</aside>
	);
}
