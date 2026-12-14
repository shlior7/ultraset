import type { ReactNode } from "react";

// The spine runs under the row above; each step branches off it with a
// quarter curve that lands on the middle of its 28px row, and the last step
// ends the spine at its branch.
const RAIL_STEP =
	"relative ps-5 [--rail:color-mix(in_oklab,var(--color-foreground)_14%,var(--color-background))] before:absolute before:top-0 before:start-[6px] before:h-full before:w-px before:bg-(--rail) last:before:h-[7px] after:absolute after:top-[6px] after:start-[6px] after:size-2 after:rounded-es-[8px] after:border-(--rail) after:border-b after:border-s";

export function RailStep({ children }: { children: ReactNode }) {
	return <div className={RAIL_STEP}>{children}</div>;
}
