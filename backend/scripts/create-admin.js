import pg from "pg";
import { hashPassword } from "../src/auth.js";
import { loadConfig } from "../src/config.js";

const [emailRaw, nameRaw, roleRaw = "owner"] = process.argv.slice(2);
const password = process.env.ADMIN_PASSWORD || "";
const email = String(emailRaw || "").trim().toLowerCase();
const name = String(nameRaw || "").trim();
const role = String(roleRaw || "owner").trim().toLowerCase();
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL не задан");
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length < 14 || !name || !["owner","admin","manager"].includes(role)) {
  throw new Error("Использование: ADMIN_PASSWORD=<secure-password> npm run create-admin -- email name [owner|admin|manager]. Пароль — минимум 14 символов.");
}
const config = loadConfig();
const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 1 });
try {
  const passwordHash = await hashPassword(password);
  const result = await pool.query(
    "INSERT INTO customers (email,password_hash,name,role) VALUES ($1,$2,$3,$4) RETURNING id,email,role",
    [email,passwordHash,name,role]
  );
  console.log("Admin account created:", result.rows[0].email, result.rows[0].role);
} finally {
  await pool.end();
}
