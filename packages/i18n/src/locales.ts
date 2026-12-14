export const SUPPORTED_LOCALES = ["en", "he"] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: SupportedLocale = "en";

// Cookie carrying an explicit language choice from a language switcher. Read
// server-side by apps that resolve locale per request (marketing) and by
// inferLocale in the browser, so one choice covers every surface.
export const LOCALE_COOKIE = "superset_locale";

// Native-language names. A user stuck in a language they cannot read must be
// able to recognize their own in the picker, so these are never translated.
export const LOCALE_LABELS: Record<SupportedLocale, string> = {
	en: "English",
	he: "עברית",
};

// Locales written right-to-left. Every surface asks this set instead of
// hardcoding direction.
export const RTL_LOCALES: ReadonlySet<string> = new Set(["he"]);

export function localeDirection(locale: string): "ltr" | "rtl" {
	return RTL_LOCALES.has(locale) ? "rtl" : "ltr";
}

export function isSupportedLocale(value: string): value is SupportedLocale {
	return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

// Tags that name a shipped language with a code our locale list does not
// spell out. Older Java and Android runtimes still report Hebrew as "iw".
// Keys are lowercase; lookups normalize.
const LOCALE_ALIASES: Readonly<Record<string, SupportedLocale>> = {
	iw: "he",
};

// Picks the first supported locale from a BCP 47 preference list (e.g.
// navigator.languages, app.getPreferredSystemLanguages()), matching on script
// and region subtags before falling back to the base language.
export function resolveLocale(preferences: readonly string[]): SupportedLocale {
	for (const tag of preferences) {
		let parts = tag.toLowerCase().split("-").filter(Boolean);
		// Cut BCP 47 extension and private-use sequences ("zh-TW-u-nu-latn"):
		// everything from the first singleton subtag on modifies formatting,
		// not language identity, and would defeat exact and alias matching.
		const singleton = parts.findIndex((part, i) => i > 0 && part.length === 1);
		if (singleton !== -1) parts = parts.slice(0, singleton);
		const base = parts[0];
		if (!base) continue;

		// Exact match, case-insensitively: a runtime may report "zh-tw".
		const exact = SUPPORTED_LOCALES.find(
			(supported) => supported.toLowerCase() === parts.join("-"),
		);
		if (exact) return exact;

		// Script and region aliases, most specific first, so "zh-Hant-TW"
		// resolves on its script rather than its base language.
		const script = parts.find((part) => part.length === 4);
		const region = parts.length > 1 ? parts[parts.length - 1] : undefined;
		for (const key of [
			parts.join("-"),
			script && `${base}-${script}`,
			region && `${base}-${region}`,
			base,
		]) {
			if (key && LOCALE_ALIASES[key]) return LOCALE_ALIASES[key];
		}

		// Then the base language, then any supported locale sharing it, so a
		// bare base tag still reaches a region-specific locale.
		if (isSupportedLocale(base)) return base;
		const sharesBase = SUPPORTED_LOCALES.find(
			(supported) => supported.split("-")[0] === base,
		);
		if (sharesBase) return sharesBase;
	}
	return DEFAULT_LOCALE;
}

/** Explicit preference wins; otherwise honor the browser's weighted language list. */
export function resolveRequestLocale(
	chosen: string | undefined,
	acceptLanguage: string | null,
): SupportedLocale {
	if (chosen && isSupportedLocale(chosen)) return chosen;
	const preferences = (acceptLanguage ?? "")
		.split(",")
		.map((entry) => {
			const [tag = "", ...parameters] = entry.trim().split(";");
			const qualityParameter = parameters.find((value) =>
				/^\s*q\s*=/i.test(value),
			);
			const quality =
				qualityParameter === undefined
					? 1
					: Number(qualityParameter.split("=")[1]?.trim());
			return { tag: tag.trim(), quality };
		})
		.filter(
			({ quality }) => Number.isFinite(quality) && quality > 0 && quality <= 1,
		)
		.sort((a, b) => b.quality - a.quality)
		.map(({ tag }) => tag);
	return resolveLocale(preferences);
}
