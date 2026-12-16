const SENSITIVE_KEY_PATTERN =
  /(api[_-]?key|secret|password|token|authorization|cookie|session|credential)/i;

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = "[REDACTED]";
    } else if (typeof value === "string" && value.length > 200) {
      clean[key] = `${value.slice(0, 120)}...[truncated]`;
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export function logInfo(event: string, meta?: Record<string, unknown>): void {
  const payload = {
    level: "info",
    timestamp: new Date().toISOString(),
    event,
    ...sanitizeMeta(meta),
  };
  console.info(JSON.stringify(payload));
}

export function logWarn(event: string, meta?: Record<string, unknown>): void {
  const payload = {
    level: "warn",
    timestamp: new Date().toISOString(),
    event,
    ...sanitizeMeta(meta),
  };
  console.warn(JSON.stringify(payload));
}

export function logError(event: string, meta?: Record<string, unknown>): void {
  const payload = {
    level: "error",
    timestamp: new Date().toISOString(),
    event,
    ...sanitizeMeta(meta),
  };
  console.error(JSON.stringify(payload));
}
