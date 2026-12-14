import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { LuPlus } from "react-icons/lu";
import { BotAvatar } from "../../../components/BotAvatar";
import { CreateBotDialog } from "../../../components/CreateBotDialog";
import { useBots } from "../../../hooks/useBots";

export function BotsHome() {
	const { t } = useLingui();
	const { bots, organizationId, isLoading } = useBots();
	const [creating, setCreating] = useState(false);

	return (
		<div className="flex h-full flex-col overflow-y-auto">
			<header className="flex items-center gap-3 border-b border-border px-6 py-4">
				<h1 className="text-lg font-semibold">
					<Trans>Bots</Trans>
				</h1>
				<Button size="sm" className="ml-auto" onClick={() => setCreating(true)}>
					<LuPlus className="size-4" />
					<Trans>New bot</Trans>
				</Button>
			</header>
			{!isLoading && bots.length === 0 ? (
				<div className="mx-auto flex max-w-md flex-1 flex-col items-start justify-center gap-3 px-6 py-16">
					<h2 className="text-xl font-semibold text-balance">
						<Trans>A boss for your work</Trans>
					</h2>
					<p className="text-sm text-muted-foreground">
						<Trans>
							A bot plans the work, hands code to workers on this machine or in
							the cloud, checks their pull requests and leaves you one next
							move. It never merges for you.
						</Trans>
					</p>
					<Button onClick={() => setCreating(true)}>
						<LuPlus className="size-4" />
						<Trans>Create your first bot</Trans>
					</Button>
				</div>
			) : (
				<ul
					aria-label={t({ message: "Bots" })}
					className="flex flex-col px-4 py-2"
				>
					{bots.map((bot) => (
						<li key={bot.id}>
							<Link
								to="/bots/$botId"
								params={{ botId: bot.id }}
								className="flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-fill-hover"
							>
								<BotAvatar name={bot.name} color={bot.chatColor} size="md" />
								<span className="min-w-0 flex-1">
									<span className="block truncate font-medium">{bot.name}</span>
									<span className="block truncate text-sm text-muted-foreground">
										{bot.nextMove ?? bot.title ?? bot.description ?? ""}
									</span>
								</span>
							</Link>
						</li>
					))}
				</ul>
			)}
			<CreateBotDialog
				open={creating}
				onOpenChange={setCreating}
				organizationId={organizationId}
			/>
		</div>
	);
}
