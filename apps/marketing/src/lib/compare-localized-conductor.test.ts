import { expect, test } from "bun:test";
import { SUPPORTED_LOCALES } from "@superset/i18n";
import { extractCompareToc, getComparisonPage } from "./compare";
import { extractComparisonFaqItems } from "./compare-utils";
import {
	localizedMdxFile,
	localizeMarkdownLinks,
	localizeMdxHref,
} from "./localized-mdx";

test("Conductor comparison loads in every locale and compatible FAQ anchors", () => {
	for (const locale of SUPPORTED_LOCALES) {
		const page = getComparisonPage("superset-vs-conductor", locale);
		expect(page).toBeDefined();
		expect(extractComparisonFaqItems(page?.content ?? "")).toHaveLength(3);
		expect(
			extractCompareToc(page?.content ?? "", locale).length,
		).toBeGreaterThan(3);
		if (locale !== "en") {
			expect(page?.content).toBe(
				getComparisonPage("superset-vs-conductor", "en")?.content,
			);
			expect(localizeMarkdownLinks(page?.content ?? "", locale)).toContain(
				`](/${locale}/conductor)`,
			);
		}
	}
});

test("focused comparison localization leaves absent article translations in English", () => {
	expect(localizedMdxFile("compare", "claude-code-vs-codex", "he")).toBe(
		localizedMdxFile("compare", "claude-code-vs-codex", "en"),
	);
	expect(getComparisonPage("claude-code-vs-codex", "he")?.content).toBe(
		getComparisonPage("claude-code-vs-codex", "en")?.content,
	);
	expect(localizeMdxHref("he", "/conductor#migrate")).toBe(
		"/he/conductor#migrate",
	);
	expect(
		localizeMdxHref("he", "https://docs.paradev.com/migrate-from-conductor"),
	).toBe("https://docs.paradev.com/migrate-from-conductor");
});

test("localized Markdown links preserve code, external URLs, locale prefixes and assets", () => {
	const content = [
		"[Pricing](/pricing#plans) [Local](/he/conductor) ![Image](/images/demo.png)",
		"[Docs](https://docs.paradev.com/migrate-from-conductor)",
		"`[Code](/pricing)`",
		"```md\n[Example](/conductor)\n```",
	].join("\n");
	expect(localizeMarkdownLinks(content, "en")).toBe(content);
	expect(localizeMarkdownLinks(content, "he")).toBe(
		content.replace(
			"[Pricing](/pricing#plans)",
			"[Pricing](/he/pricing#plans)",
		),
	);
});
