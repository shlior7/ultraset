import {
	BOT_AVATAR_PALETTES,
	BOT_AVATAR_SILHOUETTES,
	type BotAvatar,
	type BotAvatarHue,
	type BotAvatarSilhouette,
	botDefinitionFromSeed,
} from "./bot-avatar";

/** The first bots spread across these before any other hue is used. */
const FIRST_HUES: BotAvatarHue[] = [
	"red",
	"yellow",
	"green",
	"blue",
	"violet",
	"orange",
];

const linear = (channel: number) =>
	channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;

/** sRGB hex to OKLab. */
export function oklab(hex: string): [number, number, number] {
	const value = Number.parseInt(hex.slice(1), 16);
	const [r, g, b] = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map(
		(channel) => linear(channel / 255),
	) as [number, number, number];
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	];
}

export function oklabDistance(a: string, b: string): number {
	const [l1, a1, b1] = oklab(a);
	const [l2, a2, b2] = oklab(b);
	return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

function hueAngle(hex: string): number {
	const [, a, b] = oklab(hex);
	return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
}

function angleBetween(a: number, b: number): number {
	const diff = Math.abs(a - b) % 360;
	return Math.min(diff, 360 - diff);
}

const hueOfColor = (color: string) =>
	BOT_AVATAR_PALETTES.find(
		(palette) => palette.color.toLowerCase() === color.toLowerCase(),
	);

const silhouetteOf = (avatar: BotAvatar) =>
	BOT_AVATAR_SILHOUETTES.find((silhouette) =>
		avatar.definition.id.startsWith(`${silhouette}-`),
	);

function leastUsed<T>(items: readonly T[], used: readonly T[]): T[] {
	const count = (item: T) => used.filter((entry) => entry === item).length;
	const fewest = Math.min(...items.map(count));
	return items.filter((item) => count(item) === fewest);
}

/**
 * The hue and silhouette furthest from the ones `taken` already uses: the least-used hue (the
 * six first hues in order, then the one furthest in hue angle from every used hue) and the
 * least-used silhouette. A hue or silhouette repeats only once all of them are in use.
 */
export function distinctBotAvatar(
	seed: string,
	taken: readonly BotAvatar[],
): BotAvatar {
	const usedHues = taken.flatMap((avatar) => hueOfColor(avatar.color) ?? []);
	const free = leastUsed(BOT_AVATAR_PALETTES, usedHues);
	const firstFree = FIRST_HUES.map((name) =>
		free.find((palette) => palette.name === name),
	).find(Boolean);
	const palette =
		firstFree ??
		free
			.map((candidate) => ({
				candidate,
				gap: Math.min(
					360,
					...usedHues.map((used) =>
						angleBetween(hueAngle(candidate.color), hueAngle(used.color)),
					),
				),
			}))
			.sort((a, b) => b.gap - a.gap)[0]?.candidate ??
		BOT_AVATAR_PALETTES[0];

	const usedShapes = taken.flatMap((avatar) => silhouetteOf(avatar) ?? []);
	const shapes = leastUsed(BOT_AVATAR_SILHOUETTES, usedShapes);
	const silhouette = shapes[
		[...seed].reduce((sum, char) => sum + char.charCodeAt(0), 0) % shapes.length
	] as BotAvatarSilhouette;

	return {
		version: 1,
		definition: botDefinitionFromSeed(seed, silhouette),
		color: palette.color,
		backdrop: palette.backdrop,
		material: "flat",
	};
}

/** Whether an avatar was drawn from the current hue set; older ones get reassigned once. */
export function hasDistinctHue(avatar: BotAvatar | null | undefined): boolean {
	return Boolean(avatar && hueOfColor(avatar.color));
}
