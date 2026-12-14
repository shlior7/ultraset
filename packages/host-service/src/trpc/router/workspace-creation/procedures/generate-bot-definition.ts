import { z } from "zod";
import { protectedProcedure } from "../../../index";
import { generateBotDefinition as generate } from "../utils/bot-definition";

export const generateBotDefinition = protectedProcedure
	.input(
		z.object({
			definition: z.string().trim().min(1).max(8000),
			/** The launch agent whose headless CLI writes the definition. */
			agent: z.string().nullish(),
		}),
	)
	.mutation(({ ctx, input, signal }) =>
		generate({
			db: ctx.db,
			agent: input.agent ?? null,
			definition: input.definition,
			signal,
		}),
	);
