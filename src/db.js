import dotenv from "dotenv";

dotenv.config();


import pg from "pg";
const { Pool } = pg;

export const pool = new Pool({
  host: 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: "guest_system",
  user: "guest_user",
  password: String(process.env.DB_PASSWORD || "guest_pass"), // ən azı string olsun
});
