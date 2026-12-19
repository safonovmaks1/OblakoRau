import pg from "pg";
import { loadConfig } from "./config.js";
import { createApp } from "./app.js";

const config = loadConfig();
if (!config.databaseUrl) {
  throw new Error("DATABASE_URL не задан. Скопируйте .env.example и укажите подключение к PostgreSQL.");
}

const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: Number(process.env.DB_POOL_MAX || 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  statement_timeout: 10_000,
  application_name: "aurel-commerce-api"
});
pool.on("error", (error) => console.error(JSON.stringify({ level: "error", event: "postgres_pool_error", message: error.message })));

const server = createApp({ pool, config });
server.listen(config.port, config.host, () => {
  console.log(JSON.stringify({ level: "info", event: "api_started", host: config.host, port: config.port, env: config.nodeEnv }));
});

async function shutdown(signal) {
  console.log(JSON.stringify({ level: "info", event: "shutdown", signal }));
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
