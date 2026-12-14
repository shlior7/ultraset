import { ENABLED_FEATURE_FLAGS } from "@superset/shared/constants";

export function useFeatureFlagEnabled(flag: string): boolean {
	return ENABLED_FEATURE_FLAGS.has(flag);
}

export function useFeatureFlagPayload(_flag: string): undefined {
	return undefined;
}
