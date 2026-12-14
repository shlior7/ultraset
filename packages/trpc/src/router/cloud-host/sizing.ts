/** Smallest first. Prices are europe-west1 on-demand list prices. */
export const MACHINE_LADDER = [
	{ type: "e2-standard-2", memoryMb: 8192, usdPerHour: 0.0737 },
	{ type: "e2-standard-4", memoryMb: 16384, usdPerHour: 0.1474 },
	{ type: "e2-standard-8", memoryMb: 32768, usdPerHour: 0.2948 },
] as const;

export type MachineType = (typeof MACHINE_LADDER)[number]["type"];

/** A step down needs the peak to fit in this share of the smaller size. */
const DOWNSIZE_HEADROOM = 0.6;

export interface SizingInput {
	current: string;
	/** Peak memory over the last active hours; 0 when unknown. */
	peakMb: number;
	/** Why the VM asked for more memory, or empty. */
	needsBigger: string;
	/** Workers about to run on the host. */
	workers?: number;
}

export interface Sizing {
	machine: MachineType;
	reason: string;
}

export function chooseMachine(input: SizingInput): Sizing {
	const found = MACHINE_LADDER.findIndex(({ type }) => type === input.current);
	const current = found === -1 ? 0 : found;
	const top = MACHINE_LADDER.length - 1;
	const forWorkers =
		(input.workers ?? 0) >= 8 ? 2 : (input.workers ?? 0) >= 4 ? 1 : 0;

	let index = current;
	let reason = "no change";
	if (input.needsBigger) {
		index = Math.min(current + 1, top);
		reason =
			index > current
				? input.needsBigger
				: `${input.needsBigger}, at the largest size`;
	} else {
		const smaller = MACHINE_LADDER[current - 1];
		if (
			smaller &&
			input.peakMb > 0 &&
			input.peakMb <= smaller.memoryMb * DOWNSIZE_HEADROOM
		) {
			index = current - 1;
			reason = `peak ${input.peakMb} MB fits ${smaller.type}`;
		}
	}
	if (forWorkers > index) {
		index = forWorkers;
		reason = `${input.workers} workers`;
	}
	return { machine: (MACHINE_LADDER[index] ?? MACHINE_LADDER[0]).type, reason };
}
