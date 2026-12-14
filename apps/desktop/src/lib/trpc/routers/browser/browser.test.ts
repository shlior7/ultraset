import {
	afterEach,
	beforeEach,
	describe,
	expect,
	mock,
	spyOn,
	test,
} from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { browserManager } from "main/lib/browser/browser-manager";
import { createBrowserRouter } from "./browser";

function stubCapture(capturePage: () => Promise<unknown>) {
	return spyOn(browserManager, "getWebContents").mockReturnValue({
		capturePage,
	} as unknown as Electron.WebContents);
}

const caller = () =>
	createBrowserRouter()
		.createCaller({} as never)
		.captureView({ paneId: "p" });

describe("browser.captureView", () => {
	afterEach(() => {
		mock.restore();
	});

	test("still fails on capture errors other than a missing frame", async () => {
		stubCapture(async () => {
			throw new Error("Object has been destroyed");
		});
		await expect(caller()).rejects.toThrow("Object has been destroyed");
	});

	test("returns no image when the view presented no frame", async () => {
		stubCapture(async () => {
			throw new Error("UnknownVizError");
		});
		expect(await caller()).toEqual({ dataUrl: null });
	});
});

describe("browser.checkSecret", () => {
	const secret = {
		name: "shop",
		provider: "1password",
		ref: "op://Private/Shop/password",
		origins: ["https://shop.example.com"],
	};
	const realPath = process.env.PATH;
	let bin = "";

	beforeEach(() => {
		bin = mkdtempSync(join(tmpdir(), "fake-op-"));
		process.env.PATH = `${bin}${delimiter}${realPath}`;
	});

	afterEach(() => {
		process.env.PATH = realPath;
		rmSync(bin, { recursive: true, force: true });
	});

	const fakeOp = (script: string) => {
		const path = join(bin, "op");
		writeFileSync(path, `#!/bin/sh\n${script}\n`);
		chmodSync(path, 0o755);
	};
	const check = (input: unknown) =>
		createBrowserRouter()
			.createCaller({} as never)
			.checkSecret({ secret: input });

	test("reports a readable secret without returning its value", async () => {
		fakeOp('printf "hunter2"');
		const result = await check(secret);
		expect(result).toEqual({ ok: true });
		expect(JSON.stringify(result)).not.toContain("hunter2");
	});

	test("reports a reference the vault cannot read", async () => {
		fakeOp('echo "not signed in" >&2; exit 1');
		expect(await check(secret)).toEqual({ ok: false, reason: "unreadable" });
	});

	test("treats an empty value as unreadable", async () => {
		fakeOp("exit 0");
		expect(await check(secret)).toEqual({ ok: false, reason: "unreadable" });
	});

	test("rejects a reference that does not parse", async () => {
		expect(await check({ ...secret, ref: "Private/Shop" })).toEqual({
			ok: false,
			reason: "invalid",
		});
	});
});
