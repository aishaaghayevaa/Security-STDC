import dotenv from "dotenv";

dotenv.config();


import pg from "pg";
const { Pool } = pg;

// TIMESTAMP values should stay as raw strings so the app can render them
// consistently in Azerbaijan time without implicit timezone shifts.
pg.types.setTypeParser(1114, (value) => value);

export const pool = new Pool({
  host: String(process.env.DB_HOST || "localhost"),
  port: Number(process.env.DB_PORT || 5432),
  database: String(process.env.DB_NAME || "guest_system"),
  user: String(process.env.DB_USER || "guest_user"),
  password: String(process.env.DB_PASSWORD || process.env.DB_PASS || "guest_pass"),
});
