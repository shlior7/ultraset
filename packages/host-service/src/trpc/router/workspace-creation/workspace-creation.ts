import { router } from "../../index";
import {
	adopt,
	generateBotDefinition,
	getPullRequestRowDetails,
	getRepoContributors,
	listProjectWorktrees,
	searchBranches,
	searchGitHubIssues,
	searchPullRequests,
	searchRemoteBranches,
} from "./procedures";

export const workspaceCreationRouter = router({
	searchBranches,
	adopt,
	generateBotDefinition,
	getPullRequestRowDetails,
	getRepoContributors,
	listProjectWorktrees,
	searchGitHubIssues,
	searchPullRequests,
	searchRemoteBranches,
});
