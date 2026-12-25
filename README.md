# gtrends-api

[![CI](https://github.com/lewisdonovan/gtrends-api/actions/workflows/ci.yml/badge.svg)](https://github.com/lewisdonovan/gtrends-api/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/gtrends-api)](https://www.npmjs.com/package/gtrends-api)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-green)](package.json)

Typed client, CLI and MCP server for the **official Google Trends API (alpha)**.
Consistently scaled interest, daily to yearly, across ISO 3166-2 regions.
No scraping. No unofficial endpoints.

> **Alpha access required.** Google announced the Trends API alpha in July 2025. You need [Google's alpha access](https://developers.google.com/search/apis/trends)
> (apply with the form on that page) before the live API works. Until then,
> develop and test against the included mock server — every test and example
> in this repo runs without access. Google has not published a REST wire
> schema yet; this client targets a draft shape based on the published
> facts, isolated so it can be swapped when Google publishes one
> (see [docs/SCHEMA.md](docs/SCHEMA.md)).

## Quick start (30 seconds)

```bash
npm install gtrends-api
```

```ts
import { GTrendsClient } from "gtrends-api";

const client = new GTrendsClient({ apiKey: process.env.GTRENDS_API_KEY! });

const result = await client.interestOverTime(["coffee", "tea"], {
  startDate: "2025-01-01",
  endDate: "2025-01-31",
  granularity: "daily",
  region: "US",
});
console.log(result.data[0]); // { date: "2025-01-01", values: { coffee: 412, tea: 388 } }
```

OAuth2 instead of an API key: pass `accessToken` or `tokenProvider: () => fetchToken()`.
Credentials also come from `GTRENDS_API_KEY`, `GTRENDS_ACCESS_TOKEN` and
`GTRENDS_BASE_URL` (the base URL override is how tests and the mock server plug in).

## API reference

| Method                           | Returns                  | Notes                                                                                            |
| -------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------ |
| `interestOverTime(terms, query)` | `InterestOverTimeResult` | Daily/weekly/monthly/yearly. Granularity is derived from the range when omitted.                 |
| `compareTerms(terms, query)`     | `InterestOverTimeResult` | Same as above; requires at least 2 terms (the Trends UI caps at 8; the API compares dozens).     |
| `interestByRegion(terms, query)` | `InterestByRegionResult` | `resolution: "country" \| "region" \| "city"`; sub-regions use ISO 3166-2 codes such as `US-CA`. |

`query`: `startDate` / `endDate` (`YYYY-MM-DD`, max rolling 5-year window),
`region` (ISO 3166-1 or 3166-2), `granularity`, `language` (BCP-47).
Defaults: `endDate` is today, `startDate` is 89 days earlier.

Client options: `apiKey`, `accessToken`, `tokenProvider`, `baseUrl`, `fetch`,
`maxRetries` (default 3), `retryBaseDelayMs`, `rateLimitPerMinute` (client-side
throttle), `maxPages` (default 100), `headers`, `sleep` (injectable for tests).

Errors are typed: `ValidationError`, `AuthError`, `RateLimitError`,
`NotFoundError`, `ServerError`, `NetworkError`, `ParseError` — all extending
`GTrendsError` with `status`, `code` and `retryable`. 429/5xx retry with
exponential backoff and respect `Retry-After`. Pagination follows
`nextPageToken` automatically.

## CLI

```bash
npx gtrends interest-over-time --terms coffee,tea --start 2025-01-01 --end 2025-01-31 --format csv
npx gtrends interest-by-region --terms coffee --resolution country
npx gtrends compare-terms --terms "espresso,latte" --granularity weekly
```

Flags: `--terms`, `--start`, `--end`, `--region`, `--granularity`, `--language`,
`--resolution`, `--format json|csv`, `--api-key`, `--access-token`, `--base-url`,
`--max-pages`. Credentials fall back to `GTRENDS_API_KEY` / `GTRENDS_ACCESS_TOKEN`.

## MCP server

```bash
npx gtrends-mcp   # stdio; set GTRENDS_API_KEY / GTRENDS_ACCESS_TOKEN first
```

Tools: `interest_over_time`, `compare_terms`, `interest_by_region`.
See [examples/mcp-client.json](examples/mcp-client.json).

## Mock server (no alpha access)

```ts
import { createMockServer } from "gtrends-api/mock";

const mock = await createMockServer({ pageSize: 100, apiKey: "fake" });
const client = new GTrendsClient({ baseUrl: mock.url, apiKey: "fake" });
// ... deterministic synthetic data, pagination, 401 checks, failFirst: [429] injection
await mock.close();
```

## Migration guide

### From `google-trends-api` (npm, unmaintained since 2020)

That package scraped the Trends website, returned 0–100 normalised values,
and broke when Google changed the site (several open issues report 404s and
empty related queries). Replace it with the official API:

| Before (`google-trends-api`)                             | After (`gtrends-api`)                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `interestOverTime({ keyword, startTime, endTime, geo })` | `client.interestOverTime([keyword], { startDate, endDate, region: geo })`      |
| `interestByRegion({ keyword, geo })`                     | `client.interestByRegion([keyword], { region: geo })`                          |
| Callback/Promise, `trend.data[0].timelineData`           | `await` typed `InterestOverTimeResult.data` (`[{ date, values }]`), no parsing |
| Scraped 0–100 scores                                     | Consistently scaled values — comparable across requests, not 0–100             |

There is no drop-in for `dailyTrends`, `relatedQueries` or `suggestions`:
the alpha API does not publish those. Do not re-add scraping to fill the gap.

### From `pytrends` (archived)

`pytrends` is a Python scraper for the unofficial endpoint and is archived.
The Python mirror of this project is planned only after the TypeScript v1
ships; until then, use the CLI from Python:

```bash
gtrends interest-over-time --terms coffee --start 2025-01-01 --end 2025-01-31 --format json > out.json
```

## Comparison

|                          | gtrends-api | google-trends-api | pytrends      | trendspy     |
| ------------------------ | ----------- | ----------------- | ------------- | ------------ |
| Official API             | Yes         | No (scraper)      | No (scraper)  | No (scraper) |
| Maintained               | Yes         | No (2020)         | No (archived) | Yes          |
| TypeScript types         | Full        | None              | n/a           | n/a          |
| Consistently scaled data | Yes         | No                | No            | No           |
| CLI + MCP                | Yes         | No                | No            | No           |

## FAQ

**Do I need alpha access to use this?** Yes, for live data. Without it, use
the mock server — all tests run against it.

**Why is the wire format a draft?** Google published capability facts, not a
REST schema. The draft lives in `src/client.ts` and `src/parse.ts`; the public
API will not change when the real schema lands.

**Can I scrape instead?** No. This project never calls unofficial Trends
endpoints — that breaches Google's terms and gets accounts flagged.

**How long can a query span?** The rolling 5-year window Google announced
(1,827 days here). Longer ranges are rejected client-side.

**How do I sponsor?** See [GitHub Sponsors](https://github.com/sponsors/lewisdonovan).
The library is free; sponsorship funds maintenance and a hosted cache.

## Development

```bash
pnpm install
pnpm lint && pnpm typecheck && pnpm test:coverage && pnpm build
```

Releases are automatic via semantic-release and npm trusted publishing;
see [RELEASING.md](RELEASING.md).

## License

MIT
