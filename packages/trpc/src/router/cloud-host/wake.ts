import { mintUserJwt } from "@superset/auth/server";
import { db } from "@superset/db/client";
import { v2Hosts } from "@superset/db/schema";
import { buildHostRoutingKey } from "@superset/shared/host-routing";
import { and, eq } from "drizzle-orm";
import { env } from "../../env";
import { fetchRelayPresence } from "../../lib/relay-presence";
import { type CloudHostConfig, createGce, type Gce } from "./gce";
import { chooseMachine, MACHINE_LADDER } from "./sizing";
import { settleUsage } from "./usage";

const RESIZE_WAIT_MS = 30_000;

export function cloudHostConfig(): CloudHostConfig | null {
	const { CLOUD_HOST_INSTANCE: instance, CLOUD_HOST_WAKER: waker } = env;
	return instance && waker ? { instance, waker } : null;
}

export function logEvent(event: string, fields: Record<string, unknown>) {
	console.info(JSON.stringify({ event: `cloud-host.${event}`, ...fields }));
}

export const usdPerHour = (machine: string) =>
	MACHINE_LADDER.find(({ type }) => type === machine)?.usdPerHour ?? 0;

/** The machine id the VM registered as, or null before it first registered. */
export async function cloudHostMachineId(
	organizationId: string,
	config: CloudHostConfig,
): Promise<string | null> {
	const name = config.instance.split("/").pop() ?? "";
	// shortcut: matched by name, as `host-vm.sh` registers it; store the
	// machine id instead once the host can be renamed in the app.
	const registered = await db.query.v2Hosts.findFirst({
		where: and(
			eq(v2Hosts.organizationId, organizationId),
			eq(v2Hosts.name, name),
		),
		columns: { machineId: true },
	});
	return registered?.machineId ?? null;
}

async function waitForMachineType(gce: Gce, machine: string) {
	const deadline = Date.now() + RESIZE_WAIT_MS;
	while (Date.now() < deadline) {
		if ((await gce.get()).machineType === machine) return;
		await new Promise((resolve) => setTimeout(resolve, 2000));
	}
	throw new Error(`machine type did not change to ${machine}`);
}

const STOPPING = new Set(["STOPPING", "SUSPENDING"]);

/**
 * Starts the VM at the size its last runs call for. A running VM is left as it
 * is. With `waitForStop`, a VM still stopping is waited for and then started.
 */
export async function startCloudHost(
	gce: Gce,
	{
		userId,
		workers,
		reason,
		waitForStop,
	}: {
		userId: string;
		workers?: number;
		reason: string;
		waitForStop?: WaitOptions;
	},
): Promise<{ state: string; machineType: string }> {
	let instance = await gce.get();
	if (waitForStop && STOPPING.has(instance.status)) {
		await waitUntil(async () => {
			instance = await gce.get();
			return !STOPPING.has(instance.status);
		}, waitForStop);
	}
	if (instance.status !== "TERMINATED") {
		return { state: instance.status, machineType: instance.machineType };
	}

	const attributes = await gce.guestAttributes();
	const sizing = chooseMachine({
		current: instance.machineType,
		peakMb: Number(attributes["peak-mb"] ?? 0),
		needsBigger: attributes["needs-bigger"] ?? "",
		workers,
	});
	if (sizing.machine !== instance.machineType) {
		await gce.setMachineType(sizing.machine);
		await waitForMachineType(gce, sizing.machine);
		logEvent("resize", {
			from: instance.machineType,
			to: sizing.machine,
			reason: sizing.reason,
			usdPerHour: usdPerHour(sizing.machine),
		});
	}
	const labels = settleUsage(instance);
	if (labels !== instance.labels) {
		await gce.setLabels(labels, (await gce.get()).labelFingerprint);
	}
	await gce.start();
	logEvent("start", {
		machineType: sizing.machine,
		reason,
		userId,
		usdPerHour: usdPerHour(sizing.machine),
	});
	return { state: "STAGING", machineType: sizing.machine };
}

export interface WaitOptions {
	timeoutMs?: number;
	pollMs?: number;
	now?: () => number;
	sleep?: (ms: number) => Promise<void>;
}

/** True once `done` answers true; false when `timeoutMs` passes first. */
export async function waitUntil(
	done: () => Promise<boolean>,
	{
		timeoutMs = 90_000,
		pollMs = 3_000,
		now = Date.now,
		sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
	}: WaitOptions = {},
): Promise<boolean> {
	const deadline = now() + timeoutMs;
	while (true) {
		if (await done()) return true;
		const left = deadline - now();
		if (left <= 0) return false;
		await sleep(Math.min(pollMs, left));
	}
}

/**
 * When one of `hostIds` is the organization's cloud host and it is offline,
 * starts it and waits until it joins the relay. True when that host is online
 * on return; false when it is not among them, or did not come up in time.
 * Never throws: the caller's own offline handling still applies.
 */
export async function wakeCloudHostFor(
	target: {
		organizationId: string;
		userId: string;
		hostIds: string[];
		reason: string;
	},
	wait: WaitOptions = {},
): Promise<boolean> {
	const now = wait.now ?? Date.now;
	const deadline = now() + (wait.timeoutMs ?? 90_000);
	const untilDeadline = (): WaitOptions => ({
		...wait,
		timeoutMs: Math.max(0, deadline - now()),
	});
	const config = cloudHostConfig();
	if (!config || target.organizationId !== env.CLOUD_HOST_ORGANIZATION_ID) {
		return false;
	}
	try {
		const hostId = await cloudHostMachineId(target.organizationId, config);
		if (!hostId || !target.hostIds.includes(hostId)) return false;

		const routingKey = buildHostRoutingKey(target.organizationId, hostId);
		const jwt = await mintUserJwt({
			userId: target.userId,
			organizationIds: [target.organizationId],
			scope: "automation-presence",
			ttlSeconds: 300,
		});
		const isOnline = async () =>
			(await fetchRelayPresence(env.RELAY_URL, jwt, [routingKey]))?.[routingKey]
				?.online ?? false;
		if (await isOnline()) return true;

		const startedAt = Date.now();
		const gce = createGce(config);
		try {
			await startCloudHost(gce, {
				userId: target.userId,
				reason: target.reason,
				waitForStop: untilDeadline(),
			});
		} catch (error) {
			// A concurrent wake that started the VM first makes this one's writes fail.
			if ((await gce.get()).status === "TERMINATED") throw error;
		}
		const online = await waitUntil(isOnline, untilDeadline());
		logEvent(online ? "online" : "wake-timeout", {
			reason: target.reason,
			waitedMs: Date.now() - startedAt,
		});
		return online;
	} catch (error) {
		logEvent("wake-failed", {
			reason: target.reason,
			error: error instanceof Error ? error.message : String(error),
		});
		return false;
	}
}
