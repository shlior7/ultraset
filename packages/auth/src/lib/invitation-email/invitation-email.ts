import { isEmailConfigured } from "@superset/email/configured";
import { APIError } from "better-auth/api";

export function assertInvitationEmailConfigured(apiKey: string | undefined) {
	if (isEmailConfigured(apiKey)) return;
	throw new APIError("PRECONDITION_FAILED", {
		message:
			"Email is not set up on this server, so invitations cannot be sent.",
		data: { i18nKey: "serverError.organization.invitationEmailNotConfigured" },
	});
}
