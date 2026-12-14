import { Plural } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { useState } from "react";
import { LuChevronRight } from "react-icons/lu";
import type { Bot, BotSession } from "../../types";
import { WorkerList } from "../WorkerList";

/**
 * The bot's workers, folded into one line above its thread. A worker opens only when clicked,
 * and its transcript opens in the Ledger, so the thread stays the bot's own.
 */
export function WorkersInline({
	bot,
	workers,
	onOpenWorker,
}: {
	bot: Bot;
	workers: BotSession[];
	onOpenWorker: (sessionId: string) => void;
}) {
	const [expanded, setExpanded] = useState(false);
	const count = workers.length;
	if (count === 0) return null;
	return (
		<div className="shrink-0 shadow-[inset_0_-1px_0_var(--border)]">
			<button
				type="button"
				aria-expanded={expanded}
				onClick={() => setExpanded((open) => !open)}
				className="flex h-8 w-full items-center gap-1.5 px-3 text-xs text-muted-foreground hover:text-foreground"
			>
				<LuChevronRight
					aria-hidden
					className={cn(
						"size-3.5 transition-transform",
						expanded && "rotate-90",
					)}
				/>
				<Plural value={count} one="# worker" other="# workers" />
			</button>
			{expanded && (
				<div className="max-h-[60vh] overflow-y-auto pb-1">
					<WorkerList bot={bot} workers={workers} onToggle={onOpenWorker} />
				</div>
			)}
		</div>
	);
}
