import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
	ClaudeCloudUnavailableError,
	readCloudWorker,
	sendToCloudWorker,
	startCloudWorker,
} from "../../../claude-cloud/claude-cloud";
import { viewOf } from "../../../claude-cloud/run-log";
import type { HostServiceContext } from "../../../types";
import { protectedProcedure, queryProcedure, router } from "../../index";
import { getDefaultAccountSelections } from "../usage/default-account";

const READ_TIMEOUT_MS = 70_000;
const sessionId = z.string().regex(/^(?:session|cse)_[A-Za-z0-9]+$/);

/** The host's chosen Claude account; never the system-default login. */
function accountDir(ctx: HostServiceContext): string {
	const dir = getDefaultAccountSelections(ctx.db).claudeConfigDir;
	if (!dir) {
		throw new ClaudeCloudUnavailableError(
			"no_account",
			"No Claude account is selected on this host for Claude Cloud.",
		);
	}
	return dir;
}

/** A cloud failure the Bot falls back from, sent as data so the caller can tell why. */
async function orUnavailable<T>(run: () => Promise<T>) {
	try {
		return { ok: true as const, ...(await run()) };
	} catch (error) {
		if (error instanceof ClaudeCloudUnavailableError) {
			return {
				ok: false as const,
				reason: error.reason,
				message: error.message,
			};
		}
		throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", cause: error });
	}
}

export const claudeCloudRouter = router({
	start: protectedProcedure
		.input(z.object({ task: z.string().trim().min(1).max(65_536) }))
		.mutation(({ ctx, input }) =>
			orUnavailable(async () => {
				accountDir(ctx);
				return startCloudWorker(input.task);
			}),
		),

	send: protectedProcedure
		.input(z.object({ sessionId, text: z.string().trim().min(1).max(65_536) }))
		.mutation(({ ctx, input }) =>
			orUnavailable(async () => {
				await sendToCloudWorker(accountDir(ctx), input.sessionId, input.text);
				return {};
			}),
		),

	read: queryProcedure
		.meta({ timeoutMs: READ_TIMEOUT_MS })
		.input(z.object({ sessionId }))
		.query(({ ctx, input }) =>
			orUnavailable(async () =>
				viewOf(await readCloudWorker(accountDir(ctx), input.sessionId)),
			),
		),
});
