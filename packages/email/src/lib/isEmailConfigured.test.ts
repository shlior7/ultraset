import { describe, expect, test } from "bun:test";
import { isEmailConfigured } from "./isEmailConfigured";

describe("isEmailConfigured", () => {
	test("is false for a missing key or the template placeholder", () => {
		expect(isEmailConfigured(undefined)).toBe(false);
		expect(isEmailConfigured("")).toBe(false);
		expect(isEmailConfigured("re_fake_local_dev")).toBe(false);
	});

	test("is true for any other key", () => {
		expect(isEmailConfigured("re_123abc")).toBe(true);
	});
});
