const SAFE_HTTP_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const SENSITIVE_KEY_PATTERNS = [
  "token",
  "accesstoken",
  "access_token",
  "recoverycode",
  "recovery_code",
  "password",
  "authorization",
  "cookie",
  "chronology",
  "phone",
  "ip",
  "x-forwarded-for",
  "user-agent",
  "secret",
];

/**
 * Validates Origin/Referer header on state-changing requests to mitigate CSRF.
 */
export function verifyOriginHeader(
  request: Request,
  allowedAppUrl: string,
): boolean {
  if (SAFE_HTTP_METHODS.has(request.method.toUpperCase())) {
    return true;
  }

  let expectedOrigin: string;
  try {
    expectedOrigin = new URL(allowedAppUrl).origin;
  } catch {
    return false;
  }

  const originHeader = request.headers.get("origin");
  if (originHeader) {
    try {
      return new URL(originHeader).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  const refererHeader = request.headers.get("referer");
  if (refererHeader) {
    try {
      return new URL(refererHeader).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  return false;
}

function isSensitiveKey(key: string): boolean {
  const normalized = key.trim().toLowerCase();
  return SENSITIVE_KEY_PATTERNS.some((pattern) => normalized.includes(pattern));
}

/**
 * Recursively redacts sensitive fields from objects before structured logging.
 */
export function redactSensitiveObject(
  input: unknown,
  seen: WeakSet<object> = new WeakSet(),
): unknown {
  if (input === null || input === undefined) {
    return input;
  }
  if (typeof input !== "object") {
    return input;
  }
  if (input instanceof Date) {
    return input.toISOString();
  }
  if (seen.has(input)) {
    return "[CIRCULAR]";
  }
  seen.add(input);

  if (Array.isArray(input)) {
    return input.map((item) => redactSensitiveObject(item, seen));
  }

  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (isSensitiveKey(key)) {
      output[key] = "[REDACTED]";
    } else {
      output[key] = redactSensitiveObject(value, seen);
    }
  }
  return output;
}
