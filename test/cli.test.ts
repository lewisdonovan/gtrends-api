import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { interestToCsv, regionToCsv, runCli } from "../src/cli.js";
import { createMockServer, type MockServer } from "../src/mock.js";

let mock: MockServer;
beforeAll(async () => {
  mock = await createMockServer({ pageSize: 100 });
});
afterAll(async () => {
  await mock.close();
});

describe("CLI", () => {
  it("prints JSON and CSV for interest-over-time", async () => {
    const out: string[] = [];
    const code = await runCli(
      [
        "interest-over-time",
        "--terms",
        "coffee,tea",
        "--start",
        "2025-01-01",
        "--end",
        "2025-01-03",
        "--base-url",
        mock.url,
        "--api-key",
        "fake",
      ],
      (t) => out.push(t),
    );
    expect(code).toBe(0);
    const parsed = JSON.parse(out.join("")) as { data: unknown[] };
    expect(parsed.data).toHaveLength(3);
    const csvOut: string[] = [];
    await runCli(
      [
        "interest-over-time",
        "--terms",
        "coffee",
        "--start",
        "2025-01-01",
        "--end",
        "2025-01-02",
        "--format",
        "csv",
        "--base-url",
        mock.url,
        "--api-key",
        "fake",
      ],
      (t) => csvOut.push(t),
    );
    expect(csvOut.join("")).toContain("date,term,value");
    expect(csvOut.join("")).toContain("2025-01-01,coffee,");
  });
  it("prints region CSV and rejects bad usage", async () => {
    const out: string[] = [];
    const code = await runCli(
      [
        "interest-by-region",
        "--terms",
        "coffee",
        "--resolution",
        "country",
        "--format",
        "csv",
        "--base-url",
        mock.url,
        "--api-key",
        "fake",
      ],
      (t) => out.push(t),
    );
    expect(code).toBe(0);
    expect(out.join("")).toContain("region,regionCode,term,value");
    expect(out.join("")).toContain("US,coffee");
    expect(await runCli(["nope"], () => {})).toBe(1);
    expect(await runCli(["interest-over-time"], () => {})).toBe(1);
  });
  it("csv helpers escape commas and quotes", () => {
    expect(
      interestToCsv({
        terms: ['a,"b'],
        granularity: "daily",
        startDate: "2025-01-01",
        endDate: "2025-01-01",
        data: [{ date: "2025-01-01", values: { 'a,"b': 1 } }],
      }),
    ).toContain('"a,""b"');
    expect(
      regionToCsv({
        terms: ["a"],
        startDate: "2025-01-01",
        endDate: "2025-01-01",
        resolution: "country",
        data: [{ region: "United States", regionCode: "US", values: { a: 2 } }],
      }),
    ).toContain("United States,US,a,2");
  });
});
