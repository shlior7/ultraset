// Serves ultraset.epox.ai from Cloud Run behind Cloudflare's *.epox.ai
// certificate. The app sees the public host through x-forwarded-host.
const ORIGIN = "https://ultraset-web-595596680614.europe-west1.run.app";

export default {
	async fetch(request) {
		const url = new URL(request.url);
		const headers = new Headers(request.headers);
		headers.set("x-forwarded-host", url.host);
		headers.set("x-forwarded-proto", "https");
		return fetch(
			new Request(ORIGIN + url.pathname + url.search, {
				method: request.method,
				headers,
				body: request.body,
				redirect: "manual",
			}),
		);
	},
};
