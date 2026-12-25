import { describe, expect, it } from "vitest";
import {
  normalizeQuery,
  normalizeRegionQuery,
  parseInterestPage,
  parseRegionPage,
  ValidationError,
} from "../src/index.js";
import { parseTerms } from "../src/validate.js";
import { ParseError } from "../src/errors.js";

describe("normalizeQuery", () => {
  it("defaults and derives", () => {
    const q = normalizeQuery({ terms: [" a "], startDate: "2025-01-01", endDate: "2025-01-20" });
    expect(q.terms).toEqual(["a"]);
    expect(q.granularity).toBe("daily");
    expect(
      normalizeQuery({ terms: ["a"], startDate: "2020-01-01", endDate: "2024-01-01" }).granularity,
    ).toBe("monthly");
    expect(
      normalizeQuery({ terms: ["a"], startDate: "2021-01-01", endDate: "2026-01-01" }).granularity,
    ).toBe("yearly");
  });
  it("rejects bad language, granularity, region", () => {
    expect(() => normalizeQuery({ terms: ["a"], language: "EN" })).toThrow(ValidationError);
    expect(() => normalizeQuery({ terms: ["a"], granularity: "hourly" as never })).toThrow(
      ValidationError,
    );
    expect(() => normalizeQuery({ terms: ["a"], region: "U" })).toThrow(ValidationError);
    expect(() => parseTerms(Array(51).fill("x"))).toThrow(ValidationError);
  });
  it("region query validates resolution and maxResults", () => {
    expect(normalizeRegionQuery({ terms: ["a"], resolution: "city" }).resolution).toBe("city");
    expect(() => normalizeRegionQuery({ terms: ["a"], resolution: "planet" as never })).toThrow(
      ValidationError,
    );
    expect(() => normalizeRegionQuery({ terms: ["a"], maxResults: 0 })).toThrow(ValidationError);
  });
});
describe("parsers", () => {
  it("accepts valid pages and rejects bad values", () => {
    expect(
      parseInterestPage({ data: [{ date: "2025-01-01", values: { a: 3 } }] }, ["a"]).data[0]?.values
        .a,
    ).toBe(3);
    expect(() =>
      parseInterestPage({ data: [{ date: "2025-01-01", values: { a: "3" } }] }, ["a"]),
    ).toThrow(ParseError);
    expect(() => parseRegionPage({ data: [{ region: "X" }] }, ["a"])).toThrow(ParseError);
    expect(() => parseInterestPage([], ["a"])).toThrow(ParseError);
  });
});
