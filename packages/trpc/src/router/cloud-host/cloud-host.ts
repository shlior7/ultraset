import type { TRPCRouterRecord } from "@trpc/server";
import { z } from "zod";
import { env } from "../../env";
import { personProcedure, userError } from "../../trpc";
import { requireActiveOrgMembership } from "../utils/active-org";
import { createGce } from "./gce";
import { MACHINE_LADDER } from "./sizing";
import { hoursThisMonth } from "./usage";
import {
	cloudHostConfig,
	cloudHostMachineId,
	startCloudHost,
	usdPerHour,
} from "./wake";

const DISK_USD_PER_MONTH = 5.5;

/** The cloud host belongs to one organization; anyone else sees none. */
async function cloudHostFor(
	ctx: Parameters<typeof requireActiveOrgMembership>[0],
) {
	const organizationId = await requireActiveOrgMembership(ctx);
	const found = cloudHostConfig();
	if (!found || organizationId !== env.CLOUD_HOST_ORGANIZATION_ID) return null;
	return { organizationId, config: found, gce: createGce(found) };
}

export const cloudHostRouter = {
	status: personProcedure.query(async ({ ctx }) => {
		const host = await cloudHostFor(ctx);
		if (!host) return { configured: false as const };
		const [instance, attributes, hostId] = await Promise.all([
			host.gce.get(),
			host.gce.guestAttributes(),
			cloudHostMachineId(host.organizationId, host.config),
		]);
		const hours = hoursThisMonth(instance, new Date());
		return {
			configured: true as const,
			hostId,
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
			return startCloudHost(host.gce, {
				userId: ctx.session.user.id,
				workers: input?.workers,
				reason: "wake",
			});
		}),
} satisfies TRPCRouterRecord;
