export const SOCIAL_PROVIDERS = ["github", "google", "apple"] as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];

const CREDENTIAL_ENV: Record<SocialProvider, [string, string]> = {
	github: ["GH_CLIENT_ID", "GH_CLIENT_SECRET"],
	google: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
	apple: ["APPLE_CLIENT_ID", "APPLE_CLIENT_SECRET"],
};

// .env.local.example fills unused services with "fake-..." values, and
// self-hosted deploys start from that template.
function isRealCredential(value: string | undefined): value is string {
	return Boolean(value) && !value?.startsWith("fake-");
}

export function isSocialProviderConfigured(
	clientId: string | undefined,
	clientSecret: string | undefined,
): boolean {
	return isRealCredential(clientId) && isRealCredential(clientSecret);
}

export function configuredSocialProviders(
	environment: Record<string, string | undefined> = process.env,
): SocialProvider[] {
	return SOCIAL_PROVIDERS.filter((provider) => {
		const [idKey, secretKey] = CREDENTIAL_ENV[provider];
		return isSocialProviderConfigured(
			environment[idKey],
			environment[secretKey],
		);
	});
}

export function pickSocialProviders<
	T extends Partial<Record<SocialProvider, unknown>>,
>(providers: T, enabled: readonly SocialProvider[]): Partial<T> {
	return Object.fromEntries(
		Object.entries(providers).filter(([name]) =>
			enabled.includes(name as SocialProvider),
		),
	) as Partial<T>;
}
