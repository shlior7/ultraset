import { join } from "node:path";
import { withSentryConfig } from "@sentry/nextjs";
import { config as dotenvConfig } from "dotenv";
import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

if (process.env.NODE_ENV !== "production") {
	dotenvConfig({
		path: join(process.cwd(), "../../.env"),
		override: true,
		quiet: true,
	});
}

const config: NextConfig = {
	reactCompiler: true,
	// Container builds (Cloud Run) set NEXT_OUTPUT=standalone; Vercel builds don't.
	...(process.env.NEXT_OUTPUT === "standalone"
		? {
				output: "standalone" as const,
				outputFileTracingRoot: join(process.cwd(), "../.."),
			}
		: {}),
	typescript: { ignoreBuildErrors: true },
	// Compiles @lingui/core/macro, reached through @superset/shared, at build
	// time. Version must stay in lockstep with @lingui/core.
	experimental: {
		swcPlugins: [["@lingui/swc-plugin", {}]],
	},
};

export default withSentryConfig(withWorkflow(config), {
	org: "superset-sh",
	project: "api",
	silent: !process.env.CI,
	authToken: process.env.SENTRY_AUTH_TOKEN,
	widenClientFileUpload: true,
	tunnelRoute: "/monitoring",
	disableLogger: true,
	automaticVercelMonitors: true,
});
