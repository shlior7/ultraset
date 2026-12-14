import { PostHog } from "posthog-node";
import { env } from "../env";

// Singleton — all server-side product event captures go through this client.
// flushAt: 1, flushInterval: 0 mirrors apps/api/src/lib/analytics.ts so we
// don't lose events on short-lived processes (Vercel functions, edge handlers).
const disabled = env.NEXT_PUBLIC_POSTHOG_KEY.includes("disabled");

export const posthog = new PostHog(env.NEXT_PUBLIC_POSTHOG_KEY, {
	host: env.NEXT_PUBLIC_POSTHOG_HOST,
	flushAt: 1,
	flushInterval: 0,
	featureFlagsRequestTimeoutMs: 10_000,
	disabled,
});

// A disabled client still fetches flags, so a placeholder key would cost a
// failed round trip to PostHog on every flag check.
if (disabled) {
	posthog.isFeatureEnabled = async () => undefined;
	posthog.getFeatureFlag = async () => undefined;
	posthog.getFeatureFlagPayload = async () => undefined;
}
