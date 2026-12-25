import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  GTrendsClient,
  AuthError,
  RateLimitError,
  ValidationError,
  ParseError,
  NetworkError,
} from "../src/index.js";
import { createMockServer, type MockServer } from "../src/mock.js";

let mock: MockServer;
beforeAll(async () => {
  mock = await createMockServer({ pageSize: 3 });
});
afterAll(async () => {
  await mock.close();
});
const make = (extra: Record<string, unknown> = {}) =>
  new GTrendsClient({
    baseUrl: mock.url,
    apiKey: "fake-test-key",
    maxRetries: 0,
    retryBaseDelayMs: 1,
    sleep: async () => {},
    ...extra,
  } as never);

describe("interestOverTime", () => {
  it("returns paged, consistently-shaped data", async () => {
    const r = await make().interestOverTime(["coffee", "tea"], {
      startDate: "2025-01-01",
      endDate: "2025-01-10",
      granularity: "daily",
    });
    expect(r.data).toHaveLength(10);
    expect(r.data[0]?.date).toBe("2025-01-01");
    expect(Object.keys(r.data[0]!.values).sort()).toEqual(["coffee", "tea"]);
    expect(r.granularity).toBe("daily");
  });
  it("derives granularity from range and defaults end date", async () => {
    const r = await make().interestOverTime(["coffee"], {
      startDate: "2024-01-01",
      endDate: "2024-12-31",
    });
    expect(r.granularity).toBe("weekly");
    const d = await make().interestOverTime(["coffee"], {});
    expect(d.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("compareTerms needs at least two terms", async () => {
    await expect(make().compareTerms(["only"])).rejects.toBeInstanceOf(ValidationError);
    const r = await make().compareTerms(["coffee", "tea"], {
      startDate: "2025-01-01",
      endDate: "2025-01-02",
    });
    expect(r.data).toHaveLength(2);
  });
  it("interestByRegion returns countries and sub-regions", async () => {
    const countries = await make().interestByRegion(["coffee"], {
      startDate: "2025-01-01",
      endDate: "2025-01-31",
      resolution: "country",
    });
    expect(countries.data.length).toBeGreaterThanOrEqual(10);
    expect(countries.data[0]?.regionCode).toBe("US");
    const states = await make().interestByRegion(["coffee"], {
      startDate: "2025-01-01",
      endDate: "2025-01-31",
      region: "US",
      resolution: "region",
    });
    expect(states.data.map((d) => d.regionCode)).toContain("US-CA");
  });
  it("rejects invalid inputs before any request", async () => {
    const before = mock.requests.length;
    await expect(make().interestOverTime([], {})).rejects.toBeInstanceOf(ValidationError);
    await expect(
      make().interestOverTime(["x"], { startDate: "2025-02-30" }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      make().interestOverTime(["x"], { startDate: "2020-01-01", endDate: "2026-01-02" }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(make().interestOverTime(["x"], { region: "usa" })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(make().interestOverTime(["x", "x"], {})).rejects.toBeInstanceOf(ValidationError);
    expect(mock.requests.length).toBe(before);
  });
  it("requires credentials", async () => {
    const bare = new GTrendsClient({
      baseUrl: mock.url,
      fetch: async () => new Response("{}", { status: 200 }),
    });
    await expect(bare.interestOverTime(["x"], {})).rejects.toThrow(/No credentials/);
  });
});
describe("auth and errors", () => {
  it("sends API key header and mock rejects wrong key", async () => {
    const keyed = await createMockServer({ apiKey: "secret-fake" });
    try {
      await expect(
        new GTrendsClient({
          baseUrl: keyed.url,
          apiKey: "wrong",
          maxRetries: 0,
          sleep: async () => {},
        }).interestOverTime(["x"], { startDate: "2025-01-01", endDate: "2025-01-02" }),
      ).rejects.toBeInstanceOf(AuthError);
      const ok = await new GTrendsClient({
        baseUrl: keyed.url,
        apiKey: "secret-fake",
        maxRetries: 0,
        sleep: async () => {},
      }).interestOverTime(["x"], { startDate: "2025-01-01", endDate: "2025-01-02" });
      expect(ok.data).toHaveLength(2);
    } finally {
      await keyed.close();
    }
  });
  it("uses tokenProvider for Bearer auth", async () => {
    let calls = 0;
    const seen: string[] = [];
    const client = new GTrendsClient({
      baseUrl: mock.url,
      maxRetries: 0,
      sleep: async () => {},
      tokenProvider: async () => {
        calls += 1;
        return "fake-token";
      },
      fetch: async (url, init) => {
        seen.push(String((init?.headers as Record<string, string>)?.Authorization ?? ""));
        return fetch(url, init);
      },
    } as never);
    await client.interestOverTime(["x"], { startDate: "2025-01-01", endDate: "2025-01-02" });
    expect(calls).toBeGreaterThanOrEqual(1);
    expect(seen[0]).toBe("Bearer fake-token");
  });
  it("retries on 429 then succeeds", async () => {
    const flaky = await createMockServer({ failFirst: [429] });
    try {
      const r = await new GTrendsClient({
        baseUrl: flaky.url,
        apiKey: "k",
        maxRetries: 2,
        retryBaseDelayMs: 1,
        sleep: async () => {},
      }).interestOverTime(["x"], { startDate: "2025-01-01", endDate: "2025-01-02" });
      expect(r.data).toHaveLength(2);
    } finally {
      await flaky.close();
    }
  });
  it("throws RateLimitError when retries exhausted", async () => {
    const flaky = await createMockServer({ failFirst: [429, 429, 429] });
    try {
      await expect(
        new GTrendsClient({
          baseUrl: flaky.url,
          apiKey: "k",
          maxRetries: 1,
          retryBaseDelayMs: 1,
          sleep: async () => {},
        }).interestOverTime(["x"], {}),
      ).rejects.toBeInstanceOf(RateLimitError);
    } finally {
      await flaky.close();
    }
  });
  it("wraps fetch failures as NetworkError", async () => {
    const client = new GTrendsClient({
      baseUrl: "http://127.0.0.1:9",
      apiKey: "k",
      maxRetries: 0,
      sleep: async () => {},
    });
    await expect(
      client.interestOverTime(["x"], { startDate: "2025-01-01", endDate: "2025-01-02" }),
    ).rejects.toBeInstanceOf(NetworkError);
  });
  it("throws ParseError on malformed payload", async () => {
    const client = new GTrendsClient({
      baseUrl: mock.url,
      apiKey: "k",
      maxRetries: 0,
      sleep: async () => {},
      fetch: async () =>
        new Response(JSON.stringify({ data: [{ date: 42, values: {} }] }), { status: 200 }),
    });
    await expect(
      client.interestOverTime(["x"], { startDate: "2025-01-01", endDate: "2025-01-02" }),
    ).rejects.toBeInstanceOf(ParseError);
  });
  it("enforces maxPages", async () => {
    const tiny = await createMockServer({ pageSize: 1 });
    try {
      await expect(
        new GTrendsClient({
          baseUrl: tiny.url,
          apiKey: "k",
          maxPages: 1,
          sleep: async () => {},
        }).interestOverTime(["x"], { startDate: "2025-01-01", endDate: "2025-01-05" }),
      ).rejects.toThrow(/maxPages/);
    } finally {
      await tiny.close();
    }
  });
});
