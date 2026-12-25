declare const require: { main?: unknown } | undefined;
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { GTrendsClient } from "./client.js";

const termList = z.array(z.string().trim().min(1)).min(1).max(50);
const dateRange = {
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  region: z
    .string()
    .regex(/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/)
    .optional(),
  granularity: z.enum(["daily", "weekly", "monthly", "yearly"]).optional(),
  language: z
    .string()
    .regex(/^[a-z]{2}(-[A-Z]{2})?$/)
    .optional(),
};
function textResult(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

export function createMcpServer(client: GTrendsClient): McpServer {
  const server = new McpServer({ name: "gtrends-api", version: "0.1.0" });
  server.registerTool(
    "interest_over_time",
    {
      title: "Interest over time",
      description:
        "Consistently scaled search interest for one or more terms over a date range, aggregated daily, weekly, monthly or yearly.",
      inputSchema: { terms: termList, ...dateRange },
    },
    async ({ terms, ...query }) => textResult(await client.interestOverTime(terms, query)),
  );
  server.registerTool(
    "compare_terms",
    {
      title: "Compare terms",
      description:
        "Compare search interest for two or more terms on one consistently scaled series.",
      inputSchema: { terms: termList.min(2), ...dateRange },
    },
    async ({ terms, ...query }) => textResult(await client.compareTerms(terms, query)),
  );
  server.registerTool(
    "interest_by_region",
    {
      title: "Interest by region",
      description: "Search interest broken down by country, sub-region (ISO 3166-2) or city.",
      inputSchema: {
        terms: termList,
        ...dateRange,
        resolution: z.enum(["country", "region", "city"]).optional(),
      },
    },
    async ({ terms, resolution, ...query }) =>
      textResult(await client.interestByRegion(terms, { ...query, resolution })),
  );
  return server;
}

export function clientFromEnv(): GTrendsClient {
  return new GTrendsClient({
    apiKey: process.env.GTRENDS_API_KEY,
    accessToken: process.env.GTRENDS_ACCESS_TOKEN,
    baseUrl: process.env.GTRENDS_BASE_URL,
  });
}

if (typeof require !== "undefined" && require.main === module) {
  const server = createMcpServer(clientFromEnv());
  void server.connect(new StdioServerTransport());
}
