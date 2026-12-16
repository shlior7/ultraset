import { cloudTrpc } from "renderer/lib/cloud-trpc";

/** False when the server has no sandbox gate, so cloud workspaces and cloud boxes cannot start. An API without the field keeps them offered. */
export function useCloudSandboxConfigured(): boolean {
	const { data } = cloudTrpc.cloudWorkspace.available.useQuery(undefined, {
		staleTime: 5 * 60_000,
		refetchOnWindowFocus: false,
	});
	return data?.sandboxConfigured !== false;
}
