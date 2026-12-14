import { describe, expect, it } from "bun:test";
import { applyThemeCss } from "./css-variables";

const themeStyles = () => document.head.querySelectorAll("style#theme-css");

describe("applyThemeCss", () => {
	it("replaces the previous theme's css and clears it when absent", async () => {
		await applyThemeCss("body { color: red; }");
		await applyThemeCss("body { color: blue; }");
		expect(themeStyles()).toHaveLength(1);
		expect(themeStyles()[0]?.textContent).toBe("body{color:blue}");

		await applyThemeCss(undefined);
		expect(themeStyles()).toHaveLength(0);
	});
});

it("validates every application and removes old styles when the new CSS is blocked", async () => {
	await applyThemeCss("body { color: red }");
	await applyThemeCss(
		"body { display: none; background: url(https://example.invalid/track); color:blue }",
	);
	expect(themeStyles()).toHaveLength(1);
	expect(themeStyles()[0]?.textContent).toBe("body{display:none;color:blue}");
	await applyThemeCss("body { background:url(https://example.invalid/track) }");
	expect(themeStyles()).toHaveLength(0);
});

it("keeps only the latest theme when an earlier one finishes loading later", async () => {
	const earlier = applyThemeCss("body { color: red }");
	await applyThemeCss("body { color: blue }");
	await earlier;
	expect(themeStyles()).toHaveLength(1);
	expect(themeStyles()[0]?.textContent).toBe("body{color:blue}");
});
