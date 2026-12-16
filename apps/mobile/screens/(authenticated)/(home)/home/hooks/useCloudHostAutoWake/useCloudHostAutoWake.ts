import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { apiClient } from "@/lib/trpc/client";
import { useRefreshHostsPresence } from "../useRefreshHostsPresence";

const PRESENCE_POLL_MS = 5_000;
const WAKE_TIMEOUT_MS = 120_000;

/**
 * Starts the organization's cloud host once when it is the offline host on
 * screen, and checks its presence often until it joins. True while it boots;
 * false for any other host, when the start failed, or after two minutes
 * without the host joining.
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
	const { mutate, reset } = wake;
	useEffect(() => {
		if (!isCloudHost || woken.current === offlineHostId) return;
		woken.current = offlineHostId;
		mutate();
	}, [isCloudHost, offlineHostId, mutate]);

	// Once the host is online, a later idle stop shows the plain offline view
	// instead of a wake that was never sent.
	useEffect(() => {
		if (offlineHostId === null) reset();
	}, [offlineHostId, reset]);

	const attempted = !wake.isIdle;
	const [gaveUp, setGaveUp] = useState(false);
	useEffect(() => {
		setGaveUp(false);
		if (!attempted) return;
		const timer = setTimeout(() => setGaveUp(true), WAKE_TIMEOUT_MS);
		return () => clearTimeout(timer);
	}, [attempted]);

	const waking = isCloudHost && attempted && !wake.isError && !gaveUp;
	useEffect(() => {
		if (!waking) return;
		const timer = setInterval(() => void refreshPresence(), PRESENCE_POLL_MS);
		return () => clearInterval(timer);
	}, [waking, refreshPresence]);
	return waking;
}
