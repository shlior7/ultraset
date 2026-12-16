import { isGithubAppConfigured } from "@superset/shared/integrations";
import { IntegrationsList } from "./components/IntegrationsList";

export default function IntegrationsPage() {
	return (
		<IntegrationsList
			githubAppConfigured={isGithubAppConfigured(process.env.GH_APP_ID)}
		/>
	);
}
