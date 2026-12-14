import type { Meta, StoryObj } from "@storybook/react-vite";
import { botAvatarFromSeed } from "@superset/shared/bot-avatar";
import { expect, userEvent, waitFor } from "storybook/test";
import { BotAvatar } from "./BotAvatar";

const SEEDS = Array.from({ length: 48 }, (_, i) => `bot-${i}`);

const meta = {
	component: BotAvatar,
	args: { bot: { id: "bot-0", name: "Scout" }, size: "xl" },
} satisfies Meta<typeof BotAvatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Single: Story = {};

export const SeedGrid: Story = {
	render: () => (
		<div className="grid grid-cols-8 gap-3">
			{SEEDS.map((seed) => (
				<BotAvatar
					key={seed}
					bot={{ id: seed, name: seed, botAvatar: botAvatarFromSeed(seed) }}
					size="lg"
				/>
			))}
		</div>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getAllByRole("img", { name: /^bot-/ })).toHaveLength(
			48,
		);
	},
};

export const Sizes: Story = {
	render: (args) => (
		<div className="flex items-end gap-3">
			{(["xs", "sm", "md", "lg", "xl"] as const).map((size) => (
				<BotAvatar key={size} {...args} size={size} />
			))}
		</div>
	),
};

export const BlinkOnHover: Story = {
	args: { size: "lg" },
	play: async ({ canvas }) => {
		const avatar = canvas.getByRole("img", { name: "Scout" });
		const eye = avatar.querySelector("rect");
		if (!eye) throw new Error("expected the avatar's eyes");
		await expect(getComputedStyle(eye).animationName).toBe("none");
		await userEvent.hover(avatar);
		await waitFor(() =>
			expect(getComputedStyle(eye).animationName).toBe("bot-blink"),
		);
		await expect(getComputedStyle(eye).animationIterationCount).toBe("1");
		eye.dispatchEvent(new AnimationEvent("animationend", { bubbles: true }));
		await expect(avatar.hasAttribute("data-blinking")).toBe(false);
	},
};
