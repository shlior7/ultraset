import { useEffect } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { setTelemetryEnabled } from "renderer/lib/telemetry";

export function TelemetrySync() {
	const utils = electronTrpc.useUtils();
	const { data } = electronTrpc.settings.getTelemetryState.useQuery();
	electronTrpc.settings.onTelemetryChange.useSubscription(undefined, {
		onData: (state) =>
			utils.settings.getTelemetryState.setData(undefined, state),
	});
	const enabled = data ? data.enabled && !data.doNotTrack : undefined;

	useEffect(() => {
		if (enabled !== undefined) setTelemetryEnabled(enabled);
	}, [enabled]);

	return null;
}
