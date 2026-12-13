import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { FaGithub } from "react-icons/fa";
import { HiXMark } from "react-icons/hi2";
import { SiLinear } from "react-icons/si";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { useTaskTracker } from "renderer/hooks/useTaskTracker";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import { useLinearConnection } from "../../../../hooks/useLinearWorkspace";
import {
	type IntegrationSuggestion,
	useTasksFilterStore,
} from "../../../../stores/tasks-filter-state";

export function IntegrationSuggestions() {
	const { t } = useLingui();
	const navigate = useNavigate();
	const organizationId = useActiveOrganizationId();
	const taskTracker = useTaskTracker();
	const { dismissedIntegrationSuggestions, dismissIntegrationSuggestion } =
		useTasksFilterStore();
	const linearConnection = useLinearConnection();
	const githubInstallations =
		cloudTrpc.integration.github.listInstallations.useQuery(
			{ organizationId: organizationId ?? "" },
			{ enabled: !!organizationId },
		);

	const suggestions: Array<{
		id: IntegrationSuggestion;
		icon: ReactNode;
		text: ReactNode;
	}> = [];
	if (
		taskTracker !== "linear" &&
		linearConnection.isSuccess &&
		(!linearConnection.data || linearConnection.data.needsReconnect)
	) {
		suggestions.push({
			id: "linear",
			icon: <SiLinear className="size-4" />,
			text: (
				<Trans>Connect Linear to track tasks in your Linear workspace.</Trans>
			),
		});
	}
	if (
		githubInstallations.isSuccess &&
		!githubInstallations.data.some((installation) => !installation.suspended)
	) {
		suggestions.push({
			id: "github",
			icon: <FaGithub className="size-4" />,
			text: (
				<Trans>Connect GitHub to see and start work on GitHub issues.</Trans>
			),
		});
	}
	const visible = suggestions.filter(
		(suggestion) => !dismissedIntegrationSuggestions.includes(suggestion.id),
	);
	if (visible.length === 0) return null;

	return (
		<div className="flex flex-col gap-1 border-b px-4 py-2">
			{visible.map((suggestion) => (
				<div
					key={suggestion.id}
					className="flex items-center gap-3 rounded-md bg-muted/40 px-3 py-1.5 text-sm"
				>
					{suggestion.icon}
					<span className="min-w-0 flex-1 truncate text-muted-foreground">
						{suggestion.text}
					</span>
					<Button
						variant="outline"
						size="sm"
						className="h-7"
						onClick={() => navigate({ to: "/settings/integrations" })}
					>
						<Trans>Connect</Trans>
					</Button>
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label={t({ message: "Dismiss" })}
						onClick={() => dismissIntegrationSuggestion(suggestion.id)}
					>
						<HiXMark />
					</Button>
				</div>
			))}
		</div>
	);
}
