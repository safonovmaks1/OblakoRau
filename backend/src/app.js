import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { handleAuth } from "./auth.js";
import { handleCommerce } from "./commerce.js";
import { handleAdmin } from "./admin.js";

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  res.end(body);
}

async function readJsonBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      const error = new Error("Тело запроса слишком большое");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    return parsed;
  } catch {
    const error = new Error("Некорректный JSON");
    error.statusCode = 400;
    throw error;
  }
}

function parseLimit(value, fallback, max) {
  const parsed = Number.parseInt(value || "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
}

export function createApp({ pool, config }) {
  if (!pool || typeof pool.query !== "function") throw new Error("Для API требуется PostgreSQL pool");
  const windows = new Map();

  const handler = async (req, res) => {
    const requestId = randomUUID();
    res.setHeader("x-request-id", requestId);
    res.setHeader("x-frame-options", "DENY");
    res.setHeader("referrer-policy", "no-referrer");
    res.setHeader("permissions-policy", "camera=(), microphone=(), geolocation=()");
    const origin = req.headers.origin;
    if (origin && config.corsOrigins.includes(origin)) {
      res.setHeader("access-control-allow-origin", origin);
      res.setHeader("vary", "Origin");
      res.setHeader("access-control-allow-headers", "authorization, content-type, idempotency-key");
      res.setHeader("access-control-allow-methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
      res.setHeader("access-control-allow-credentials", "true");
    } else if (origin) {
      return json(res, 403, { error: { code: "ORIGIN_NOT_ALLOWED", message: "Источник запроса не разрешён" }, requestId });
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }

    const now = Date.now();
    const ip = req.socket.remoteAddress || "unknown";
    const bucket = windows.get(ip) || { start: now, count: 0 };
    if (now - bucket.start >= config.rateLimitWindowMs) {
      bucket.start = now;
      bucket.count = 0;
    }
    bucket.count += 1;
    windows.set(ip, bucket);
    if (bucket.count > config.rateLimitMax) {
      res.setHeader("retry-after", String(Math.ceil((bucket.start + config.rateLimitWindowMs - now) / 1000)));
      return json(res, 429, { error: { code: "RATE_LIMITED", message: "Слишком много запросов. Повторите позже." }, requestId });
    }
    if (windows.size > 5000) {
      for (const [key, value] of windows) if (now - value.start > config.rateLimitWindowMs * 2) windows.delete(key);
    }

    try {
      const url = new URL(req.url || "/", "http://localhost");
      const body = ["POST", "PUT", "PATCH"].includes(req.method) ? await readJsonBody(req, config.bodyLimitBytes) : {};
      const authHandled = await handleAuth({ req, res, pool, config, pathname: url.pathname, method: req.method, body, json });
      if (authHandled) return;
      const adminHandled = await handleAdmin({ req, res, pool, pathname: url.pathname, method: req.method, body, json });
      if (adminHandled) return;
      const commerceHandled = await handleCommerce({ req, res, pool, config, pathname: url.pathname, method: req.method, body, json });
      if (commerceHandled) return;
      if (url.pathname === "/api/v1/health" && req.method === "GET") {
        await pool.query("SELECT 1");
        return json(res, 200, { ok: true, service: "aurel-commerce-api", mode: config.nodeEnv, locale: config.locale, currency: config.currency, timezone: config.timezone });
      }
      if (url.pathname === "/api/v1/categories" && req.method === "GET") {
        const result = await pool.query(
          "SELECT id, slug, name, parent_id AS \"parentId\", sort_order AS \"sortOrder\" FROM categories WHERE is_active = TRUE ORDER BY sort_order, name"
        );
        return json(res, 200, { items: result.rows });
      }
      if (url.pathname === "/api/v1/products" && req.method === "GET") {
        const limit = parseLimit(url.searchParams.get("limit"), 24, 100);
        const offset = parseLimit(url.searchParams.get("offset"), 0, 100000);
        const values = [];
        const where = ["p.is_active = TRUE"];
        const q = (url.searchParams.get("q") || "").trim().slice(0, 120);
        const category = (url.searchParams.get("category") || "").trim().slice(0, 80);
        if (q) {
          values.push("%" + q + "%");
          where.push("(p.title ILIKE $" + values.length + " OR p.brand ILIKE $" + values.length + " OR p.sku ILIKE $" + values.length + ")");
        }
        if (category) {
          values.push(category);
          where.push("(c.slug = $" + values.length + " OR c.id::text = $" + values.length + ")");
        }
        const filter = where.join(" AND ");
        const count = await pool.query(
          "SELECT COUNT(*)::int AS total FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE " + filter,
          values
        );
        values.push(limit, offset);
        const result = await pool.query(
          "SELECT p.id, p.sku, p.title, p.brand, p.description, (p.price_kopecks / 100.0)::float8 AS price, p.price_kopecks AS \"priceKopecks\", p.old_price_kopecks AS \"oldPriceKopecks\", p.currency, p.image_url AS image, p.metadata->>'color' AS color, p.metadata->>'material' AS material, p.metadata->>'subcategory' AS subcategory, p.metadata->>'categoryLabel' AS \"categoryLabel\", p.metadata->>'imageAlt' AS \"imageAlt\", p.category_id AS \"categoryId\", c.slug AS category, c.name AS \"categoryName\", COALESCE(v.variants,'[]'::jsonb) AS variants, p.created_at AS \"createdAt\" FROM products p LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('id',pv.id,'label',pv.label,'stock',GREATEST(0,pv.stock_quantity-pv.reserved_quantity),'allowBackorder',pv.allow_backorder) ORDER BY pv.created_at) AS variants FROM product_variants pv WHERE pv.product_id=p.id AND pv.is_active=TRUE) v ON TRUE WHERE " + filter + " ORDER BY p.created_at DESC LIMIT $" + (values.length - 1) + " OFFSET $" + values.length,
          values
        );
        return json(res, 200, { items: result.rows, total: count.rows[0].total, limit, offset });
      }
      const productMatch = url.pathname.match(/^\/api\/v1\/products\/([a-f0-9-]{36})$/i);
      if (productMatch && req.method === "GET") {
        const result = await pool.query(
          "SELECT p.id, p.sku, p.title, p.brand, p.description, (p.price_kopecks / 100.0)::float8 AS price, p.price_kopecks AS \"priceKopecks\", p.old_price_kopecks AS \"oldPriceKopecks\", p.currency, p.image_url AS image, p.metadata->>'color' AS color, p.metadata->>'material' AS material, p.metadata->>'subcategory' AS subcategory, p.metadata->>'categoryLabel' AS \"categoryLabel\", p.metadata->>'imageAlt' AS \"imageAlt\", p.category_id AS \"categoryId\", c.slug AS category, c.name AS \"categoryName\", COALESCE(v.variants,'[]'::jsonb) AS variants FROM products p LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('id',pv.id,'label',pv.label,'stock',GREATEST(0,pv.stock_quantity-pv.reserved_quantity),'allowBackorder',pv.allow_backorder) ORDER BY pv.created_at) AS variants FROM product_variants pv WHERE pv.product_id=p.id AND pv.is_active=TRUE) v ON TRUE WHERE p.id = $1 AND p.is_active = TRUE",
          [productMatch[1]]
        );
        return result.rowCount ? json(res, 200, { item: result.rows[0] }) : json(res, 404, { error: { code: "PRODUCT_NOT_FOUND", message: "Товар не найден" }, requestId });
      }
      return json(res, 404, { error: { code: "NOT_FOUND", message: "Маршрут API не найден" }, requestId });
    } catch (error) {
      const status = error.statusCode || 500;
      if (status >= 500) console.error(JSON.stringify({ level: "error", requestId, message: error.message }));
      return json(res, status, {
        error: { code: status >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR", message: status >= 500 ? "Внутренняя ошибка сервера" : error.message },
        requestId
      });
    }
  };

  return createServer(handler);
}
