import { describe, expect, test } from "bun:test";
import {
	DEFAULT_LOCALE,
	isSupportedLocale,
	LOCALE_LABELS,
	localeDirection,
	resolveLocale,
	SUPPORTED_LOCALES,
} from "./locales";

describe("resolveLocale", () => {
	test("exact match wins", () => {
		expect(resolveLocale(["en"])).toBe("en");
	});

	test("falls back to base language for regional tags", () => {
		expect(resolveLocale(["en-GB"])).toBe("en");
		expect(resolveLocale(["en-US", "fr-FR"])).toBe("en");
	});

	test("unsupported preferences fall back to the default locale", () => {
		// Icelandic and Faroese: languages we deliberately do not ship, so this
		// keeps testing the fallback rather than the current locale list.
		expect(resolveLocale(["is-IS", "fo"])).toBe(DEFAULT_LOCALE);
		expect(resolveLocale([])).toBe(DEFAULT_LOCALE);
	});

	test("earlier preferences take precedence", () => {
		// When more locales ship, the first supported preference must win;
		// today this degenerates to finding "en" anywhere in the list.
		expect(resolveLocale(["zz", "en-AU"])).toBe("en");
	});
});

describe("isSupportedLocale", () => {
	test("accepts every supported locale and rejects others", () => {
		for (const locale of SUPPORTED_LOCALES) {
			expect(isSupportedLocale(locale)).toBe(true);
		}
		expect(isSupportedLocale("en-US")).toBe(false);
		expect(isSupportedLocale("")).toBe(false);
	});
});

describe("multi-locale support", () => {
	test("ships English and Hebrew only", () => {
		expect([...SUPPORTED_LOCALES]).toEqual(["en", "he"]);
	});

	test("every supported locale has a native label", () => {
		for (const locale of SUPPORTED_LOCALES) {
			expect(LOCALE_LABELS[locale]).toBeTruthy();
		}
	});

	test("matches a regional tag to its supported locale", () => {
		expect(resolveLocale(["he-IL"])).toBe("he");
		expect(resolveLocale(["HE"])).toBe("he");
	});

	test("maps the legacy Hebrew code iw to he", () => {
		expect(resolveLocale(["iw"])).toBe("he");
		expect(resolveLocale(["iw-IL"])).toBe("he");
	});

	test("ignores BCP 47 extension subtags when resolving", () => {
		expect(resolveLocale(["he-IL-u-nu-latn"])).toBe("he");
	});

	test("prefers an earlier preference over a later exact match", () => {
		expect(resolveLocale(["he", "en"])).toBe("he");
	});

	test("locales that are no longer shipped fall back to English", () => {
		expect(resolveLocale(["ja-JP", "zh-TW", "fr"])).toBe("en");
	});
});

describe("localeDirection", () => {
	test("Hebrew is right-to-left, English left-to-right", () => {
		expect(localeDirection("he")).toBe("rtl");
		expect(localeDirection("en")).toBe("ltr");
	});
});
