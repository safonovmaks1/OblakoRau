import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";

const enabled = Boolean(process.env.DATABASE_URL);

test("PostgreSQL seeded catalog returns product variants and metadata", { skip: !enabled }, async () => {
  const config = loadConfig();
  const pool = new pg.Pool({ connectionString: config.databaseUrl });
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/products?limit=1");
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.ok(payload.total > 0);
    assert.ok(Array.isArray(payload.items[0].variants));
    assert.ok(payload.items[0].variants.length > 0);
    assert.equal(typeof payload.items[0].price, "number");
    assert.equal(payload.items[0].currency, "RUB");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
});
