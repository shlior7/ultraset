import { describe, expect, test } from "bun:test";
import { BOT_AVATAR_PALETTES, BOT_AVATAR_SILHOUETTES } from "./bot-avatar";
import { distinctBotAvatar, oklabDistance } from "./bot-avatar-distinct";

const MIN_DELTA_E = 0.09;

describe("bot avatar hues", () => {
	test("every pair of hues is far apart in OKLab", () => {
		for (const [i, a] of BOT_AVATAR_PALETTES.entries()) {
			for (const b of BOT_AVATAR_PALETTES.slice(i + 1)) {
				expect(
					oklabDistance(a.color, b.color),
					`${a.name} vs ${b.name}`,
				).toBeGreaterThanOrEqual(MIN_DELTA_E);
			}
		}
	});
});

describe("distinctBotAvatar", () => {
	const pickMany = (count: number) => {
		const taken: ReturnType<typeof distinctBotAvatar>[] = [];
		for (let i = 0; i < count; i++)
			taken.push(distinctBotAvatar(`bot-${i}`, taken));
		return taken;
	};
	const nameOf = (color: string) =>
		BOT_AVATAR_PALETTES.find((palette) => palette.color === color)?.name;

	test("the first six bots are red, yellow, green, blue, violet, orange", () => {
		expect(pickMany(6).map((avatar) => nameOf(avatar.color))).toEqual([
			"red",
			"yellow",
			"green",
			"blue",
			"violet",
			"orange",
		]);
	});

	test("6 and 13 bots: no hue repeats until all twelve are used", () => {
		expect(new Set(pickMany(6).map((avatar) => avatar.color)).size).toBe(6);
		const thirteen = pickMany(13);
		expect(new Set(thirteen.slice(0, 12).map((a) => a.color)).size).toBe(12);
		expect(thirteen[12]?.color).toBe(BOT_AVATAR_PALETTES[0].color);
	});

	test("no hue repeats before all twelve are used, and no silhouette before all are used", () => {
		const twelve = pickMany(12);
		expect(new Set(twelve.map((avatar) => avatar.color)).size).toBe(12);
		const shapes = pickMany(BOT_AVATAR_SILHOUETTES.length).map(
			(avatar) => avatar.definition.id.split("-")[0],
		);
		expect(new Set(shapes).size).toBe(BOT_AVATAR_SILHOUETTES.length);
	});

	test("after the first six, the next hue is the one furthest from every used hue", () => {
		const seventh = nameOf(pickMany(7)[6]?.color ?? "") ?? "";
		expect(["teal", "sky", "magenta", "pink", "lime", "indigo"]).toContain(
			seventh,
		);
		expect(seventh).not.toBe("pink");
	});
});
