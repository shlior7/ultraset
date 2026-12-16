import { configuredSocialProviders } from "@superset/auth/social-providers";
import { createTRPCRouter, publicProcedure } from "../../trpc";

export const authRouter = createTRPCRouter({
	socialProviders: publicProcedure.query(() => configuredSocialProviders()),
});
