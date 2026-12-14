import {
	ORGANIZATION_HEADER,
	TELEMETRY_HEADER,
} from "@superset/shared/constants";
import { parseOriginList } from "@superset/shared/origin-list";
import { withOwnDomainTwins } from "@superset/shared/own-domains";
import { getTrustedVercelPreviewOrigins } from "@superset/shared/vercel-preview-origins";
import { type NextRequest, NextResponse } from "next/server";

import { env } from "./env";

const desktopDevPort = process.env.DESKTOP_VITE_PORT || "5173";
const desktopDevOrigins =
	process.env.NODE_ENV === "development"
		? [
				`http://localhost:${desktopDevPort}`,
				`http://127.0.0.1:${desktopDevPort}`,
			]
		: [];

function getAllowedOrigins(deploymentOrigin: string) {
	return [
		...withOwnDomainTwins([
			env.NEXT_PUBLIC_WEB_URL,
			env.NEXT_PUBLIC_ADMIN_URL,
			env.NEXT_PUBLIC_MARKETING_URL,
			env.NEXT_PUBLIC_DESKTOP_URL,
		]),
		...parseOriginList(env.MOBILE_WEB_ORIGINS),
		...getTrustedVercelPreviewOrigins(deploymentOrigin),
		...desktopDevOrigins,
	];
}

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getCorsHeaders(allowedOrigin: string) {
	return {
		"Access-Control-Allow-Origin": allowedOrigin,
		"Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
		// The desktop sends ORGANIZATION_HEADER per window; without it in the
		// preflight allow list every scoped request dies before reaching tRPC.
		"Access-Control-Allow-Headers": `Content-Type, Authorization, x-trpc-source, trpc-accept, x-superset-client, ${ORGANIZATION_HEADER}, ${TELEMETRY_HEADER}`,
		"Access-Control-Expose-Headers": "ETag",
		"Access-Control-Allow-Credentials": "true",
		"Access-Control-Max-Age": "600",
	};
}

export default function proxy(req: NextRequest) {
	const origin = req.headers.get("origin");
	const isAllowed =
		!!origin && getAllowedOrigins(req.nextUrl.origin).includes(origin);
	const corsHeaders = getCorsHeaders(isAllowed && origin ? origin : "");

	// CORS only hides the response; the write itself still runs. Session cookies
	// are shared across subdomains, so a page on any of them could post with
	// them. The packaged desktop loads from file:// and sends "null"; the CLI
	// and host-service send no Origin.
	if (
		origin &&
		origin !== "null" &&
		!isAllowed &&
		STATE_CHANGING_METHODS.has(req.method) &&
		req.nextUrl.pathname.startsWith("/api/trpc/")
	) {
		return new NextResponse(null, { status: 403, headers: corsHeaders });
	}

	// Handle preflight
	if (req.method === "OPTIONS") {
		return new NextResponse(null, { status: 204, headers: corsHeaders });
	}

	// Add CORS headers to all responses
	const response = NextResponse.next();
	for (const [key, value] of Object.entries(corsHeaders)) {
		response.headers.set(key, value);
	}
	return response;
}

export const config = {
	matcher: [
		"/api/trpc/(.*)",
		"/api/auth/((?!jwks$|oauth2/token$).*)",
		"/api/desktop/version",
		"/api/mobile/version",
		"/api/proxy/linear-image",
	],
};
