import { createFileRoute } from "@tanstack/react-router";
import { BotView } from "./components/BotView";

export const Route = createFileRoute("/_authenticated/_dashboard/bots/$botId/")(
	{ component: BotPage },
);

function BotPage() {
	const { botId } = Route.useParams();
	return <BotView key={botId} botId={botId} />;
}
