import { describe, expect, test } from "bun:test";
import { assertInvitationEmailConfigured } from "./invitation-email";

describe("assertInvitationEmailConfigured", () => {
	test("refuses an invitation while the email key is the template placeholder", () => {
		expect(() => assertInvitationEmailConfigured("re_fake_local_dev")).toThrow(
			"Email is not set up on this server, so invitations cannot be sent.",
		);
	});

	test("lets an invitation through with a real key", () => {
		expect(() => assertInvitationEmailConfigured("re_123abc")).not.toThrow();
	});
});
