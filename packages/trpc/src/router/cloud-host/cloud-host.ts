import { db } from "@superset/db/client";
import { v2Hosts } from "@superset/db/schema";
import type { TRPCRouterRecord } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { env } from "../../env";
import { personProcedure, userError } from "../../trpc";
import { requireActiveOrgMembership } from "../utils/active-org";
import { type CloudHostConfig, createGce, type Gce } from "./gce";
import { chooseMachine, MACHINE_LADDER } from "./sizing";
import { hoursThisMonth, settleUsage } from "./usage";

const DISK_USD_PER_MONTH = 5.5;
const RESIZE_WAIT_MS = 30_000;

function config(): CloudHostConfig | null {
	const { CLOUD_HOST_INSTANCE: instance, CLOUD_HOST_WAKER: waker } = env;
	return instance && waker ? { instance, waker } : null;
}

/** The cloud host belongs to one organization; anyone else sees none. */
async function cloudHostFor(
	ctx: Parameters<typeof requireActiveOrgMembership>[0],
) {
	const organizationId = await requireActiveOrgMembership(ctx);
	const found = config();
	if (!found || organizationId !== env.CLOUD_HOST_ORGANIZATION_ID) return null;
	return { organizationId, config: found, gce: createGce(found) };
}

function logEvent(event: string, fields: Record<string, unknown>) {
	console.info(JSON.stringify({ event: `cloud-host.${event}`, ...fields }));
}

const usdPerHour = (machine: string) =>
	MACHINE_LADDER.find(({ type }) => type === machine)?.usdPerHour ?? 0;

async function waitForMachineType(gce: Gce, machine: string) {
	const deadline = Date.now() + RESIZE_WAIT_MS;
	while (Date.now() < deadline) {
		if ((await gce.get()).machineType === machine) return;
		await new Promise((resolve) => setTimeout(resolve, 2000));
	}
	throw new Error(`machine type did not change to ${machine}`);
}

export const cloudHostRouter = {
	status: personProcedure.query(async ({ ctx }) => {
		const host = await cloudHostFor(ctx);
		if (!host) return { configured: false as const };
		const name = host.config.instance.split("/").pop() ?? "";
		const [instance, attributes, registered] = await Promise.all([
			host.gce.get(),
			host.gce.guestAttributes(),
			// shortcut: matched by name, as `host-vm.sh` registers it; store the
			// machine id instead once the host can be renamed in the app.
			db.query.v2Hosts.findFirst({
				where: and(
					eq(v2Hosts.organizationId, host.organizationId),
					eq(v2Hosts.name, name),
				),
				columns: { machineId: true },
			}),
		]);
		const hours = hoursThisMonth(instance, new Date());
		return {
			configured: true as const,
			hostId: registered?.machineId ?? null,
			state: instance.status,
			machineType: instance.machineType,
			memoryMb:
				MACHINE_LADDER.find(({ type }) => type === instance.machineType)
					?.memoryMb ?? null,
			peakMb: Number(attributes["peak-mb"] ?? 0),
			needsBigger: attributes["needs-bigger"] ?? "",
			lastEvent: attributes["last-event"] ?? null,
			hoursThisMonth: hours,
			estimatedUsdThisMonth:
				Math.round(
					(hours * usdPerHour(instance.machineType) + DISK_USD_PER_MONTH) * 100,
				) / 100,
		};
	}),

	/** Starts the VM at the size its last runs call for. A running VM is left as it is. */
	wake: personProcedure
		.input(z.object({ workers: z.number().int().min(0).optional() }).optional())
		.mutation(async ({ ctx, input }) => {
			const host = await cloudHostFor(ctx);
			if (!host) {
				throw userError({
					code: "NOT_FOUND",
					message: "This organization has no cloud host",
					i18nKey: "serverError.cloudHost.notConfigured",
				});
			}
			const instance = await host.gce.get();
			if (instance.status !== "TERMINATED") {
				return { state: instance.status, machineType: instance.machineType };
			}

			const attributes = await host.gce.guestAttributes();
			const sizing = chooseMachine({
				current: instance.machineType,
				peakMb: Number(attributes["peak-mb"] ?? 0),
				needsBigger: attributes["needs-bigger"] ?? "",
				workers: input?.workers,
			});
			if (sizing.machine !== instance.machineType) {
				await host.gce.setMachineType(sizing.machine);
				await waitForMachineType(host.gce, sizing.machine);
				logEvent("resize", {
					from: instance.machineType,
					to: sizing.machine,
					reason: sizing.reason,
					usdPerHour: usdPerHour(sizing.machine),
				});
			}
			const labels = settleUsage(instance);
			if (labels !== instance.labels) {
				await host.gce.setLabels(
					labels,
					(await host.gce.get()).labelFingerprint,
				);
			}
			await host.gce.start();
			logEvent("start", {
				machineType: sizing.machine,
				reason: "wake",
				userId: ctx.session.user.id,
				usdPerHour: usdPerHour(sizing.machine),
			});
			return { state: "STAGING", machineType: sizing.machine };
		}),
} satisfies TRPCRouterRecord;
