import { afterEach, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { simpleGit } from "simple-git";
import { refreshUntrackedCache } from "./untracked-cache";

const tempRoots: string[] = [];

afterEach(async () => {
	await Promise.all(
		tempRoots
			.splice(0)
			.map((root) => rm(root, { recursive: true, force: true })),
	);
});

const hasUntrackedCache = async (dir: string) =>
	(await readFile(path.join(dir, ".git", "index"))).includes("UNTR");

test("writes git's untracked cache once per interval, despite GIT_OPTIONAL_LOCKS=0", async () => {
	const dir = await mkdtemp(path.join(tmpdir(), "untracked-cache-"));
	tempRoots.push(dir);
	const git = simpleGit(dir);
	await git.init();
	await writeFile(path.join(dir, "a.txt"), "x");
	await git.raw(["add", "a.txt"]);
	await git.raw([
		"-c",
		"user.name=t",
		"-c",
		"user.email=t@t",
		"commit",
		"-qm",
		"init",
	]);
	const env = { ...process.env, GIT_OPTIONAL_LOCKS: "0" } as Record<
		string,
		string
	>;

	await refreshUntrackedCache(dir, env, 0);
	expect(await hasUntrackedCache(dir)).toBe(true);

	await git.raw(["update-index", "--no-untracked-cache"]);
	await refreshUntrackedCache(dir, env, 60_000);
	expect(await hasUntrackedCache(dir)).toBe(false);

	await refreshUntrackedCache(dir, env, 11 * 60_000);
	expect(await hasUntrackedCache(dir)).toBe(true);
});
