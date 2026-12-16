/** A self-hosted deploy with no billing (STRIPE_DISABLED): every organization is on Pro. */
export function billingDisabled(): boolean {
	return Boolean(process.env.STRIPE_DISABLED);
}
