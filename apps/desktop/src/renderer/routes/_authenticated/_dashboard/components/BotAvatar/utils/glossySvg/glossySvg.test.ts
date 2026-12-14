import { expect, test } from "bun:test";
import { botAvatarFromSeed } from "@superset/shared/bot-avatar";
import { renderAvatarSvg } from "open-bot-avatar";
import { glossySvg } from "./glossySvg";

test("lights the body group only, with a filter id unique to the svg", () => {
	const avatar = botAvatarFromSeed("gloss");
	const svg = renderAvatarSvg(avatar.definition, { color: avatar.color });
	const out = glossySvg(svg);
	const id = /<filter id="([^"]+)"/.exec(out)?.[1];
	expect(id).toMatch(/^oba-[a-z0-9]+-gloss$/);
	expect(out.match(/filter="url\(#/g)?.length).toBe(1);
	expect(out).toContain(`<g filter="url(#${id})"`);
	expect(out.match(/<rect/g)?.length).toBe(svg.match(/<rect/g)?.length);
});
