import { describe, expect, test } from "bun:test";
import { resolveRequestLocale } from "../src/locales";

describe("request locale agreement", () => {
	test.each([
		["he", "fr, en;q=0.9", "he"],
		["invalid", "fr;q=0.2, he;q=0.9", "he"],
		[undefined, "fr ; q=0.4, he-IL ; q=0.9", "he"],
		[undefined, "he;q=0, ko;q=bogus, pl;q=1.1, en;q=0.8", "en"],
		[undefined, "fr, he;q=0.9", "he"],
		[undefined, "he;q=0.8, en;q=0.8", "he"],
		[undefined, "zz-ZZ, he;q=0.5", "he"],
		[undefined, "ja, zh-TW", "en"],
		[undefined, null, "en"],
		[undefined, "*", "en"],
	] as const)("%s + %s resolves to %s", (chosen, header, expected) => {
		expect(resolveRequestLocale(chosen, header)).toBe(expected);
	});
});
