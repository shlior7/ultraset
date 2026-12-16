import { cloudTrpc } from "renderer/lib/cloud-trpc";

/** False only once the server says billing is off, so a paying org never loses Billing while the plan loads. */
export function useBillingEnabled(): boolean {
	const { data } = cloudTrpc.billing.activePlan.useQuery(undefined);
	return data?.billingEnabled !== false;
}
