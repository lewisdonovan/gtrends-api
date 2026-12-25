declare const require: { main?: unknown } | undefined;
import { GTrendsClient } from "./client.js";
import type { InterestByRegionResult, InterestOverTimeResult } from "./types.js";

export function csvEscape(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
export function interestToCsv(result: InterestOverTimeResult): string {
  const rows = ["date,term,value"];
  for (const point of result.data) {
    for (const [term, value] of Object.entries(point.values))
      rows.push([csvEscape(point.date), csvEscape(term), value].join(","));
  }
  return `${rows.join("\n")}\n`;
}
export function regionToCsv(result: InterestByRegionResult): string {
  const rows = ["region,regionCode,term,value"];
  for (const point of result.data) {
    for (const [term, value] of Object.entries(point.values)) {
      rows.push(
        [csvEscape(point.region), csvEscape(point.regionCode), csvEscape(term), value].join(","),
      );
    }
  }
  return `${rows.join("\n")}\n`;
}

interface ParsedArgs {
  command: string;
  flags: Record<string, string | boolean>;
}
function parseArgs(argv: string[]): ParsedArgs {
  const [command, ...rest] = argv;
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "--help" || arg === "-h") flags.help = true;
    else if (arg?.startsWith("--")) {
      const value = rest[i + 1];
      if (value === undefined || value.startsWith("--")) {
        flags[arg.slice(2)] = true;
      } else {
        flags[arg.slice(2)] = value;
        i += 1;
      }
    }
  }
  return { command: command ?? "", flags };
}
function flagString(flags: Record<string, string | boolean>, name: string): string | undefined {
  const value = flags[name];
  return typeof value === "string" ? value : undefined;
}
function usage(): string {
  return [
    "Usage: gtrends <command> --terms a,b [options]",
    "Commands: interest-over-time, interest-by-region, compare-terms",
    "Options: --start YYYY-MM-DD --end YYYY-MM-DD --region US --granularity daily|weekly|monthly|yearly",
    "         --language en --resolution country|region|city --format json|csv",
    "         --api-key KEY --access-token TOKEN --base-url URL --max-pages N",
    "Credentials come from flags or GTRENDS_API_KEY / GTRENDS_ACCESS_TOKEN.",
  ].join("\n");
}

export async function runCli(
  argv: string[],
  write: (text: string) => void = (t) => process.stdout.write(t),
): Promise<number> {
  const { command, flags } = parseArgs(argv);
  if (!command || flags.help || command.startsWith("--")) {
    write(`${usage()}\n`);
    return command ? 0 : 1;
  }
  const commands = ["interest-over-time", "interest-by-region", "compare-terms"];
  if (!commands.includes(command)) {
    write(`Unknown command: ${command}\n${usage()}\n`);
    return 1;
  }
  const terms = flagString(flags, "terms")
    ?.split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  if (!terms || terms.length === 0) {
    write("Missing --terms a,b\n");
    return 1;
  }
  const format = flagString(flags, "format") ?? "json";
  if (format !== "json" && format !== "csv") {
    write("--format must be json or csv\n");
    return 1;
  }
  const maxPages = flagString(flags, "max-pages")
    ? Number(flagString(flags, "max-pages"))
    : undefined;
  if (maxPages !== undefined && (!Number.isInteger(maxPages) || maxPages < 1)) {
    write("--max-pages must be a positive integer\n");
    return 1;
  }
  const client = new GTrendsClient({
    apiKey: flagString(flags, "api-key"),
    accessToken: flagString(flags, "access-token"),
    baseUrl: flagString(flags, "base-url"),
    maxPages,
  });
  const common = {
    startDate: flagString(flags, "start"),
    endDate: flagString(flags, "end"),
    region: flagString(flags, "region"),
    granularity: flagString(flags, "granularity") as never,
    language: flagString(flags, "language"),
  };
  try {
    if (command === "interest-over-time") {
      const result = await client.interestOverTime(terms, common);
      write(format === "csv" ? interestToCsv(result) : `${JSON.stringify(result, null, 2)}\n`);
    } else if (command === "compare-terms") {
      const result = await client.compareTerms(terms, common);
      write(format === "csv" ? interestToCsv(result) : `${JSON.stringify(result, null, 2)}\n`);
    } else {
      const result = await client.interestByRegion(terms, {
        ...common,
        resolution: flagString(flags, "resolution") as never,
      });
      write(format === "csv" ? regionToCsv(result) : `${JSON.stringify(result, null, 2)}\n`);
    }
    return 0;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

if (typeof require !== "undefined" && require.main === module) {
  void runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
