
import bcrypt from "bcrypt";
import { pool } from "./db.js";

const users = [
  { full_name: "HR User", username: "hr_admin", password: "Hr@2024!", role: "HR" },
  { full_name: "SATEM User", username: "satem_admin", password: "Satem#2024", role: "SATEM" },

  { full_name: "Teymur Abbasov", username: "guard_teymur", password: "T1234", role: "GUARD" },
  { full_name: "Novruz Hüseynzadə", username: "guard_novruz", password: "N2345", role: "GUARD" },
  { full_name: "Şair Abbasov", username: "guard_sair", password: "S4567", role: "GUARD" },
  { full_name: "Emil Quliyev", username: "guard_emil", password: "Q3456", role: "GUARD" },
  { full_name: "Hamlet Məmmədov", username: "guard_hamlet", password: "H5678", role: "GUARD" },
  { full_name: "Vüqar Əliyev", username: "guard_vuqar", password: "V6789", role: "GUARD" },
  { full_name: "İftixar Ağasıyev", username: "guard_iftixar", password: "I7890", role: "GUARD" },
  { full_name: "Elnur Əsədov", username: "guard_elnur", password: "E8901", role: "GUARD" },
  { full_name: "Amil Mikayılov", username: "guard_amil", password: "M9012", role: "GUARD" },
  { full_name: "Behruz Quliyev", username: "guard_behruz", password: "B0123", role: "GUARD" },
];


for (const u of users) {
  const hash = await bcrypt.hash(u.password, 10);

  const exists = await pool.query(
    "SELECT id FROM users WHERE username=$1",
    [u.username]
  );

  if (exists.rows.length) {
    // VARSA -> UPDATE (parolu yenilə!)
    await pool.query(
      "UPDATE users SET full_name=$1, password_hash=$2, role=$3 WHERE username=$4",
      [u.full_name, hash, u.role, u.username]
    );
  } else {
    // YOXDURSA -> INSERT
    await pool.query(
      "INSERT INTO users(full_name, username, password_hash, role) VALUES ($1,$2,$3,$4)",
      [u.full_name, u.username, hash, u.role]
    );
  }
}

console.log("Seed OK: hr/satem/guard1..guard10 (password 1234)");
process.exit(0);
