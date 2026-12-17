import { Trans, useLingui } from "@lingui/react/macro";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { toast } from "@superset/ui/sonner";
import { cn } from "@superset/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useRef, useState } from "react";
import { HiMiniPlus } from "react-icons/hi2";
import { LuBot, LuSparkles } from "react-icons/lu";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { apiTrpcClient } from "renderer/lib/api-trpc-client";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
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
	const organizationId = useActiveOrganizationId();
	const currentOrganizationId = useRef(organizationId);
	currentOrganizationId.current = organizationId;
	const navigate = useNavigate();
	const utils = cloudTrpc.useUtils();

	const openBotDesigner = async () => {
		if (!organizationId) return;
		try {
			const designer = await apiTrpcClient.agent.ensureBotDesigner.mutate({
				organizationId,
			});
			await utils.agent.list.invalidate();
			if (currentOrganizationId.current !== organizationId) return;
			void navigate({ to: "/bots/$botId", params: { botId: designer.id } });
		} catch (error) {
			toast.error(t({ message: "Could not open the Bot Designer" }), {
				description: error instanceof Error ? error.message : undefined,
			});
		}
	};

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
					<DropdownMenuItem
						disabled={!organizationId}
						onSelect={() => void openBotDesigner()}
					>
						<LuSparkles className="size-4" />
						<Trans>Design a bot with the Bot Designer</Trans>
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
