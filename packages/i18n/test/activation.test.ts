import { expect, test } from "bun:test";
import { resolve } from "node:path";

test("latest locale selection wins cold imports and rapid mixed activation", async () => {
	const source = `
 import { i18n, initI18n, initI18nAsync, loadLocale } from ${JSON.stringify(resolve(import.meta.dir, "../src/index.ts"))};
 initI18n('he');
 initI18n('en');
 await loadLocale('he');
 if (i18n.locale !== 'en') throw new Error('Cold import overrode English');
 const pending = initI18nAsync('en');
 initI18n('he');
 await pending;
 await loadLocale('he');
 if (i18n.locale !== 'he') throw new Error('Mixed activation lost the latest choice');
 for (let i = 0; i < 100; i++) {
  const pending = [initI18nAsync('he'), initI18nAsync('en'), initI18nAsync('he')];
  initI18n('en');
  await Promise.all(pending);
  if (i18n.locale !== 'en') throw new Error('Rapid switching lost English');
 }
 `;
	const process = Bun.spawn([processExec(), "-e", source], {
		stdout: "pipe",
		stderr: "pipe",
	});
	const [code, stderr] = await Promise.all([
		process.exited,
		new Response(process.stderr).text(),
	]);
	expect(stderr).toBe("");
	expect(code).toBe(0);
});

function processExec() {
	return process.execPath;
}
