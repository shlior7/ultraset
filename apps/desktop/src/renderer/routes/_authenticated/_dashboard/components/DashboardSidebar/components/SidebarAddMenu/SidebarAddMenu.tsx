import { Trans, useLingui } from "@lingui/react/macro";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { cn } from "@superset/ui/utils";
import { type ReactNode, useState } from "react";
import { HiMiniPlus } from "react-icons/hi2";
import { LuBot } from "react-icons/lu";
import { CreateBotDialog } from "../../../CreateBotDialog";

/** A sidebar "+" that adds the lane's usual item or a bot filed under the lane. */
export function SidebarAddMenu({
	projectId,
	primaryLabel,
	primaryIcon,
	onPrimary,
	className,
}: {
	/** Null for the Sessions lane: the bot is a general one. */
	projectId: string | null;
	primaryLabel: ReactNode;
	primaryIcon: ReactNode;
	onPrimary: () => void;
	className?: string;
}) {
	const { t } = useLingui();
	const [creatingBot, setCreatingBot] = useState(false);

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<button
						type="button"
						aria-label={t({ message: "Add" })}
						onClick={(event) => event.stopPropagation()}
						onKeyDown={(event) => event.stopPropagation()}
						onContextMenu={(event) => event.stopPropagation()}
						className={cn(
							"items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-fill-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
							className,
						)}
					>
						<HiMiniPlus className="size-4" />
					</button>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					align="end"
					onClick={(event) => event.stopPropagation()}
				>
					<DropdownMenuItem onSelect={onPrimary}>
						{primaryIcon}
						{primaryLabel}
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => setCreatingBot(true)}>
						<LuBot className="size-4" />
						<Trans>New bot</Trans>
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			{creatingBot && (
				<CreateBotDialog
					open
					onOpenChange={setCreatingBot}
					projectId={projectId}
				/>
			)}
		</>
	);
}
