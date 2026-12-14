import { Trans, useLingui } from "@lingui/react/macro";
import { formatNumber } from "@superset/i18n/format";
import { Button } from "@superset/ui/button";
import { Textarea } from "@superset/ui/textarea";
import { useState } from "react";
import { LuBookOpen, LuChevronRight } from "react-icons/lu";
import { BOT_INSTRUCTIONS_MAX } from "renderer/routes/_authenticated/_dashboard/utils/botLimits";

/** Instructions are the one field with an explicit Save: a half-written prompt should never go live. */
export function InstructionsEditor({
	botId,
	instructions,
	onSave,
}: {
	botId: string;
	instructions: string | null;
	onSave: (instructions: string | null) => Promise<boolean>;
}) {
	const { t } = useLingui();
	const [editing, setEditing] = useState(false);
	const [draft, setDraft] = useState(instructions ?? "");
	const [saving, setSaving] = useState(false);
	const length = formatNumber((instructions ?? "").length);

	if (!editing) {
		return (
			<button
				type="button"
				onClick={() => {
					setDraft(instructions ?? "");
					setEditing(true);
				}}
				className="flex min-h-9 items-center gap-2.5 rounded-md px-2 text-left text-sm hover:bg-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
			>
				<LuBookOpen className="size-4 shrink-0 text-muted-foreground" />
				<span className="flex-1">
					<Trans>Instructions</Trans>
				</span>
				<span className="text-xs text-muted-foreground">
					{instructions ? (
						<Trans>Boss rules + {length} characters</Trans>
					) : (
						<Trans>Boss rules only</Trans>
					)}
				</span>
				<LuChevronRight className="size-3.5 text-muted-foreground" />
			</button>
		);
	}

	return (
		<div className="flex flex-col gap-2 rounded-md bg-muted/40 p-2">
			<p className="text-xs text-muted-foreground">
				<Trans>
					Always on: delegate code to workers, review every report, never merge,
					end with one next move. Your instructions come after.
				</Trans>
			</p>
			<Textarea
				id={`bot-instructions-${botId}`}
				aria-label={t({ message: "Instructions" })}
				rows={10}
				maxLength={BOT_INSTRUCTIONS_MAX}
				value={draft}
				onChange={(event) => setDraft(event.target.value)}
				placeholder={t({
					message: "e.g. The repo is a monorepo; run bun test before a PR.",
				})}
			/>
			<div className="flex justify-end gap-2">
				<Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
					<Trans>Cancel</Trans>
				</Button>
				<Button
					size="sm"
					disabled={saving}
					onClick={async () => {
						setSaving(true);
						const ok = await onSave(draft.trim() || null);
						setSaving(false);
						if (ok) setEditing(false);
					}}
				>
					<Trans>Save instructions</Trans>
				</Button>
			</div>
		</div>
	);
}
