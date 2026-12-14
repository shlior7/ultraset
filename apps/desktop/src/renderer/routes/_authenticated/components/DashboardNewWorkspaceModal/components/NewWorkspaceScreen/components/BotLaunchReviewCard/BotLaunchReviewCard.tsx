import { Trans, useLingui } from "@lingui/react/macro";
import { formatNumber } from "@superset/i18n/format";
import type { BotAvatar as BotAvatarSpec } from "@superset/shared/bot-avatar";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import { Spinner } from "@superset/ui/spinner";
import { Textarea } from "@superset/ui/textarea";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { BotAvatar } from "renderer/routes/_authenticated/_dashboard/components/BotAvatar";
import { BOT_INSTRUCTIONS_MAX } from "renderer/routes/_authenticated/_dashboard/utils/botLimits";

export interface BotLaunchDraft {
	/** Seeds the avatar preview; not the bot's id. */
	seed: string;
	name: string;
	description: string;
	instructions: string;
	presetId: string | null;
	model: string | null;
	effort: string | null;
	skills: string;
	botAvatar: BotAvatarSpec;
	/** False when the agent could not write it and the text was used as is. */
	generated: boolean;
}

/**
 * The bot a launch prompt describes, for review before it is made. A null draft is still being
 * written by the agent.
 */
export function BotLaunchReviewCard({
	draft,
	modelPicker,
	creating = false,
	onChange,
	onCreate,
	onBack,
}: {
	draft: BotLaunchDraft | null;
	modelPicker: ReactNode;
	creating?: boolean;
	onChange: (patch: Partial<BotLaunchDraft>) => void;
	onCreate: () => void;
	onBack: () => void;
}) {
	const { t } = useLingui();
	if (!draft) {
		return (
			<output className="flex items-center gap-2 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
				<Spinner className="size-4" />
				<Trans>Writing your bot…</Trans>
			</output>
		);
	}
	const tooLong = draft.instructions.length > BOT_INSTRUCTIONS_MAX;
	const canCreate =
		!creating && draft.name.trim() !== "" && draft.instructions.trim() !== "";
	const count = formatNumber(draft.instructions.length);
	const max = formatNumber(BOT_INSTRUCTIONS_MAX);

	return (
		<form
			aria-label={t({ message: "New bot" })}
			className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
			onSubmit={(event) => {
				event.preventDefault();
				if (canCreate && !tooLong) onCreate();
			}}
		>
			<div className="flex items-center gap-3">
				<BotAvatar
					bot={{ id: draft.seed, name: draft.name, botAvatar: draft.botAvatar }}
					size="lg"
				/>
				<div className="flex min-w-0 flex-1 flex-col gap-1.5">
					<Label htmlFor="bot-launch-name">
						<Trans>Name</Trans>
					</Label>
					<Input
						id="bot-launch-name"
						maxLength={80}
						value={draft.name}
						onChange={(event) => onChange({ name: event.target.value })}
					/>
				</div>
			</div>
			{!draft.generated && (
				<p className="text-xs text-muted-foreground">
					<Trans>
						The agent could not write this bot, so your text is its
						instructions. Edit them before you create it.
					</Trans>
				</p>
			)}
			<div className="flex flex-col gap-1.5">
				<div className="flex items-baseline justify-between">
					<Label htmlFor="bot-launch-instructions">
						<Trans>Instructions</Trans>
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
					id="bot-launch-instructions"
					rows={8}
					className="max-h-[40vh]"
					value={draft.instructions}
					onChange={(event) => onChange({ instructions: event.target.value })}
				/>
			</div>
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="bot-launch-skills">
					<Trans>Skills and tools</Trans>
				</Label>
				<Input
					id="bot-launch-skills"
					value={draft.skills}
					placeholder={t({ message: "e.g. github, linear, code review" })}
					onChange={(event) => onChange({ skills: event.target.value })}
				/>
			</div>
			<div className="flex items-center justify-between gap-2">
				<div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
					<Trans>Model</Trans>
					{modelPicker}
				</div>
				<div className="flex shrink-0 items-center gap-2">
					<Button
						type="button"
						variant="outline"
						disabled={creating}
						onClick={onBack}
					>
						<Trans>Back</Trans>
					</Button>
					<Button type="submit" disabled={!canCreate || tooLong}>
						{creating ? <Trans>Creating…</Trans> : <Trans>Create</Trans>}
					</Button>
				</div>
			</div>
		</form>
	);
}
