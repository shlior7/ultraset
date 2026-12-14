import { describe, expect, test } from "bun:test";
import { canonicalPathname } from "./canonical-pathname";

describe("canonicalPathname", () => {
	test("lowercases every segment", () => {
		expect(canonicalPathname("/Careers")).toBe("/careers");
		expect(canonicalPathname("/Blog/Some-Post/")).toBe("/blog/some-post/");
	});

	test("restores the canonical casing of a locale", () => {
		expect(canonicalPathname("/HE/Careers")).toBe("/he/careers");
		expect(canonicalPathname("/zh-CN/careers")).toBe("/zh-cn/careers");
	});

	test("leaves canonical paths and percent-encoded bytes unchanged", () => {
		expect(canonicalPathname("/")).toBe("/");
		expect(canonicalPathname("/he/careers")).toBe("/he/careers");
		expect(canonicalPathname("/blog/%E3%81%82")).toBe("/blog/%E3%81%82");
	});
});
