import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { apiClient } from "@/lib/trpc/client";
import { useOrganizations } from "@/screens/(authenticated)/hooks/useOrganizations";
import { useRefreshHostsPresence } from "../useRefreshHostsPresence";

const POLL_MS = 5_000;
const WAKE_TIMEOUT_MS = 120_000;
const STOPPING = new Set(["STOPPING", "SUSPENDING"]);

/**
 * Starts the organization's cloud host once when it is the offline host on
 * screen, after any stop in progress ends, and checks its presence often until
 * it joins. True while it boots; false for any other host, when the start
 * failed, or two minutes after the first try.
 */
export function useCloudHostAutoWake(offlineHostId: string | null): boolean {
	const { activeOrganizationId } = useOrganizations();
	const refreshPresence = useRefreshHostsPresence();
	const status = useQuery({
		queryKey: ["cloud-host-status", activeOrganizationId],
		queryFn: () => apiClient.cloudHost.status.query(),
		enabled: offlineHostId !== null && !!activeOrganizationId,
		staleTime: 60_000,
		refetchInterval: (query) => {
			const data = query.state.data;
			return data?.configured && STOPPING.has(data.state) ? POLL_MS : false;
		},
	});
	const wake = useMutation({
		mutationFn: () => apiClient.cloudHost.wake.mutate(),
	});

	const host = status.data?.configured ? status.data : null;
	const isCloudHost = offlineHostId !== null && host?.hostId === offlineHostId;
	const stopping = isCloudHost && STOPPING.has(host?.state ?? "");
	const woken = useRef<string | null>(null);
	const { mutate } = wake;
	useEffect(() => {
		if (!isCloudHost || stopping || woken.current === offlineHostId) return;
		woken.current = offlineHostId;
		mutate();
	}, [isCloudHost, stopping, offlineHostId, mutate]);

	const started = stopping || !wake.isIdle;
	const [gaveUp, setGaveUp] = useState(false);
	useEffect(() => {
		if (!started) return;
		const timer = setTimeout(() => setGaveUp(true), WAKE_TIMEOUT_MS);
		return () => clearTimeout(timer);
	}, [started]);

	const waking = isCloudHost && started && !wake.isError && !gaveUp;
	useEffect(() => {
		if (!waking) return;
		const timer = setInterval(() => void refreshPresence(), POLL_MS);
		return () => clearInterval(timer);
	}, [waking, refreshPresence]);
	return waking;
}
