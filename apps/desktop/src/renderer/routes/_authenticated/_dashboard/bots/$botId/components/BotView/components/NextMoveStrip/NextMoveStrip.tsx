import { Trans } from "@lingui/react/macro";
import { formatRelativeTime } from "@superset/i18n/format";

/** One quiet line: what the bot needs from you next. The reason shows on hover. */
export function NextMoveStrip({
	move,
	reason,
	at,
}: {
	move: string | null;
	reason: string | null;
	at: Date | string | null;
}) {
	return (
		<p
			aria-live="polite"
			title={reason ?? undefined}
			className="flex h-8 shrink-0 items-center gap-2 px-4 text-sm"
		>
			<span className="shrink-0 text-xs font-medium text-sidebar-primary">
				<Trans>Your move</Trans>
			</span>
			<span className="min-w-0 flex-1 truncate text-muted-foreground">
				{move ?? <Trans>Nothing needed from you yet.</Trans>}
			</span>
			{move && at && (
				<time
					dateTime={new Date(at).toISOString()}
					className="shrink-0 text-xs text-muted-foreground"
				>
					{formatRelativeTime(new Date(at))}
				</time>
			)}
		</p>
	);
}
