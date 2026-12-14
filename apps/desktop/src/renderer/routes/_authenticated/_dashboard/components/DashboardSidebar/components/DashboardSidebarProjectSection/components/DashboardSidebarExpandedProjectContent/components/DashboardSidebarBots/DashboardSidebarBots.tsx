import { useLingui } from "@lingui/react/macro";
import { useMatchRoute } from "@tanstack/react-router";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import { DashboardSidebarBotRow } from "./components/DashboardSidebarBotRow";

/** The bots filed under one project, or the general bots when `projectId` is null. */
export function DashboardSidebarBots({
	projectId,
	indented,
}: {
	projectId: string | null;
	indented: boolean;
}) {
	const { t } = useLingui();
	const organizationId = useActiveOrganizationId();
	const bots =
		cloudTrpc.agent.list.useQuery(
			{ organizationId: organizationId ?? "" },
			{ enabled: !!organizationId },
		).data ?? [];
	const matchRoute = useMatchRoute();
	const mine = bots.filter((bot) => (bot.projectId ?? null) === projectId);
	if (mine.length === 0) return null;

	return (
		<ul aria-label={t({ message: "Bots" })}>
			{mine.map((bot) => {
				const active = !!matchRoute({
					to: "/bots/$botId",
					params: { botId: bot.id },
				});
				return organizationId ? (
					<DashboardSidebarBotRow
						key={bot.id}
						bot={bot}
						organizationId={organizationId}
						active={active}
						indented={indented}
					/>
				) : null;
			})}
		</ul>
	);
}
