import { describe, expect, test } from "bun:test";
import { deriveBotDefinition, parseBotDefinition } from "./bot-definition";

const reply = {
	name: "Release boss",
	description: "Keeps releases moving.",
	instructions: "You own the release train. Ask before you tag.",
	model: "anthropic/claude-opus-5-5",
	effort: "high" as const,
	skills: ["github", "linear"],
};

describe("parseBotDefinition", () => {
	test("reads a plain JSON reply", () => {
		expect(parseBotDefinition(JSON.stringify(reply))).toEqual(reply);
	});

	test("skips banners, fences and braces in the text", () => {
		const output = `loaded {3} skills\n\`\`\`json\n${JSON.stringify({
			...reply,
			instructions: "You report as {status}.",
		})}\n\`\`\`\n`;
		expect(parseBotDefinition(output)?.instructions).toBe(
			"You report as {status}.",
		);
	});

	test("drops an unknown model and effort, and dedupes skills", () => {
		const parsed = parseBotDefinition(
			JSON.stringify({
				...reply,
				model: "made-up/model",
				effort: "extreme",
				skills: ["github", " github ", "", 4],
			}),
		);
		expect(parsed?.model).toBeNull();
		expect(parsed?.effort).toBeNull();
		expect(parsed?.skills).toEqual(["github"]);
	});

	test("returns null without a name or instructions", () => {
		expect(parseBotDefinition(JSON.stringify({ ...reply, name: " " }))).toBe(
			null,
		);
		expect(
			parseBotDefinition(JSON.stringify({ ...reply, instructions: "" })),
		).toBeNull();
		expect(parseBotDefinition("no json here")).toBeNull();
	});
});

test("deriveBotDefinition keeps the text as the instructions", () => {
	expect(
		deriveBotDefinition("  Watch CI on main and fix flaky tests. "),
	).toEqual({
		name: "Watch CI on main",
		description: "",
		instructions: "Watch CI on main and fix flaky tests.",
		model: null,
		effort: null,
		skills: [],
		generated: false,
	});
});
