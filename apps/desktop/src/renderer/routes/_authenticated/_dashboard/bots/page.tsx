import { createFileRoute } from "@tanstack/react-router";
import { BotsHome } from "./components/BotsHome";

export const Route = createFileRoute("/_authenticated/_dashboard/bots/")({
	component: BotsHome,
});
