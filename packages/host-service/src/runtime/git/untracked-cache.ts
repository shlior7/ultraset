import { createUserSimpleGit } from "./simple-git.ts";

const REFRESH_INTERVAL_MS = 10 * 60_000;

const writtenAt = new Map<string, number>();

/**
 * Host git runs with GIT_OPTIONAL_LOCKS=0, so `git status` never writes the
 * index and with it git's untracked cache: every full status re-walks the
 * worktree. One status that may take the optional lock, as a user's own
 * `git status` does, now and then keeps the cache in the index.
 */
export async function refreshUntrackedCache(
	worktreePath: string,
	gitEnv: Record<string, string>,
	now = Date.now(),
): Promise<void> {
	const last = writtenAt.get(worktreePath);
	if (last !== undefined && now - last < REFRESH_INTERVAL_MS) return;
	writtenAt.set(worktreePath, now);

	const { GIT_OPTIONAL_LOCKS: _, ...env } = gitEnv;
	await createUserSimpleGit(worktreePath, { env })
		.raw([
			"-c",
			"core.untrackedCache=true",
			"status",
			"--untracked-files=normal",
			"--porcelain",
		])
		.catch(() => {});
}
