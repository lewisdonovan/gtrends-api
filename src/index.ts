export { GTrendsClient, DEFAULT_BASE_URL } from "./client.js";
export { resolveAuth } from "./auth.js";
export {
  GTrendsError,
  ConfigError,
  ValidationError,
  AuthError,
  RateLimitError,
  NotFoundError,
  ServerError,
  NetworkError,
  ParseError,
  errorFromResponse,
} from "./errors.js";
export { postJson } from "./http.js";
export { parseInterestPage, parseRegionPage } from "./parse.js";
export type {
  Granularity,
  RegionResolution,
  InterestQuery,
  InterestByRegionQuery,
  InterestPoint,
  RegionPoint,
  InterestOverTimeResult,
  InterestByRegionResult,
  TokenProvider,
  ClientOptions,
  NormalizedInterestQuery,
  NormalizedRegionQuery,
} from "./types.js";
export {
  normalizeQuery,
  normalizeRegionQuery,
  parseTerms,
  parseRegion,
  parseLanguage,
  parseGranularity,
  parseDate,
  MAX_TERMS,
  MAX_WINDOW_DAYS,
} from "./validate.js";
export { interestToCsv, regionToCsv, csvEscape, runCli } from "./cli.js";
