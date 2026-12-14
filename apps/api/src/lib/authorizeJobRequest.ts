import { createHash, timingSafeEqual } from "node:crypto";
import { bearerToken } from "@superset/trpc/automation-webhook-secret";

import { env } from "@/env";

/**
 * Scheduled-job routes are private on Vercel, where only its triggers can
 * reach them. Anywhere else they are public URLs, so they require the
 * JOBS_SECRET bearer token, and refuse every call while it is unset.
 *
 * Returns the response to send when the caller is refused, or null to proceed.
 */
export function authorizeJobRequest(
	request: Request,
	secret: string | undefined = env.JOBS_SECRET,
): Response | null {
	if (process.env.VERCEL) return null;
	if (!secret) {
		return Response.json({ error: "Jobs not configured" }, { status: 404 });
	}
	if (!hasJobsSecret(request, secret)) {
		return Response.json({ error: "Invalid bearer token" }, { status: 401 });
	}
	return null;
}

/** Whether the request carries `Authorization: Bearer <secret>`. */
export function hasJobsSecret(request: Request, secret: string): boolean {
	const token = bearerToken(request.headers.get("authorization")) ?? "";
	// Digest both sides so the comparison is fixed-size and leaks nothing
	// about the configured secret's length.
	const tokenDigest = createHash("sha256").update(token).digest();
	const secretDigest = createHash("sha256").update(secret).digest();
	return timingSafeEqual(tokenDigest, secretDigest);
}
