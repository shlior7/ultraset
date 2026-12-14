import type { Meta, StoryObj } from "@storybook/react-vite";
import { botAvatarFromSeed } from "@superset/shared/bot-avatar";
import { expect } from "storybook/test";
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
