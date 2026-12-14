import { createFileRoute } from "@tanstack/react-router";
import { BotView } from "./components/BotView";

export const Route = createFileRoute("/_authenticated/_dashboard/bots/$botId/")(
	{
		component: BotPage,
		validateSearch: (search: Record<string, unknown>): { worker?: string } =>
			typeof search.worker === "string" ? { worker: search.worker } : {},
	},
);

function BotPage() {
	const { botId } = Route.useParams();
	const { worker } = Route.useSearch();
	return (
		<BotView key={botId} botId={botId} requestedWorkerId={worker ?? null} />
	);
}
