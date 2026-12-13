import { authorizeJobRequest } from "@/lib/authorizeJobRequest";
import { runScheduledJob } from "@/lib/scheduled-jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Private: only the schedules in vercel.json (or Cloud Scheduler, with JOBS_SECRET) invoke it, each under its job's name. */
export async function POST(request: Request): Promise<Response> {
	const refused = authorizeJobRequest(request);
	if (refused) return refused;
	const name = request.headers.get("ce-vssschedulename") ?? "";
	console.info("[jobs/scheduled]", name, request.headers.get("ce-id"));
	return runScheduledJob(name);
}
