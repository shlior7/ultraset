/** Bots have no skills setting yet, so the skills the review lists ride in the instructions. */
export function botInstructionsWithSkills(
	instructions: string,
	skills: string,
): string {
	const list = [
		...new Set(
			skills
				.split(",")
				.map((skill) => skill.trim())
				.filter(Boolean),
		),
	];
	const text = instructions.trim();
	return list.length
		? `${text}\n\nSkills and tools: ${list.join(", ")}.`
		: text;
}
