import { type AvatarDefinition, validateAvatar } from "open-bot-avatar";

/** Muted tones that hold up on both the light and the dark theme. */
export const BOT_AVATAR_COLORS = [
	"#8b9cc4",
	"#86a596",
	"#c39a82",
	"#a890ae",
	"#c2ae88",
	"#78a3a8",
	"#9aa0ab",
] as const;

/** "flat" renders anywhere; the others need WebGL2 and render flat in lists. */
export const BOT_AVATAR_MATERIALS = ["flat", "glass", "fluffy"] as const;
export type BotAvatarMaterial = (typeof BOT_AVATAR_MATERIALS)[number];

export interface BotAvatar {
	version: 1;
	definition: AvatarDefinition;
	color: string;
	material: BotAvatarMaterial;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function seededRandom(seed: string) {
	let h = 1779033703 ^ seed.length;
	for (let i = 0; i < seed.length; i++) {
		h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
		h = (h << 13) | (h >>> 19);
	}
	return () => {
		h = Math.imul(h ^ (h >>> 16), 2246822507);
		h = Math.imul(h ^ (h >>> 13), 3266489909);
		h ^= h >>> 16;
		return (h >>> 0) / 4294967296;
	};
}

const round = (n: number) => Math.round(n * 10) / 10;

/** A soft closed blob: points on a jittered circle, joined by Catmull-Rom curves. */
export function blobPath(seed: string): string {
	const random = seededRandom(seed);
	const count = 6 + Math.floor(random() * 3);
	const phase = random() * Math.PI * 2;
	const points = Array.from({ length: count }, (_, i) => {
		const angle = phase + (i / count) * Math.PI * 2;
		const radius = 33 * (0.88 + random() * 0.2);
		return [
			50 + Math.cos(angle) * radius,
			52 + Math.sin(angle) * radius * 0.94,
		];
	});
	const at = (i: number) => points[(i + count) % count] as number[];
	let d = `M${round(at(0)[0] as number)} ${round(at(0)[1] as number)}`;
	for (let i = 0; i < count; i++) {
		const [x0, y0] = at(i - 1) as [number, number];
		const [x1, y1] = at(i) as [number, number];
		const [x2, y2] = at(i + 1) as [number, number];
		const [x3, y3] = at(i + 2) as [number, number];
		d += `C${round(x1 + (x2 - x0) / 6)} ${round(y1 + (y2 - y0) / 6)} ${round(x2 - (x3 - x1) / 6)} ${round(y2 - (y3 - y1) / 6)} ${round(x2)} ${round(y2)}`;
	}
	return `${d}Z`;
}

/** The curated space every new or regenerated avatar is drawn from. */
export function botAvatarFromSeed(seed: string): BotAvatar {
	const random = seededRandom(`${seed}:look`);
	return {
		version: 1,
		definition: {
			version: 1,
			id: "blob",
			name: "Blob",
			body: { path: blobPath(seed) },
			eyes: {
				x: 50,
				y: round(47 + random() * 4),
				spacing: round(15 + random() * 5),
				scale: round(0.95 + random() * 0.15),
			},
		},
		color: BOT_AVATAR_COLORS[
			Math.floor(random() * BOT_AVATAR_COLORS.length)
		] as string,
		material: random() < 0.3 ? "glass" : "flat",
	};
}

export function parseBotAvatar(input: unknown): BotAvatar | null {
	if (!input || typeof input !== "object") return null;
	const { version, definition, color, material } = input as Record<
		string,
		unknown
	>;
	if (version !== 1) return null;
	if (typeof color !== "string" || !HEX_COLOR.test(color)) return null;
	if (!BOT_AVATAR_MATERIALS.includes(material as BotAvatarMaterial))
		return null;
	const result = validateAvatar(definition);
	if (!result.ok) return null;
	return {
		version: 1,
		definition: result.value,
		color,
		material: material as BotAvatarMaterial,
	};
}
