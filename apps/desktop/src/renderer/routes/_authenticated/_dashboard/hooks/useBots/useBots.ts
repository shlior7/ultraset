import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { cloudTrpc } from "renderer/lib/cloud-trpc";

export function useBots() {
	const organizationId = useActiveOrganizationId();
	const query = cloudTrpc.agent.list.useQuery(
		{ organizationId: organizationId ?? "" },
		{ enabled: !!organizationId },
	);
	return {
		organizationId,
		bots: query.data ?? [],
		isLoading: query.isLoading,
	};
}
