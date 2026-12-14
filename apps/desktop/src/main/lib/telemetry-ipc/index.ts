import { isTelemetryEnabled } from "@superset/agent-setup/telemetry";
import { ipcMain } from "electron";
import { TELEMETRY_ENABLED_CHANNEL } from "shared/telemetry-ipc";

export function registerTelemetryIpc(): void {
	ipcMain.on(TELEMETRY_ENABLED_CHANNEL, (event) => {
		event.returnValue = isTelemetryEnabled();
	});
}
