import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { reportRendererError } from "renderer/lib/report-renderer-error";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { useFrameStackStore } from "../../../../core/frames";
import type { SwitcherRow } from "../../utils/bucketWorkspaces";

export function useSwitchToWorkspace() {
	const navigate = useNavigate();
	const setOpen = useFrameStackStore((s) => s.setOpen);
	return useCallback(
		(row: SwitcherRow<AccessibleV2Workspace>) => {
			setOpen(false);
			if (row.isCurrent) return;
			void navigateToWorkspace(row.workspace.id, navigate).catch(
				reportRendererError,
			);
		},
		[setOpen, navigate],
	);
}
