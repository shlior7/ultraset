import { Trans } from "@lingui/react/macro";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { useBillingEnabled } from "renderer/hooks/useBillingEnabled";
import { useSettingsSearchQuery } from "renderer/stores/settings-state";
import { z } from "zod";
import { getMatchingItemsForSection } from "../utils/settings-search";
import { BillingOverview } from "./components/BillingOverview";
import { useCheckoutReturn } from "./hooks/useCheckoutReturn";

export const Route = createFileRoute("/_authenticated/settings/billing/")({
	validateSearch: z.object({
		checkout: z.string().optional(),
		organization: z.string().optional(),
		plan: z.string().optional(),
	}),
	component: BillingPage,
});

function BillingPage() {
	const searchQuery = useSettingsSearchQuery();
	useCheckoutReturn(Route.useSearch());
	const billingEnabled = useBillingEnabled();

	const visibleItems = useMemo(() => {
		if (!searchQuery) return null;
		return getMatchingItemsForSection(searchQuery, "billing").map(
			(item) => item.id,
		);
	}, [searchQuery]);

	if (!billingEnabled) {
		return (
			<p className="p-6 text-sm text-muted-foreground">
				<Trans>
					Billing is off on this server. Every organization has Pro.
				</Trans>
			</p>
		);
	}

	return <BillingOverview visibleItems={visibleItems} />;
}
