import { Trans, useLingui } from "@lingui/react/macro";
import { formatNumber } from "@superset/i18n/format";
import { parseBotSecrets } from "@superset/shared/bot-secrets";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { Textarea } from "@superset/ui/textarea";
import { cn } from "@superset/ui/utils";
import { useEffect, useRef, useState } from "react";
import {
	LuBell,
	LuBookOpen,
	LuBrain,
	LuClock,
	LuFolder,
	LuLaptop,
	LuMic,
	LuShield,
} from "react-icons/lu";
import {
	getPresetIcon,
	useIsDarkTheme,
} from "renderer/assets/app-icons/preset-icons";
import { useCloudSandboxConfigured } from "renderer/hooks/useCloudSandboxConfigured";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { DEFAULT_BOT_COLOR } from "../../../../../../components/BotAvatar";
import {
	BOT_DESCRIPTION_MAX,
	BOT_TITLE_MAX,
} from "../../../../../../utils/botLimits";
import { useBotUpdate } from "../../hooks/useBotUpdate";
import type { Bot } from "../../types";
import { botModelProviders } from "../../utils/botModelProviders";
import { ArchiveBotButton } from "./components/ArchiveBotButton";
import { AvatarEditor } from "./components/AvatarEditor";
import { InstructionsEditor } from "./components/InstructionsEditor";
import { SecretsEditor } from "./components/SecretsEditor";
import { SettingsGroup } from "./components/SettingsGroup";
import { SettingsRow } from "./components/SettingsRow";

const CHAT_COLORS = [
	DEFAULT_BOT_COLOR,
	"#7aa7ff",
	"#9ccf8a",
	"#c89bf0",
	"#e0b450",
	"#6cc5c0",
];
const EFFORTS = ["low", "medium", "high", "max"] as const;
const DESCRIPTION_SAVE_DELAY_MS = 400;
const DEFAULT_OPTION = "default";

export function BotSettingsPanel({ bot }: { bot: Bot }) {
	const { t } = useLingui();
	const save = useBotUpdate(bot.id);
	const isDark = useIsDarkTheme();
	const { machineId } = useLocalHostService();
	const sandboxConfigured = useCloudSandboxConfigured();
	const [name, setName] = useState(bot.name);
	const [title, setTitle] = useState(bot.title ?? "");
	const [description, setDescription] = useState(bot.description ?? "");
	const descriptionTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const tooLong = description.length > BOT_DESCRIPTION_MAX;

	useEffect(() => () => clearTimeout(descriptionTimer.current), []);

	const saveDescription = (value: string) => {
		clearTimeout(descriptionTimer.current);
		if (value.length > BOT_DESCRIPTION_MAX) return;
		if (value.trim() === (bot.description ?? "")) return;
		void save({ description: value.trim() || null });
	};
	const effortLabel: Record<(typeof EFFORTS)[number], string> = {
		low: t({ message: "Low" }),
		medium: t({ message: "Medium" }),
		high: t({ message: "High" }),
		max: t({ message: "Max" }),
	};
	const later = t({ message: "Later" });
	const count = formatNumber(description.length);
	const max = formatNumber(BOT_DESCRIPTION_MAX);

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
			<AvatarEditor
				bot={bot}
				onSave={(botAvatar) => void save({ botAvatar })}
			/>

			<div className="flex flex-col gap-3 px-4 pb-4">
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="bot-settings-name">
						<Trans>Name</Trans>
					</Label>
					<Input
						id="bot-settings-name"
						maxLength={80}
						value={name}
						onChange={(event) => setName(event.target.value)}
						onBlur={() => {
							const next = name.trim();
							if (!next) return setName(bot.name);
							if (next !== bot.name) void save({ name: next });
						}}
					/>
				</div>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="bot-settings-title">
						<Trans>Title</Trans>
					</Label>
					<Input
						id="bot-settings-title"
						maxLength={BOT_TITLE_MAX}
						value={title}
						placeholder={t({ message: "What this bot does, in a line" })}
						onChange={(event) => setTitle(event.target.value)}
						onBlur={() => {
							if (title.trim() !== (bot.title ?? ""))
								void save({ title: title.trim() || null });
						}}
					/>
				</div>
				<div className="flex flex-col gap-1.5">
					<div className="flex items-baseline justify-between">
						<Label htmlFor="bot-settings-description">
							<Trans>Description</Trans>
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
						id="bot-settings-description"
						rows={4}
						value={description}
						aria-invalid={tooLong}
						placeholder={t({ message: "What this bot is for" })}
						onChange={(event) => {
							const value = event.target.value;
							setDescription(value);
							clearTimeout(descriptionTimer.current);
							descriptionTimer.current = setTimeout(
								() => saveDescription(value),
								DESCRIPTION_SAVE_DELAY_MS,
							);
						}}
						onBlur={() => saveDescription(description)}
					/>
					{tooLong && (
						<p className="text-xs text-destructive">
							<Trans>Too long to save. Shorten it to 2,000 characters.</Trans>
						</p>
					)}
				</div>
			</div>

			<SettingsGroup title={t({ message: "Brain" })}>
				<SettingsRow icon={LuBrain} label={t({ message: "Model" })}>
					<Select
						value={bot.model ?? DEFAULT_OPTION}
						onValueChange={(value) =>
							void save({ model: value === DEFAULT_OPTION ? null : value })
						}
					>
						<SelectTrigger size="sm" className="w-40">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={DEFAULT_OPTION}>
								<Trans>Default</Trans>
							</SelectItem>
							{botModelProviders().flatMap((provider) => {
								const icon = provider.iconId
									? getPresetIcon(provider.iconId, isDark)
									: undefined;
								return provider.models.map((option) => (
									<SelectItem key={option.id} value={option.id}>
										{icon && <img src={icon} alt="" className="size-3.5" />}
										{option.label}
									</SelectItem>
								));
							})}
						</SelectContent>
					</Select>
				</SettingsRow>
				<SettingsRow icon={LuBrain} label={t({ message: "Effort" })}>
					<Select
						value={bot.effort ?? DEFAULT_OPTION}
						onValueChange={(value) =>
							void save({ effort: value === DEFAULT_OPTION ? null : value })
						}
					>
						<SelectTrigger size="sm" className="w-40">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={DEFAULT_OPTION}>
								<Trans>Default</Trans>
							</SelectItem>
							{EFFORTS.map((effort) => (
								<SelectItem key={effort} value={effort}>
									{effortLabel[effort]}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</SettingsRow>
				<SettingsRow
					icon={LuBrain}
					label={t({ message: "Backup models" })}
					value={later}
					inert
				/>
				<SettingsRow icon={LuBrain} label={t({ message: "Chat color" })}>
					<fieldset className="flex gap-1.5">
						<legend className="sr-only">
							<Trans>Chat color</Trans>
						</legend>
						{CHAT_COLORS.map((color) => {
							const selected = (bot.chatColor ?? DEFAULT_BOT_COLOR) === color;
							return (
								<label
									key={color}
									className={cn(
										"size-4 cursor-pointer rounded-full ring-offset-2 ring-offset-background has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
										selected && "ring-2 ring-foreground",
									)}
									style={{ backgroundColor: color }}
								>
									<input
										type="radio"
										name={`bot-color-${bot.id}`}
										value={color}
										checked={selected}
										aria-label={color}
										onChange={() => void save({ chatColor: color })}
										className="sr-only"
									/>
								</label>
							);
						})}
					</fieldset>
				</SettingsRow>
			</SettingsGroup>

			<SettingsGroup title={t({ message: "Voice" })}>
				<SettingsRow
					icon={LuMic}
					label={t({ message: "Voice conversation" })}
					value={later}
					inert
				/>
				<SettingsRow
					icon={LuMic}
					label={t({ message: "Spoken replies" })}
					value={later}
					inert
				/>
			</SettingsGroup>

			<SettingsGroup title={t({ message: "Knows" })}>
				<InstructionsEditor
					botId={bot.id}
					instructions={bot.instructions}
					onSave={(instructions) => save({ instructions })}
				/>
				<SettingsRow
					icon={LuBookOpen}
					label={t({ message: "Memory" })}
					value={t({ message: "Bot memory" })}
					inert
				/>
				<SettingsRow
					icon={LuBookOpen}
					label={t({ message: "Memories" })}
					value={later}
					inert
				/>
				<SettingsRow
					icon={LuBookOpen}
					label={t({ message: "Skills, files and tables" })}
					value={later}
					inert
				/>
			</SettingsGroup>

			<SettingsGroup title={t({ message: "Does" })}>
				<SettingsRow icon={LuLaptop} label={t({ message: "Workers run on" })}>
					<Select
						value={bot.localHostId ? "local" : "cloud"}
						onValueChange={(value) =>
							void save(
								value === "local"
									? { localHostId: machineId }
									: { localHostId: null },
							)
						}
					>
						<SelectTrigger size="sm" className="w-40">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="local">
								<Trans>This machine</Trans>
							</SelectItem>
							{(sandboxConfigured || !bot.localHostId) && (
								<SelectItem value="cloud">
									<Trans>Cloud boxes</Trans>
								</SelectItem>
							)}
						</SelectContent>
					</Select>
				</SettingsRow>
				<SettingsRow
					icon={LuClock}
					label={t({ message: "Routines, usage, apps and publish" })}
					value={later}
					inert
				/>
			</SettingsGroup>

			<SettingsGroup title={t({ message: "Secrets" })}>
				<SecretsEditor
					secrets={parseBotSecrets(bot.botSecrets ?? []) ?? []}
					onSave={(botSecrets) => save({ botSecrets })}
				/>
			</SettingsGroup>

			<SettingsGroup title={t({ message: "Rules" })}>
				<SettingsRow
					icon={LuShield}
					label={t({ message: "Permissions" })}
					value={later}
					inert
				/>
				<SettingsRow
					icon={LuFolder}
					label={t({ message: "Folders and advanced" })}
					value={later}
					inert
				/>
			</SettingsGroup>

			<SettingsGroup>
				<SettingsRow
					icon={LuBell}
					label={t({ message: "Notify me" })}
					value={later}
					inert
				/>
			</SettingsGroup>

			<SettingsGroup>
				<ArchiveBotButton botId={bot.id} botName={bot.name} />
			</SettingsGroup>
		</div>
	);
}
