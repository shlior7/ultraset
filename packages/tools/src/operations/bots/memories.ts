import { z } from "zod";
import { defineOperation } from "../../operation";
import { botIdInput } from "./view";

export const botsMemoriesAdd = defineOperation({
	name: "bots_memories_add",
	cli: ["bots", "memories", "add"],
	title: "Add bot memory",
	description:
		"Keep a note in a bot's memory, across all its conversations: a lasting preference, a decision, a fact about the team.",
	annotations: {
		readOnlyHint: false,
		destructiveHint: false,
		openWorldHint: false,
	},
	input: z.object({
		botId: botIdInput,
		content: z.string().trim().min(1).max(4000).describe("The note."),
	}),
	run: (input, ctx) =>
		ctx.api.agent.addMemory.mutate({
			agentId: input.botId,
			content: input.content,
		}),
	summary: (memory) => `Remembered (${memory.id})`,
});

export const botsMemoriesSearch = defineOperation({
	name: "bots_memories_search",
	cli: ["bots", "memories", "search"],
	title: "Search bot memories",
	description:
		"Read a bot's memory, newest first, up to 50 notes; query filters by text.",
	annotations: {
		readOnlyHint: true,
		destructiveHint: false,
		openWorldHint: false,
	},
	input: z.object({
		botId: botIdInput,
		query: z.string().trim().max(200).optional().describe("Text to look for."),
	}),
	async run(input, ctx) {
		const memories = await ctx.api.agent.memories.query({
			agentId: input.botId,
			query: input.query || undefined,
		});
		return { memories };
	},
	summary: (output) => `${output.memories.length} memory(ies)`,
});
