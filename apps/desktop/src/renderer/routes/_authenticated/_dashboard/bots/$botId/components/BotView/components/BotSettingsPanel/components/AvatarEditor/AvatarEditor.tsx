import { Trans, useLingui } from "@lingui/react/macro";
import {
	BOT_AVATAR_MATERIALS,
	BOT_AVATAR_PALETTES,
	type BotAvatarMaterial,
	type BotAvatar as BotAvatarSpec,
	botDefinitionFromSeed,
	parseBotAvatar,
	resolveBotAvatar,
} from "@superset/shared/bot-avatar";
import { distinctBotAvatar } from "@superset/shared/bot-avatar-distinct";
import { Button } from "@superset/ui/button";
import { Textarea } from "@superset/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@superset/ui/toggle-group";
import { cn } from "@superset/ui/utils";
import {
	type AvatarDefinition,
	type AvatarState,
	validateAvatar,
} from "open-bot-avatar";
import { useMemo, useState } from "react";
import { LuPencil, LuShuffle } from "react-icons/lu";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import { BotAvatar } from "renderer/routes/_authenticated/_dashboard/components/BotAvatar";
import type { Bot } from "../../../../types";
import { EditorRow } from "./components/EditorRow";

const SHAPE_COUNT = 6;
const PREVIEW_STATES = [
	"idle",
	"thinking",
	"working",
	"done",
	"blocked",
] as const;

/** Parses a full avatar spec, or a bare open-bot-avatar definition that keeps the current look. */
function importAvatar(text: string, current: BotAvatarSpec) {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return null;
	}
	const full = parseBotAvatar(value);
	if (full) return full;
	const definition = validateAvatar(value);
	return definition.ok ? { ...current, definition: definition.value } : null;
}

export function AvatarEditor({
	bot,
	onSave,
}: {
	bot: Bot;
	onSave: (avatar: BotAvatarSpec) => void;
}) {
	const { t } = useLingui();
	const avatar = resolveBotAvatar(bot.botAvatar, bot.id);
	const organizationId = useActiveOrganizationId();
	const orgBots =
		cloudTrpc.agent.list.useQuery(
			{ organizationId: organizationId ?? "" },
			{ enabled: !!organizationId },
		).data ?? [];
	const regenerate = () =>
		onSave(
			distinctBotAvatar(
				crypto.randomUUID(),
				orgBots.flatMap((other) =>
					other.id === bot.id ? [] : (parseBotAvatar(other.botAvatar) ?? []),
				),
			),
		);
	const [editing, setEditing] = useState(false);
	const [preview, setPreview] = useState<AvatarState>("idle");
	const [shapeRound, setShapeRound] = useState(0);
	const [importText, setImportText] = useState("");
	const [importError, setImportError] = useState(false);
	const shapes = useMemo(
		() =>
			Array.from({ length: SHAPE_COUNT }, (_, i) =>
				botDefinitionFromSeed(`${bot.id}:shape:${shapeRound}:${i}`),
			),
		[bot.id, shapeRound],
	);
	const stateLabel: Record<(typeof PREVIEW_STATES)[number], string> = {
		idle: t({ message: "Idle" }),
		thinking: t({ message: "Thinking" }),
		working: t({ message: "Working" }),
		done: t({ message: "Done" }),
		blocked: t({ message: "Error" }),
	};
	const materialLabel: Record<BotAvatarMaterial, string> = {
		flat: t({ message: "Matte" }),
		glass: t({ message: "Glass" }),
		fluffy: t({ message: "Soft" }),
	};
	const withShape = (definition: AvatarDefinition): BotAvatarSpec => ({
		...avatar,
		definition,
	});

	return (
		<div className="flex flex-col gap-4 p-4">
			<div className="flex items-center gap-4">
				<BotAvatar bot={bot} size="xl" live state={preview} />
				<div className="flex min-w-0 flex-col gap-2">
					<p className="truncate text-sm font-medium">{bot.name}</p>
					<p className="text-xs text-muted-foreground">
						<Trans>Every change saves on its own.</Trans>
					</p>
					<div className="flex gap-1.5">
						<Button
							variant="outline"
							size="sm"
							className="h-7 gap-1.5 px-2.5 text-xs"
							onClick={regenerate}
						>
							<LuShuffle className="size-3.5" />
							<Trans>Regenerate</Trans>
						</Button>
						<Button
							variant={editing ? "secondary" : "ghost"}
							size="sm"
							className="h-7 gap-1.5 px-2.5 text-xs"
							aria-expanded={editing}
							onClick={() => setEditing((open) => !open)}
						>
							<LuPencil className="size-3.5" />
							<Trans>Edit</Trans>
						</Button>
					</div>
				</div>
			</div>

			{editing && (
				<div className="flex flex-col gap-3.5">
					<EditorRow label={t({ message: "Preview" })}>
						<ToggleGroup
							type="single"
							size="sm"
							value={preview}
							onValueChange={(value) =>
								value && setPreview(value as AvatarState)
							}
							className="flex-wrap justify-start"
						>
							{PREVIEW_STATES.map((state) => (
								<ToggleGroupItem
									key={state}
									value={state}
									className="h-6 px-2 text-xs"
								>
									{stateLabel[state]}
								</ToggleGroupItem>
							))}
						</ToggleGroup>
					</EditorRow>

					<EditorRow label={t({ message: "Shape" })}>
						<div className="flex flex-wrap items-center gap-1.5">
							{shapes.map((definition) => (
								<button
									key={definition.body.path}
									type="button"
									aria-label={t({ message: "Use this shape" })}
									onClick={() => onSave(withShape(definition))}
									className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
								>
									<BotAvatar
										bot={{
											id: bot.id,
											name: "",
											botAvatar: withShape(definition),
										}}
										size="md"
									/>
								</button>
							))}
							<Button
								variant="ghost"
								size="icon"
								className="size-6"
								aria-label={t({ message: "More shapes" })}
								onClick={() => setShapeRound((n) => n + 1)}
							>
								<LuShuffle className="size-3.5" />
							</Button>
						</div>
					</EditorRow>

					<EditorRow label={t({ message: "Color" })}>
						<fieldset className="flex flex-wrap gap-1.5">
							<legend className="sr-only">
								<Trans>Color</Trans>
							</legend>
							{BOT_AVATAR_PALETTES.map(({ color, backdrop }) => (
								<label
									key={color}
									className={cn(
										"size-5 cursor-pointer rounded-full ring-offset-2 ring-offset-background has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
										avatar.color === color && "ring-2 ring-foreground/70",
									)}
									style={{ backgroundColor: color }}
								>
									<input
										type="radio"
										name={`bot-avatar-color-${bot.id}`}
										value={color}
										checked={avatar.color === color}
										aria-label={color}
										onChange={() => onSave({ ...avatar, color, backdrop })}
										className="sr-only"
									/>
								</label>
							))}
						</fieldset>
					</EditorRow>

					<EditorRow label={t({ message: "Material" })}>
						<ToggleGroup
							type="single"
							size="sm"
							value={avatar.material}
							onValueChange={(value) =>
								value &&
								onSave({ ...avatar, material: value as BotAvatarMaterial })
							}
							className="justify-start"
						>
							{BOT_AVATAR_MATERIALS.map((material) => (
								<ToggleGroupItem
									key={material}
									value={material}
									className="h-6 px-2 text-xs"
								>
									{materialLabel[material]}
								</ToggleGroupItem>
							))}
						</ToggleGroup>
					</EditorRow>

					<EditorRow label={t({ message: "Import JSON" })}>
						<div className="flex flex-col gap-1.5">
							<Textarea
								value={importText}
								onChange={(event) => {
									setImportText(event.target.value);
									setImportError(false);
								}}
								placeholder={t({
									message: "Paste an open-bot-avatar definition",
								})}
								aria-invalid={importError}
								className="min-h-16 font-mono text-xs"
							/>
							{importError && (
								<p className="text-xs text-destructive">
									<Trans>This is not a valid avatar definition.</Trans>
								</p>
							)}
							<Button
								variant="outline"
								size="sm"
								className="h-7 self-start px-2.5 text-xs"
								disabled={!importText.trim()}
								onClick={() => {
									const imported = importAvatar(importText, avatar);
									if (!imported) return setImportError(true);
									onSave(imported);
									setImportText("");
								}}
							>
								<Trans>Import</Trans>
							</Button>
						</div>
					</EditorRow>
				</div>
			)}
		</div>
	);
}
