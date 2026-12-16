import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { useEffect, useState } from "react";
import { cloudTrpc } from "renderer/lib/cloud-trpc";

const POLL_MS = 5000;

/**
 * The organization's cloud host sleeps when idle. When the picked host is that
 * VM, this offers to start it and shows its progress; any other offline host
 * gets the plain notice.
 */
export function CloudHostWake({ hostId }: { hostId: string }) {
	// GCE can still report TERMINATED for a moment after the start call returns.
	const [awaitingBoot, setAwaitingBoot] = useState(false);
	const status = cloudTrpc.cloudHost.status.useQuery(undefined, {
		refetchInterval: (query) => {
			const data = query.state.data;
			return data?.configured && (awaitingBoot || data.state !== "TERMINATED")
				? POLL_MS
				: false;
		},
	});
	const wake = cloudTrpc.cloudHost.wake.useMutation({
		onSuccess: () => setAwaitingBoot(true),
		onSettled: () => status.refetch(),
	});

	const host = status.data;
	useEffect(() => {
		if (host?.configured && host.state !== "TERMINATED") setAwaitingBoot(false);
	}, [host]);
	if (!host?.configured || host.hostId !== hostId) {
		return (
			<span className="truncate text-[11px] text-muted-foreground">
				<Trans>Host is offline</Trans>
			</span>
		);
	}

	if (
		wake.isPending ||
		awaitingBoot ||
		(host.state !== "TERMINATED" && !wake.isError)
	) {
		return (
			<span className="truncate text-[11px] text-muted-foreground">
				{host.state === "STOPPING" || host.state === "SUSPENDING" ? (
					<Trans>Host is stopping…</Trans>
				) : (
					<Trans>Starting host…</Trans>
				)}
			</span>
		);
	}

	return (
		<span className="flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground">
			<span className="truncate">
				{wake.error ? wake.error.message : <Trans>Host is asleep</Trans>}
			</span>
			<Button
				size="sm"
				variant="outline"
				className="h-6 px-2 text-[11px]"
				onClick={() => wake.mutate(undefined)}
			>
				<Trans>Start host</Trans>
			</Button>
		</span>
	);
}
