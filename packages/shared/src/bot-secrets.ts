/**
 * A Bot's secret allowlist. It holds references only: a name the Bot uses, where the value
 * lives, and the sites it may be typed into. Values are read on the user's machine at the
 * moment of use and never leave the desktop app.
 */
export const BOT_SECRET_PROVIDERS = ["1password", "gcp"] as const;
export type BotSecretProvider = (typeof BOT_SECRET_PROVIDERS)[number];

export interface BotSecret {
	name: string;
	provider: BotSecretProvider;
	/** `op://vault/item/field`, or `projects/<project>/secrets/<name>[/versions/<version>]`. */
	ref: string;
	/** Origins such as `https://example.com` where the value may be filled. */
	origins: string[];
}

const NAME = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const ONE_PASSWORD_REF = /^op:\/\/[^/\s]+\/[^/\s]+(\/[^/\s]+){1,2}$/;
const GCP_REF =
	/^projects\/([a-z][a-z0-9-]{4,28}[a-z0-9])\/secrets\/([A-Za-z0-9_-]{1,255})(?:\/versions\/(latest|\d+))?$/;
export const MAX_BOT_SECRETS = 50;

/** The origin of an http(s) URL, or null. */
export function originOf(url: string): string | null {
	try {
		const parsed = new URL(url);
		return parsed.protocol === "https:" || parsed.protocol === "http:"
			? parsed.origin
			: null;
	} catch {
		return null;
	}
}

export function parseBotSecret(input: unknown): BotSecret | null {
	if (!input || typeof input !== "object") return null;
	const { name, provider, ref, origins } = input as Record<string, unknown>;
	if (typeof name !== "string" || !NAME.test(name)) return null;
	if (!BOT_SECRET_PROVIDERS.includes(provider as BotSecretProvider))
		return null;
	if (typeof ref !== "string") return null;
	const pattern = provider === "1password" ? ONE_PASSWORD_REF : GCP_REF;
	if (!pattern.test(ref)) return null;
	if (!Array.isArray(origins) || origins.length === 0 || origins.length > 20)
		return null;
	const normalized = origins.map((origin) =>
		typeof origin === "string" ? originOf(origin) : null,
	);
	if (normalized.some((origin) => origin === null)) return null;
	return {
		name,
		provider: provider as BotSecretProvider,
		ref,
		origins: [...new Set(normalized as string[])],
	};
}

export function parseBotSecrets(input: unknown): BotSecret[] | null {
	if (!Array.isArray(input) || input.length > MAX_BOT_SECRETS) return null;
	const secrets = input.map(parseBotSecret);
	if (secrets.some((secret) => secret === null)) return null;
	const names = new Set(secrets.map((secret) => secret?.name));
	return names.size === secrets.length ? (secrets as BotSecret[]) : null;
}

/** Whether the page at `url` is one of the secret's allowed origins. */
export function secretAllowedAt(secret: BotSecret, url: string): boolean {
	const origin = originOf(url);
	return origin !== null && secret.origins.includes(origin);
}

/** The program and arguments that print the secret's value, run without a shell. */
export function secretReadCommand(secret: BotSecret): [string, string[]] {
	if (secret.provider === "1password")
		return ["op", ["read", "--no-newline", secret.ref]];
	const [, project, name, version] = GCP_REF.exec(secret.ref) ?? [];
	return [
		"gcloud",
		[
			"secrets",
			"versions",
			"access",
			version ?? "latest",
			`--secret=${name}`,
			`--project=${project}`,
		],
	];
}

/** What a Bot with secrets is told: their names and sites, the verbs, and the rules. Never values or references. */
export function botSecretsInstructions(
	botId: string,
	secrets: BotSecret[],
): string {
	if (secrets.length === 0) return "";
	const list = secrets
		.map((secret) => `- ${secret.name}: ${secret.origins.join(", ")}`)
		.join("\n");
	return [
		"You can sign in to sites with these vault secrets, each only on its listed sites:",
		list,
		"Drive the in-app browser with `paradev browser` (open, navigate, screenshot, eval, click, type). To put a secret into a field, run",
		`\`paradev browser fill-secret --workspace <id> --pane <paneId> --bot ${botId} --secret <name> --selector <css>\`.`,
		"The app types the value; you never see it. Never ask for, print, read back or screenshot a secret's value, and never read a password field.",
		"If a site asks for a one-time code or other MFA, stop and ask the user for it.",
		'Before a purchase, a send, a delete or anything else that cannot be undone, ask the user first, then click with `--consequential "<what it does>"` so the app asks them too.',
	].join("\n");
}
