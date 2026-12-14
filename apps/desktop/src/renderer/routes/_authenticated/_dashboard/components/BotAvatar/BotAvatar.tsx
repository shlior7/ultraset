import { cn } from "@superset/ui/utils";

const SIZES = {
	sm: "size-5 rounded-md text-[11px]",
	md: "size-6 rounded-md text-xs",
	lg: "size-14 rounded-2xl text-xl",
} as const;

export const DEFAULT_BOT_COLOR = "#e07850";

export function BotAvatar({
	name,
	color,
	size = "sm",
	className,
}: {
	name: string;
	color?: string | null;
	size?: keyof typeof SIZES;
	className?: string;
}) {
	return (
		<span
			aria-hidden
			className={cn(
				"grid shrink-0 place-items-center font-semibold text-black/75",
				SIZES[size],
				className,
			)}
			style={{ backgroundColor: color || DEFAULT_BOT_COLOR }}
		>
			{name.trim().charAt(0).toUpperCase() || "?"}
		</span>
	);
}
