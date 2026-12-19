import { randomBytes, createHash, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const SESSION_DAYS = 30;

export function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64);
  return `scrypt:${salt.toString("hex")}:${Buffer.from(derived).toString("hex")}`;
}

export async function verifyPassword(password, stored) {
  const [scheme, saltHex, hashHex] = String(stored || "").split(":");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = Buffer.from(await scrypt(password, Buffer.from(saltHex, "hex"), expected.length));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function cookieToken(req) {
  const cookie = req.headers.cookie || "";
  const match = cookie.match(/(?:^|;\s*)aurel_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

function getToken(req) {
  const authorization = req.headers.authorization || "";
  if (authorization.startsWith("Bearer ")) return authorization.slice(7).trim();
  return cookieToken(req);
}

function setSessionCookie(res, token, config) {
  const production = config.nodeEnv === "production";
  const secure = production ? "; Secure" : "";
  const sameSite = production ? "None" : "Lax";
  res.setHeader("set-cookie", `aurel_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=${sameSite}; Max-Age=${SESSION_DAYS * 86400}${secure}`);
}

function clearSessionCookie(res, config) {
  const production = config.nodeEnv === "production";
  const secure = production ? "; Secure" : "";
  const sameSite = production ? "None" : "Lax";
  res.setHeader("set-cookie", `aurel_session=; HttpOnly; Path=/; SameSite=${sameSite}; Max-Age=0${secure}`);
}


function requestCookie(req, name) {
  const pair = String(req.headers.cookie || "").split(";").map((value) => value.trim()).find((value) => value.startsWith(name + "="));
  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : "";
}

async function mergeGuestCart(client, req, customerId) {
  const guestToken = requestCookie(req, "aurel_cart");
  if (!guestToken) return;
  const guest = await client.query("SELECT id FROM carts WHERE guest_key_hash=$1 FOR UPDATE", [digest(guestToken)]);
  if (guest.rows[0]) {
    const customer = await client.query("SELECT id FROM carts WHERE customer_id=$1 FOR UPDATE", [customerId]);
    if (!customer.rows[0]) {
      await client.query("UPDATE carts SET customer_id=$2, guest_key_hash=NULL, updated_at=NOW() WHERE id=$1", [guest.rows[0].id, customerId]);
    } else {
      await client.query(
        `INSERT INTO cart_items (cart_id,variant_id,quantity)
         SELECT $1,variant_id,LEAST(20,quantity) FROM cart_items WHERE cart_id=$2
         ON CONFLICT (cart_id,variant_id) DO UPDATE SET quantity=LEAST(20,cart_items.quantity+EXCLUDED.quantity)`,
        [customer.rows[0].id, guest.rows[0].id]
      );
      await client.query("DELETE FROM carts WHERE id=$1", [guest.rows[0].id]);
    }
  }
  await client.query(
    "UPDATE orders SET customer_id=$2, guest_key_hash=NULL, updated_at=NOW() WHERE guest_key_hash=$1 AND customer_id IS NULL",
    [digest(guestToken), customerId]
  );
}
function clearGuestCookie(res, config) {
  const production = config.nodeEnv === "production";
  const current = res.getHeader("set-cookie");
  res.setHeader("set-cookie", [current, `aurel_cart=; HttpOnly; Path=/; SameSite=${production ? "None" : "Lax"}; Max-Age=0${production ? "; Secure" : ""}`]);
}

export async function createSession(client, customerId) {
  const token = randomBytes(32).toString("base64url");
  await client.query(
    "INSERT INTO customer_sessions (customer_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '30 days')",
    [customerId, digest(token)]
  );
  return token;
}

async function withTransaction(pool, callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function handleAuth({ req, res, pool, config, pathname, method, body, json }) {
  if (pathname === "/api/v1/auth/register" && method === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    if (body.consent !== true) {
      json(res, 422, { error: { code: "CONSENT_REQUIRED", message: "Подтвердите согласие на обработку персональных данных" } });
      return true;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      json(res, 422, { error: { code: "INVALID_EMAIL", message: "Укажите корректный email" } });
      return true;
    }
    if (password.length < 10 || password.length > 128) {
      json(res, 422, { error: { code: "WEAK_PASSWORD", message: "Пароль должен содержать от 10 до 128 символов" } });
      return true;
    }
    if (name.length < 2 || name.length > 120 || phone.length > 32) {
      json(res, 422, { error: { code: "INVALID_PROFILE", message: "Проверьте имя и телефон" } });
      return true;
    }
    const passwordHash = await hashPassword(password);
    try {
      const result = await withTransaction(pool, async (client) => {
        const inserted = await client.query(
          "INSERT INTO customers (email, password_hash, name, phone, personal_data_consent_at, personal_data_consent_version) VALUES ($1, $2, $3, $4, NOW(), $5) RETURNING id, email, name, phone, role, created_at AS \"createdAt\"",
          [email, passwordHash, name, phone, config.consentPolicyVersion]
        );
        const customer = inserted.rows[0];
        const token = await createSession(client, customer.id);
        await mergeGuestCart(client, req, customer.id);
        await client.query(
          "INSERT INTO audit_logs (actor_id, action, entity_type, entity_id) VALUES ($1, 'customer.registered', 'customer', $2)",
          [customer.id, customer.id]
        );
        return { customer, token };
      });
      setSessionCookie(res, result.token, config);
      clearGuestCookie(res, config);
      json(res, 201, { customer: result.customer });
    } catch (error) {
      if (error.code === "23505") {
        json(res, 409, { error: { code: "EMAIL_ALREADY_EXISTS", message: "Аккаунт с таким email уже существует" } });
        return true;
      }
      throw error;
    }
    return true;
  }

  if (pathname === "/api/v1/auth/login" && method === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const result = await pool.query(
      "SELECT id, email, name, phone, role, password_hash AS \"passwordHash\" FROM customers WHERE email = $1 AND is_active = TRUE",
      [email]
    );
    const customer = result.rows[0];
    const valid = customer ? await verifyPassword(password, customer.passwordHash) : false;
    if (!valid) {
      json(res, 401, { error: { code: "INVALID_CREDENTIALS", message: "Неверный email или пароль" } });
      return true;
    }
    const token = await withTransaction(pool, async (client) => {
      const sessionToken = await createSession(client, customer.id);
      await mergeGuestCart(client, req, customer.id);
      await client.query(
        "INSERT INTO audit_logs (actor_id, action, entity_type, entity_id) VALUES ($1, 'customer.login', 'customer', $2)",
        [customer.id, customer.id]
      );
      return sessionToken;
    });
    delete customer.passwordHash;
    setSessionCookie(res, token, config);
    clearGuestCookie(res, config);
    json(res, 200, { customer });
    return true;
  }

  if (pathname === "/api/v1/auth/me" && method === "GET") {
    const token = getToken(req);
    if (!token) {
      json(res, 200, { customer: null });
      return true;
    }
    const result = await pool.query(
      "SELECT c.id, c.email, c.name, c.phone, c.role, c.created_at AS \"createdAt\" FROM customer_sessions s JOIN customers c ON c.id = s.customer_id WHERE s.token_hash = $1 AND s.expires_at > NOW() AND s.revoked_at IS NULL AND c.is_active = TRUE",
      [digest(token)]
    );
    json(res, 200, { customer: result.rows[0] || null });
    return true;
  }


  if (pathname === "/api/v1/auth/me" && method === "PATCH") {
    const token = getToken(req);
    if (!token) {
      json(res, 401, { error: { code: "AUTH_REQUIRED", message: "Требуется авторизация" } });
      return true;
    }
    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    if (name.length < 2 || name.length > 120 || phone.length > 32) {
      json(res, 422, { error: { code: "INVALID_PROFILE", message: "Проверьте имя и телефон" } });
      return true;
    }
    const session = await pool.query(
      "SELECT c.id,c.email FROM customer_sessions s JOIN customers c ON c.id=s.customer_id WHERE s.token_hash=$1 AND s.expires_at>NOW() AND s.revoked_at IS NULL AND c.is_active=TRUE",
      [digest(token)]
    );
    if (!session.rows[0]) {
      json(res, 401, { error: { code: "SESSION_EXPIRED", message: "Сессия истекла" } });
      return true;
    }
    const requestedEmail = String(body.email || session.rows[0].email).trim().toLowerCase();
    if (requestedEmail !== session.rows[0].email) {
      json(res, 409, { error: { code: "EMAIL_CHANGE_REQUIRES_VERIFICATION", message: "Смена email станет доступна после подключения подтверждения по почте" } });
      return true;
    }
    const result = await pool.query(
      'UPDATE customers SET name=$2, phone=$3, updated_at=NOW() WHERE id=$1 RETURNING id,email,name,phone,role,created_at AS "createdAt"',
      [session.rows[0].id,name,phone]
    );
    json(res, 200, { customer: result.rows[0] });
    return true;
  }

  if (pathname === "/api/v1/auth/logout" && method === "POST") {
    const token = getToken(req);
    if (token) {
      await pool.query(
        "UPDATE customer_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL",
        [digest(token)]
      );
    }
    clearSessionCookie(res, config);
    json(res, 200, { ok: true });
    return true;
  }

  return false;
}
