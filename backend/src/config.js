const DEFAULTS = {
  nodeEnv: "development",
  port: 3001,
  host: "0.0.0.0",
  timezone: "Europe/Moscow",
  bodyLimitBytes: 1024 * 1024,
  locale: "ru-RU",
  currency: "RUB",
  corsOrigins: ["http://localhost:5173"],
  bodyLimitBytes: 1024 * 1024,
  rateLimitWindowMs: 60_000,
  rateLimitMax: 120
};

export function loadConfig(env = process.env) {
  const port = Number(env.API_PORT ?? DEFAULTS.port);
  const bodyLimitBytes = Number(env.API_BODY_LIMIT_BYTES ?? DEFAULTS.bodyLimitBytes);
  const rateLimitWindowMs = Number(env.API_RATE_LIMIT_WINDOW_MS ?? DEFAULTS.rateLimitWindowMs);
  const rateLimitMax = Number(env.API_RATE_LIMIT_MAX ?? DEFAULTS.rateLimitMax);
  const bodyLimitBytes = Number(env.API_BODY_LIMIT_BYTES ?? DEFAULTS.bodyLimitBytes);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("API_PORT должен быть числом от 1 до 65535");
  if (!Number.isSafeInteger(bodyLimitBytes) || bodyLimitBytes < 1024) throw new Error("Некорректный API_BODY_LIMIT_BYTES");
  if (!Number.isSafeInteger(rateLimitWindowMs) || rateLimitWindowMs < 1000) throw new Error("Некорректный API_RATE_LIMIT_WINDOW_MS");
  if (!Number.isSafeInteger(rateLimitMax) || rateLimitMax < 1) throw new Error("Некорректный API_RATE_LIMIT_MAX");
  if (!Number.isSafeInteger(bodyLimitBytes) || bodyLimitBytes < 1024) throw new Error("Некорректный API_BODY_LIMIT_BYTES");

  const databaseUrl = env.DATABASE_URL || "";
  if (env.NODE_ENV === "production" && !databaseUrl) throw new Error("DATABASE_URL обязателен в production");
  if (env.NODE_ENV === "production" && !env.CORS_ORIGINS) throw new Error("CORS_ORIGINS обязателен в production");

  return Object.freeze({
    ...DEFAULTS,
    nodeEnv: env.NODE_ENV || DEFAULTS.nodeEnv,
    port,
    host: env.API_HOST || DEFAULTS.host,
    databaseUrl,
    corsOrigins: (env.CORS_ORIGINS || DEFAULTS.corsOrigins.join(",")).split(",").map((value) => value.trim()).filter(Boolean),
    bodyLimitBytes,
    rateLimitWindowMs,
    rateLimitMax
  });
}
