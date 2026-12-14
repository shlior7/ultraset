import { describe, expect, test } from "bun:test";
import { botAvatarFromSeed, parseBotAvatar } from "./bot-avatar";

describe("bot avatar", () => {
	test("every seeded avatar passes validation, and a seed always gives the same one", () => {
		for (let i = 0; i < 200; i++) {
			const avatar = botAvatarFromSeed(`bot-${i}`);
			expect(parseBotAvatar(avatar)).toEqual(avatar);
		}
		expect(botAvatarFromSeed("a")).toEqual(botAvatarFromSeed("a"));
		expect(botAvatarFromSeed("a")).not.toEqual(botAvatarFromSeed("b"));
	});

	test("seeds spread across many distinct silhouettes and accessories", () => {
		const ids = new Set(
			Array.from(
				{ length: 48 },
				(_, i) => botAvatarFromSeed(`bot-${i}`).definition.id,
			),
		);
		expect(ids.size).toBeGreaterThan(30);
	});

	test("rejects bad colors, materials and definitions", () => {
		const avatar = botAvatarFromSeed("x");
		expect(parseBotAvatar({ ...avatar, color: "red" })).toBeNull();
		expect(parseBotAvatar({ ...avatar, material: "wood" })).toBeNull();
		expect(parseBotAvatar({ ...avatar, backdrop: "blue" })).toBeNull();
		expect(
			parseBotAvatar({
				...avatar,
				definition: { ...avatar.definition, extra: 1 },
			}),
		).toBeNull();
		expect(parseBotAvatar(null)).toBeNull();
	});
});
