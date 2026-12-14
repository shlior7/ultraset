import type {
	BotAvatarMaterial,
	BotAvatar as BotAvatarSpec,
} from "@superset/shared/bot-avatar";
import type { AvatarState } from "open-bot-avatar";
import {
	type AvatarMaterial,
	type MountedAvatar,
	mountAvatar,
} from "open-bot-avatar/dom";
import { fluffy } from "open-bot-avatar/materials/fluffy";
import { glass } from "open-bot-avatar/materials/glass";
import { useEffect, useRef } from "react";

const MATERIALS: Record<BotAvatarMaterial, AvatarMaterial> = {
	flat: "flat",
	glass,
	fluffy,
};

export function LiveBotAvatar({
	avatar,
	state,
	size,
}: {
	avatar: BotAvatarSpec;
	state: AvatarState;
	size: number;
}) {
	const host = useRef<HTMLDivElement>(null);
	const mounted = useRef<MountedAvatar | null>(null);
	const options = {
		definition: avatar.definition,
		color: avatar.color,
		eyeColor: "#1c1d21",
		material: MATERIALS[avatar.material],
		state,
		label: "",
	};
	// biome-ignore lint/correctness/useExhaustiveDependencies: mounts once; the next effect keeps it current
	useEffect(() => {
		if (!host.current) return;
		mounted.current = mountAvatar(host.current, options);
		return () => mounted.current?.destroy();
	}, []);
	useEffect(() => {
		mounted.current?.update(options);
	});
	return <div ref={host} style={{ width: size, height: size }} />;
}
