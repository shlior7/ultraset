import { Trans, useLingui } from "@lingui/react/macro";
import { formatNumber } from "@superset/i18n/format";
import { SUPERSET_CHAT_MODELS } from "@superset/shared/agent-models";
import { Button } from "@superset/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { toast } from "@superset/ui/sonner";
import { Textarea } from "@superset/ui/textarea";
import { cn } from "@superset/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { LuCloud, LuLaptop } from "react-icons/lu";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { useCloudSandboxConfigured } from "renderer/hooks/useCloudSandboxConfigured";
import { apiTrpcClient } from "renderer/lib/api-trpc-client";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { BOT_DESCRIPTION_MAX, DEFAULT_BOT_MODEL } from "../../utils/botLimits";

type RunsOn = "local" | "cloud";

export function CreateBotDialog({
	open,
	onOpenChange,
	projectId,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Null files the bot as a general bot, under Sessions. */
	projectId: string | null;
}) {
	const { t } = useLingui();
	const organizationId = useActiveOrganizationId();
	const navigate = useNavigate();
	const utils = cloudTrpc.useUtils();
	const { machineId } = useLocalHostService();
	const [name, setName] = useState("");
	const [description, setDescription] = useState("");
	const [model, setModel] = useState(DEFAULT_BOT_MODEL);
	const [preferredRunsOn, setRunsOn] = useState<RunsOn>("local");
	const roster = cloudTrpc.host.roster.useQuery(
		{ organizationId: organizationId ?? "" },
		{ enabled: !!organizationId },
	);
	const canRunLocally =
		roster.data?.some((host) => host.machineId === machineId) ?? false;
	const sandboxConfigured = useCloudSandboxConfigured();
	const runsOn: RunsOn =
		canRunLocally && (preferredRunsOn === "local" || !sandboxConfigured)
			? "local"
			: "cloud";
	const [creating, setCreating] = useState(false);
	const tooLong = description.length > BOT_DESCRIPTION_MAX;
	const canCreate =
		!!organizationId &&
		name.trim() !== "" &&
		!tooLong &&
		(runsOn === "local" || sandboxConfigured);

	const submit = async (event: FormEvent) => {
		event.preventDefault();
		if (!organizationId || !canCreate) return;
		setCreating(true);
		try {
			const bot = await apiTrpcClient.agent.create.mutate({
				organizationId,
				name: name.trim(),
				description: description.trim() || null,
				model,
				projectId,
				...(runsOn === "local" ? { localHostId: machineId } : {}),
			});
			await utils.agent.list.invalidate();
			onOpenChange(false);
			setName("");
			setDescription("");
			void navigate({ to: "/bots/$botId", params: { botId: bot.id } });
		} catch (error) {
			toast.error(t({ message: "Could not create the bot" }), {
				description: error instanceof Error ? error.message : undefined,
			});
		} finally {
			setCreating(false);
		}
	};

	const runsOnOptions: Array<{
		value: RunsOn;
		icon: typeof LuLaptop;
		label: string;
		hint: string;
		disabled?: boolean;
	}> = [
		{
			value: "local",
			icon: LuLaptop,
			label: t({ message: "This machine" }),
			hint: canRunLocally
				? t({ message: "Uses your repos and tools here. Needs the app open." })
				: t({ message: "This machine is not connected to your organization." }),
			disabled: !canRunLocally,
		},
		...(sandboxConfigured
			? [
					{
						value: "cloud" as const,
						icon: LuCloud,
						label: t({ message: "Cloud boxes" }),
						hint: t({ message: "Keeps working when this machine sleeps." }),
					},
				]
			: []),
	];
	const count = formatNumber(description.length);
	const max = formatNumber(BOT_DESCRIPTION_MAX);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-[540px]">
				<form onSubmit={submit} className="flex flex-col gap-4">
					<DialogHeader>
						<DialogTitle>
							<Trans>New bot</Trans>
						</DialogTitle>
						<DialogDescription>
							<Trans>
								A bot plans the work, hands it to workers and tells you the next
								move.
							</Trans>
						</DialogDescription>
					</DialogHeader>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="bot-name">
							<Trans>Name</Trans>
						</Label>
						<Input
							id="bot-name"
							autoFocus
							maxLength={80}
							value={name}
							onChange={(event) => setName(event.target.value)}
							placeholder={t({ message: "e.g. release-boss" })}
						/>
					</div>
					<div className="flex flex-col gap-1.5">
						<div className="flex items-baseline justify-between">
							<Label htmlFor="bot-description">
								<Trans>What is it for?</Trans>
							</Label>
							<span
								className={cn(
									"text-xs tabular-nums text-muted-foreground",
									tooLong && "text-destructive",
								)}
							>
								<Trans>
									{count} / {max}
								</Trans>
							</span>
						</div>
						<Textarea
							id="bot-description"
							rows={3}
							value={description}
							onChange={(event) => setDescription(event.target.value)}
							placeholder={t({
								message:
									"e.g. Keep the repo moving: plan, dispatch, review, report.",
							})}
						/>
					</div>
					<div className="flex flex-col gap-1.5">
						<Label>
							<Trans>Model</Trans>
						</Label>
						<Select value={model} onValueChange={setModel}>
							<SelectTrigger className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{SUPERSET_CHAT_MODELS.map((option) => (
									<SelectItem key={option.id} value={option.id}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<fieldset className="flex flex-col gap-1.5">
						<legend className="mb-1.5 text-sm font-medium">
							<Trans>Workers run on</Trans>
						</legend>
						<div className="grid grid-cols-2 gap-2">
							{runsOnOptions.map((option) => (
								<label
									key={option.value}
									className={cn(
										"flex cursor-pointer flex-col gap-0.5 rounded-lg border border-border p-3 text-xs text-muted-foreground transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
										runsOn === option.value &&
											"border-sidebar-primary bg-sidebar-primary/10",
										option.disabled && "cursor-not-allowed opacity-60",
									)}
								>
									<input
										type="radio"
										name="bot-runs-on"
										value={option.value}
										checked={runsOn === option.value}
										disabled={option.disabled}
										onChange={() => setRunsOn(option.value)}
										className="sr-only"
									/>
									<span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
										<option.icon className="size-3.5" />
										{option.label}
									</span>
									{option.hint}
								</label>
							))}
						</div>
					</fieldset>
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
						>
							<Trans>Cancel</Trans>
						</Button>
						<Button type="submit" disabled={!canCreate || creating}>
							{creating ? <Trans>Creating…</Trans> : <Trans>Create bot</Trans>}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
