import { Trans, useLingui } from "@lingui/react/macro";
import { LuPlus } from "react-icons/lu";
import { useOpenNewSession } from "renderer/hooks/useOpenNewWorkspace";
import { useSidebarSectionsCollapseStore } from "renderer/stores/sidebar-sections-collapse";
import {
	dropZoneId,
	SESSIONS_CONTAINER,
	useDashboardSidebarDnd,
} from "../../hooks/useSidebarDnd";
import type { DashboardSidebarWorkspace } from "../../types";
import { DashboardSidebarLaneBody } from "../DashboardSidebarLaneBody";
import { DashboardSidebarExpandedProjectContent } from "../DashboardSidebarProjectSection/components/DashboardSidebarExpandedProjectContent";
import { DashboardSidebarSectionHeader } from "../DashboardSidebarSectionHeader";
import { DashboardSidebarWorkspaceItem } from "../DashboardSidebarWorkspaceItem";
import { SidebarAddMenu } from "../SidebarAddMenu";
import { SidebarDropZone } from "../SidebarDropZone";

interface DashboardSidebarSessionsSectionProps {
	/** Every session in render order; only the collapsed rail reads it. */
	sessionWorkspaces: DashboardSidebarWorkspace[];
	isCollapsed?: boolean;
	workspaceShortcutLabels?: Map<string, string>;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
	onDeleteSection: (sectionId: string) => void;
	onRenameSection: (sectionId: string, name: string) => void;
	onToggleSectionCollapse: (sectionId: string) => void;
}

/**
 * Top-level "Sessions" lane. The
 * header (and its "+", which opens the create surface with "No project"
 * preselected) always renders in expanded mode — like the Projects header —
 * so sessions stay discoverable at zero, and toggles a persisted section
 * collapse that hides the rows. The rows are the Sessions DnD lane, rendered
 * by the same list as a project: sessions reorder, file into and out of tag
 * folders, folders drag as units, and rows cross into the Pinned section
 * (pin) and back (unpin). Collapsed rail renders a plain icon stack.
 */
export function DashboardSidebarSessionsSection({
	sessionWorkspaces,
	isCollapsed = false,
	workspaceShortcutLabels = new Map(),
	onWorkspaceHover,
	onDeleteSection,
	onRenameSection,
	onToggleSectionCollapse,
}: DashboardSidebarSessionsSectionProps) {
	const { t } = useLingui();
	const openNewSession = useOpenNewSession();
	const { sessionItems, activeWorkspaceHome } = useDashboardSidebarDnd();
	const isSectionCollapsed = useSidebarSectionsCollapseStore(
		(s) => s.collapsed.sessions,
	);
	// The expanded list owns its own drop zone; a collapsed section still
	// needs one so a pinned session can always land back home.
	const collapsedDropZoneEligible =
		!isCollapsed &&
		isSectionCollapsed &&
		sessionItems.length === 0 &&
		activeWorkspaceHome === SESSIONS_CONTAINER;

	if (isCollapsed) {
		return (
			<div className="flex flex-col gap-0.5">
				{sessionWorkspaces.map((workspace) => (
					<DashboardSidebarWorkspaceItem
						key={workspace.id}
						workspace={workspace}
						isCollapsed
						isInSection={false}
						onHoverCardOpen={onWorkspaceHover}
					/>
				))}
			</div>
		);
	}

	return (
		<>
			<DashboardSidebarSectionHeader
				label={t({
					message: "Sessions",
				})}
				section="sessions"
			>
				<SidebarAddMenu
					projectId={null}
					primaryLabel={<Trans>New session</Trans>}
					primaryIcon={<LuPlus className="size-4" />}
					onPrimary={openNewSession}
					className="flex size-6 shrink-0"
				/>
			</DashboardSidebarSectionHeader>
			<DashboardSidebarLaneBody isCollapsed={isSectionCollapsed}>
				<DashboardSidebarExpandedProjectContent
					containerId={SESSIONS_CONTAINER}
					projectId={null}
					topLevelIndentation="top-level"
					groupedIndentation="workspace"
					workspaceShortcutLabels={workspaceShortcutLabels}
					onWorkspaceHover={onWorkspaceHover}
					onDeleteSection={onDeleteSection}
					onRenameSection={onRenameSection}
					onToggleSectionCollapse={onToggleSectionCollapse}
				/>
			</DashboardSidebarLaneBody>
			{collapsedDropZoneEligible && (
				<SidebarDropZone
					dropZoneId={dropZoneId(SESSIONS_CONTAINER)}
					label={t({
						message: "Drop to unpin",
					})}
				/>
			)}
		</>
	);
}
