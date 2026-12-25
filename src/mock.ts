declare const require: { main?: unknown } | undefined;
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { parseDate, parseGranularity, parseRegion, parseTerms } from "./validate.js";
import { GTrendsError } from "./errors.js";

export interface MockServerOptions {
  apiKey?: string;
  pageSize?: number;
  latencyMs?: number;
  failFirst?: number[];
}
export interface RecordedRequest {
  method: string;
  path: string;
  body: unknown;
}
export interface MockServer {
  url: string;
  close: () => Promise<void>;
  requests: RecordedRequest[];
}

const COUNTRIES: Array<[string, string]> = [
  ["United States", "US"],
  ["United Kingdom", "GB"],
  ["Germany", "DE"],
  ["Spain", "ES"],
  ["France", "FR"],
  ["Japan", "JP"],
  ["Brazil", "BR"],
  ["India", "IN"],
  ["Mexico", "MX"],
  ["Australia", "AU"],
];
const SUBREGIONS: Record<string, Array<[string, string]>> = {
  US: [
    ["California", "US-CA"],
    ["New York", "US-NY"],
    ["Texas", "US-TX"],
    ["Washington", "US-WA"],
    ["Florida", "US-FL"],
  ],
  ES: [
    ["Madrid", "ES-MD"],
    ["Catalonia", "ES-CT"],
    ["Andalusia", "ES-AN"],
    ["Basque Country", "ES-PV"],
  ],
  GB: [
    ["England", "GB-ENG"],
    ["Scotland", "GB-SCT"],
    ["Wales", "GB-WLS"],
  ],
};
const CITIES: Record<string, Array<[string, string]>> = {
  US: [
    ["Los Angeles", "US-CA-LAX"],
    ["New York", "US-NY-NYC"],
    ["Austin", "US-TX-AUS"],
  ],
  ES: [
    ["Madrid", "ES-MD-MAD"],
    ["Barcelona", "ES-CT-BCN"],
  ],
};

function hash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function valueFor(term: string, key: string): number {
  return 5 + (hash(`${term}|${key}`) % 995);
}
function addMonths(date: string, months: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}
function nextDate(date: string, granularity: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  if (granularity === "daily") d.setUTCDate(d.getUTCDate() + 1);
  else if (granularity === "weekly") d.setUTCDate(d.getUTCDate() + 7);
  else if (granularity === "monthly") return addMonths(date, 1);
  else d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}
function dates(start: string, end: string, granularity: string): string[] {
  const out: string[] = [];
  for (let d = start; d <= end && out.length < 2000; d = nextDate(d, granularity)) out.push(d);
  return out;
}
function paginate<T>(
  items: T[],
  pageSize: number,
  token: unknown,
): { data: T[]; nextPageToken?: string } {
  let offset = 0;
  if (token !== undefined) {
    if (typeof token !== "string" || !/^\d+$/.test(token))
      throw new GTrendsError("Invalid pageToken", { code: "VALIDATION_ERROR", status: 400 });
    offset = Number(token);
  }
  if (offset > items.length)
    throw new GTrendsError("Invalid pageToken", { code: "VALIDATION_ERROR", status: 400 });
  const data = items.slice(offset, offset + pageSize);
  return offset + pageSize < items.length
    ? { data, nextPageToken: String(offset + pageSize) }
    : { data };
}
function send(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(payload));
}
function fail(res: ServerResponse, status: number, message: string): void {
  send(res, status, { error: { code: status, message } });
}
async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk as Buffer));
  if (chunks.length === 0) return {};
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
      throw new Error("body must be an object");
    return parsed as Record<string, unknown>;
  } catch {
    throw new GTrendsError("Request body must be valid JSON", {
      code: "VALIDATION_ERROR",
      status: 400,
    });
  }
}
function handleInterest(body: Record<string, unknown>, pageSize: number): unknown {
  const terms = parseTerms(body.terms);
  const startDate = parseDate(body.startDate, "startDate");
  const endDate = parseDate(body.endDate, "endDate");
  if (startDate > endDate)
    throw new GTrendsError("startDate must be on or before endDate", {
      code: "VALIDATION_ERROR",
      status: 400,
    });
  const granularity = parseGranularity(body.granularity) ?? "daily";
  const region = parseRegion(body.region);
  const rows = dates(startDate, endDate, granularity).map((date) => ({
    date,
    values: Object.fromEntries(
      terms.map((term) => [term, valueFor(term, `${date}|${region ?? ""}`)]),
    ),
  }));
  return {
    terms,
    granularity,
    startDate,
    endDate,
    ...(region ? { region } : {}),
    ...paginate(rows, pageSize, body.pageToken),
  };
}
function handleRegion(body: Record<string, unknown>, pageSize: number): unknown {
  const terms = parseTerms(body.terms);
  const startDate = parseDate(body.startDate, "startDate");
  const endDate = parseDate(body.endDate, "endDate");
  if (startDate > endDate)
    throw new GTrendsError("startDate must be on or before endDate", {
      code: "VALIDATION_ERROR",
      status: 400,
    });
  const resolution = body.resolution ?? "country";
  if (!["country", "region", "city"].includes(String(resolution))) {
    throw new GTrendsError("resolution must be country, region or city", {
      code: "VALIDATION_ERROR",
      status: 400,
    });
  }
  const country = parseRegion(body.region);
  let places: Array<[string, string]>;
  if (resolution === "country") places = COUNTRIES;
  else if (resolution === "region")
    places = country ? (SUBREGIONS[country] ?? []) : Object.values(SUBREGIONS).flat();
  else places = country ? (CITIES[country] ?? []) : Object.values(CITIES).flat();
  const rows = places.map(([region, regionCode]) => ({
    region,
    regionCode,
    values: Object.fromEntries(terms.map((term) => [term, valueFor(term, regionCode)])),
  }));
  return {
    terms,
    startDate,
    endDate,
    resolution,
    ...(country ? { region: country } : {}),
    ...paginate(rows, pageSize, body.pageToken),
  };
}

export function createMockServer(options: MockServerOptions = {}): Promise<MockServer> {
  const pageSize = options.pageSize ?? 10;
  const failFirst = [...(options.failFirst ?? [])];
  const requests: RecordedRequest[] = [];
  const server: Server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { ok: true });
      if (options.latencyMs) await new Promise((r) => setTimeout(r, options.latencyMs));
      const forced = failFirst.shift();
      if (forced !== undefined)
        return fail(res, forced, forced === 429 ? "Rate limit exceeded" : "Injected failure");
      if (options.apiKey) {
        const key = req.headers["x-goog-api-key"] ?? url.searchParams.get("key");
        if (key !== options.apiKey) return fail(res, 401, "Missing or invalid API key");
      }
      if (req.method !== "POST") return fail(res, 405, "Method not allowed");
      const body = await readBody(req);
      requests.push({ method: req.method, path: url.pathname, body });
      if (url.pathname === "/v1/interestOverTime" || url.pathname === "/v1/compareTerms")
        return send(res, 200, handleInterest(body, pageSize));
      if (url.pathname === "/v1/interestByRegion")
        return send(res, 200, handleRegion(body, pageSize));
      return fail(res, 404, `Unknown endpoint: ${url.pathname}`);
    } catch (error) {
      if (error instanceof GTrendsError && error.status)
        return fail(res, error.status, error.message);
      return fail(res, 400, error instanceof Error ? error.message : "Bad request");
    }
  });
  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${address.port}`,
        requests,
        close: () => new Promise<void>((done) => server.close(() => done())),
      });
    });
  });
}

if (typeof require !== "undefined" && require.main === module) {
  void (async () => {
    const mock = await createMockServer({ pageSize: 10 });
    console.log(
      `gtrends-api mock server on ${mock.url} (POST /v1/interestOverTime, /v1/interestByRegion, /v1/compareTerms; GET /health)`,
    );
    process.on("SIGINT", () => {
      void mock.close().then(() => process.exit(0));
    });
  })();
}
