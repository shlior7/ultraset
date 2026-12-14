import { useLingui } from "@lingui/react/macro";
import { parseBotAvatar } from "@superset/shared/bot-avatar";
import { distinctBotAvatar } from "@superset/shared/bot-avatar-distinct";
import { toast } from "@superset/ui/sonner";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useRef, useState } from "react";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { apiTrpcClient } from "renderer/lib/api-trpc-client";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { showHostServiceUnavailableToast } from "renderer/lib/host-service-unavailable";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import type { BotLaunchDraft } from "../../components/BotLaunchReviewCard";
import { botInstructionsWithSkills } from "./utils/botInstructionsWithSkills";

type Phase = "idle" | "generating" | "review";

/**
 * Bot launch mode: the prompt describes a bot. `start` has the launch agent write its settings,
 * `create` makes the bot and opens it.
 */
export function useBotLaunch({
	projectId,
	onCreated,
}: {
	projectId: string | null;
	onCreated: () => void;
}) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const organizationId = useActiveOrganizationId();
	const utils = cloudTrpc.useUtils();
	const hostService = useLocalHostService();
	const { activeHostUrl, machineId, waitForHostReady } = hostService;
	const [phase, setPhase] = useState<Phase>("idle");
	const [draft, setDraft] = useState<BotLaunchDraft | null>(null);
	const [creating, setCreating] = useState(false);
	const run = useRef(0);
	const roster = cloudTrpc.host.roster.useQuery(
		{ organizationId: organizationId ?? "" },
		{ enabled: !!organizationId },
	);
	const runsLocally =
		roster.data?.some((host) => host.machineId === machineId) ?? false;

	const start = useCallback(
		async (definition: string, agent: string | null) => {
			if (!organizationId || !definition.trim()) return;
			const id = ++run.current;
			setDraft(null);
			setPhase("generating");
			try {
				const hostUrl = activeHostUrl ?? (await waitForHostReady());
				if (id !== run.current) return;
				if (!hostUrl) {
					setPhase("idle");
					showHostServiceUnavailableToast(hostService);
					return;
				}
				const [generated, bots] = await Promise.all([
					getHostServiceClientByUrl(
						hostUrl,
					).workspaceCreation.generateBotDefinition.mutate({
						definition: definition.trim(),
						agent,
					}),
					utils.agent.list.fetch({ organizationId }),
				]);
				if (id !== run.current) return;
				const seed = crypto.randomUUID();
				const taken = bots.flatMap(
					(bot) => parseBotAvatar(bot.botAvatar) ?? [],
				);
				setDraft({
					seed,
					name: generated.name,
					description: generated.description,
					instructions: generated.instructions,
					presetId: null,
					model: generated.model,
					effort: generated.effort,
					skills: generated.skills.join(", "),
					botAvatar: distinctBotAvatar(seed, taken),
					generated: generated.generated,
				});
				setPhase("review");
			} catch (error) {
				if (id !== run.current) return;
				setPhase("idle");
				toast.error(t({ message: "Could not write the bot" }), {
					description: error instanceof Error ? error.message : undefined,
				});
			}
		},
		[activeHostUrl, hostService, organizationId, t, utils, waitForHostReady],
	);

	const back = useCallback(() => {
		run.current++;
		setPhase("idle");
		setDraft(null);
	}, []);

	const create = useCallback(async () => {
		if (!draft || !organizationId) return;
		setCreating(true);
		try {
			const bot = await apiTrpcClient.agent.create.mutate({
				organizationId,
				name: draft.name.trim(),
				description: draft.description.trim() || null,
				instructions: botInstructionsWithSkills(
					draft.instructions,
					draft.skills,
				),
				presetId: draft.presetId,
				model: draft.model,
				effort: draft.effort,
				botAvatar: draft.botAvatar,
				projectId,
				...(runsLocally ? { localHostId: machineId } : {}),
			});
			await utils.agent.list.invalidate();
			back();
			onCreated();
			void navigate({ to: "/bots/$botId", params: { botId: bot.id } });
		} catch (error) {
			toast.error(t({ message: "Could not create the bot" }), {
				description: error instanceof Error ? error.message : undefined,
			});
		} finally {
			setCreating(false);
		}
	}, [
		back,
		draft,
		machineId,
		navigate,
		onCreated,
		organizationId,
		projectId,
		runsLocally,
		t,
		utils,
	]);

	const update = useCallback(
		(patch: Partial<BotLaunchDraft>) =>
			setDraft((current) => (current ? { ...current, ...patch } : current)),
		[],
	);

	return {
		phase,
		draft,
		creating,
		runsLocally,
		start,
		back,
		create,
		update,
	};
}
