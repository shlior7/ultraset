import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { toast } from "@superset/ui/sonner";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { LuArchive } from "react-icons/lu";
import { apiTrpcClient } from "renderer/lib/api-trpc-client";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import { DiscardConfirmDialog } from "renderer/routes/_authenticated/_dashboard/components/DiscardConfirmDialog";

export function ArchiveBotButton({
	botId,
	botName,
}: {
	botId: string;
	botName: string;
}) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const utils = cloudTrpc.useUtils();
	const [confirmOpen, setConfirmOpen] = useState(false);
	const [archiving, setArchiving] = useState(false);

	const archive = async () => {
		setConfirmOpen(false);
		setArchiving(true);
		try {
			await apiTrpcClient.agent.archive.mutate({ agentId: botId });
			await utils.agent.list.invalidate();
			toast.success(t({ message: `Archived ${botName}` }));
			void navigate({ to: "/" });
		} catch (error) {
			setArchiving(false);
			toast.error(t({ message: "Could not archive the bot" }), {
				description: error instanceof Error ? error.message : undefined,
			});
		}
	};

	return (
		<>
			<Button
				variant="ghost"
				size="sm"
				className="justify-start gap-2 text-destructive hover:text-destructive"
				disabled={archiving}
				onClick={() => setConfirmOpen(true)}
			>
				<LuArchive className="size-4" />
				<Trans>Archive bot</Trans>
			</Button>
			<DiscardConfirmDialog
				open={confirmOpen}
				onOpenChange={setConfirmOpen}
				title={t({ message: `Archive ${botName}?` })}
				description={t({
					message:
						"The bot stops and leaves the sidebar. Its running turns are interrupted.",
				})}
				confirmLabel={t({ message: "Archive" })}
				onConfirm={() => void archive()}
			/>
		</>
	);
}
