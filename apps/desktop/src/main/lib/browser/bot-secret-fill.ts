import { execFile } from "node:child_process";
import { msg } from "@lingui/core/macro";
import { i18n } from "@superset/i18n";
import {
	type BotSecret,
	originOf,
	parseBotSecrets,
	secretAllowedAt,
	secretReadCommand,
} from "@superset/shared/bot-secrets";
import { BrowserWindow, dialog } from "electron";
import { loadToken } from "lib/trpc/routers/auth/utils/auth-functions";
import { createCloudApiClient } from "main/lib/cloud-api-client";

const READ_TIMEOUT_MS = 30_000;
const MAX_SECRET_BYTES = 64 * 1024;

export class BotSecretError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
	}
}

/** Panes whose current page holds a filled secret; script access waits until they navigate. */
const holdingSecret = new WeakSet<Electron.WebContents>();

export function holdsSecret(wc: Electron.WebContents): boolean {
	return holdingSecret.has(wc);
}

function holdUntilNavigation(wc: Electron.WebContents) {
	if (holdingSecret.has(wc)) return;
	holdingSecret.add(wc);
	const release = (
		details: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>,
	) => {
		if (!details.isMainFrame || details.isSameDocument) return;
		holdingSecret.delete(wc);
		wc.off("did-start-navigation", release);
	};
	wc.on("did-start-navigation", release);
}

/** Uses granted this run of the app, keyed by bot, secret and origin. */
const granted = new Set<string>();

/** The secret as the Bot's own settings list it; a caller can only name it. */
export async function loadBotSecret(
	botId: string,
	name: string,
): Promise<{ secret: BotSecret; botName: string }> {
	const { token } = await loadToken();
	if (!token) throw new BotSecretError("Sign in to use bot secrets.", 401);
	const agent = await createCloudApiClient(token).agent.get.query({
		agentId: botId,
	});
	const secret = parseBotSecrets(agent.botSecrets ?? [])?.find(
		(entry) => entry.name === name,
	);
	if (!secret)
		throw new BotSecretError(
			`This bot has no secret named "${name}" in its settings.`,
			404,
		);
	return { secret, botName: agent.name };
}

export function readSecretValue(secret: BotSecret): Promise<string> {
	const [program, args] = secretReadCommand(secret);
	return new Promise((resolve, reject) => {
		execFile(
			program,
			args,
			{
				timeout: READ_TIMEOUT_MS,
				maxBuffer: MAX_SECRET_BYTES,
				env: process.env,
			},
			(error, stdout) => {
				// The CLI's own error text can echo the reference, never the value.
				if (error)
					return reject(
						new BotSecretError(
							`Could not read "${secret.name}" with ${program}. Check that ${program} is installed and signed in.`,
							502,
						),
					);
				const value = stdout.replace(/\r?\n$/, "");
				if (!value)
					return reject(new BotSecretError(`"${secret.name}" is empty.`, 502));
				resolve(value);
			},
		);
	});
}

async function confirmSecretUse(
	botId: string,
	botName: string,
	secret: BotSecret,
	origin: string,
): Promise<boolean> {
	const key = `${botId}\u0000${secret.name}\u0000${origin}`;
	if (granted.has(key)) return true;
	const box: Electron.MessageBoxOptions = {
		type: "question",
		buttons: [
			i18n._(msg({ message: "Allow" })),
			i18n._(msg({ message: "Don't allow" })),
		],
		defaultId: 1,
		cancelId: 1,
		message: i18n._(
			msg({
				message: `Let ${botName} sign in to ${origin} with "${secret.name}"?`,
			}),
		),
		detail: i18n._(
			msg({
				message:
					"The app reads the secret and types it into the page. The bot never sees the value. You are asked once per site until the app restarts.",
			}),
		),
	};
	const window =
		BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
	const { response } = window
		? await dialog.showMessageBox(window, box)
		: await dialog.showMessageBox(box);
	if (response !== 0) return false;
	granted.add(key);
	return true;
}

/** Focuses the field, then types the value as real input. The value never enters page script. */
export async function fillBotSecret(
	wc: Electron.WebContents,
	{ botId, name, selector }: { botId: string; name: string; selector: string },
): Promise<{ filled: true; origin: string }> {
	const { secret, botName } = await loadBotSecret(botId, name);
	const url = wc.getURL();
	const origin = originOf(url);
	if (!origin || !secretAllowedAt(secret, url))
		throw new BotSecretError(
			`"${name}" may not be used on ${origin ?? "this page"}. Allowed: ${secret.origins.join(", ")}.`,
			403,
		);
	if (!(await confirmSecretUse(botId, botName, secret, origin)))
		throw new BotSecretError("The user did not allow this secret.", 403);
	const focused = await wc.executeJavaScript(
		`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.focus(); if (typeof el.select === "function") el.select(); return document.activeElement === el; })()`,
	);
	if (!focused) throw new BotSecretError(`No field matches ${selector}.`, 404);
	// Check again: the page may have navigated while the value was read.
	const value = await readSecretValue(secret);
	if (!secretAllowedAt(secret, wc.getURL()))
		throw new BotSecretError(
			"The page changed origin. Nothing was typed.",
			409,
		);
	holdUntilNavigation(wc);
	await wc.insertText(value);
	return { filled: true, origin };
}

async function confirmAction(action: string, origin: string) {
	const box: Electron.MessageBoxOptions = {
		type: "warning",
		buttons: [
			i18n._(msg({ message: "Allow" })),
			i18n._(msg({ message: "Don't allow" })),
		],
		defaultId: 1,
		cancelId: 1,
		message: i18n._(msg({ message: `Let a bot ${action}?` })),
		detail: i18n._(msg({ message: `On ${origin}. This may not be undoable.` })),
	};
	const window =
		BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
	const { response } = window
		? await dialog.showMessageBox(window, box)
		: await dialog.showMessageBox(box);
	return response === 0;
}

/** Clicks the element; a `consequential` description asks the user first. */
export async function clickElement(
	wc: Electron.WebContents,
	{ selector, consequential }: { selector: string; consequential?: string },
): Promise<{ clicked: true }> {
	if (
		consequential &&
		!(await confirmAction(consequential, originOf(wc.getURL()) ?? wc.getURL()))
	)
		throw new BotSecretError("The user did not allow this action.", 403);
	const clicked = await wc.executeJavaScript(
		`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.scrollIntoView({ block: "center" }); el.click(); return true; })()`,
	);
	if (!clicked)
		throw new BotSecretError(`No element matches ${selector}.`, 404);
	return { clicked: true };
}

/** Focuses the field and types plain text as real input. */
export async function typeText(
	wc: Electron.WebContents,
	{ selector, text }: { selector: string; text: string },
): Promise<{ typed: true }> {
	const focused = await wc.executeJavaScript(
		`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.focus(); if (typeof el.select === "function") el.select(); return document.activeElement === el; })()`,
	);
	if (!focused) throw new BotSecretError(`No field matches ${selector}.`, 404);
	await wc.insertText(text);
	return { typed: true };
}
