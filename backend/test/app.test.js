import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";

const config = {
  nodeEnv: "test", locale: "ru-RU", currency: "RUB", timezone: "Europe/Moscow",
  corsOrigins: ["http://localhost:5173"], rateLimitWindowMs: 60_000, rateLimitMax: 20
};

test("health endpoint checks PostgreSQL and returns service metadata", async () => {
  const calls = [];
  const pool = { query: async (sql) => { calls.push(sql); return { rows: [{ "?column?": 1 }], rowCount: 1 }; } };
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/health");
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.currency, "RUB");
    assert.deepEqual(calls, ["SELECT 1"]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("catalog endpoint uses parameterized SQL and bounded pagination", async () => {
  const calls = [];
  const pool = { query: async (sql, values = []) => {
    calls.push({ sql, values });
    if (sql.startsWith("SELECT COUNT")) return { rows: [{ total: 0 }], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  } };
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/products?q=test&limit=1000&offset=0");
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.limit, 100);
    assert.equal(body.total, 0);
    assert.equal(calls.length, 2);
    assert.ok(calls.every((call) => call.values.length > 0));
    assert.ok(calls.every((call) => !call.sql.includes("test")));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
