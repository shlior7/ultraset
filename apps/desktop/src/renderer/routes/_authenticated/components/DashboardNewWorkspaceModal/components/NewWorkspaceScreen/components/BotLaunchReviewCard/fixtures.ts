import { botAvatarFromSeed } from "@superset/shared/bot-avatar";
import type { BotLaunchDraft } from "./BotLaunchReviewCard";

export const RELEASE_BOT: BotLaunchDraft = {
	seed: "release-boss",
	name: "Release boss",
	description: "Keeps the weekly desktop release moving.",
	instructions:
		"You own the weekly desktop release. Each Monday, list the merged pull requests since the last tag, group them into release notes, and open a release branch. Hand failing checks to a worker with the failing log. Ask before you tag or publish. Report what shipped, what slipped and why.",
	presetId: null,
	model: "anthropic/claude-opus-5-5",
	effort: "high",
	skills: "github, release notes, ci",
	botAvatar: botAvatarFromSeed("release-boss"),
	generated: true,
};

export const FALLBACK_BOT: BotLaunchDraft = {
	...RELEASE_BOT,
	seed: "flaky-tests",
	name: "Watch CI on main",
	description: "",
	instructions: "Watch CI on main and fix flaky tests.",
	model: null,
	effort: null,
	skills: "",
	botAvatar: botAvatarFromSeed("flaky-tests"),
	generated: false,
};
