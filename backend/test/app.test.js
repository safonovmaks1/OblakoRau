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


test("auth endpoints expose anonymous session state and revoke safely", async () => {
  const calls = [];
  const pool = { query: async (sql, values = []) => {
    calls.push({ sql, values });
    return { rows: [], rowCount: 0 };
  } };
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = "http://127.0.0.1:" + server.address().port + "/api/v1/auth";
    const me = await fetch(base + "/me");
    assert.equal(me.status, 200);
    assert.deepEqual(await me.json(), { customer: null });

    const logout = await fetch(base + "/logout", { method: "POST" });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get("set-cookie"), /HttpOnly/);
    assert.ok(calls.length === 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("registration validates input before touching the database", async () => {
  const pool = { query: async () => { throw new Error("Database must not be called"); } };
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "wrong", password: "short", name: "A", consent: true })
    });
    assert.equal(response.status, 422);
    assert.equal((await response.json()).error.code, "INVALID_EMAIL");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("malformed JSON is rejected with a client error", async () => {
  const pool = { query: async () => ({ rows: [], rowCount: 0 }) };
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{invalid"
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, "REQUEST_ERROR");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});


test("guest cart initializes a secure opaque cart cookie", async () => {
  const pool = {
    query: async () => ({ rows: [], rowCount: 0 }),
    connect: async () => ({
      query: async (sql) => {
        if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [], rowCount: 0 };
        return { rows: [], rowCount: 0 };
      },
      release() {}
    })
  };
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/cart");
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { items: [], subtotalKopecks: 0, currency: "RUB" });
    assert.match(response.headers.get("set-cookie"), /HttpOnly/);
    assert.match(response.headers.get("set-cookie"), /aurel_cart=/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("guest order creation validates required customer data", async () => {
  const pool = { query: async () => ({ rows: [], rowCount: 0 }) };
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ consent: true, delivery: { address: "Санкт-Петербург" } })
    });
    assert.equal(response.status, 422);
    assert.equal((await response.json()).error.code, "INVALID_ORDER");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});


test("order cancellation cannot access orders from another guest session", async () => {
  const pool = { query: async () => ({ rows: [], rowCount: 0 }), connect: async () => ({ query: async () => ({ rows: [], rowCount: 0 }), release() {} }) };
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/orders/00000000-0000-4000-8000-000000000001/cancel", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}"
    });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, "AUTH_REQUIRED");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});


test("guest checkout creates an opaque guest session and reaches cart validation", async () => {
  const pool = {
    query: async () => ({ rows: [], rowCount: 0 }),
    connect: async () => ({
      query: async (sql) => {
        if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [], rowCount: 0 };
        return { rows: [], rowCount: 0 };
      },
      release() {}
    })
  };
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/orders", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "test-guest-order-key-001" },
      body: JSON.stringify({
        customer: { name: "Покупатель", email: "guest@example.com", phone: "+79990000000" },
        consent: true,
        delivery: { method: "Курьерская доставка (демо)", address: "Москва, Тестовая улица, 1" }
      })
    });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error.code, "CART_EMPTY");
    assert.match(response.headers.get("set-cookie"), /aurel_cart=/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("public contact, review and subscription routes persist validated payloads", async () => {
  const calls = [];
  const pool = {
    query: async (sql, values = []) => {
      calls.push({ sql, values });
      if (sql.includes("INSERT INTO contact_messages")) return { rows: [{ id: "00000000-0000-4000-8000-000000000001" }], rowCount: 1 };
      if (sql.includes("INSERT INTO reviews")) return { rows: [{ id: "00000000-0000-4000-8000-000000000002", status: "moderation" }], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    }
  };
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = "http://127.0.0.1:" + server.address().port + "/api/v1";
    const contact = await fetch(base + "/contact", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Тестовый клиент", email: "contact@example.com", message: "Тестовое сообщение для проверки формы." })
    });
    assert.equal(contact.status, 201);
    const review = await fetch(base + "/reviews", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Тестовый клиент", rating: 5, text: "Тестовый отзыв для проверки модерации." })
    });
    assert.equal(review.status, 201);
    const subscription = await fetch(base + "/subscriptions", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "newsletter@example.com", format: "all", news: true, consent: true })
    });
    assert.equal(subscription.status, 201);
    assert.equal(calls.length, 3);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
