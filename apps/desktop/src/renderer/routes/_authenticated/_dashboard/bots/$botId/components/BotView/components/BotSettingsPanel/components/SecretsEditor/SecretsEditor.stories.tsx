import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryElectronTrpcProvider } from "renderer/lib/storybook/StoryElectronTrpcProvider";
import { expect, fn, userEvent, within } from "storybook/test";
import { SecretsEditor } from "./SecretsEditor";

const meta = {
	component: SecretsEditor,
	args: {
		onSave: fn(async () => true),
		secrets: [
			{
				name: "shop",
				provider: "1password",
				ref: "op://Private/Shop/password",
				origins: ["https://shop.example.com"],
			},
			{
				name: "billing",
				provider: "gcp",
				ref: "projects/acme-prod/secrets/billing-password",
				origins: ["https://billing.example.com"],
			},
		],
	},
	decorators: [
		(Story) => (
			<StoryElectronTrpcProvider
				answers={{
					"browser.checkSecret": (input) =>
						(input as { secret: { name: string } }).secret.name === "shop"
							? { ok: true }
							: { ok: false, reason: "unreadable" },
				}}
			>
				<div className="w-96">
					<Story />
				</div>
			</StoryElectronTrpcProvider>
		),
	],
} satisfies Meta<typeof SecretsEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CheckedSecrets: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: "Check shop" }));
		await expect(
			await canvas.findByText("Readable on this computer."),
		).toBeVisible();
		await userEvent.click(
			canvas.getByRole("button", { name: "Check billing" }),
		);
		await expect(
			await canvas.findByText(
				"Could not read it. Check that gcloud is installed and signed in.",
			),
		).toBeVisible();
	},
};
