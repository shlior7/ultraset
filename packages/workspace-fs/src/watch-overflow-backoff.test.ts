import { afterEach, describe, expect, it } from "bun:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { getSearchIndex } from "./search";
import type { FsWatchEvent } from "./types";
import {
	FsWatcherManager,
	type FsWatcherManagerOptions,
	type OverflowTimers,
} from "./watch";

/**
 * FSEvents overflow → coalesced, backed-off rescan. Overflow errors are
 * injected at the handler (`onUnexpectedError`) because the real kernel-queue
 * overflow can't be triggered deterministically in a unit test; everything
 * downstream of the handler (scheduling, coalescing, emit) is the real code.
 * Reaches into manager internals via structural casts — same pattern as
 * watch-pathtypes-growth.test.ts.
 */

const OVERFLOW_ERROR = new Error(
	"Events were dropped by the FSEvents client. File system must be re-scanned.",
);

interface WatcherStateView {
	overflowRescanTimer: unknown;
	overflowRescanDelayMs: number;
	overflowsCoalesced: number;
}

interface FsWatcherManagerInternal {
	watchers: Map<string, WatcherStateView>;
	onUnexpectedError(error: unknown, state: WatcherStateView): void;
}

const tempRoots: string[] = [];
const managers: FsWatcherManager[] = [];

afterEach(async () => {
	await Promise.all(managers.splice(0).map((m) => m.close()));
	await Promise.all(
		tempRoots
			.splice(0)
			.map((rootPath) => fs.rm(rootPath, { recursive: true, force: true })),
	);
});

async function createTempRoot(): Promise<string> {
	const tempPath = await fs.mkdtemp(path.join(os.tmpdir(), "watch-overflow-"));
	const rootPath = await fs.realpath(tempPath);
	tempRoots.push(rootPath);
	return rootPath;
}

function createClock() {
	let now = 1_000_000;
	let nextId = 0;
	const pending = new Map<number, { at: number; callback: () => void }>();
	const timers: OverflowTimers = {
		setTimeout: (callback, delayMs) => {
			nextId += 1;
			pending.set(nextId, { at: now + delayMs, callback });
			return nextId;
		},
		clearTimeout: (handle) => {
			pending.delete(handle as number);
		},
	};
	return {
		now: () => now,
		timers,
		pending: () => pending.size,
		/** Moves time forward, running each due timer at its own time. */
		advance(ms: number) {
			const end = now + ms;
			for (;;) {
				let due: [number, { at: number; callback: () => void }] | undefined;
				for (const entry of pending) {
					if (entry[1].at <= end && (!due || entry[1].at < due[1].at)) {
						due = entry;
					}
				}
				if (!due) break;
				pending.delete(due[0]);
				now = due[1].at;
				due[1].callback();
			}
			now = end;
		},
	};
}

type Clock = ReturnType<typeof createClock>;

function createManager(
	clock: Clock,
	options: FsWatcherManagerOptions,
): FsWatcherManager {
	const manager = new FsWatcherManager({
		...options,
		now: clock.now,
		overflowTimers: clock.timers,
	});
	managers.push(manager);
	return manager;
}

async function subscribeWithEvents(
	manager: FsWatcherManager,
	rootPath: string,
	clock: Clock,
): Promise<{
	events: FsWatchEvent[];
	rescanTimes: number[];
	state: WatcherStateView;
}> {
	const events: FsWatchEvent[] = [];
	const rescanTimes: number[] = [];
	await manager.subscribe({ absolutePath: rootPath }, (batch) => {
		events.push(...batch.events);
		for (const event of batch.events) {
			if (event.kind === "overflow") rescanTimes.push(clock.now());
		}
	});
	expect(events).toEqual([
		{ kind: "overflow", absolutePath: rootPath, isDirectory: true },
	]);
	events.length = 0;
	rescanTimes.length = 0;
	const internal = manager as unknown as FsWatcherManagerInternal;
	const state = internal.watchers.get(rootPath);
	if (!state) throw new Error("watcher state missing");
	return { events, rescanTimes, state };
}

function injectOverflow(manager: FsWatcherManager, state: WatcherStateView) {
	(manager as unknown as FsWatcherManagerInternal).onUnexpectedError(
		OVERFLOW_ERROR,
		state,
	);
}

const overflowEvents = (events: FsWatchEvent[]) =>
	events.filter((event) => event.kind === "overflow");

describe("FSEvents overflow rescan backoff", () => {
	it("coalesces an overflow burst into one trailing rescan event", async () => {
		const rootPath = await createTempRoot();
		const clock = createClock();
		const manager = createManager(clock, {
			overflowRescanInitialMs: 100,
			overflowRescanMaxMs: 400,
			overflowBackoffResetMs: 10_000,
		});
		const { events, rescanTimes, state } = await subscribeWithEvents(
			manager,
			rootPath,
			clock,
		);
		const start = clock.now();

		for (let i = 0; i < 25; i++) {
			injectOverflow(manager, state);
		}
		expect(state.overflowsCoalesced).toBe(25);
		clock.advance(99);
		expect(overflowEvents(events)).toHaveLength(0);

		clock.advance(1_000);
		expect(rescanTimes).toEqual([start + 100]);
		expect(overflowEvents(events)[0]).toEqual({
			kind: "overflow",
			absolutePath: rootPath,
			isDirectory: true,
		});
	});

	it("backs off exponentially to the cap while overflows keep arriving, and resets after quiet", async () => {
		const rootPath = await createTempRoot();
		const clock = createClock();
		const manager = createManager(clock, {
			overflowRescanInitialMs: 50,
			overflowRescanMaxMs: 200,
			overflowBackoffResetMs: 300,
		});
		const { rescanTimes, state } = await subscribeWithEvents(
			manager,
			rootPath,
			clock,
		);

		injectOverflow(manager, state);
		expect(state.overflowRescanDelayMs).toBe(50);
		clock.advance(50);
		expect(rescanTimes).toHaveLength(1);
		expect(state.overflowRescanDelayMs).toBe(100);

		injectOverflow(manager, state);
		clock.advance(100);
		expect(rescanTimes).toHaveLength(2);
		expect(state.overflowRescanDelayMs).toBe(200);

		injectOverflow(manager, state);
		clock.advance(200);
		expect(rescanTimes).toHaveLength(3);
		expect(state.overflowRescanDelayMs).toBe(200);

		// Quiet longer than the reset window: the next overflow starts over.
		clock.advance(350);
		injectOverflow(manager, state);
		expect(state.overflowRescanDelayMs).toBe(50);
		clock.advance(50);
		expect(rescanTimes).toHaveLength(4);
	});

	it("a change during the suppressed window is reflected after settle", async () => {
		const rootPath = await createTempRoot();
		const clock = createClock();
		const manager = createManager(clock, {
			debounceMs: 25,
			overflowRescanInitialMs: 150,
			overflowRescanMaxMs: 400,
			overflowBackoffResetMs: 10_000,
		});
		const { events, state } = await subscribeWithEvents(
			manager,
			rootPath,
			clock,
		);

		injectOverflow(manager, state);
		// A write whose native event was dropped: the trailing rescan's broad
		// signal must still arrive so consumers refetch.
		await fs.writeFile(path.join(rootPath, "during-suppression.ts"), "x");
		injectOverflow(manager, state);

		clock.advance(150);
		expect(overflowEvents(events)).toHaveLength(1);
	});

	it("rearms the trailing window when a second overflow lands near expiry", async () => {
		const rootPath = await createTempRoot();
		const clock = createClock();
		const manager = createManager(clock, {
			debounceMs: 25,
			overflowRescanInitialMs: 300,
			overflowRescanMaxMs: 2_000,
			overflowBackoffResetMs: 10_000,
		});
		const { rescanTimes, state } = await subscribeWithEvents(
			manager,
			rootPath,
			clock,
		);

		// Prime the index cache first so the final lookup can't pass by simply
		// building fresh: it must reflect the invalidation after the burst.
		const primed = await getSearchIndex({ rootPath, includeHidden: false });
		expect(
			primed.some((entry) =>
				entry.absolutePath.endsWith("between-overflows.ts"),
			),
		).toBe(false);

		injectOverflow(manager, state);
		clock.advance(200);
		await fs.writeFile(path.join(rootPath, "between-overflows.ts"), "x");
		injectOverflow(manager, state);
		const secondOverflowAt = clock.now();

		// The first overflow's timer fires 100 ms after the second and must
		// push itself out to a full window after the second.
		clock.advance(299);
		expect(rescanTimes).toEqual([]);
		clock.advance(1);
		expect(rescanTimes).toEqual([secondOverflowAt + 300]);

		const index = await getSearchIndex({ rootPath, includeHidden: false });
		expect(
			index.some((entry) =>
				entry.absolutePath.endsWith("between-overflows.ts"),
			),
		).toBe(true);
	});

	it("sustained overflow cannot postpone rescans past the cap", async () => {
		const rootPath = await createTempRoot();
		const clock = createClock();
		const manager = createManager(clock, {
			overflowRescanInitialMs: 100,
			overflowRescanMaxMs: 300,
			overflowBackoffResetMs: 10_000,
		});
		const { rescanTimes, state } = await subscribeWithEvents(
			manager,
			rootPath,
			clock,
		);

		// Overflows every 50 ms for 1 s: each rearm (window >= 100 ms) would
		// push the rescan out forever without the batch deadline.
		for (let i = 0; i < 20; i++) {
			injectOverflow(manager, state);
			clock.advance(50);
		}
		const lastInjectAt = clock.now() - 50;
		expect(rescanTimes.length).toBeGreaterThanOrEqual(2);

		// The storm still ends with a true trailing rescan, a full window after
		// the last overflow.
		clock.advance(5_000);
		expect(clock.pending()).toBe(0);
		const finalRescanAt = rescanTimes[rescanTimes.length - 1] ?? 0;
		expect(finalRescanAt - lastInjectAt).toBeGreaterThanOrEqual(100);
	});

	it("does not fire a pending rescan after the watcher is disposed", async () => {
		const rootPath = await createTempRoot();
		const clock = createClock();
		const manager = createManager(clock, {
			overflowRescanInitialMs: 50,
			overflowRescanMaxMs: 200,
			overflowBackoffResetMs: 10_000,
		});
		const events: FsWatchEvent[] = [];
		const unsubscribe = await manager.subscribe(
			{ absolutePath: rootPath },
			(batch) => {
				events.push(...batch.events);
			},
		);
		expect(overflowEvents(events)).toHaveLength(1);
		events.length = 0;
		const internal = manager as unknown as FsWatcherManagerInternal;
		const state = internal.watchers.get(rootPath);
		if (!state) throw new Error("watcher state missing");

		injectOverflow(manager, state);
		await unsubscribe();
		expect(state.overflowRescanTimer).toBeNull();
		expect(clock.pending()).toBe(0);
		clock.advance(1_000);
		expect(overflowEvents(events)).toHaveLength(0);
	});
});
