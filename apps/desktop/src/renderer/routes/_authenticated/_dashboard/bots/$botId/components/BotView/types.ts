import type { AppRouter } from "@superset/trpc";
import type { inferRouterOutputs } from "@trpc/server";

type RouterOutputs = inferRouterOutputs<AppRouter>;
export type Bot = RouterOutputs["agent"]["get"];
export type BotSession = RouterOutputs["agent"]["listSessions"][number];
