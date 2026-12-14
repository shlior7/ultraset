import { Trans, useLingui } from "@lingui/react/macro";
import {
	type BotSecret,
	type BotSecretProvider,
	parseBotSecret,
} from "@superset/shared/bot-secrets";
import { Badge } from "@superset/ui/badge";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { useId, useState } from "react";
import { LuKeyRound, LuPlus, LuX } from "react-icons/lu";
import { electronTrpc } from "renderer/lib/electron-trpc";

type CheckState = "checking" | "ok" | "invalid" | "unreadable";

const checkKey = (secret: BotSecret) => `${secret.provider}\u0000${secret.ref}`;

const READER: Record<BotSecretProvider, string> = {
	"1password": "op",
	gcp: "gcloud",
};

const EMPTY = {
	name: "",
	provider: "1password" as BotSecretProvider,
	ref: "",
	sites: "",
};

/** The Bot's secret allowlist: references and sites only, never values. */
export function SecretsEditor({
	secrets,
	onSave,
}: {
	secrets: BotSecret[];
	onSave: (secrets: BotSecret[]) => Promise<boolean>;
}) {
	const { t } = useLingui();
	const id = useId();
	const [draft, setDraft] = useState<typeof EMPTY | null>(null);
	const [invalid, setInvalid] = useState(false);
	const [checks, setChecks] = useState<Record<string, CheckState>>({});
	const checkSecret = electronTrpc.browser.checkSecret.useMutation();
	const check = async (secret: BotSecret) => {
		setChecks((prev) => ({ ...prev, [checkKey(secret)]: "checking" }));
		const result = await checkSecret
			.mutateAsync({ secret })
			.catch(() => ({ ok: false as const, reason: "unreadable" as const }));
		setChecks((prev) => ({
			...prev,
			[checkKey(secret)]: result.ok ? "ok" : result.reason,
		}));
	};
	const providerLabel: Record<BotSecretProvider, string> = {
		"1password": t({ message: "1Password" }),
		gcp: t({ message: "Google Secret Manager" }),
	};
	const refPlaceholder: Record<BotSecretProvider, string> = {
		"1password": "op://Private/Shop/password",
		gcp: "projects/my-project/secrets/shop-password",
	};

	const add = async () => {
		if (!draft) return;
		const secret = parseBotSecret({
			name: draft.name.trim(),
			provider: draft.provider,
			ref: draft.ref.trim(),
			origins: draft.sites
				.split(/[\s,]+/)
				.filter(Boolean)
				.map((site) => (site.includes("://") ? site : `https://${site}`)),
		});
		if (!secret || secrets.some((entry) => entry.name === secret.name))
			return setInvalid(true);
		if (await onSave([...secrets, secret])) setDraft(null);
	};

	return (
		<div className="flex flex-col gap-2 px-2 pb-1">
			{secrets.length === 0 && !draft && (
				<p className="text-xs text-muted-foreground">
					<Trans>
						A bot can use only the secrets listed here, and only on their sites.
						The app types them in; the bot never sees a value.
					</Trans>
				</p>
			)}
			{secrets.map((secret) => (
				<div
					key={secret.name}
					className="flex items-start gap-2.5 py-1 text-sm"
				>
					<LuKeyRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
					<div className="flex min-w-0 flex-1 flex-col gap-0.5">
						<div className="flex items-center gap-1.5">
							<span className="truncate font-medium">{secret.name}</span>
							<Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
								{providerLabel[secret.provider]}
							</Badge>
						</div>
						<span className="truncate font-mono text-xs text-muted-foreground">
							{secret.ref}
						</span>
						<span className="truncate text-xs text-muted-foreground">
							{secret.origins.join(", ")}
						</span>
						{checks[checkKey(secret)] === "ok" && (
							<span className="text-xs text-muted-foreground">
								<Trans>Readable on this computer.</Trans>
							</span>
						)}
						{checks[checkKey(secret)] === "unreadable" && (
							<span className="text-xs text-destructive">
								<Trans>
									Could not read it. Check that {READER[secret.provider]} is
									installed and signed in.
								</Trans>
							</span>
						)}
						{checks[checkKey(secret)] === "invalid" && (
							<span className="text-xs text-destructive">
								<Trans>This reference is not valid.</Trans>
							</span>
						)}
					</div>
					<Button
						variant="ghost"
						size="sm"
						className="h-6 shrink-0 px-2 text-xs"
						aria-label={t({ message: `Check ${secret.name}` })}
						disabled={checks[checkKey(secret)] === "checking"}
						onClick={() => void check(secret)}
					>
						<Trans>Check</Trans>
					</Button>
					<Button
						variant="ghost"
						size="icon"
						className="size-6 shrink-0"
						aria-label={t({ message: `Remove ${secret.name}` })}
						onClick={() =>
							void onSave(secrets.filter((entry) => entry !== secret))
						}
					>
						<LuX className="size-3.5" />
					</Button>
				</div>
			))}
			{draft ? (
				<div className="flex flex-col gap-2 rounded-md bg-muted/40 p-2.5">
					<div className="flex gap-2">
						<div className="flex min-w-0 flex-1 flex-col gap-1">
							<Label htmlFor={`${id}-name`} className="text-xs">
								<Trans>Name</Trans>
							</Label>
							<Input
								id={`${id}-name`}
								value={draft.name}
								placeholder="shop-login"
								className="h-8"
								onChange={(event) =>
									setDraft({ ...draft, name: event.target.value })
								}
							/>
						</div>
						<div className="flex flex-col gap-1">
							<Label htmlFor={`${id}-provider`} className="text-xs">
								<Trans>Vault</Trans>
							</Label>
							<Select
								value={draft.provider}
								onValueChange={(provider) =>
									setDraft({
										...draft,
										provider: provider as BotSecretProvider,
									})
								}
							>
								<SelectTrigger id={`${id}-provider`} size="sm" className="w-44">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{(["1password", "gcp"] as const).map((provider) => (
										<SelectItem key={provider} value={provider}>
											{providerLabel[provider]}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>
					<div className="flex flex-col gap-1">
						<Label htmlFor={`${id}-ref`} className="text-xs">
							<Trans>Reference</Trans>
						</Label>
						<Input
							id={`${id}-ref`}
							value={draft.ref}
							placeholder={refPlaceholder[draft.provider]}
							className="h-8 font-mono text-xs"
							onChange={(event) =>
								setDraft({ ...draft, ref: event.target.value })
							}
						/>
					</div>
					<div className="flex flex-col gap-1">
						<Label htmlFor={`${id}-sites`} className="text-xs">
							<Trans>Allowed sites</Trans>
						</Label>
						<Input
							id={`${id}-sites`}
							value={draft.sites}
							placeholder="shop.example.com"
							className="h-8"
							onChange={(event) =>
								setDraft({ ...draft, sites: event.target.value })
							}
						/>
					</div>
					{invalid && (
						<p className="text-xs text-destructive">
							<Trans>
								Check the name, reference and sites. Names are lowercase and
								unique.
							</Trans>
						</p>
					)}
					<div className="flex justify-end gap-1.5">
						<Button
							variant="ghost"
							size="sm"
							className="h-7 px-2.5 text-xs"
							onClick={() => setDraft(null)}
						>
							<Trans>Cancel</Trans>
						</Button>
						<Button
							size="sm"
							className="h-7 px-2.5 text-xs"
							onClick={() => void add()}
						>
							<Trans>Add</Trans>
						</Button>
					</div>
				</div>
			) : (
				<Button
					variant="ghost"
					size="sm"
					className="h-7 gap-1.5 self-start px-2 text-xs"
					onClick={() => {
						setInvalid(false);
						setDraft(EMPTY);
					}}
				>
					<LuPlus className="size-3.5" />
					<Trans>Add secret</Trans>
				</Button>
			)}
		</div>
	);
}
