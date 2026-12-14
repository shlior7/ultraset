import { formatNumber } from "@superset/i18n/format";
import {
	type BotAvatar as BotAvatarSpec,
	resolveBotAvatar,
} from "@superset/shared/bot-avatar";
import { cn } from "@superset/ui/utils";
import { type AvatarState, renderAvatarSvg } from "open-bot-avatar";
import { useMemo } from "react";
import { LiveBotAvatar } from "./components/LiveBotAvatar";
import { glossySvg } from "./utils/glossySvg";

export const DEFAULT_BOT_COLOR = "#e07850";

const SIZES = {
	xs: 16,
	sm: 20,
	md: 24,
	nav: 32,
	list: 40,
	hero: 96,
	lg: 56,
	xl: 112,
} as const;

export interface BotAvatarBot {
	id: string;
	name: string;
	botAvatar?: BotAvatarSpec | null;
}

/**
 * The bot's body is the icon: a still, lit SVG by default; `live` animates it, for one large
 * avatar at a time. `badge` shows a count on the bottom-left corner.
 */
export function BotAvatar({
	bot,
	size = "sm",
	live = false,
	state = "idle",
	badge = 0,
	className,
}: {
	bot: BotAvatarBot;
	size?: keyof typeof SIZES;
	live?: boolean;
	state?: AvatarState;
	badge?: number;
	className?: string;
}) {
	const avatar = resolveBotAvatar(bot.botAvatar, bot.id);
	const px = SIZES[size];
	const svg = useMemo(
		() =>
			live
				? ""
				: glossySvg(
						renderAvatarSvg(avatar.definition, {
							color: avatar.color,
							eyeColor: "#1c1d21",
							depth: px < 32 ? 3 : 6,
							state,
							reducedMotion: true,
						}),
					),
		[avatar, live, px, state],
	);
	return (
		<span
			role="img"
			aria-label={bot.name}
			data-bot-avatar=""
			onPointerEnter={(event) => {
				event.currentTarget.dataset.blinking = "";
			}}
			onAnimationEnd={(event) => {
				delete event.currentTarget.dataset.blinking;
			}}
			className={cn(
				"relative inline-grid shrink-0 place-items-center",
				className,
			)}
			style={{ width: px, height: px }}
		>
			{live ? (
				<LiveBotAvatar avatar={avatar} state={state} size={px} />
			) : (
				<span
					aria-hidden
					className="block size-full [&>svg]:size-full"
					// biome-ignore lint/security/noDangerouslySetInnerHtml: renderAvatarSvg serializes a validated definition
					dangerouslySetInnerHTML={{ __html: svg }}
				/>
			)}
			{badge > 0 && (
				<span className="absolute -bottom-0.5 -start-0.5 grid min-w-4 place-items-center rounded-full bg-foreground px-1 text-[10px] font-semibold leading-4 text-background tabular-nums ring-2 ring-sidebar">
					{formatNumber(badge)}
				</span>
			)}
		</span>
	);
}
