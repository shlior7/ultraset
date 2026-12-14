import { describe, expect, test } from "bun:test";
import { Trans, useLingui } from "@lingui/react";
import { i18n, initI18n } from "@superset/i18n";
import { formatDate, formatList, formatNumber } from "@superset/i18n/format";
import { I18nProvider } from "@superset/i18n/react";
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";

import { Providers } from "./providers";

const greetingId = "greeting";

function FormattedGreeting() {
	const { i18n: requestI18n } = useLingui();
	const locale = requestI18n.locale;
	return (
		<>
			<Trans id={greetingId} />|{formatNumber(1234.5, undefined, locale)}|
			{formatDate(
				new Date("2026-09-01T00:00:00Z"),
				{ month: "long", timeZone: "UTC" },
				locale,
			)}
			|{formatList(["A", "B"], undefined, locale)}
		</>
	);
}

describe("server-resolved client translations", () => {
	test("keeps formatted values with their request's language across concurrent renders", async () => {
		initI18n("en");
		const render = async (locale: "he" | "en", greeting: string) => {
			const stream = await renderToReadableStream(
				<I18nProvider locale={locale} initialMessages={{ greeting }}>
					<FormattedGreeting />
				</I18nProvider>,
			);
			return (await new Response(stream).text()).replaceAll("<!-- -->", "");
		};
		const [hebrew, english] = await Promise.all([
			render("he", "שלום"),
			render("en", "Hello"),
		]);
		const hebrewList = new Intl.ListFormat("he").format(["A", "B"]);
		expect(hebrew).toBe(`שלום|1,234.5|ספטמבר|${hebrewList}`);
		expect(english).toBe("Hello|1,234.5|September|A and B");
		expect(i18n.locale).toBe("en");
	});
	test("renders the requested language before effects without changing another request's locale", () => {
		initI18n("en");
		const hebrew = renderToStaticMarkup(
			<I18nProvider locale="he" initialMessages={{ greeting: "שלום" }}>
				<Trans id={greetingId} />
			</I18nProvider>,
		);

		expect(hebrew).toBe("שלום");
		expect(i18n.locale).toBe("en");
	});
});

test("marketing providers render without a client-injected theme script", () => {
	const html = renderToStaticMarkup(
		<Providers locale="en" messages={{}}>
			<div>Profile content</div>
		</Providers>,
	);
	expect(html).toContain("Profile content");
	expect(html).not.toContain("<script");
});
