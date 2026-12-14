import { type AvatarDefinition, validateAvatar } from "open-bot-avatar";

/**
 * Twelve bright hues, each pair far apart in OKLab (the test holds the minimum), so bots never
 * read as the same color. The backdrop is a pale tint of the same hue.
 */
export const BOT_AVATAR_PALETTES = [
	{ name: "red", color: "#f2443a", backdrop: "#fde1df" },
	{ name: "orange", color: "#ff8c1a", backdrop: "#ffe9d1" },
	{ name: "yellow", color: "#ffd60a", backdrop: "#fff6cc" },
	{ name: "lime", color: "#a6e22e", backdrop: "#eef9d6" },
	{ name: "green", color: "#1fc85a", backdrop: "#d4f5df" },
	{ name: "teal", color: "#13c2b0", backdrop: "#d0f3ef" },
	{ name: "sky", color: "#2ec4f2", backdrop: "#d4f2fc" },
	{ name: "blue", color: "#2a7af0", backdrop: "#d6e5fc" },
	{ name: "indigo", color: "#6b4bff", backdrop: "#e3dcff" },
	{ name: "violet", color: "#a24cf6", backdrop: "#eedcfd" },
	{ name: "magenta", color: "#f03ec0", backdrop: "#fcdaf2" },
	{ name: "pink", color: "#ff6fa3", backdrop: "#ffe2ec" },
] as const;
export type BotAvatarHue = (typeof BOT_AVATAR_PALETTES)[number]["name"];

/** "flat" renders anywhere; the others need WebGL2 and render flat in lists. */
export const BOT_AVATAR_MATERIALS = ["flat", "glass", "fluffy"] as const;
export type BotAvatarMaterial = (typeof BOT_AVATAR_MATERIALS)[number];

export interface BotAvatar {
	version: 1;
	definition: AvatarDefinition;
	color: string;
	/** Tint behind the body; it also shows through mouths and spots. */
	backdrop?: string;
	material: BotAvatarMaterial;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

type Point = [number, number];
type Random = () => number;

function seededRandom(seed: string): Random {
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
const between = (random: Random, min: number, max: number) =>
	min + random() * (max - min);
function pick<T>(random: Random, items: readonly T[]): T {
	return items[Math.floor(random() * items.length)] as T;
}

/** Signed area; positive is clockwise on screen (y points down). */
function signedArea(points: Point[]) {
	let sum = 0;
	for (let i = 0; i < points.length; i++) {
		const [x0, y0] = points[i] as Point;
		const [x1, y1] = points[(i + 1) % points.length] as Point;
		sum += x0 * y1 - x1 * y0;
	}
	return sum / 2;
}

/** Outlines wind clockwise and holes counter-clockwise, so the nonzero rule cuts the holes. */
function wind(points: Point[], clockwise: boolean) {
	return signedArea(points) > 0 === clockwise ? points : [...points].reverse();
}

/** A closed Catmull-Rom curve through the points, as cubic segments. */
function smoothPath(points: Point[]) {
	const n = points.length;
	const at = (i: number) => points[(i + n) % n] as Point;
	let d = `M${round(at(0)[0])} ${round(at(0)[1])}`;
	for (let i = 0; i < n; i++) {
		const [x0, y0] = at(i - 1);
		const [x1, y1] = at(i);
		const [x2, y2] = at(i + 1);
		const [x3, y3] = at(i + 2);
		d += `C${round(x1 + (x2 - x0) / 6)} ${round(y1 + (y2 - y0) / 6)} ${round(x2 - (x3 - x1) / 6)} ${round(y2 - (y3 - y1) / 6)} ${round(x2)} ${round(y2)}`;
	}
	return `${d}Z`;
}

function ellipse(
	cx: number,
	cy: number,
	rx: number,
	ry: number,
	turn = 0,
	count = 10,
): Point[] {
	return Array.from({ length: count }, (_, i) => {
		const a = (i / count) * Math.PI * 2;
		const x = Math.cos(a) * rx;
		const y = Math.sin(a) * ry;
		return [
			cx + x * Math.cos(turn) - y * Math.sin(turn),
			cy + x * Math.sin(turn) + y * Math.cos(turn),
		];
	});
}

/** A soft cone from a base centered on (x, y), pointing along `angle`. */
function cone(
	x: number,
	y: number,
	angle: number,
	length: number,
	width: number,
	bend: number,
): Point[] {
	const ux = Math.cos(angle);
	const uy = Math.sin(angle);
	const along = (t: number, side: number): Point => {
		const w = (width / 2) * (1 - t) ** 0.8 * side + bend * t * t;
		return [x + ux * length * t - uy * w, y + uy * length * t + ux * w];
	};
	const steps = [0, 0.35, 0.7, 0.92];
	return [
		...steps.map((t) => along(t, 1)),
		along(1, 0),
		...[...steps].reverse().map((t) => along(t, -1)),
	];
}

export const BOT_AVATAR_SILHOUETTES = [
	"round",
	"squircle",
	"egg",
	"pear",
	"flower",
	"cloud",
	"gumdrop",
	"ghost",
	"bean",
] as const;
export type BotAvatarSilhouette = (typeof BOT_AVATAR_SILHOUETTES)[number];
type Silhouette = BotAvatarSilhouette;

/** Every seed gets one; "none" is only the fallback when an accessory cannot fit. */
const ACCESSORIES = [
	"antenna",
	"twin-antennae",
	"horns",
	"round-ears",
	"cat-ears",
	"long-ears",
	"crest",
	"sprout",
	"fins",
] as const;
type Accessory = (typeof ACCESSORIES)[number] | "none";

const MOUTHS = ["none", "smile", "round", "flat", "grin"] as const;
type Mouth = (typeof MOUTHS)[number];
const PATTERNS = ["none", "spots", "freckles", "vents"] as const;
type Pattern = (typeof PATTERNS)[number];

/** Radius of a unit body at angle `a` (0 = right, y down) for one silhouette family. */
function radiusFor(silhouette: Silhouette, random: Random) {
	const wobble = between(random, 0.015, 0.05);
	const phase = random() * Math.PI * 2;
	const noise = (a: number) =>
		wobble * Math.sin(2 * a + phase) + wobble * 0.6 * Math.sin(3 * a - phase);
	const lobes = 3 + Math.floor(random() * 5);
	const lobeDepth = between(random, 0.06, 0.12);
	const power = between(random, 2.8, 4.6);
	const lean = between(random, 0.1, 0.2) * (random() < 0.5 ? -1 : 1);
	const squircle = (a: number, n: number) =>
		(Math.abs(Math.cos(a)) ** n + Math.abs(Math.sin(a)) ** n) ** (-1 / n);
	switch (silhouette) {
		case "round":
			return (a: number) => 1 + noise(a);
		case "squircle":
			return (a: number) => squircle(a, power) * 0.92 + noise(a) * 0.4;
		case "egg":
			return (a: number) => 1 - 0.13 * Math.sin(a) + noise(a) * 0.5;
		case "pear":
			return (a: number) =>
				1 + 0.14 * Math.sin(a) + 0.05 * Math.cos(2 * a) + noise(a) * 0.5;
		case "flower":
			return (a: number) => 1 + lobeDepth * Math.cos(lobes * a + phase);
		case "cloud":
			return (a: number) =>
				1 +
				lobeDepth * Math.abs(Math.sin(((lobes + 2) * a) / 2 + phase)) -
				0.05;
		case "gumdrop":
			return (a: number) =>
				Math.sin(a) > 0 ? squircle(a, 4.2) * 0.95 : 1 + noise(a) * 0.5;
		case "ghost":
			return (a: number) =>
				Math.sin(a) > 0.2
					? 1.02 + 0.07 * Math.cos(lobes * 2 * a)
					: 1 + noise(a) * 0.5;
		case "bean":
			return (a: number) =>
				1 + lean * Math.cos(a - Math.PI / 4) + 0.08 * Math.cos(2 * a + 0.6);
	}
}

interface Look {
	silhouette: Silhouette;
	accessory: Accessory;
	mouth: Mouth;
	pattern: Pattern;
	brows: boolean;
}

interface Parts {
	outlines: Point[][];
	holes: Point[][];
	eyes: { y: number; spacing: number; scale: number };
}

function accessoryOutlines(
	accessory: Accessory,
	random: Random,
	surface: (a: number) => Point,
): Point[][] {
	const top = -Math.PI / 2;
	const spread = between(random, 0.5, 0.8);
	const tilt = between(random, -0.25, 0.25);
	const pair = (make: (side: 1 | -1) => Point[]) => [make(1), make(-1)];
	switch (accessory) {
		case "antenna": {
			const [x, y] = surface(top + tilt * 0.5);
			const angle = top + tilt * 0.8;
			const length = between(random, 0.38, 0.55);
			return [
				cone(x, y + 0.08, angle, length, 0.12, 0),
				ellipse(
					x + Math.cos(angle) * length,
					y + 0.08 + Math.sin(angle) * length,
					0.13,
					0.13,
				),
			];
		}
		case "twin-antennae": {
			const length = between(random, 0.32, 0.42);
			return [1, -1].flatMap((side) => {
				const [x, y] = surface(top + side * 0.45);
				const angle = top + side * 0.5;
				return [
					cone(x, y + 0.06, angle, length, 0.1, 0),
					ellipse(
						x + Math.cos(angle) * length,
						y + 0.06 + Math.sin(angle) * length,
						0.09,
						0.09,
					),
				];
			});
		}
		case "horns":
			return pair((side) => {
				const [x, y] = surface(top + side * spread);
				return cone(
					x - side * 0.04,
					y + 0.1,
					top + side * spread * 0.45,
					between(random, 0.42, 0.56),
					0.22,
					side * 0.2,
				);
			});
		case "round-ears":
			return pair((side) => {
				const [x, y] = surface(top + side * spread * 1.15);
				const r = between(random, 0.2, 0.27);
				return ellipse(x, y + r * 0.2, r, r);
			});
		case "cat-ears":
			return pair((side) => {
				const [x, y] = surface(top + side * spread);
				return cone(
					x,
					y + 0.14,
					top + side * spread * 0.6,
					between(random, 0.42, 0.55),
					0.48,
					0,
				);
			});
		case "long-ears":
			return pair((side) => {
				const [x, y] = surface(top + side * 0.35);
				const length = between(random, 0.34, 0.44);
				return ellipse(
					x + side * 0.08,
					y - length * 0.6,
					0.13,
					length,
					side * between(random, 0.12, 0.35),
				);
			});
		case "crest": {
			const count = 3 + Math.floor(random() * 2);
			const r = between(random, 0.13, 0.17);
			return Array.from({ length: count }, (_, i) => {
				const [x, y] = surface(top + (i - (count - 1) / 2) * 0.32);
				const size = r * (i === Math.floor(count / 2) ? 1.25 : 1);
				return ellipse(x, y - size * 0.2, size, size);
			});
		}
		case "sprout": {
			const [x, y] = surface(top);
			return [
				cone(x, y + 0.06, top, 0.22, 0.1, 0),
				...pair((side) =>
					ellipse(x + side * 0.16, y - 0.3, 0.17, 0.08, side * -0.5),
				),
			];
		}
		case "fins":
			return pair((side) => {
				const [x, y] = surface(side === 1 ? 0.15 : Math.PI - 0.15);
				return cone(
					x - side * 0.08,
					y,
					side === 1 ? -0.3 : Math.PI + 0.3,
					between(random, 0.28, 0.36),
					0.34,
					-0.06 * side,
				);
			});
		case "none":
			return [];
	}
}

function faceHoles(look: Look, random: Random, eyes: Parts["eyes"]): Point[][] {
	const holes: Point[][] = [];
	// One local unit is about 34 viewBox units once fitted; an eye is 11 * scale tall.
	const eyeHalf = (5.5 * eyes.scale) / 34;
	const mouthY = eyes.y + eyeHalf + between(random, 0.11, 0.17);
	const mouthW = between(random, 0.2, 0.32);
	const arc = (width: number, depth: number, y: number) =>
		Array.from({ length: 7 }, (_, i): Point => {
			const t = (i / 6) * Math.PI;
			return [Math.cos(t) * width, y + Math.sin(t) * depth];
		});
	switch (look.mouth) {
		case "smile":
			holes.push([
				...arc(mouthW, 0.1, mouthY),
				...arc(mouthW * 0.72, 0.1, mouthY - 0.065).reverse(),
			]);
			break;
		case "round":
			holes.push(ellipse(0, mouthY + 0.04, 0.075, 0.085, 0, 8));
			break;
		case "flat":
			holes.push(ellipse(0, mouthY, mouthW * 0.75, 0.045, 0, 8));
			break;
		case "grin":
			holes.push(arc(mouthW * 0.8, 0.16, mouthY));
			break;
		case "none":
			break;
	}
	if (look.brows) {
		const y = eyes.y - eyeHalf - 0.1;
		const angle = between(random, -0.35, 0.35);
		for (const side of [1, -1]) {
			holes.push(
				ellipse(
					(side * eyes.spacing) / 2,
					y,
					0.085 * eyes.scale,
					0.035,
					side * angle,
					8,
				),
			);
		}
	}
	const low = mouthY + 0.2;
	switch (look.pattern) {
		case "spots": {
			const side = random() < 0.5 ? -1 : 1;
			for (const [x, y, r] of [
				[0.5, low - 0.08, 0.09],
				[0.3, low + 0.1, 0.07],
				[0.56, low + 0.16, 0.055],
			] as const)
				holes.push(ellipse(side * x, y, r, r, 0, 8));
			break;
		}
		case "freckles":
			for (const side of [1, -1]) {
				for (const dx of [-0.05, 0.05]) {
					holes.push(
						ellipse(
							side * (eyes.spacing / 2 + 0.05) + dx,
							eyes.y + eyeHalf + 0.07 + Math.abs(dx) * 0.4,
							0.035,
							0.035,
							0,
							6,
						),
					);
				}
			}
			break;
		case "vents":
			for (let i = 0; i < 3; i++) {
				holes.push(ellipse(0, low + i * 0.11, 0.24 - i * 0.05, 0.035, 0, 8));
			}
			break;
		case "none":
			break;
	}
	return holes;
}

/** Builds one bot in local units: the body is about 2 wide, centered on 0. */
function buildParts(look: Look, random: Random): Parts {
	const radius = radiusFor(look.silhouette, random);
	const sx = between(random, 0.88, 1.12);
	const sy = between(random, 0.86, 1.08);
	const surface = (a: number): Point => {
		const r = radius(a);
		return [Math.cos(a) * r * sx, Math.sin(a) * r * sy];
	};
	const body = Array.from({ length: 28 }, (_, i) =>
		surface((i / 28) * Math.PI * 2),
	);
	const eyes = {
		y: between(random, -0.2, 0.08),
		spacing: between(random, 0.42, 0.66) * sx,
		scale: between(random, 0.8, 1.45),
	};
	return {
		outlines: [body, ...accessoryOutlines(look.accessory, random, surface)],
		holes: faceHoles(look, random, eyes),
		eyes,
	};
}

function isInside([x, y]: Point, polygon: Point[]) {
	let inside = false;
	for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
		const [xi, yi] = polygon[i] as Point;
		const [xj, yj] = polygon[j] as Point;
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
			inside = !inside;
	}
	return inside;
}

/** Scales the parts into the 100-unit viewBox and validates the result. */
function fitDefinition(
	parts: Parts,
	id: string,
	name: string,
): AvatarDefinition | null {
	const all = parts.outlines.flat();
	const xs = all.map((p) => p[0]);
	const ys = all.map((p) => p[1]);
	const minX = Math.min(...xs);
	const maxX = Math.max(...xs);
	const minY = Math.min(...ys);
	const maxY = Math.max(...ys);
	const scale = 80 / Math.max(maxX - minX, maxY - minY);
	const ox = 50 - ((minX + maxX) / 2) * scale;
	const oy = 51 - ((minY + maxY) / 2) * scale;
	const map = ([x, y]: Point): Point => [x * scale + ox, y * scale + oy];
	const body = parts.outlines[0] as Point[];
	const holes = parts.holes.filter((hole) =>
		hole.every((point) => isInside(point, body)),
	);
	const path = [
		...parts.outlines.map((outline) => wind(outline.map(map), true)),
		...holes.map((hole) => wind(hole.map(map), false)),
	]
		.map(smoothPath)
		.join("");
	const eyeScale = round(Math.min(1.6, (parts.eyes.scale * scale) / 34));
	const result = validateAvatar({
		version: 1,
		id,
		name,
		body: { path },
		eyes: {
			x: round(ox),
			y: round(parts.eyes.y * scale + oy),
			spacing: round(Math.max(parts.eyes.spacing * scale, 7.4 * eyeScale)),
			scale: eyeScale,
		},
	});
	return result.ok ? result.value : null;
}

const FALLBACK: AvatarDefinition = {
	version: 1,
	id: "round",
	name: "Round",
	body: {
		path: "M50 18C69 18 84 32 84 51C84 70 69 84 50 84C31 84 16 70 16 51C16 32 31 18 50 18Z",
	},
	eyes: { x: 50, y: 48, spacing: 17, scale: 1.05 },
};

/** A silhouette, accessory, face and pattern drawn from the seed; one seed always gives the same bot. */
export function botDefinitionFromSeed(
	seed: string,
	silhouette?: Silhouette,
): AvatarDefinition {
	const random = seededRandom(`${seed}:shape`);
	const seeded = pick(random, BOT_AVATAR_SILHOUETTES);
	const look: Look = {
		silhouette: silhouette ?? seeded,
		accessory: pick(random, ACCESSORIES),
		mouth: pick(random, MOUTHS),
		pattern: pick(random, PATTERNS),
		brows: random() < 0.3,
	};
	const id = `${look.silhouette}-${look.accessory}`;
	const name = id
		.split("-")
		.filter((word) => word !== "none")
		.join(" ")
		.replace(/^\w/, (c) => c.toUpperCase());
	// A face that does not fit drops its pattern, then its mouth, then the accessory.
	const fallbacks: Look[] = [
		look,
		{ ...look, pattern: "none", brows: false },
		{ ...look, pattern: "none", brows: false, mouth: "none" },
		{
			...look,
			pattern: "none",
			brows: false,
			mouth: "none",
			accessory: "none",
		},
	];
	for (const candidate of fallbacks) {
		for (let attempt = 0; attempt < 3; attempt++) {
			const definition = fitDefinition(
				buildParts(candidate, seededRandom(`${seed}:parts:${attempt}`)),
				id,
				name,
			);
			if (definition) return definition;
		}
	}
	return FALLBACK;
}

const PALETTE_COLORS = new Set<string>(
	BOT_AVATAR_PALETTES.map((palette) => palette.color),
);

/**
 * The avatar to show: a stored one keeps its shape and look, but an early one (the plain
 * "blob" outline, or a color outside today's palettes) is upgraded from its seed.
 */
export function resolveBotAvatar(
	stored: BotAvatar | null | undefined,
	seed: string,
): BotAvatar {
	const fresh = botAvatarFromSeed(seed);
	if (!stored) return fresh;
	const plain = stored.definition.id === "blob";
	const offPalette = !PALETTE_COLORS.has(stored.color.toLowerCase());
	return {
		...stored,
		definition: plain ? fresh.definition : stored.definition,
		...(offPalette ? { color: fresh.color, backdrop: fresh.backdrop } : {}),
	};
}

/** The curated space every new or regenerated avatar is drawn from. */
export function botAvatarFromSeed(seed: string): BotAvatar {
	const random = seededRandom(`${seed}:look`);
	const palette = pick(random, BOT_AVATAR_PALETTES);
	return {
		version: 1,
		definition: botDefinitionFromSeed(seed),
		color: palette.color,
		backdrop: palette.backdrop,
		material: random() < 0.25 ? "glass" : "flat",
	};
}

export function parseBotAvatar(input: unknown): BotAvatar | null {
	if (!input || typeof input !== "object") return null;
	const { version, definition, color, backdrop, material } = input as Record<
		string,
		unknown
	>;
	if (version !== 1) return null;
	if (typeof color !== "string" || !HEX_COLOR.test(color)) return null;
	if (
		backdrop !== undefined &&
		(typeof backdrop !== "string" || !HEX_COLOR.test(backdrop))
	)
		return null;
	if (!BOT_AVATAR_MATERIALS.includes(material as BotAvatarMaterial))
		return null;
	const result = validateAvatar(definition);
	if (!result.ok) return null;
	return {
		version: 1,
		definition: result.value,
		color,
		...(backdrop === undefined ? {} : { backdrop }),
		material: material as BotAvatarMaterial,
	};
}
