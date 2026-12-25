import { ParseError } from "./errors.js";
import type { InterestPoint, RegionPoint } from "./types.js";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function checkValues(values: unknown, terms: string[], where: string): Record<string, number> {
  if (!isRecord(values)) throw new ParseError(`${where}: values must be an object`);
  const out: Record<string, number> = {};
  for (const term of terms) {
    const v = values[term];
    if (typeof v !== "number" || !Number.isFinite(v))
      throw new ParseError(`${where}: values[${JSON.stringify(term)}] must be a finite number`);
    out[term] = v;
  }
  return out;
}
export interface ParsedInterestPage {
  data: InterestPoint[];
  nextPageToken?: string;
}
export interface ParsedRegionPage {
  data: RegionPoint[];
  nextPageToken?: string;
}
export function parseInterestPage(body: unknown, terms: string[]): ParsedInterestPage {
  if (!isRecord(body) || !Array.isArray(body.data))
    throw new ParseError("Response must be an object with a data array");
  const data = body.data.map((row, i) => {
    if (!isRecord(row) || typeof row.date !== "string")
      throw new ParseError(`data[${i}].date must be a string`);
    return { date: row.date, values: checkValues(row.values, terms, `data[${i}]`) };
  });
  if (body.nextPageToken !== undefined && typeof body.nextPageToken !== "string")
    throw new ParseError("nextPageToken must be a string");
  return { data, nextPageToken: body.nextPageToken as string | undefined };
}
export function parseRegionPage(body: unknown, terms: string[]): ParsedRegionPage {
  if (!isRecord(body) || !Array.isArray(body.data))
    throw new ParseError("Response must be an object with a data array");
  const data = body.data.map((row, i) => {
    if (!isRecord(row) || typeof row.region !== "string" || typeof row.regionCode !== "string") {
      throw new ParseError(`data[${i}] must have region and regionCode strings`);
    }
    return {
      region: row.region,
      regionCode: row.regionCode,
      values: checkValues(row.values, terms, `data[${i}]`),
    };
  });
  if (body.nextPageToken !== undefined && typeof body.nextPageToken !== "string")
    throw new ParseError("nextPageToken must be a string");
  return { data, nextPageToken: body.nextPageToken as string | undefined };
}
