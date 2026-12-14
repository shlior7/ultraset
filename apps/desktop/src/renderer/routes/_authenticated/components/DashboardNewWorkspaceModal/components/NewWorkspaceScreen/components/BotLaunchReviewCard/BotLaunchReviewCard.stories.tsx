import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@superset/ui/button";
import { expect, fn } from "storybook/test";
import { BotLaunchReviewCard } from "./BotLaunchReviewCard";
import { FALLBACK_BOT, RELEASE_BOT } from "./fixtures";

const meta = {
	component: BotLaunchReviewCard,
	args: {
		draft: RELEASE_BOT,
		modelPicker: (
			<Button type="button" variant="ghost" size="sm">
				Opus 5.5
			</Button>
		),
		onChange: fn(),
		onCreate: fn(),
		onBack: fn(),
	},
	decorators: [
		(Story) => (
			<div className="w-[592px] p-6">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof BotLaunchReviewCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Generating: Story = {
	args: { draft: null },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("status")).toHaveTextContent(
			"Writing your bot…",
		);
	},
};

export const Ready: Story = {
	play: async ({ canvas, args, userEvent }) => {
		await userEvent.click(canvas.getByRole("button", { name: "Create" }));
		await expect(args.onCreate).toHaveBeenCalledOnce();
	},
};

export const FromTextOnly: Story = {
	args: { draft: FALLBACK_BOT },
	play: async ({ canvas }) => {
		await expect(
			canvas.getByText(/The agent could not write this bot/),
		).toBeVisible();
	},
};

export const Creating: Story = {
	args: { creating: true },
	play: async ({ canvas }) => {
		await expect(
			canvas.getByRole("button", { name: "Creating…" }),
		).toBeDisabled();
		await expect(canvas.getByRole("button", { name: "Back" })).toBeDisabled();
	},
};
