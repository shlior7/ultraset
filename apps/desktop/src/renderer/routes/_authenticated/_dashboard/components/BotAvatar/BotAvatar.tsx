import {
	type BotAvatar as BotAvatarSpec,
	resolveBotAvatar,
} from "@superset/shared/bot-avatar";
import { cn } from "@superset/ui/utils";
import { type AvatarState, renderAvatarSvg } from "open-bot-avatar";
import { useMemo } from "react";
import { LiveBotAvatar } from "./components/LiveBotAvatar";

export const DEFAULT_BOT_COLOR = "#e07850";
const BACKDROP = "#e0e4ec";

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

/** A still SVG by default; `live` animates it, for one large avatar at a time. */
export function BotAvatar({
	bot,
	size = "sm",
	live = false,
	state = "idle",
	className,
}: {
	bot: BotAvatarBot;
	size?: keyof typeof SIZES;
	live?: boolean;
	state?: AvatarState;
	className?: string;
}) {
	const avatar = resolveBotAvatar(bot.botAvatar, bot.id);
	const px = SIZES[size];
	const svg = useMemo(
		() =>
			live
				? ""
				: renderAvatarSvg(avatar.definition, {
						color: avatar.color,
						eyeColor: "#1c1d21",
						depth: px < 32 ? 3 : 6,
						state,
						reducedMotion: true,
					}),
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
				"relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full shadow-[0_1px_2px_rgb(0_0_0/0.12)] ring-1 ring-black/5 dark:ring-white/10",
				className,
			)}
			style={{
				width: px,
				height: px,
				background: `radial-gradient(circle at 30% 25%, color-mix(in oklab, ${avatar.backdrop ?? BACKDROP} 80%, white), ${avatar.backdrop ?? BACKDROP})`,
			}}
		>
			{live ? (
				<LiveBotAvatar
					avatar={avatar}
					state={state}
					size={Math.round(px * 0.9)}
				/>
			) : (
				<span
					aria-hidden
					className="block size-[90%] [&>svg]:size-full"
					// biome-ignore lint/security/noDangerouslySetInnerHtml: renderAvatarSvg serializes a validated definition
					dangerouslySetInnerHTML={{ __html: svg }}
				/>
			)}
		</span>
	);
}
