export class GTrendsError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly retryable: boolean;
  constructor(
    message: string,
    options: { code: string; status?: number; retryable?: boolean; cause?: unknown } = {
      code: "GTrendsError",
    },
  ) {
    super(message, { cause: options.cause });
    this.name = new.target.name;
    this.code = options.code;
    this.status = options.status;
    this.retryable = options.retryable ?? false;
  }
}
export class ConfigError extends GTrendsError {
  constructor(message: string) {
    super(message, { code: "CONFIG_ERROR" });
  }
}
export class ValidationError extends GTrendsError {
  constructor(message: string, status = 400) {
    super(message, { code: "VALIDATION_ERROR", status });
  }
}
export class AuthError extends GTrendsError {
  constructor(message: string, status: number) {
    super(message, { code: "AUTH_ERROR", status });
  }
}
export class RateLimitError extends GTrendsError {
  constructor(message: string, status = 429) {
    super(message, { code: "RATE_LIMIT", status, retryable: true });
  }
}
export class NotFoundError extends GTrendsError {
  constructor(message: string, status = 404) {
    super(message, { code: "NOT_FOUND", status });
  }
}
export class ServerError extends GTrendsError {
  constructor(message: string, status: number) {
    super(message, { code: "SERVER_ERROR", status, retryable: true });
  }
}
export class NetworkError extends GTrendsError {
  constructor(message: string, cause?: unknown) {
    super(message, { code: "NETWORK_ERROR", retryable: true, cause });
  }
}
export class ParseError extends GTrendsError {
  constructor(message: string, cause?: unknown) {
    super(message, { code: "PARSE_ERROR", cause });
  }
}
export function errorFromResponse(status: number, bodyText: string): GTrendsError {
  let detail = bodyText;
  try {
    const parsed: unknown = JSON.parse(bodyText);
    if (parsed && typeof parsed === "object" && "error" in parsed) {
      const e = (parsed as { error: unknown }).error;
      if (e && typeof e === "object" && "message" in e)
        detail = String((e as { message: unknown }).message);
      else if (typeof e === "string") detail = e;
    }
  } catch {
    /* keep raw body */
  }
  const msg = `Google Trends API request failed (${status}): ${detail || "no response body"}`;
  if (status === 401 || status === 403) return new AuthError(msg, status);
  if (status === 429) return new RateLimitError(msg);
  if (status === 400 || status === 422) return new ValidationError(msg, status);
  if (status === 404) return new NotFoundError(msg);
  if (status >= 500) return new ServerError(msg, status);
  return new GTrendsError(msg, { code: "HTTP_ERROR", status });
}
