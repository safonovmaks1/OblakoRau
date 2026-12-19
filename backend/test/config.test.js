import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../src/config.js";

test("loads Russia-first defaults", () => {
  const config = loadConfig({});
  assert.equal(config.locale, "ru-RU");
  assert.equal(config.currency, "RUB");
  assert.equal(config.timezone, "Europe/Moscow");
  assert.equal(config.consentPolicyVersion, "ru-privacy-v1");
  assert.deepEqual(config.corsOrigins, ["http://localhost:5173", "http://127.0.0.1:5173"]);
});

test("requires database and explicit CORS origins in production", () => {
  assert.throws(() => loadConfig({ NODE_ENV: "production" }), /DATABASE_URL/);
  assert.throws(() => loadConfig({ NODE_ENV: "production", DATABASE_URL: "postgres://localhost/shop" }), /CORS_ORIGINS/);
});

test("rejects invalid port", () => {
  assert.throws(() => loadConfig({ API_PORT: "70000" }), /API_PORT/);
});
