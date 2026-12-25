# Wire schema (draft — verify before live use)

Google announced the Trends API alpha on 2025-07-16 and published only
capability facts, not a REST schema: rolling 5 years of data, daily / weekly /
monthly / yearly aggregation, ISO 3166-2 regions and sub-regions,
consistently scaled values (not 0–100), and comparison of dozens of terms.
Sources: https://developers.google.com/search/blog/2025/07/trends-api and
https://developers.google.com/search/apis/trends

No endpoint, request body or response shape is published yet. This client
therefore implements a draft JSON shape inferred from those facts, isolated
in `src/client.ts` (paths) and `src/parse.ts` (validation). When Google
publishes the real schema, adapt those two files; the public TypeScript API
stays the same.

## Draft endpoints

All requests are `POST` with JSON bodies. Auth: `Authorization: Bearer <token>`
(OAuth2) or `x-goog-api-key: <key>` (API key).

### POST /v1/interestOverTime

Request: `{ terms: string[], startDate, endDate, region?, granularity?, language?, pageToken? }`
Dates are `YYYY-MM-DD`. `granularity` is `daily | weekly | monthly | yearly`.

Response: `{ terms, granularity, startDate, endDate, region?, data: [{ date, values: { [term]: number } }], nextPageToken? }`

### POST /v1/interestByRegion

Request: interestOverTime fields plus `resolution: "country" | "region" | "city"`, `maxResults?`.
Response: `{ terms, startDate, endDate, region?, resolution, data: [{ region, regionCode, values }], nextPageToken? }`

### POST /v1/compareTerms

Same request and response as `interestOverTime`, requiring at least two terms.
The client implements `compareTerms()` via `interestOverTime()` with two or
more terms; the mock server serves both paths identically.

## Pagination

Opaque `pageToken` in the request, `nextPageToken` in the response. The client
follows pages until no token remains (configurable `maxPages`, default 100).

## Errors

Non-2xx responses use a Google-style `{ error: { code, message } }` body.
The client maps 400/422 to `ValidationError`, 401/403 to `AuthError`, 429 to
`RateLimitError`, 404 to `NotFoundError`, 5xx to `ServerError`. 429 and 5xx
responses are retried with exponential backoff and `Retry-After` support.

## No scraping

This package never calls unofficial Trends endpoints. If you do not have
alpha access, use the mock server (`gtrends-api/mock`) for development.
