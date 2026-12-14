import { cn } from "@superset/ui/utils";
import type { ComponentType, ReactNode } from "react";

export function SettingsRow({
	icon: Icon,
	label,
	value,
	inert = false,
	children,
}: {
	icon: ComponentType<{ className?: string }>;
	label: string;
	value?: string;
	/** Shown for the whole panel's shape, but not built yet. */
	inert?: boolean;
	children?: ReactNode;
}) {
	return (
		<div
			className={cn(
				"flex min-h-9 items-center gap-2.5 rounded-md px-2 text-sm",
				inert ? "text-muted-foreground" : "text-foreground",
			)}
		>
			<Icon className="size-4 shrink-0 text-muted-foreground" />
			<span className="min-w-0 flex-1 truncate">{label}</span>
			{children ??
				(value && (
					<span className="shrink-0 text-xs text-muted-foreground">
						{value}
					</span>
				))}
		</div>
	);
}
