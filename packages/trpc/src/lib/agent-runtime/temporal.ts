import type { Client } from "@temporalio/client";
import { env } from "../../env";
import { userError } from "../../i18n-error";

let client: Promise<Client> | null = null;

/** One connection per server process; agents are off where Temporal is not configured. */
export function agentTemporal(): Promise<Client> {
	if (!env.TEMPORAL_ADDRESS) {
		throw userError({
			code: "PRECONDITION_FAILED",
			message:
				"Bots cannot run on this server yet: its agent runtime (Temporal) is not set up.",
			i18nKey: "serverError.agent.runtimeNotConfigured",
		});
	}
	const address = env.TEMPORAL_ADDRESS;
	const apiKey = env.TEMPORAL_API_KEY;
	client ??= import("@temporalio/client")
		.then(async ({ Client, Connection }) => {
			const connection = await Connection.connect({
				address,
				...(apiKey ? { tls: true, apiKey } : {}),
			});
			return new Client({ connection, namespace: env.TEMPORAL_NAMESPACE });
		})
		.catch((error) => {
			client = null;
			throw error;
		});
	return client;
}
