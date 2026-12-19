import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";
import { hashPassword } from "../src/auth.js";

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


test("guest order lifecycle is idempotent and restores stock once", { skip: !enabled }, async () => {
  const config = loadConfig();
  const pool = new pg.Pool({ connectionString: config.databaseUrl });
  const variant = await pool.query(
    "SELECT id,stock_quantity FROM product_variants WHERE is_active=TRUE AND stock_quantity>0 AND allow_backorder=FALSE ORDER BY created_at LIMIT 1"
  );
  assert.ok(variant.rows[0], "demo catalog must include an in-stock variant");
  const variantId = variant.rows[0].id;
  const stockBefore = Number(variant.rows[0].stock_quantity);
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/api/v1";
  let cookie = "";
  try {
    const cartResponse = await fetch(base + "/cart");
    cookie = String(cartResponse.headers.get("set-cookie") || "").split(";")[0];
    assert.match(cookie, /^aurel_cart=/);

    const add = await fetch(base + "/cart/items", {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ variantId, quantity: 1 })
    });
    assert.equal(add.status, 200);

    const idempotencyKey = globalThis.crypto.randomUUID();
    const create = await fetch(base + "/orders", {
      method: "POST",
      headers: { "content-type": "application/json", cookie, "idempotency-key": idempotencyKey },
      body: JSON.stringify({
        customer: { name: "Тестовый покупатель", email: "guest-db@example.com", phone: "+79990000000" },
        consent: true,
        delivery: { method: "Самовывоз", address: "Санкт-Петербург, Тестовая улица, 1" }
      })
    });
    assert.equal(create.status, 201);
    const created = await create.json();
    assert.ok(created.order.id);
    assert.equal(Number(created.order.totalKopecks) > 0, true);

    const stockAfterOrder = await pool.query("SELECT stock_quantity FROM product_variants WHERE id=$1", [variantId]);
    assert.equal(Number(stockAfterOrder.rows[0].stock_quantity), stockBefore - 1);

    const detail = await fetch(base + "/orders/" + created.order.id, { headers: { cookie } });
    assert.equal(detail.status, 200);
    const details = await detail.json();
    assert.equal(details.order.items.length, 1);

    const cancel = await fetch(base + "/orders/" + created.order.order_number + "/cancel", {
      method: "POST", headers: { cookie, "content-type": "application/json" }, body: "{}"
    });
    assert.equal(cancel.status, 200);
    assert.equal((await cancel.json()).order.status, "canceled");

    const stockAfterCancel = await pool.query("SELECT stock_quantity FROM product_variants WHERE id=$1", [variantId]);
    assert.equal(Number(stockAfterCancel.rows[0].stock_quantity), stockBefore);

    const cancelAgain = await fetch(base + "/orders/" + created.order.order_number + "/cancel", {
      method: "POST", headers: { cookie, "content-type": "application/json" }, body: "{}"
    });
    assert.equal(cancelAgain.status, 200);
    assert.equal((await cancelAgain.json()).alreadyCanceled, true);

    const retry = await fetch(base + "/orders", {
      method: "POST",
      headers: { "content-type": "application/json", cookie, "idempotency-key": idempotencyKey },
      body: JSON.stringify({
        customer: { name: "Тестовый покупатель", email: "guest-db@example.com", phone: "+79990000000" },
        consent: true,
        delivery: { method: "Самовывоз", address: "Санкт-Петербург, Тестовая улица, 1" }
      })
    });
    assert.equal(retry.status, 200);
    assert.equal((await retry.json()).order.id, created.order.id);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
});


test("registration creates a secure session and merges the guest cart", { skip: !enabled }, async () => {
  const config = loadConfig();
  const pool = new pg.Pool({ connectionString: config.databaseUrl });
  const variant = await pool.query(
    "SELECT id FROM product_variants WHERE is_active=TRUE AND stock_quantity>0 AND allow_backorder=FALSE ORDER BY created_at LIMIT 1"
  );
  assert.ok(variant.rows[0]);
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/api/v1";
  try {
    const cart = await fetch(base + "/cart");
    const guestCookie = String(cart.headers.get("set-cookie") || "").split(";")[0];
    const add = await fetch(base + "/cart/items", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: guestCookie },
      body: JSON.stringify({ variantId: variant.rows[0].id, quantity: 1 })
    });
    assert.equal(add.status, 200);

    const email = "integration-" + globalThis.crypto.randomUUID() + "@example.com";
    const password = "StrongPassword123!";
    const register = await fetch(base + "/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: guestCookie },
      body: JSON.stringify({ name: "Интеграционный тест", email, phone: "+79990000001", password, consent: true })
    });
    assert.equal(register.status, 201);
    const customer = (await register.json()).customer;
    assert.equal(customer.email, email);
    const cookieHeader = String(register.headers.get("set-cookie") || "");
    const sessionMatch = cookieHeader.match(/aurel_session=([^;,]+)/);
    assert.ok(sessionMatch, "registration must set an HttpOnly session cookie");
    const sessionCookie = "aurel_session=" + sessionMatch[1];

    const me = await fetch(base + "/auth/me", { headers: { cookie: sessionCookie } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).customer.id, customer.id);

    const mergedCart = await fetch(base + "/cart", { headers: { cookie: sessionCookie } });
    const merged = await mergedCart.json();
    assert.equal(merged.items.length, 1);
    assert.equal(merged.items[0].variantId, variant.rows[0].id);

    const logout = await fetch(base + "/auth/logout", {
      method: "POST", headers: { cookie: sessionCookie, "content-type": "application/json" }, body: "{}"
    });
    assert.equal(logout.status, 200);
    const login = await fetch(base + "/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    assert.equal(login.status, 200);
    const loginCookie = String(login.headers.get("set-cookie") || "").match(/aurel_session=([^;,]+)/);
    assert.ok(loginCookie);
    const loggedIn = await fetch(base + "/auth/me", { headers: { cookie: "aurel_session=" + loginCookie[1] } });
    assert.equal((await loggedIn.json()).customer.email, email);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
});


test("owner admin API supports dashboard, product management and settings", { skip: !enabled }, async () => {
  const config = loadConfig();
  const pool = new pg.Pool({ connectionString: config.databaseUrl });
  const email = "owner-" + globalThis.crypto.randomUUID() + "@example.com";
  const password = "OwnerSecurePassword123!";
  const passwordHash = await hashPassword(password);
  await pool.query(
    "INSERT INTO customers(email,password_hash,name,role) VALUES($1,$2,$3,'owner')",
    [email,passwordHash,"Владелец магазина"]
  );
  const server = createApp({ pool, config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/api/v1/admin";
  let token = "";
  try {
    const login = await fetch(base + "/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email,password })
    });
    assert.equal(login.status,200);
    token=(await login.json()).token;
    assert.ok(token);
    const headers={ authorization:"Bearer "+token };

    for (const route of ["/overview","/products","/orders","/customers","/reviews","/messages","/subscriptions","/settings"]) {
      const response=await fetch(base+route,{headers});
      assert.equal(response.status,200,route);
    }

    const create=await fetch(base+"/products",{
      method:"POST",
      headers:{...headers,"content-type":"application/json"},
      body:JSON.stringify({
        title:"Admin API test product",sku:"ADMIN-"+globalThis.crypto.randomUUID(),
        brand:"AUREL",description:"Тестовый товар для проверки панели администратора.",
        price:12500,oldPrice:14900,category:"clothing",material:"Хлопок",
        image:"/images/catalog/women.jpg",isActive:true,variants:[{label:"M",stock:4}]
      })
    });
    assert.equal(create.status,201);
    const created=(await create.json()).item;
    assert.equal(created.variants.length,1);

    const update=await fetch(base+"/products/"+created.id,{
      method:"PATCH",
      headers:{...headers,"content-type":"application/json"},
      body:JSON.stringify({price:11900,variants:[{label:"M",stock:5}]})
    });
    assert.equal(update.status,200);
    assert.equal((await update.json()).item.price,11900);

    const archive=await fetch(base+"/products/"+created.id,{method:"DELETE",headers});
    assert.equal(archive.status,200);

    const settings=await fetch(base+"/settings",{
      method:"PUT",
      headers:{...headers,"content-type":"application/json"},
      body:JSON.stringify({storeName:"AUREL Test",email:"owner@example.com",phone:"+79990000000",lowStockThreshold:4})
    });
    assert.equal(settings.status,200);
    assert.equal((await settings.json()).settings.storeName,"AUREL Test");

    const logout=await fetch(base+"/logout",{method:"POST",headers});
    assert.equal(logout.status,200);
    const denied=await fetch(base+"/overview",{headers});
    assert.equal(denied.status,401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
});
