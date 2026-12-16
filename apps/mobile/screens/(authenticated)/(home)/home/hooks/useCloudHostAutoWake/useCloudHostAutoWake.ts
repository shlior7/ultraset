import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { apiClient } from "@/lib/trpc/client";
import { useRefreshHostsPresence } from "../useRefreshHostsPresence";

const PRESENCE_POLL_MS = 5_000;

/**
 * Starts the organization's cloud host once when it is the offline host on
 * screen, and checks its presence often until it joins. True while it boots;
 * false for any other host, or when the start failed.
 */
export function useCloudHostAutoWake(offlineHostId: string | null): boolean {
	const refreshPresence = useRefreshHostsPresence();
	const status = useQuery({
		queryKey: ["cloud-host-status"],
		queryFn: () => apiClient.cloudHost.status.query(),
		enabled: offlineHostId !== null,
		staleTime: 60_000,
	});
	const wake = useMutation({
		mutationFn: () => apiClient.cloudHost.wake.mutate(),
	});

	const isCloudHost =
		offlineHostId !== null &&
		status.data?.configured === true &&
		status.data.hostId === offlineHostId;
	const woken = useRef<string | null>(null);
	const { mutate } = wake;
	useEffect(() => {
		if (!isCloudHost || woken.current === offlineHostId) return;
		woken.current = offlineHostId;
		mutate();
	}, [isCloudHost, offlineHostId, mutate]);

	const waking = isCloudHost && !wake.isError;
	useEffect(() => {
		if (!waking) return;
		const timer = setInterval(() => void refreshPresence(), PRESENCE_POLL_MS);
		return () => clearInterval(timer);
	}, [waking, refreshPresence]);
	return waking;
}
