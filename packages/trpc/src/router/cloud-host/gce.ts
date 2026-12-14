const METADATA_TOKEN_URL =
	"http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";
const COMPUTE = "https://compute.googleapis.com/compute/v1";

export interface CloudHostConfig {
	/** `projects/<p>/zones/<z>/instances/<name>` */
	instance: string;
	/** Service account that may start and resize that one instance. */
	waker: string;
}

export interface Instance {
	status: string;
	machineType: string;
	labels: Record<string, string>;
	labelFingerprint: string;
	lastStartTimestamp?: string;
	lastStopTimestamp?: string;
}

async function json<T>(response: Response, what: string): Promise<T> {
	if (!response.ok) {
		throw new Error(
			`${what} failed: ${response.status} ${await response.text()}`,
		);
	}
	return (await response.json()) as T;
}

let cached: { token: string; expiresAt: number } | undefined;

/** A short-lived token for the waker, minted by the API's own account. */
async function wakerToken(config: CloudHostConfig): Promise<string> {
	if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
	const own = await json<{ access_token: string }>(
		await fetch(METADATA_TOKEN_URL, {
			headers: { "Metadata-Flavor": "Google" },
		}),
		"metadata token",
	);
	const minted = await json<{ accessToken: string; expireTime: string }>(
		await fetch(
			`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${config.waker}:generateAccessToken`,
			{
				method: "POST",
				headers: {
					Authorization: `Bearer ${own.access_token}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					scope: ["https://www.googleapis.com/auth/compute"],
					lifetime: "600s",
				}),
			},
		),
		"waker token",
	);
	cached = {
		token: minted.accessToken,
		expiresAt: Date.parse(minted.expireTime),
	};
	return minted.accessToken;
}

export function createGce(config: CloudHostConfig) {
	const call = async <T>(
		path: string,
		init?: { body: unknown },
	): Promise<T> => {
		const token = await wakerToken(config);
		return json<T>(
			await fetch(`${COMPUTE}/${config.instance}${path}`, {
				method: init ? "POST" : "GET",
				headers: {
					Authorization: `Bearer ${token}`,
					"Content-Type": "application/json",
				},
				body: init ? JSON.stringify(init.body) : undefined,
			}),
			`compute ${path || "get"}`,
		);
	};
	const zone = config.instance
		.split("/instances/")[0]
		?.replace(/^projects\/[^/]+\//, "");

	return {
		async get(): Promise<Instance> {
			const raw = await call<Instance & { machineType: string }>("");
			return {
				...raw,
				labels: raw.labels ?? {},
				machineType: raw.machineType.split("/").pop() ?? raw.machineType,
			};
		},
		async guestAttributes(): Promise<Record<string, string>> {
			const raw = await call<{
				queryValue?: { items?: { key: string; value: string }[] };
			}>("/getGuestAttributes?queryPath=ultraset%2F");
			return Object.fromEntries(
				(raw.queryValue?.items ?? []).map(({ key, value }) => [key, value]),
			);
		},
		setMachineType: (machineType: string) =>
			call("/setMachineType", {
				body: { machineType: `${zone}/machineTypes/${machineType}` },
			}),
		setLabels: (labels: Record<string, string>, labelFingerprint: string) =>
			call("/setLabels", { body: { labels, labelFingerprint } }),
		start: () => call("/start", { body: {} }),
	};
}

export type Gce = ReturnType<typeof createGce>;
