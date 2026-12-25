export type Granularity = "daily" | "weekly" | "monthly" | "yearly";
export type RegionResolution = "country" | "region" | "city";

export interface InterestQuery {
  terms: string[];
  startDate?: string;
  endDate?: string;
  region?: string;
  granularity?: Granularity;
  language?: string;
}

export interface InterestByRegionQuery extends InterestQuery {
  resolution?: RegionResolution;
  maxResults?: number;
}

export interface InterestPoint {
  date: string;
  values: Record<string, number>;
}

export interface RegionPoint {
  region: string;
  regionCode: string;
  values: Record<string, number>;
}

export interface InterestOverTimeResult {
  terms: string[];
  granularity: Granularity;
  startDate: string;
  endDate: string;
  region?: string;
  language?: string;
  data: InterestPoint[];
}

export interface InterestByRegionResult {
  terms: string[];
  startDate: string;
  endDate: string;
  region?: string;
  resolution: RegionResolution;
  data: RegionPoint[];
}

export type TokenProvider = () => Promise<string> | string;

export interface ClientOptions {
  apiKey?: string;
  accessToken?: string;
  tokenProvider?: TokenProvider;
  baseUrl?: string;
  fetch?: typeof fetch;
  maxRetries?: number;
  retryBaseDelayMs?: number;
  rateLimitPerMinute?: number;
  maxPages?: number;
  sleep?: (ms: number) => Promise<void>;
  headers?: Record<string, string>;
}

export interface NormalizedInterestQuery {
  terms: string[];
  startDate: string;
  endDate: string;
  region?: string;
  granularity: Granularity;
  language?: string;
  pageToken?: string;
}

export interface NormalizedRegionQuery extends NormalizedInterestQuery {
  resolution: RegionResolution;
  maxResults?: number;
}
