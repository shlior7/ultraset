import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { apiTrpcClient } from "renderer/lib/api-trpc-client";
import {
	getHostServiceWsToken,
	resolveHostServiceHeaders,
} from "renderer/lib/host-service-auth";
import { AgentChatPane } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/ChatPane/components/AgentChatPane";
import { WorkspaceTrpcProvider } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceTrpcProvider";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import type { Bot } from "../../types";

const NO_PROMPTS: never[] = [];

/** The bot's main session. It runs in the cloud worker, so it has no workspace of its own. */
export function BotChat({ bot }: { bot: Bot }) {
	const { t } = useLingui();
	const { activeHostUrl } = useLocalHostService();
	const [sessionId, setSessionId] = useState(bot.mainSessionId);
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		if (sessionId) return;
		let cancelled = false;
		apiTrpcClient.agent.mainSession
			.mutate({ agentId: bot.id })
			.then((result) => {
				if (!cancelled) setSessionId(result.sessionId);
			})
			.catch(() => {
				if (!cancelled) setFailed(true);
			});
		return () => {
			cancelled = true;
		};
	}, [bot.id, sessionId]);

	return (
		<aside
			aria-label={t({ message: "Chat" })}
			className="flex min-h-0 flex-col border-l border-border bg-background"
		>
			{failed ? (
				<p className="p-4 text-sm text-muted-foreground">
					<Trans>
						Only the bot's creator or an org admin can chat with it.
					</Trans>
				</p>
			) : sessionId && activeHostUrl ? (
				<WorkspaceTrpcProvider
					cacheKey={`bot:${bot.id}`}
					hostUrl={activeHostUrl}
					headers={() => resolveHostServiceHeaders(activeHostUrl)}
					wsToken={() => getHostServiceWsToken(activeHostUrl)}
				>
					<AgentChatPane
						agentSessionId={sessionId}
						agentName={bot.name}
						workspaceId=""
						isActive
						pendingPrompts={NO_PROMPTS}
						onPendingPromptsSent={() => {}}
					/>
				</WorkspaceTrpcProvider>
			) : (
				<div className="flex-1" aria-busy />
			)}
		</aside>
	);
}
