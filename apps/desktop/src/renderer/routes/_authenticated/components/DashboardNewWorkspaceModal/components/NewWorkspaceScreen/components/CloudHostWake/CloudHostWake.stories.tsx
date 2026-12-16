import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	type StoryCloudAnswers,
	StoryCloudTrpcProvider,
} from "renderer/lib/storybook/StoryCloudTrpcProvider";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { CloudHostWake } from "./CloudHostWake";

const HOST_ID = "machine-ultraset-host";

function hostStatus(state: string) {
	return {
		configured: true,
		hostId: HOST_ID,
		state,
		machineType: "e2-standard-2",
		memoryMb: 8192,
		peakMb: 0,
		needsBigger: "",
		lastEvent: null,
		hoursThisMonth: 0,
		estimatedUsdThisMonth: 0,
	};
}

/** The VM is asleep until `cloudHost.wake` is answered, then it boots. */
function sleepingHost(wake: () => unknown): StoryCloudAnswers {
	let state = "TERMINATED";
	return {
		"cloudHost.status": () => hostStatus(state),
		"cloudHost.wake": () => {
			const answer = wake();
			state = "STAGING";
			return answer;
		},
	};
}

const meta = {
	component: CloudHostWake,
	args: { hostId: HOST_ID },
} satisfies Meta<typeof CloudHostWake>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Asleep: Story = {
	decorators: [
		(Story) => (
			<StoryCloudTrpcProvider
				answers={sleepingHost(() => ({
					state: "STAGING",
					machineType: "e2-standard-2",
				}))}
			>
				<Story />
			</StoryCloudTrpcProvider>
		),
	],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() => expect(canvas.getByText("Waking host…")).toBeVisible());
		await expect(canvas.queryByRole("button")).toBeNull();
	},
};

const failingWake = fn(() => {
	throw new Error("Quota exceeded in europe-west1");
});

export const StartFails: Story = {
	decorators: [
		(Story) => (
			<StoryCloudTrpcProvider
				answers={{
					"cloudHost.status": () => hostStatus("TERMINATED"),
					"cloudHost.wake": failingWake,
				}}
			>
				<Story />
			</StoryCloudTrpcProvider>
		),
	],
	beforeEach: () => {
		failingWake.mockClear();
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await waitFor(() =>
			expect(canvas.getByText("Quota exceeded in europe-west1")).toBeVisible(),
		);
		await expect(failingWake).toHaveBeenCalledTimes(1);
		await userEvent.click(canvas.getByRole("button", { name: "Start host" }));
		await waitFor(() => expect(failingWake).toHaveBeenCalledTimes(2));
		await expect(
			canvas.getByRole("button", { name: "Start host" }),
		).toBeVisible();
	},
};

export const Stopping: Story = {
	decorators: [
		(Story) => (
			<StoryCloudTrpcProvider
				answers={{ "cloudHost.status": () => hostStatus("STOPPING") }}
			>
				<Story />
			</StoryCloudTrpcProvider>
		),
	],
	play: async ({ canvasElement }) => {
		await expect(
			await within(canvasElement).findByText("Host is stopping…"),
		).toBeVisible();
	},
};

export const OtherHost: Story = {
	args: { hostId: "machine-someone-elses-laptop" },
	decorators: [
		(Story) => (
			<StoryCloudTrpcProvider
				answers={{ "cloudHost.status": () => hostStatus("TERMINATED") }}
			>
				<Story />
			</StoryCloudTrpcProvider>
		),
	],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByText("Host is offline")).toBeVisible();
		await expect(canvas.queryByRole("button")).toBeNull();
	},
};
