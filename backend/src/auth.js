import { randomBytes, createHash, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const SESSION_DAYS = 30;

function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64);
  return `scrypt:${salt.toString("hex")}:${Buffer.from(derived).toString("hex")}`;
}

async function verifyPassword(password, stored) {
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

async function createSession(client, customerId) {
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
          "INSERT INTO customers (email, password_hash, name, phone) VALUES ($1, $2, $3, $4) RETURNING id, email, name, phone, role, created_at AS \"createdAt\"",
          [email, passwordHash, name, phone]
        );
        const customer = inserted.rows[0];
        const token = await createSession(client, customer.id);
        await client.query(
          "INSERT INTO audit_logs (actor_id, action, entity_type, entity_id) VALUES ($1, 'customer.registered', 'customer', $1)",
          [customer.id]
        );
        return { customer, token };
      });
      setSessionCookie(res, result.token, config);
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
      await client.query(
        "INSERT INTO audit_logs (actor_id, action, entity_type, entity_id) VALUES ($1, 'customer.login', 'customer', $1)",
        [customer.id]
      );
      return sessionToken;
    });
    delete customer.passwordHash;
    setSessionCookie(res, token, config);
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
