import { notFound } from "next/navigation";

export default function BillingLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	if (process.env.STRIPE_DISABLED) notFound();
	return children;
}
