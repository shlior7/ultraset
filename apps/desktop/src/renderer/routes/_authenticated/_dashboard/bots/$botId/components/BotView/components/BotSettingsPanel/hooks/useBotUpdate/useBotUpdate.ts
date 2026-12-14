import { useLingui } from "@lingui/react/macro";
import { toast } from "@superset/ui/sonner";
import { useCallback } from "react";
import { apiTrpcClient } from "renderer/lib/api-trpc-client";
import { cloudTrpc } from "renderer/lib/cloud-trpc";

type BotChanges = Omit<
	Parameters<typeof apiTrpcClient.agent.update.mutate>[0],
	"agentId"
>;

/** Saves one field and refreshes the bot; a failure shows a toast and returns false. */
export function useBotUpdate(botId: string) {
	const { t } = useLingui();
	const utils = cloudTrpc.useUtils();
	return useCallback(
		async (changes: BotChanges): Promise<boolean> => {
			try {
				await apiTrpcClient.agent.update.mutate({ agentId: botId, ...changes });
				await Promise.all([
					utils.agent.get.invalidate({ agentId: botId }),
					utils.agent.list.invalidate(),
				]);
				return true;
			} catch (error) {
				toast.error(t({ message: "Could not save the change" }), {
					description: error instanceof Error ? error.message : undefined,
				});
				return false;
			}
		},
		[botId, t, utils],
	);
}
