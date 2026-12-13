/**
 * Electron Builder Configuration - Ultraset
 *
 * Installs beside the stable app. Build with SUPERSET_WORKSPACE_NAME set (e.g.
 * "ultraset", "ultraset-local") so the app also gets its own profile, home dir
 * and link scheme at runtime; this config matches its bundle id and scheme.
 */

import type { Configuration } from "electron-builder";
import baseConfig from "./electron-builder";

const workspace = process.env.SUPERSET_WORKSPACE_NAME || "ultraset";

const config: Configuration = {
	...baseConfig,
	appId: `com.superset.desktop.${workspace}`,
	// Only its own scheme, so sign-in links meant for the stable app stay there.
	protocols: {
		name: process.env.DESKTOP_DISPLAY_NAME || "Ultraset",
		schemes: [`superset-${workspace}`],
	},
	// No release feed for the fork.
	publish: null,
};

export default config;
