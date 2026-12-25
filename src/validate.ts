import { ConfigError, ValidationError } from "./errors.js";
import type {
  Granularity,
  InterestByRegionQuery,
  InterestQuery,
  NormalizedInterestQuery,
  NormalizedRegionQuery,
} from "./types.js";

export const MAX_TERMS = 50;
export const MAX_WINDOW_DAYS = 1827;
const GRANULARITIES: Granularity[] = ["daily", "weekly", "monthly", "yearly"];

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}
export function parseDate(value: unknown, field: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ValidationError(`${field} must be an ISO date (YYYY-MM-DD)`);
  }
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
    throw new ValidationError(`${field} is not a valid calendar date: ${value}`);
  }
  return value;
}
function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function parseTerms(terms: unknown): string[] {
  if (!Array.isArray(terms) || terms.length === 0)
    throw new ValidationError("terms must be a non-empty array of strings");
  if (terms.length > MAX_TERMS)
    throw new ValidationError(`terms must contain at most ${MAX_TERMS} entries`);
  const out = terms.map((t) => {
    if (typeof t !== "string" || t.trim() === "")
      throw new ValidationError("each term must be a non-empty string");
    return t.trim();
  });
  if (new Set(out).size !== out.length)
    throw new ValidationError("terms must not contain duplicates");
  return out;
}
export function parseRegion(region: unknown): string | undefined {
  if (region === undefined) return undefined;
  if (typeof region !== "string" || !/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/.test(region)) {
    throw new ValidationError(
      "region must be an ISO 3166-1 country code (e.g. US) or ISO 3166-2 sub-region (e.g. US-CA)",
    );
  }
  return region;
}
export function parseLanguage(language: unknown): string | undefined {
  if (language === undefined) return undefined;
  if (typeof language !== "string" || !/^[a-z]{2}(-[A-Z]{2})?$/.test(language)) {
    throw new ValidationError("language must be a BCP-47 tag such as en or en-GB");
  }
  return language;
}
export function parseGranularity(granularity: unknown): Granularity | undefined {
  if (granularity === undefined) return undefined;
  if (!GRANULARITIES.includes(granularity as Granularity)) {
    throw new ValidationError(`granularity must be one of: ${GRANULARITIES.join(", ")}`);
  }
  return granularity as Granularity;
}
function deriveGranularity(spanDays: number): Granularity {
  if (spanDays <= 31) return "daily";
  if (spanDays <= 365) return "weekly";
  if (spanDays <= 1825) return "monthly";
  return "yearly";
}
export function normalizeQuery(query: InterestQuery): NormalizedInterestQuery {
  if (!query || typeof query !== "object") throw new ValidationError("query must be an object");
  const terms = parseTerms(query.terms);
  const endDate = query.endDate === undefined ? todayUtc() : parseDate(query.endDate, "endDate");
  const startDate =
    query.startDate === undefined ? addDays(endDate, -89) : parseDate(query.startDate, "startDate");
  const span = Math.round(
    (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000,
  );
  if (span < 0) throw new ValidationError("startDate must be on or before endDate");
  if (span > MAX_WINDOW_DAYS)
    throw new ValidationError(
      `date range must not exceed ${MAX_WINDOW_DAYS} days (rolling 5-year window)`,
    );
  return {
    terms,
    startDate,
    endDate,
    region: parseRegion(query.region),
    granularity: parseGranularity(query.granularity) ?? deriveGranularity(span),
    language: parseLanguage(query.language),
  };
}
export function normalizeRegionQuery(query: InterestByRegionQuery): NormalizedRegionQuery {
  const base = normalizeQuery(query);
  const resolution = query.resolution ?? "country";
  if (!["country", "region", "city"].includes(resolution))
    throw new ValidationError("resolution must be country, region or city");
  let maxResults: number | undefined;
  if (query.maxResults !== undefined) {
    if (!Number.isInteger(query.maxResults) || query.maxResults < 1 || query.maxResults > 1000) {
      throw new ValidationError("maxResults must be an integer between 1 and 1000");
    }
    maxResults = query.maxResults;
  }
  return { ...base, resolution, maxResults };
}
export function assertClientConfigured(hasAuth: boolean): void {
  if (!hasAuth) {
    throw new ConfigError(
      "No credentials: set apiKey, accessToken, tokenProvider, or GTRENDS_API_KEY / GTRENDS_ACCESS_TOKEN",
    );
  }
}
