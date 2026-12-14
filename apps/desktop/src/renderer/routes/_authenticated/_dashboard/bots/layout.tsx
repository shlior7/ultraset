import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/_dashboard/bots")({
	component: BotsLayout,
});

function BotsLayout() {
	return <Outlet />;
}
