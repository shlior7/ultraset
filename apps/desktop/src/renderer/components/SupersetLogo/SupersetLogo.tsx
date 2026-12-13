import { Trans } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { useId } from "react";

interface SupersetLogoProps {
	className?: string;
	gradient?: boolean;
}

export function SupersetLogo({
	className,
	gradient = false,
}: SupersetLogoProps) {
	const reactId = useId();
	const gradientId = `superset-logo-gradient-${reactId}`;

	return (
		<svg
			width="310"
			height="50"
			viewBox="0 0 310 50"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
			className={cn("text-foreground", className)}
			aria-label="Ultraset"
		>
			<title>
				<Trans>Ultraset</Trans>
			</title>
			{gradient && (
				<defs>
					<linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
						<stop offset="0%" stopColor="currentColor" stopOpacity="0.35" />
						<stop offset="45%" stopColor="currentColor" stopOpacity="0.45" />
						<stop offset="50%" stopColor="currentColor" stopOpacity="1" />
						<stop offset="55%" stopColor="currentColor" stopOpacity="0.45" />
						<stop offset="100%" stopColor="currentColor" stopOpacity="0.35" />
						<animate
							attributeName="x1"
							values="-100%;100%;100%"
							keyTimes="0;0.55;1"
							dur="1.6s"
							repeatCount="indefinite"
						/>
						<animate
							attributeName="x2"
							values="0%;200%;200%"
							keyTimes="0;0.55;1"
							dur="1.6s"
							repeatCount="indefinite"
						/>
					</linearGradient>
				</defs>
			)}
			<path
				d="M0 0H10V10H0ZM20 0H30V10H20ZM40 0H50V10H40ZM80 0H110V10H80ZM120 0H150V10H120ZM160 0H190V10H160ZM200 0H230V10H200ZM240 0H270V10H240ZM280 0H310V10H280ZM0 10H10V20H0ZM20 10H30V20H20ZM40 10H50V20H40ZM90 10H100V20H90ZM120 10H130V20H120ZM140 10H150V20H140ZM160 10H170V20H160ZM180 10H190V20H180ZM200 10H210V20H200ZM240 10H250V20H240ZM290 10H300V20H290ZM0 20H10V30H0ZM20 20H30V30H20ZM40 20H50V30H40ZM90 20H100V30H90ZM120 20H140V30H120ZM160 20H190V30H160ZM200 20H230V30H200ZM240 20H260V30H240ZM290 20H300V30H290ZM0 30H10V40H0ZM20 30H30V40H20ZM40 30H50V40H40ZM90 30H100V40H90ZM120 30H130V40H120ZM140 30H150V40H140ZM160 30H170V40H160ZM180 30H190V40H180ZM220 30H230V40H220ZM240 30H250V40H240ZM290 30H300V40H290ZM0 40H30V50H0ZM40 40H70V50H40ZM90 40H100V50H90ZM120 40H130V50H120ZM140 40H150V50H140ZM160 40H170V50H160ZM180 40H190V50H180ZM200 40H230V50H200ZM240 40H270V50H240ZM290 40H300V50H290Z"
				fill={gradient ? `url(#${gradientId})` : "currentColor"}
			/>
		</svg>
	);
}
