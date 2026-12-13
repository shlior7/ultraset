import { mkdirSync } from "node:fs";
import path from "node:path";
import { app } from "electron";
import { getWorkspaceName } from "shared/env.shared";
import { pinLegacyAppName } from "./legacy-app-name";

pinLegacyAppName();

// A packaged build baked with a workspace name installs beside the stable app,
// so it needs its own profile or the single-instance lock hands off to it.
const workspace = getWorkspaceName();
if (workspace && process.env.NODE_ENV !== "development") {
	const profilePath = path.join(
		app.getPath("appData"),
		`${app.name}-${workspace}`,
	);
	mkdirSync(profilePath, { recursive: true });
	app.setPath("userData", profilePath);
	app.setPath("sessionData", profilePath);
}
