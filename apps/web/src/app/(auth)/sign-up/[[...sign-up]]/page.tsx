import { configuredSocialProviders } from "@superset/auth/social-providers";
import { SignUpForm } from "./components/SignUpForm";

export default function SignUpPage() {
	return <SignUpForm socialProviders={configuredSocialProviders()} />;
}
