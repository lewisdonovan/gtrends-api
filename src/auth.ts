import type { ClientOptions, TokenProvider } from "./types.js";

export interface ResolvedAuth {
  headers: () => Promise<Record<string, string>>;
  describe: string;
}

export function resolveAuth(
  options: ClientOptions,
  env: Record<string, string | undefined> = process.env,
): ResolvedAuth {
  const tokenProvider: TokenProvider | undefined = options.tokenProvider;
  const accessToken = options.accessToken ?? env.GTRENDS_ACCESS_TOKEN;
  const apiKey = options.apiKey ?? env.GTRENDS_API_KEY;
  if (tokenProvider) {
    return {
      describe: "oauth2-token-provider",
      headers: async () => ({ Authorization: `Bearer ${await tokenProvider()}` }),
    };
  }
  if (accessToken) {
    return {
      describe: "oauth2",
      headers: async () => ({ Authorization: `Bearer ${accessToken}` }),
    };
  }
  if (apiKey) {
    return { describe: "api-key", headers: async () => ({ "x-goog-api-key": apiKey }) };
  }
  return { describe: "none", headers: async () => ({}) };
}
