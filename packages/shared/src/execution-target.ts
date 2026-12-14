/** Where a Bot's worker step runs: Anthropic's Claude Code cloud, or a Mac or VM host. */
export type ExecutionTarget = "claude-cloud" | "host";

/** What a step needs that only a Mac or VM host can give it. */
export interface StepNeeds {
	/** A browser pane, signed-in sites or vault logins. */
	browser?: boolean;
	/** Vault secrets; these never go into the cloud environment. */
	secrets?: boolean;
	/** Services the cloud setup script cannot start, such as the desktop app. */
	localServices?: boolean;
}

export interface RouteInput {
	/** The agent preset that runs the step; only Claude runs in the cloud. */
	agent: string;
	needs?: StepNeeds;
	/** A per-worker choice, which wins over the Bot's. */
	workerOverride?: ExecutionTarget | null;
	botOverride?: ExecutionTarget | null;
	/** False when the cloud is not set up on this account or just failed to start. */
	cloudAvailable: boolean;
}

export interface Route {
	target: ExecutionTarget;
	reason: string;
}

export function chooseExecutionTarget(input: RouteInput): Route {
	if (input.agent !== "claude") {
		return {
			target: "host",
			reason: `${input.agent} runs only on a Mac or VM host`,
		};
	}
	const needs = input.needs ?? {};
	const hostNeed = needs.browser
		? "a browser"
		: needs.secrets
			? "vault secrets"
			: needs.localServices
				? "local services"
				: null;
	if (hostNeed) return { target: "host", reason: `the step needs ${hostNeed}` };
	const override = input.workerOverride ?? input.botOverride;
	if (override === "host")
		return { target: "host", reason: "set to run on a host" };
	if (!input.cloudAvailable) {
		return {
			target: "host",
			reason: "Claude Cloud is not available, so it falls back to a host",
		};
	}
	return { target: "claude-cloud", reason: "a code-only Claude step" };
}
