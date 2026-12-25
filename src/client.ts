import { resolveAuth } from "./auth.js";
import { GTrendsError, ValidationError } from "./errors.js";
import { postJson } from "./http.js";
import { parseInterestPage, parseRegionPage } from "./parse.js";
import type {
  ClientOptions,
  InterestByRegionQuery,
  InterestByRegionResult,
  InterestOverTimeResult,
  InterestQuery,
} from "./types.js";
import { assertClientConfigured, normalizeQuery, normalizeRegionQuery } from "./validate.js";

export const DEFAULT_BASE_URL = "https://trends.googleapis.com";

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class GTrendsClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly auth: ReturnType<typeof resolveAuth>;
  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;
  private readonly minIntervalMs: number;
  private readonly maxPages: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly extraHeaders: Record<string, string>;
  private readonly lastRequestAt = { value: 0 };

  constructor(options: ClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? process.env.GTRENDS_BASE_URL ?? DEFAULT_BASE_URL).replace(
      /\/+$/,
      "",
    );
    this.fetchImpl = options.fetch ?? fetch;
    this.auth = resolveAuth(options);
    this.maxRetries = options.maxRetries ?? 3;
    this.retryBaseDelayMs = options.retryBaseDelayMs ?? 500;
    this.minIntervalMs = options.rateLimitPerMinute
      ? Math.ceil(60000 / options.rateLimitPerMinute)
      : 0;
    this.maxPages = options.maxPages ?? 100;
    this.sleep = options.sleep ?? defaultSleep;
    this.extraHeaders = options.headers ?? {};
  }

  get authKind(): string {
    return this.auth.describe;
  }

  async interestOverTime(
    terms: string[],
    query: Omit<InterestQuery, "terms"> = {},
  ): Promise<InterestOverTimeResult> {
    const normalized = normalizeQuery({ ...query, terms });
    const pages = await this.paginate<ReturnType<typeof parseInterestPage>>(
      "/v1/interestOverTime",
      normalized,
      (body) => parseInterestPage(body, normalized.terms),
    );
    return {
      terms: normalized.terms,
      granularity: normalized.granularity,
      startDate: normalized.startDate,
      endDate: normalized.endDate,
      region: normalized.region,
      language: normalized.language,
      data: pages.flatMap((p) => p.data),
    };
  }

  async compareTerms(
    terms: string[],
    query: Omit<InterestQuery, "terms"> = {},
  ): Promise<InterestOverTimeResult> {
    if (!Array.isArray(terms) || terms.length < 2) {
      throw new ValidationError("compareTerms requires at least two terms");
    }
    return this.interestOverTime(terms, query);
  }

  async interestByRegion(
    terms: string[],
    query: Omit<InterestByRegionQuery, "terms"> = {},
  ): Promise<InterestByRegionResult> {
    const normalized = normalizeRegionQuery({ ...query, terms });
    const pages = await this.paginate<ReturnType<typeof parseRegionPage>>(
      "/v1/interestByRegion",
      normalized,
      (body) => parseRegionPage(body, normalized.terms),
    );
    return {
      terms: normalized.terms,
      startDate: normalized.startDate,
      endDate: normalized.endDate,
      region: normalized.region,
      resolution: normalized.resolution,
      data: pages.flatMap((p) => p.data),
    };
  }

  private async paginate<T extends { nextPageToken?: string }>(
    path: string,
    query: object,
    parse: (body: unknown) => T,
  ): Promise<T[]> {
    assertClientConfigured(this.auth.describe !== "none");
    const pages: T[] = [];
    let pageToken: string | undefined;
    for (let page = 0; ; page += 1) {
      if (page >= this.maxPages) {
        throw new GTrendsError(`Exceeded maxPages=${this.maxPages} while paging ${path}`, {
          code: "TOO_MANY_PAGES",
        });
      }
      const body = pageToken === undefined ? query : { ...query, pageToken };
      const raw = await postJson<unknown>({
        url: `${this.baseUrl}${path}`,
        body,
        headers: { ...this.extraHeaders, ...(await this.auth.headers()) },
        fetchImpl: this.fetchImpl,
        maxRetries: this.maxRetries,
        retryBaseDelayMs: this.retryBaseDelayMs,
        minIntervalMs: this.minIntervalMs,
        sleep: this.sleep,
        lastRequestAt: this.lastRequestAt,
      });
      const parsed = parse(raw);
      pages.push(parsed);
      if (!parsed.nextPageToken) return pages;
      pageToken = parsed.nextPageToken;
    }
  }
}
