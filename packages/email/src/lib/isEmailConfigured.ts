// .env.local.example sets RESEND_API_KEY to "re_fake_local_dev", and
// self-hosted deploys start from that template.
export function isEmailConfigured(apiKey: string | undefined): boolean {
	return Boolean(apiKey) && !apiKey?.startsWith("re_fake");
}
