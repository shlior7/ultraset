import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";

/**
 * The digest's "seen" mark.
 *
 * Persisted state policy (apps/desktop/AGENTS.md): a fixed-size singleton —
 * one number, no entity keys, so nothing can grow. When the digest goes away,
 * move `digest-seen-v1` to DEAD_KEYS in the same change that deletes this
 * file.
 */
export interface DigestSeenState {
	/**
	 * Newest agent activity the user has acknowledged, on the HOST clock —
	 * always a `lastAgentEventAt`/`createdAt` value read back off a workspace,
	 * never `Date.now()`. Mixing the two clocks is how the sibling notification
	 * store poisons its unread marks, and the digest would fail the same way:
	 * a host running a few seconds ahead makes every row permanently new.
	 */
	seenAt: number;
	/** Monotonic — a slow refetch must not roll the mark backwards. */
	markSeen: (at: number) => void;
}

export const useDigestSeenStore = create<DigestSeenState>()(
	devtools(
		persist(
			(set) => ({
				seenAt: 0,
				markSeen: (at) => {
					set((state) => (state.seenAt >= at ? state : { seenAt: at }));
				},
			}),
			{ name: "digest-seen-v1" },
		),
		{ name: "digest-seen" },
	),
);
