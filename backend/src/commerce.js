import { createHash, randomBytes } from "node:crypto";

const hash = (value) => createHash("sha256").update(value).digest("hex");
const COOKIE = "aurel_cart";
const MAX_QTY = 20;

function readCookie(req, name) {
  const pair = String(req.headers.cookie || "").split(";").map((value) => value.trim()).find((value) => value.startsWith(name + "="));
  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : "";
}

function setGuestCookie(res, token, config) {
  const production = config.nodeEnv === "production";
  res.setHeader("set-cookie", `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=${production ? "None" : "Lax"}; Max-Age=2592000${production ? "; Secure" : ""}`);
}

async function transaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function identity(req, pool) {
  const session = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "") || readCookie(req, "aurel_session");
  if (session) {
    const customer = await pool.query(
      "SELECT c.id, c.email, c.name, c.phone FROM customer_sessions s JOIN customers c ON c.id=s.customer_id WHERE s.token_hash=$1 AND s.expires_at>NOW() AND s.revoked_at IS NULL AND c.is_active=TRUE",
      [hash(session)]
    );
    if (customer.rows[0]) return { customer: customer.rows[0], guest: null };
  }
  return { customer: null, guest: readCookie(req, COOKIE) };
}

async function getCart(client, who, create = true) {
  if (who.customer) {
    let result = await client.query("SELECT id FROM carts WHERE customer_id=$1 FOR UPDATE", [who.customer.id]);
    if (!result.rows[0] && create) {
      result = await client.query("INSERT INTO carts (customer_id) VALUES ($1) ON CONFLICT (customer_id) WHERE customer_id IS NOT NULL DO NOTHING RETURNING id", [who.customer.id]);
      if (!result.rows[0]) result = await client.query("SELECT id FROM carts WHERE customer_id=$1 FOR UPDATE", [who.customer.id]);
    }
    return result.rows[0]?.id || null;
  }
  if (!who.guest) return null;
  let result = await client.query("SELECT id FROM carts WHERE guest_key_hash=$1 FOR UPDATE", [hash(who.guest)]);
  if (!result.rows[0] && create) {
    result = await client.query("INSERT INTO carts (guest_key_hash) VALUES ($1) ON CONFLICT (guest_key_hash) DO NOTHING RETURNING id", [hash(who.guest)]);
    if (!result.rows[0]) result = await client.query("SELECT id FROM carts WHERE guest_key_hash=$1 FOR UPDATE", [hash(who.guest)]);
  }
  return result.rows[0]?.id || null;
}

async function cartPayload(client, cartId) {
  if (!cartId) return { items: [], subtotalKopecks: 0, currency: "RUB" };
  const result = await client.query(
    `SELECT ci.variant_id AS "variantId", ci.quantity, p.id AS "productId", p.title, p.brand, p.sku,
      p.image_url AS image, p.price_kopecks AS "priceKopecks", p.currency,
      pv.label AS variant, pv.stock_quantity-pv.reserved_quantity AS "availableQuantity",
      (p.price_kopecks*ci.quantity)::bigint AS "lineTotalKopecks"
     FROM cart_items ci JOIN product_variants pv ON pv.id=ci.variant_id
     JOIN products p ON p.id=pv.product_id
     WHERE ci.cart_id=$1 AND p.is_active=TRUE AND pv.is_active=TRUE ORDER BY ci.created_at`,
    [cartId]
  );
  return {
    items: result.rows,
    subtotalKopecks: result.rows.reduce((sum, item) => sum + Number(item.lineTotalKopecks), 0),
    currency: "RUB"
  };
}

export async function handleCommerce({ req, res, pool, config, pathname, method, body, json }) {
  const isCommerceRoute = pathname === "/api/v1/cart" || pathname.startsWith("/api/v1/cart/items") ||
    pathname === "/api/v1/favorites" || pathname.startsWith("/api/v1/favorites/") || pathname === "/api/v1/orders" ||
    pathname.startsWith("/api/v1/orders/") || pathname === "/api/v1/contact" || pathname === "/api/v1/reviews" || pathname === "/api/v1/subscriptions";
  if (!isCommerceRoute) return false;
  const who = await identity(req, pool);
  if (!who.customer && !who.guest && (pathname.startsWith("/api/v1/cart") || pathname === "/api/v1/orders")) {
    who.guest = randomBytes(32).toString("base64url");
    setGuestCookie(res, who.guest, config);
  }

  if (pathname === "/api/v1/cart" && method === "GET") {
    const data = await transaction(pool, async (client) => cartPayload(client, await getCart(client, who, false)));
    json(res, 200, data);
    return true;
  }


  if (pathname === "/api/v1/cart" && method === "PUT") {
    if (!Array.isArray(body.items) || body.items.length > 100) {
      json(res, 422, { error: { code: "INVALID_CART", message: "Некорректный список товаров" } });
      return true;
    }
    const result = await transaction(pool, async (client) => {
      const cartId = await getCart(client, who);
      const validated = [];
      const seenVariants = new Set();
      for (const item of body.items) {
        const variantId = String(item.variantId || "");
        const quantity = Number(item.quantity);
        if (!/^[0-9a-f-]{36}$/i.test(variantId) || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY || seenVariants.has(variantId)) {
          return { error: "INVALID_CART_ITEM" };
        }
        seenVariants.add(variantId);
        const variant = await client.query(
          "SELECT stock_quantity-reserved_quantity AS available,allow_backorder FROM product_variants WHERE id=$1 AND is_active=TRUE",
          [variantId]
        );
        if (!variant.rows[0]) return { error: "VARIANT_NOT_FOUND" };
        if (!variant.rows[0].allow_backorder && quantity > Number(variant.rows[0].available)) return { error: "INSUFFICIENT_STOCK" };
        validated.push({ variantId, quantity });
      }
      await client.query("DELETE FROM cart_items WHERE cart_id=$1", [cartId]);
      for (const item of validated) {
        await client.query("INSERT INTO cart_items (cart_id,variant_id,quantity) VALUES ($1,$2,$3)", [cartId,item.variantId,item.quantity]);
      }
      await client.query("UPDATE carts SET updated_at=NOW() WHERE id=$1", [cartId]);
      return cartPayload(client, cartId);
    });
    if (result.error) {
      json(res, result.error === "VARIANT_NOT_FOUND" ? 404 : result.error === "INSUFFICIENT_STOCK" ? 409 : 422, { error: { code: result.error, message: "Не удалось синхронизировать корзину" } });
    } else json(res, 200, result);
    return true;
  }

  if (pathname === "/api/v1/cart" && method === "DELETE") {
    const data = await transaction(pool, async (client) => {
      const cartId = await getCart(client, who, false);
      if (cartId) await client.query("DELETE FROM cart_items WHERE cart_id=$1", [cartId]);
      return cartPayload(client, cartId);
    });
    json(res, 200, data);
    return true;
  }

  if (pathname === "/api/v1/cart/items" && method === "POST") {
    const variantId = String(body.variantId || "");
    const quantity = Number(body.quantity);
    if (!/^[0-9a-f-]{36}$/i.test(variantId) || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) {
      json(res, 422, { error: { code: "INVALID_CART_ITEM", message: "Проверьте вариант товара и количество (1–20)" } });
      return true;
    }
    const data = await transaction(pool, async (client) => {
      const variant = await client.query(
        "SELECT pv.id, pv.stock_quantity-pv.reserved_quantity AS available, pv.allow_backorder FROM product_variants pv JOIN products p ON p.id=pv.product_id WHERE pv.id=$1 AND pv.is_active=TRUE AND p.is_active=TRUE",
        [variantId]
      );
      if (!variant.rows[0]) return { error: "VARIANT_NOT_FOUND" };
      const cartId = await getCart(client, who);
      const current = await client.query("SELECT quantity FROM cart_items WHERE cart_id=$1 AND variant_id=$2 FOR UPDATE", [cartId, variantId]);
      const next = (current.rows[0]?.quantity || 0) + quantity;
      if (next > MAX_QTY || (!variant.rows[0].allow_backorder && next > Number(variant.rows[0].available))) return { error: "INSUFFICIENT_STOCK" };
      await client.query(
        "INSERT INTO cart_items (cart_id, variant_id, quantity) VALUES ($1,$2,$3) ON CONFLICT (cart_id,variant_id) DO UPDATE SET quantity=EXCLUDED.quantity",
        [cartId, variantId, next]
      );
      await client.query("UPDATE carts SET updated_at=NOW() WHERE id=$1", [cartId]);
      return cartPayload(client, cartId);
    });
    if (data.error) {
      json(res, data.error === "VARIANT_NOT_FOUND" ? 404 : 409, { error: { code: data.error, message: data.error === "VARIANT_NOT_FOUND" ? "Вариант товара не найден" : "Недостаточно товара на складе или превышен лимит" } });
    } else json(res, 200, data);
    return true;
  }

  const itemMatch = pathname.match(/^\/api\/v1\/cart\/items\/([a-f0-9-]{36})$/i);
  if (itemMatch && method === "PATCH") {
    const quantity = Number(body.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) {
      json(res, 422, { error: { code: "INVALID_QUANTITY", message: "Количество должно быть от 1 до 20" } });
      return true;
    }
    const data = await transaction(pool, async (client) => {
      const cartId = await getCart(client, who, false);
      if (!cartId) return null;
      const row = await client.query(
        "SELECT pv.stock_quantity-pv.reserved_quantity AS available, pv.allow_backorder FROM cart_items ci JOIN product_variants pv ON pv.id=ci.variant_id WHERE ci.cart_id=$1 AND ci.variant_id=$2 FOR UPDATE",
        [cartId, itemMatch[1]]
      );
      if (!row.rows[0]) return null;
      if (!row.rows[0].allow_backorder && quantity > Number(row.rows[0].available)) return { error: "INSUFFICIENT_STOCK" };
      await client.query("UPDATE cart_items SET quantity=$3 WHERE cart_id=$1 AND variant_id=$2", [cartId, itemMatch[1], quantity]);
      return cartPayload(client, cartId);
    });
    if (!data) json(res, 404, { error: { code: "CART_ITEM_NOT_FOUND", message: "Позиция не найдена" } });
    else if (data.error) json(res, 409, { error: { code: data.error, message: "Недостаточно товара на складе" } });
    else json(res, 200, data);
    return true;
  }

  if (itemMatch && method === "DELETE") {
    const data = await transaction(pool, async (client) => {
      const cartId = await getCart(client, who, false);
      if (cartId) await client.query("DELETE FROM cart_items WHERE cart_id=$1 AND variant_id=$2", [cartId, itemMatch[1]]);
      return cartPayload(client, cartId);
    });
    json(res, 200, data);
    return true;
  }

  if (pathname === "/api/v1/favorites" && method === "GET") {
    if (!who.customer) {
      json(res, 401, { error: { code: "AUTH_REQUIRED", message: "Войдите, чтобы просмотреть избранное" } });
      return true;
    }
    const result = await pool.query(
      "SELECT p.id, p.title, p.brand, p.price_kopecks AS \"priceKopecks\", p.image_url AS image FROM favorites f JOIN products p ON p.id=f.product_id WHERE f.customer_id=$1 AND p.is_active=TRUE ORDER BY f.created_at DESC",
      [who.customer.id]
    );
    json(res, 200, { items: result.rows });
    return true;
  }

  if (pathname === "/api/v1/favorites" && method === "POST") {
    if (!who.customer) {
      json(res, 401, { error: { code: "AUTH_REQUIRED", message: "Войдите, чтобы управлять избранным" } });
      return true;
    }
    const productId = String(body.productId || "");
    if (!/^[0-9a-f-]{36}$/i.test(productId)) {
      json(res, 422, { error: { code: "INVALID_PRODUCT", message: "Некорректный товар" } });
      return true;
    }
    const result = await pool.query(
      "INSERT INTO favorites (customer_id, product_id) SELECT $1,id FROM products WHERE id=$2 AND is_active=TRUE ON CONFLICT DO NOTHING RETURNING product_id",
      [who.customer.id, productId]
    );
    if (!result.rowCount) {
      const exists = await pool.query("SELECT 1 FROM products WHERE id=$1 AND is_active=TRUE", [productId]);
      if (!exists.rowCount) {
        json(res, 404, { error: { code: "PRODUCT_NOT_FOUND", message: "Товар не найден" } });
        return true;
      }
    }
    json(res, 200, { ok: true });
    return true;
  }

  const favoriteMatch = pathname.match(/^\/api\/v1\/favorites\/([a-f0-9-]{36})$/i);
  if (favoriteMatch && method === "DELETE") {
    if (!who.customer) {
      json(res, 401, { error: { code: "AUTH_REQUIRED", message: "Войдите, чтобы управлять избранным" } });
      return true;
    }
    await pool.query("DELETE FROM favorites WHERE customer_id=$1 AND product_id=$2", [who.customer.id, favoriteMatch[1]]);
    json(res, 200, { ok: true });
    return true;
  }


  if (pathname === "/api/v1/contact" && method === "POST") {
    const name=String(body.name||"").trim(),email=String(body.email||"").trim().toLowerCase();
    const phone=String(body.phone||"").trim(),subject=String(body.subject||"").trim(),message=String(body.message||"").trim();
    if(name.length<2||name.length>120||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||message.length<10||message.length>5000||phone.length>32){
      json(res,422,{error:{code:"INVALID_CONTACT",message:"Проверьте имя, email и текст обращения"}});
      return true;
    }
    const result=await pool.query(
      "INSERT INTO contact_messages(name,email,phone,subject,message) VALUES($1,$2,$3,$4,$5) RETURNING id",
      [name,email,phone,subject,message]
    );
    json(res,201,{ok:true,id:result.rows[0].id});
    return true;
  }

  if (pathname === "/api/v1/reviews" && method === "POST") {
    const name=String(body.name||who.customer?.name||"").trim();
    const title=String(body.title||"").trim(),review=String(body.text||body.body||"").trim();
    const rating=Number(body.rating),productId=body.productId?String(body.productId):null;
    if(name.length<2||name.length>120||!Number.isInteger(rating)||rating<1||rating>5||review.length<10||review.length>3000||title.length>120||
      (productId&&!/^[0-9a-f-]{36}$/i.test(productId))){
      json(res,422,{error:{code:"INVALID_REVIEW",message:"Проверьте имя, оценку и текст отзыва"}});
      return true;
    }
    if(productId){
      const product=await pool.query("SELECT 1 FROM products WHERE id=$1 AND is_active=TRUE",[productId]);
      if(!product.rowCount){json(res,404,{error:{code:"PRODUCT_NOT_FOUND",message:"Товар не найден"}});return true;}
    }
    const result=await pool.query(
      "INSERT INTO reviews(customer_id,product_id,customer_name,rating,title,body) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,status",
      [who.customer?.id||null,productId,name,rating,title,review]
    );
    json(res,201,{ok:true,review:result.rows[0]});
    return true;
  }

  if (pathname === "/api/v1/subscriptions" && method === "POST") {
    const email=String(body.email||"").trim().toLowerCase();
    const format=String(body.format||"all").trim().slice(0,40);
    const news=body.news===undefined?true:Boolean(body.news);
    if(body.consent!==true){json(res,422,{error:{code:"CONSENT_REQUIRED",message:"Подтвердите согласие на обработку персональных данных"}});return true;}
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254){
      json(res,422,{error:{code:"INVALID_EMAIL",message:"Укажите корректный email"}});
      return true;
    }
    await pool.query(
      `INSERT INTO subscriptions(email,format,news,status,personal_data_consent_at,personal_data_consent_version) VALUES($1,$2,$3,'active',NOW(),$4)
       ON CONFLICT(email) DO UPDATE SET format=EXCLUDED.format,news=EXCLUDED.news,status='active',personal_data_consent_at=NOW(),personal_data_consent_version=EXCLUDED.personal_data_consent_version,updated_at=NOW()`,
      [email,format,news,config.consentPolicyVersion]
    );
    json(res,201,{ok:true});
    return true;
  }

  if (pathname === "/api/v1/orders" && method === "POST") {
    if (!who.customer && !who.guest) {
      json(res, 401, { error: { code: "GUEST_SESSION_REQUIRED", message: "Обновите корзину и повторите оформление" } });
      return true;
    }
    const name = String(body.customer?.name || who.customer?.name || "").trim();
    const email = String(body.customer?.email || who.customer?.email || "").trim().toLowerCase();
    const phone = String(body.customer?.phone || who.customer?.phone || "").trim();
    const address = String(body.delivery?.address || "").trim();
    const deliveryMethod = String(body.delivery?.method || "manual").trim();
    const idempotencyKey = String(req.headers["idempotency-key"] || body.idempotencyKey || "").trim();
    if (body.consent !== true) {
      json(res, 422, { error: { code: "CONSENT_REQUIRED", message: "Подтвердите согласие на обработку персональных данных" } });
      return true;
    }
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.length < 5 || address.length < 5 || deliveryMethod.length < 1 || deliveryMethod.length > 80 || !/^[a-z0-9_-]{16,128}$/i.test(idempotencyKey)) {
      json(res, 422, { error: { code: "INVALID_ORDER", message: "Проверьте контактные данные, адрес доставки и ключ запроса" } });
      return true;
    }
    const order = await transaction(pool, async (client) => {
      const cartId = await getCart(client, who, false);
      const existing = who.customer
        ? await client.query("SELECT id, order_number, status, payment_status, total_kopecks AS \"totalKopecks\" FROM orders WHERE customer_id=$1 AND idempotency_key=$2", [who.customer.id, idempotencyKey])
        : await client.query("SELECT id, order_number, status, payment_status, total_kopecks AS \"totalKopecks\" FROM orders WHERE guest_key_hash=$1 AND idempotency_key=$2", [hash(who.guest), idempotencyKey]);
      if (existing.rows[0]) return { existing: true, order: existing.rows[0] };
      if (!cartId) return { error: "CART_EMPTY" };
      const lines = await client.query(
        `SELECT ci.variant_id, ci.quantity, pv.sku AS variant_sku, pv.label, pv.stock_quantity, pv.reserved_quantity, pv.allow_backorder,
          p.id AS product_id, p.sku, p.title, p.price_kopecks
         FROM cart_items ci JOIN product_variants pv ON pv.id=ci.variant_id
         JOIN products p ON p.id=pv.product_id
         WHERE ci.cart_id=$1 AND pv.is_active=TRUE AND p.is_active=TRUE
         ORDER BY pv.id FOR UPDATE OF pv`,
        [cartId]
      );
      if (!lines.rowCount) return { error: "CART_EMPTY" };
      let subtotal = 0;
      for (const line of lines.rows) {
        const available = Number(line.stock_quantity) - Number(line.reserved_quantity);
        if (!line.allow_backorder && available < line.quantity) return { error: "INSUFFICIENT_STOCK" };
        subtotal += Number(line.price_kopecks) * line.quantity;
      }
      if (!Number.isSafeInteger(subtotal) || subtotal < 1) return { error: "INVALID_TOTAL" };
      const inserted = await client.query(
        `INSERT INTO orders (customer_id,guest_key_hash,status,payment_status,currency,subtotal_kopecks,delivery_kopecks,discount_kopecks,total_kopecks,customer_snapshot,delivery_snapshot,idempotency_key,personal_data_consent_at,personal_data_consent_version)
         VALUES ($1,$2,'pending','unpaid','RUB',$3,0,0,$3,$4::jsonb,$5::jsonb,$6,NOW(),$7)
         RETURNING id,order_number,status,payment_status,total_kopecks AS "totalKopecks",created_at AS "createdAt"`,
        [who.customer?.id || null, who.customer ? null : hash(who.guest), subtotal, JSON.stringify({ name, email, phone }), JSON.stringify({ method: deliveryMethod, address }), idempotencyKey, config.consentPolicyVersion]
      );
      const created = inserted.rows[0];
      for (const line of lines.rows) {
        if (!line.allow_backorder) {
          await client.query("UPDATE product_variants SET stock_quantity=stock_quantity-$2, updated_at=NOW() WHERE id=$1 AND stock_quantity-reserved_quantity >= $2", [line.variant_id, line.quantity]);
        }
        await client.query(
          `INSERT INTO order_items (order_id,product_id,variant_id,sku_snapshot,title_snapshot,variant_snapshot,unit_price_kopecks,quantity,line_total_kopecks,stock_deducted)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [created.id,line.product_id,line.variant_id,line.variant_sku || line.sku,line.title,line.label,line.price_kopecks,line.quantity,Number(line.price_kopecks)*line.quantity,!line.allow_backorder]
        );
      }
      await client.query("DELETE FROM cart_items WHERE cart_id=$1", [cartId]);
      await client.query("INSERT INTO audit_logs (actor_id,action,entity_type,entity_id) VALUES ($1,'order.created','order',$2)", [who.customer?.id || null,created.id]);
      return { existing: false, order: created };
    });
    if (order.error) {
      const status = order.error === "CART_EMPTY" ? 409 : order.error === "INSUFFICIENT_STOCK" ? 409 : 422;
      json(res, status, { error: { code: order.error, message: order.error === "CART_EMPTY" ? "Корзина пуста" : order.error === "INSUFFICIENT_STOCK" ? "Недостаточно товара на складе" : "Не удалось рассчитать заказ" } });
    } else json(res, order.existing ? 200 : 201, order);
    return true;
  }


  const cancelMatch = pathname.match(/^\/api\/v1\/orders\/([a-f0-9-]{36}|[0-9]{1,20})\/cancel$/i);
  if (cancelMatch && method === "POST") {
    if (!who.customer && !who.guest) {
      json(res, 401, { error: { code: "AUTH_REQUIRED", message: "Требуется сессия заказа" } });
      return true;
    }
    const result = await transaction(pool, async (client) => {
      const found = await client.query(
        "SELECT id, order_number, status, payment_status, stock_released_at FROM orders WHERE (id::text=$1 OR order_number::text=$1) AND (customer_id=$2 OR guest_key_hash=$3) FOR UPDATE",
        [cancelMatch[1], who.customer?.id || null, who.customer ? null : hash(who.guest)]
      );
      const order = found.rows[0];
      if (!order) return { error: "ORDER_NOT_FOUND" };
      if (order.status === "canceled") return { order, alreadyCanceled: true };
      if (order.status !== "pending" || order.payment_status !== "unpaid") return { error: "ORDER_NOT_CANCELLABLE" };
      if (!order.stock_released_at) {
        const items = await client.query(
          "SELECT variant_id, quantity FROM order_items WHERE order_id=$1 AND stock_deducted=TRUE AND variant_id IS NOT NULL",
          [order.id]
        );
        for (const item of items.rows) {
          await client.query("UPDATE product_variants SET stock_quantity=stock_quantity+$2, updated_at=NOW() WHERE id=$1", [item.variant_id,item.quantity]);
        }
      }
      const updated = await client.query(
        "UPDATE orders SET status='canceled', stock_released_at=COALESCE(stock_released_at,NOW()), updated_at=NOW() WHERE id=$1 RETURNING id, order_number, status, payment_status",
        [order.id]
      );
      await client.query("INSERT INTO audit_logs (actor_id,action,entity_type,entity_id) VALUES ($1,'order.canceled','order',$2)", [who.customer?.id || null,order.id]);
      return { order: updated.rows[0], alreadyCanceled: false };
    });
    if (result.error) {
      json(res, result.error === "ORDER_NOT_FOUND" ? 404 : 409, { error: { code: result.error, message: result.error === "ORDER_NOT_FOUND" ? "Заказ не найден" : "Этот заказ уже нельзя отменить" } });
    } else json(res, 200, result);
    return true;
  }


  const orderMatch = pathname.match(/^\/api\/v1\/orders\/([a-f0-9-]{36}|[0-9]{1,20})$/i);
  if (orderMatch && method === "GET") {
    if (!who.customer && !who.guest) {
      json(res, 401, { error: { code: "AUTH_REQUIRED", message: "Требуется сессия заказа" } });
      return true;
    }
    const result = await pool.query(
      `SELECT o.id, o.order_number AS number, o.status, o.payment_status AS "paymentStatus",
        (o.total_kopecks/100.0)::float8 AS total, o.currency, o.created_at AS "createdAt",
        o.customer_snapshot || jsonb_build_object('address',o.delivery_snapshot->>'address','delivery',o.delivery_snapshot->>'method') AS customer,
        COALESCE(items.items,'[]'::jsonb) AS items
       FROM orders o
       LEFT JOIN LATERAL (
         SELECT jsonb_agg(jsonb_build_object(
           'productId',oi.product_id,'variantId',oi.variant_id,'sku',oi.sku_snapshot,
           'title',oi.title_snapshot,'variant',oi.variant_snapshot,'quantity',oi.quantity,
           'price',(oi.unit_price_kopecks/100.0)::float8,
           'total',(oi.line_total_kopecks/100.0)::float8
         ) ORDER BY oi.id) AS items
         FROM order_items oi WHERE oi.order_id=o.id
       ) items ON TRUE
       WHERE (o.id::text=$1 OR o.order_number::text=$1) AND (o.customer_id=$2 OR o.guest_key_hash=$3)`,
      [orderMatch[1],who.customer?.id || null,who.customer ? null : hash(who.guest)]
    );
    if (!result.rows[0]) json(res, 404, { error: { code: "ORDER_NOT_FOUND", message: "Заказ не найден" } });
    else json(res, 200, { order: result.rows[0] });
    return true;
  }

  if (pathname === "/api/v1/orders" && method === "GET") {
    if (!who.customer && !who.guest) {
      json(res, 401, { error: { code: "AUTH_REQUIRED", message: "Требуется сессия заказа" } });
      return true;
    }
    const result = await pool.query(
      `SELECT o.id, o.order_number AS number, o.status, o.payment_status AS "paymentStatus",
        (o.total_kopecks/100.0)::float8 AS total, o.currency, o.created_at AS "createdAt",
        o.customer_snapshot || jsonb_build_object('address',o.delivery_snapshot->>'address','delivery',o.delivery_snapshot->>'method') AS customer,
        COALESCE(items.items,'[]'::jsonb) AS items
       FROM orders o
       LEFT JOIN LATERAL (
         SELECT jsonb_agg(jsonb_build_object(
           'productId',oi.product_id,'variantId',oi.variant_id,'sku',oi.sku_snapshot,
           'title',oi.title_snapshot,'variant',oi.variant_snapshot,'quantity',oi.quantity,
           'price',(oi.unit_price_kopecks/100.0)::float8,
           'total',(oi.line_total_kopecks/100.0)::float8
         ) ORDER BY oi.id) AS items
         FROM order_items oi WHERE oi.order_id=o.id
       ) items ON TRUE
       WHERE (o.customer_id=$1 OR o.guest_key_hash=$2) ORDER BY o.created_at DESC LIMIT 100`,
      [who.customer?.id || null,who.customer ? null : hash(who.guest)]
    );
    json(res, 200, { items: result.rows });
    return true;
  }

  return false;
}
