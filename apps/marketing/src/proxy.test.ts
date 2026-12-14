import { describe, expect, test } from "bun:test";
import { isProfileHandle } from "@superset/trpc/leaderboard-reserved-handles";
import { NextRequest } from "next/server";
import { config, createProxy } from "./proxy";

const ORIGIN = "https://superset.sh";
const MISSING_HANDLES = new Set(["faq", "swarm"]);
const proxy = createProxy(async (handle) => {
	if (MISSING_HANDLES.has(handle)) return "missing";
	return handle === "api-down" ? "unknown" : "found";
});

async function run(path: string) {
	const response = await proxy(new NextRequest(`${ORIGIN}${path}`));
	return {
		status: response?.status,
		location: response?.headers.get("location")?.replace(ORIGIN, ""),
		rewrite: response?.headers.get("x-middleware-rewrite")?.replace(ORIGIN, ""),
	};
}

describe("proxy", () => {
	test("redirects a capitalized path to its lowercase form in one hop", async () => {
		expect(await run("/Careers?ref=yc")).toMatchObject({
			status: 308,
			location: "/careers?ref=yc",
		});
		expect((await run("/HE/Careers")).location).toBe("/he/careers");
		expect((await run("/EN/Pricing")).location).toBe("/pricing");
		expect((await run("/User/Kitenite")).location).toBe("/kitenite");
		expect((await run("/HE/User/Kitenite")).location).toBe("/he/kitenite");
		expect((await run("/EN/User/Kitenite")).location).toBe("/kitenite");
		expect((await run("/en/HE/Careers")).location).toBe("/he/careers");
		expect((await run("/en/HE/user/Kitenite")).location).toBe("/he/kitenite");
	});

	test("routes only the landing URLs, in every locale, without taking the land handle", async () => {
		for (const slug of [
			"vibe-kanban-alternative",
			"claude-squad-alternative",
			"conductor-alternative",
			"claude-code-parallel-sessions",
			"claude-code-worktrees",
			"codex-cli-worktrees",
			"black-friday",
			"claude-code-gui",
			"codex-gui",
			"opencode-desktop",
			"claude-code-linux",
			"codex-linux",
			"claude-code-mobile",
			"codex-mobile",
			"open-source-coding-agents",
		]) {
			const path = `/land/${slug}`;
			const query = "?utm_source=test&utm_campaign=landing&gclid=a%2Bb";
			expect((await run(`${path}${query}`)).rewrite).toBe(
				`/en/en${path}${query}`,
			);
			expect(await run(`${path}/${query}`)).toMatchObject({
				status: 308,
				location: `${path}${query}`,
			});
			expect((await run(`/en${path}`)).location).toBe(path);
			expect((await run(`/en/en${path}`)).location).toBe(`/en${path}`);
			expect((await run(`/he${path}${query}`)).rewrite).toBe(
				`/he/en${path}${query}`,
			);
			expect(await run(`/he${path}/`)).toMatchObject({
				status: 308,
				location: `/he${path}`,
			});
		}
		expect((await run("/land")).rewrite).toBe("/en/user/land");
		expect((await run("/land/")).rewrite).toBe("/en/user/land/");
		expect((await run("/land/other")).rewrite).toBe("/en/land/other");
		expect((await run("/land/other/")).rewrite).toBe("/en/land/other/");
		expect((await run("/he/land")).rewrite).toBe("/he/user/land");
		expect((await run("/he/land/other")).rewrite).toBeUndefined();
	});

	test("sends a missing profile handle to the static 404 page", async () => {
		expect((await run("/kiet")).rewrite).toBe("/en/user/kiet");
		expect((await run("/faq")).rewrite).toBe("/en/user/missing--profile");
		expect((await run("/he/faq")).rewrite).toBe("/he/user/missing--profile");
		for (const locale of ["he"]) {
			const response = await proxy(
				new NextRequest(`${ORIGIN}/${locale}/swarm`),
			);
			expect(response.status).toBe(404);
			expect(response.headers.get("x-robots-tag")).toBe("noindex");
			expect(
				response.headers.get("x-middleware-rewrite")?.replace(ORIGIN, ""),
			).toBe(`/${locale}/user/missing--profile`);
		}
		const missing = await proxy(new NextRequest(`${ORIGIN}/faq?ref=x`));
		expect(missing.status).toBe(404);
		expect(missing.headers.get("x-robots-tag")).toBe("noindex");
		expect(missing.headers.get("x-middleware-rewrite")).toBe(
			`${ORIGIN}/en/user/missing--profile?ref=x`,
		);
		const found = await proxy(new NextRequest(`${ORIGIN}/kiet`));
		expect(found.status).toBe(200);
		expect(found.headers.get("x-robots-tag")).toBeNull();
		expect((await run("/api-down")).rewrite).toBe("/en/user/api-down");
		expect((await run("/user/faq")).location).toBe("/faq");
		expect(isProfileHandle("missing--profile")).toBe(false);
	});

	test("serves canonical paths without a redirect", async () => {
		expect((await run("/careers")).rewrite).toBe("/en/careers");
		expect(await run("/he/careers")).toMatchObject({
			location: undefined,
			rewrite: undefined,
		});
	});

	test("records only the consent region in the cookie", async () => {
		const region = async (country: string | null, cookie?: string) => {
			const headers = new Headers();
			if (country) headers.set("x-vercel-ip-country", country);
			if (cookie) headers.set("cookie", `paradev-consent-region=${cookie}`);
			return (
				await proxy(new NextRequest(`${ORIGIN}/pricing`, { headers }))
			).cookies.get("paradev-consent-region")?.value;
		};
		expect(await region("DE")).toBe("opt-in");
		expect(await region("gb")).toBe("opt-in");
		expect(await region("CH")).toBe("opt-out");
		expect(await region("US")).toBe("opt-out");
		expect(await region("DE", "opt-in.DE")).toBe("opt-in");
		expect(await region("US", "opt-out.US")).toBe("opt-out");
		expect(await region("US", "opt-out")).toBeUndefined();
	});

	test("puts the visitor's location on the Server-Timing header", async () => {
		const headers = new Headers({
			"x-vercel-ip-country": "DE",
			"x-vercel-ip-country-region": "BY",
			"x-vercel-ip-city": "M%C3%BCnchen",
		});
		expect(
			(
				await proxy(new NextRequest(`${ORIGIN}/pricing`, { headers }))
			).headers.get("server-timing"),
		).toBe(
			'geo-country;desc="DE", geo-region;desc="BY", geo-city;desc="M%C3%BCnchen"',
		);
		expect(
			(await proxy(new NextRequest(`${ORIGIN}/pricing`))).headers.get(
				"server-timing",
			),
		).toBeNull();
	});

	test("serves the Markdown twin for a .md URL or a text/markdown request", async () => {
		const rewrite = async (path: string, accept?: string) =>
			(
				await proxy(
					new NextRequest(`${ORIGIN}${path}`, {
						headers: accept ? { accept } : {},
					}),
				)
			).headers
				.get("x-middleware-rewrite")
				?.replace(ORIGIN, "");

		expect(await rewrite("/compare/a-vs-b.md")).toBe("/en/md/compare/a-vs-b");
		expect(await rewrite("/he/compare/a-vs-b", "text/markdown, */*")).toBe(
			"/he/md/compare/a-vs-b",
		);
		expect(await rewrite("/", "text/markdown")).toBe("/index.md");
		expect(await rewrite("/compare/a-vs-b", "text/html, */*")).toBe(
			"/en/compare/a-vs-b",
		);
		expect(await rewrite("/index.md")).toBeUndefined();
		expect(await rewrite("/nothayden.md")).toBeUndefined();
	});

	test("advertises the Markdown twin on the HTML page", async () => {
		const page = await proxy(new NextRequest(`${ORIGIN}/he/blog/a-post`));
		expect(page.headers.get("vary")).toBe("Accept");
		expect(page.headers.get("link")).toBe(
			'</he/blog/a-post.md>; rel="alternate"; type="text/markdown"',
		);
		const plain = await proxy(new NextRequest(`${ORIGIN}/leaderboard`));
		expect(plain.headers.get("vary")).toBeNull();
		expect(plain.headers.get("link")).toBeNull();
	});

	test("runs on Markdown twins but not on skill files under .well-known", () => {
		const matches = (path: string) =>
			config.matcher.some((pattern) => new RegExp(`^${pattern}$`).test(path));
		expect(matches("/pricing.md")).toBe(true);
		expect(matches("/Pricing")).toBe(true);
		expect(matches("/.well-known/agent-skills/paradev-mcp/SKILL.md")).toBe(
			false,
		);
		expect(
			matches(
				"/.well-known/agent-skills/paradev-page/references/storage-and-tools.md",
			),
		).toBe(false);
	});
});
