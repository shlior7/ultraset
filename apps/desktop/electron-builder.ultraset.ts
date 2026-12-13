/**
 * Electron Builder Configuration - Ultraset
 *
 * Installs beside the stable app. Build with SUPERSET_WORKSPACE_NAME=ultraset
 * so the app also gets its own profile, home dir and link scheme at runtime.
 */

import type { Configuration } from "electron-builder";
import baseConfig from "./electron-builder";

const config: Configuration = {
	...baseConfig,
	appId: "com.superset.desktop.ultraset",
	// Only its own scheme, so sign-in links meant for the stable app stay there.
	protocols: {
		name: "Ultraset",
		schemes: ["superset-ultraset"],
	},
	// No release feed for the fork.
	publish: null,
};

export default config;
