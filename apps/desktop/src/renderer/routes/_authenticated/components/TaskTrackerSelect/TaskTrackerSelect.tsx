import { Trans, useLingui } from "@lingui/react/macro";
import type { TaskTracker } from "@superset/db/enums";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { toast } from "@superset/ui/sonner";
import { useEffect, useState } from "react";
import { env } from "renderer/env.renderer";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { apiTrpcClient } from "renderer/lib/api-trpc-client";
import { authClient } from "renderer/lib/auth-client";
import { cloudTrpc } from "renderer/lib/cloud-trpc";

const LINEAR_CONNECT_POLL_INTERVAL_MS = 3_000;
const LINEAR_CONNECT_WAIT_MS = 5 * 60_000;

interface TaskTrackerSelectProps {
	id?: string;
	triggerClassName?: string;
	ariaLabel?: string;
}

export function TaskTrackerSelect({
	id,
	triggerClassName,
	ariaLabel,
}: TaskTrackerSelectProps) {
	const { t } = useLingui();
	const activeOrganizationId = useActiveOrganizationId();
	const utils = cloudTrpc.useUtils();
	const [isConnectingLinear, setIsConnectingLinear] = useState(false);

	const { data: organizations } = cloudTrpc.organization.list.useQuery(
		undefined,
		{
			refetchInterval: isConnectingLinear
				? LINEAR_CONNECT_POLL_INTERVAL_MS
				: false,
		},
	);
	const organization = organizations?.find(
		(o) => o.id === activeOrganizationId,
	);

	const { data: session } = authClient.useSession();
	const { data: members } = cloudTrpc.organization.listMembers.useQuery(
		{
			includeDeactivated: false,
			organizationId: activeOrganizationId ?? undefined,
		},
		{ enabled: Boolean(activeOrganizationId) },
	);
	const isOwner =
		members?.find((m) => m.userId === session?.user?.id)?.role === "owner";

	const taskTracker = organization?.taskTracker;
	useEffect(() => {
		if (!isConnectingLinear) return;
		if (taskTracker === "linear") {
			setIsConnectingLinear(false);
			return;
		}
		const giveUp = setTimeout(
			() => setIsConnectingLinear(false),
			LINEAR_CONNECT_WAIT_MS,
		);
		return () => clearTimeout(giveUp);
	}, [isConnectingLinear, taskTracker]);

	async function handleTaskTrackerChange(next: TaskTracker): Promise<void> {
		if (!organization || next === organization.taskTracker) return;
		try {
			if (next === "linear") {
				const connection =
					await apiTrpcClient.integration.linear.getConnection.query({
						organizationId: organization.id,
					});
				if (!connection || connection.needsReconnect) {
					setIsConnectingLinear(true);
					window.open(
						`${env.NEXT_PUBLIC_WEB_URL}/integrations/linear?taskTracker=linear`,
						"_blank",
					);
					return;
				}
			}
			await apiTrpcClient.organization.update.mutate({
				id: organization.id,
				taskTracker: next,
			});
			await utils.organization.list.invalidate();
			toast.success(t({ message: "Task tracker updated" }));
		} catch (error) {
			console.error("[task-tracker-select] Task tracker update failed:", error);
			toast.error(t({ message: "Failed to update task tracker" }));
		}
	}

	if (!organization) return null;

	return (
		<Select
			value={organization.taskTracker}
			onValueChange={(value) => handleTaskTrackerChange(value as TaskTracker)}
			disabled={!isOwner}
		>
			<SelectTrigger
				id={id}
				size="sm"
				className={triggerClassName}
				aria-label={ariaLabel}
			>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value="superset">
					<Trans>Ultraset</Trans>
				</SelectItem>
				<SelectItem value="linear">
					<Trans>Linear</Trans>
				</SelectItem>
			</SelectContent>
		</Select>
	);
}
