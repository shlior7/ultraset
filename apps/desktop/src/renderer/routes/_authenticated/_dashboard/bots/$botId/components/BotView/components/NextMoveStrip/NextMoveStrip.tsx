import { Trans } from "@lingui/react/macro";
import { formatRelativeTime } from "@superset/i18n/format";

export function NextMoveStrip({
	move,
	reason,
	at,
}: {
	move: string | null;
	reason: string | null;
	at: Date | string | null;
}) {
	if (!move) {
		return (
			<div className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-3 text-sm text-muted-foreground">
				<span className="text-xs font-semibold text-sidebar-primary">
					<Trans>Your move</Trans>
				</span>
				<Trans>Nothing yet. The bot sets one at the end of each report.</Trans>
			</div>
		);
	}
	return (
		<section
			aria-live="polite"
			className="flex shrink-0 items-start gap-4 border-b border-border bg-gradient-to-r from-sidebar-primary/10 to-transparent to-60% px-4 py-3"
		>
			<span className="pt-0.5 text-xs font-semibold whitespace-nowrap text-sidebar-primary">
				<Trans>Your move</Trans>
			</span>
			<div className="min-w-0 flex-1">
				<p className="font-medium text-pretty">{move}</p>
				{reason && (
					<p className="mt-0.5 text-sm text-muted-foreground text-pretty">
						{reason}
					</p>
				)}
			</div>
			{at && (
				<time
					dateTime={new Date(at).toISOString()}
					className="pt-0.5 text-xs whitespace-nowrap text-muted-foreground"
				>
					{formatRelativeTime(new Date(at))}
				</time>
			)}
		</section>
	);
}
