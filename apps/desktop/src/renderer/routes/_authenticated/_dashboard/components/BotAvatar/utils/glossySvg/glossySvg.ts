/** Adds a soft top light and a shaded base to the avatar's body, so it reads as a glossy 3D shape. */
export function glossySvg(svg: string): string {
	const prefix = /id="(oba-[a-z0-9]+)-/.exec(svg)?.[1] ?? "oba";
	const id = `${prefix}-gloss`;
	const filter = `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="4" result="b"/><feSpecularLighting in="b" surfaceScale="6" specularConstant="0.9" specularExponent="22" lighting-color="#fff" result="s"><fePointLight x="28" y="-10" z="60"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="sp"/><feOffset in="SourceAlpha" dy="-5" result="o"/><feComposite in="SourceAlpha" in2="o" operator="out" result="rim"/><feGaussianBlur in="rim" stdDeviation="3" result="rimb"/><feFlood flood-color="#000" flood-opacity="0.28"/><feComposite in2="rimb" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="shade"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="shade"/><feMergeNode in="sp"/></feMerge></filter>`;
	return svg
		.replace("<defs>", `<defs>${filter}`)
		.replace(
			/<g transform="([^"]*)" fill="/,
			`<g filter="url(#${id})" transform="$1" fill="`,
		);
}
