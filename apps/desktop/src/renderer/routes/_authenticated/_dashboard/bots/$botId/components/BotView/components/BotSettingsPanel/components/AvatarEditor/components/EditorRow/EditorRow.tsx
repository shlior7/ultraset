import type { ReactNode } from "react";

export function EditorRow({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<div className="grid grid-cols-[72px_1fr] items-start gap-3">
			<span className="pt-1 text-xs text-muted-foreground">{label}</span>
			{children}
		</div>
	);
}
