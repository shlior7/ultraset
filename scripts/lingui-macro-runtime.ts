/**
 * Bun preload that makes `@lingui/core/macro` importable in a plain
 * `bun run` script.
 *
 * The macro entries are compile-time constructs: Vite (desktop) and SWC
 * (Next apps) rewrite `msg()`/`t()` away, so nothing ever imports them at
 * runtime there. A bare `bun run` has no such transform, and the package's
 * runtime shim only throws — which is why `db:seed-dev` died on
 * `@superset/shared/auth`, whose role labels are `msg()` descriptors
 * evaluated at module load.
 *
 * The replacements below are only correct for scripts that never DISPLAY a
 * translated string: `msg` yields the descriptor the macro would have built,
 * and `t`/`plural` fall back to the English source. Anything user-facing must
 * go through a real build instead.
 */
import { plugin } from "bun";

interface MessageDescriptor {
	id?: string;
	message?: string;
	values?: Record<string, unknown>;
}

function render(descriptor: MessageDescriptor): string {
	let text = descriptor.message ?? descriptor.id ?? "";
	for (const [key, value] of Object.entries(descriptor.values ?? {})) {
		text = text.replaceAll(`{${key}}`, String(value));
	}
	return text;
}

const macroExports = {
	msg: (descriptor: MessageDescriptor) => descriptor,
	defineMessage: (descriptor: MessageDescriptor) => descriptor,
	t: (descriptor: MessageDescriptor) => render(descriptor),
	plural: (value: number, branches: Record<string, string>) => {
		const branch = value === 1 && branches.one ? branches.one : branches.other;
		return (branch ?? "").replaceAll("#", String(value));
	},
	select: (value: string, branches: Record<string, string>) =>
		branches[value] ?? branches.other ?? "",
	selectOrdinal: (_value: number, branches: Record<string, string>) =>
		branches.other ?? "",
	ph: (value: unknown) => value,
};

plugin({
	name: "lingui-macro-runtime",
	setup(build) {
		build.module("@lingui/core/macro", () => ({
			exports: macroExports,
			loader: "object",
		}));
	},
});
