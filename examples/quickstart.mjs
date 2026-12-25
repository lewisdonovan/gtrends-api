// Needs a Trends API endpoint. With the mock server, start it first in
// another shell (it prints its URL), then run:
//   GTRENDS_BASE_URL=http://127.0.0.1:<port> GTRENDS_API_KEY=fake node examples/quickstart.mjs
import { GTrendsClient } from "../dist/esm/index.js";

const client = new GTrendsClient({ apiKey: process.env.GTRENDS_API_KEY ?? "fake" });
const result = await client.interestOverTime(["coffee", "tea"], {
  startDate: "2025-01-01",
  endDate: "2025-01-07",
  granularity: "daily",
});
console.log(JSON.stringify(result, null, 2));
