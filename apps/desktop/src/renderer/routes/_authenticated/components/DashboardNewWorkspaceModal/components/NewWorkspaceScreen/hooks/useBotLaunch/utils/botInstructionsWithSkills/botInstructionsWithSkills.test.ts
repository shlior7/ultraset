import { expect, test } from "bun:test";
import { botInstructionsWithSkills } from "./botInstructionsWithSkills";

test("appends the listed skills once, and nothing when there are none", () => {
	expect(
		botInstructionsWithSkills(" You ship releases. ", "github, ci,, github "),
	).toBe("You ship releases.\n\nSkills and tools: github, ci.");
	expect(botInstructionsWithSkills("You ship releases.", " , ")).toBe(
		"You ship releases.",
	);
});
