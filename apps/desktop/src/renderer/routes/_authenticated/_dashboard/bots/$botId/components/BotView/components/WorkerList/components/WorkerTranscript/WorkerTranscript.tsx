import { Trans } from "@lingui/react/macro";
import {
	getHostServiceWsToken,
	resolveHostServiceHeaders,
} from "renderer/lib/host-service-auth";
import { AgentChatPane } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/ChatPane/components/AgentChatPane";
import { WorkspaceTrpcProvider } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceTrpcProvider";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";

const NO_PROMPTS: never[] = [];

/** A worker's own session, read only: its messages, tool steps and browser actions, live. */
export function WorkerTranscript({
	sessionId,
	title,
}: {
	sessionId: string;
	title: string;
}) {
	const { activeHostUrl } = useLocalHostService();
	if (!activeHostUrl) return null;
	return (
		<WorkspaceTrpcProvider
			cacheKey={`bot-worker:${sessionId}`}
			hostUrl={activeHostUrl}
			headers={() => resolveHostServiceHeaders(activeHostUrl)}
			wsToken={() => getHostServiceWsToken(activeHostUrl)}
		>
			<AgentChatPane
				agentSessionId={sessionId}
				agentName={title}
				workspaceId=""
				isActive={false}
				readOnly
				pendingPrompts={NO_PROMPTS}
				onPendingPromptsSent={() => {}}
				emptyState={
					<p className="text-xs text-muted-foreground">
						<Trans>This worker has not written anything yet.</Trans>
					</p>
				}
			/>
		</WorkspaceTrpcProvider>
	);
}
