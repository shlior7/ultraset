import { Alerter } from "@superset/ui/atoms/Alert";
import type { ReactNode } from "react";
import { DesktopNoticesGate } from "renderer/components/DesktopNotices";
import { LanguageAwareI18nProvider } from "renderer/components/LanguageAwareI18nProvider";
import { TelemetrySync } from "renderer/components/TelemetrySync";
import { ThemedToaster } from "renderer/components/ThemedToaster";
import { AuthProvider } from "renderer/providers/AuthProvider";
import { ElectronTRPCProvider } from "renderer/providers/ElectronTRPCProvider";

export function RootLayout({ children }: { children: ReactNode }) {
	return (
		<ElectronTRPCProvider>
			<TelemetrySync />
			<LanguageAwareI18nProvider>
				<AuthProvider>
					<DesktopNoticesGate>{children}</DesktopNoticesGate>
					<ThemedToaster />
					<Alerter />
				</AuthProvider>
			</LanguageAwareI18nProvider>
		</ElectronTRPCProvider>
	);
}
