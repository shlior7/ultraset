import type { ReactNode } from "react";

export function SettingsGroup({
	title,
	children,
}: {
	title?: string;
	children: ReactNode;
}) {
	return (
		<section className="border-t border-border px-3 py-3">
			{title && (
				<h3 className="mb-1 px-2 text-xs font-semibold text-muted-foreground">
					{title}
				</h3>
			)}
			<div className="flex flex-col">{children}</div>
		</section>
	);
}
