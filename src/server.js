import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { pool } from "./db.js";
import multer from "multer";
import path from "path";
import fs from "fs";
import nodemailer from "nodemailer";


dotenv.config();
const mailer = nodemailer.createTransport({
  host: "holdwine.mcloud.az",
  port: 465,
  secure: "true",
  auth: {
    user: "security@stdc.az", // security@stdc.az
    pass: "46xddN(@I_@H", // parol
  },
});




const app = express();

app.use(cors({
  origin: [
    "http://127.0.0.1:5501",
    "http://localhost:5501",
    "http://172.16.3.10",
    "http://172.16.3.10:5501",
    "https://SENIN-DOMAIN.AZ"
  ],
    methods: ["GET","POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type","Authorization"]
}));

app.options("*", cors());

app.use(express.json());

const UPLOAD_DIR = path.join(process.cwd(), "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "");
    cb(null, `${Date.now()}-${Math.round(Math.random()*1e9)}${ext}`);
  },
});
const upload = multer({ storage });

// şəkilləri serve elə
app.use("/uploads", express.static(UPLOAD_DIR));


/** =========================
 *  Helper: auth middleware (optional)
 *  ========================= */
function authOptional(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) return next();

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = payload; // {id, role, full_name}
  } catch (e) {
  }
  next();
}

function requireAuth(req, res, next) {
    const h = req.headers.authorization || "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : null;

    if (!token) return res.status(401).json({ message: "Auth tələb olunur" });

    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      req.user = payload; // {id, role, full_name}
      return next();
    } catch (e) {
      return res.status(401).json({ message: "Token etibarsızdır" });
    }
  }

  function requireRole(role) {
    return (req, res, next) => {
      if (!req.user) return res.status(401).json({ message: "Auth tələb olunur" });
      if (req.user.role !== role) return res.status(403).json({ message: "İcazə yoxdur" });
      return next();
    };
  }


app.use(authOptional);

app.get("/", async (req, res) => {
  const r = await pool.query("SELECT NOW()");
  res.json({ status: "ok", time: r.rows[0] });
});






// =========================
// TEST MAIL ROUTE (only HR)
// =========================
// app.post("/test-mail", requireAuth, requireRole("HR"), async (req, res) => {
//   try {
//     await mailer.sendMail({
//       from: process.env.MAIL_FROM || process.env.SMTP_USER,
//       to: "info@evv.az", // test üçün öz mailini də yaza bilərsən
//       subject: "STDC Security - Test Email",
//       text: `Bu test email-dir.
// Server vaxtı: ${new Date().toISOString()}
// Göndərən user ID: ${req.user?.id}
// `,
//     });
//
//     res.json({ success: true, message: "Mail uğurla göndərildi" });
//   } catch (err) {
//     console.error("TEST MAIL ERROR:", err);
//     res.status(500).json({ success: false, message: err.message });
//   }
// });

/** =========================
 *  LOGIN
 *  ========================= */
app.post("/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    const r = await pool.query(
      "SELECT id, full_name, username, password_hash, role FROM users WHERE username=$1",
      [username]
    );
    console.log("LOGIN QUERY RESULT:", r.rows);
    const user = r.rows[0];
    if (!user) return res.status(401).json({ message: "Login səhvdir" });

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ message: "Şifrə səhvdir" });

    const token = jwt.sign(
      { id: user.id, role: user.role, full_name: user.full_name, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: "12h" }
    );

    return res.json({
      token,
      user: { id: user.id, role: user.role, full_name: user.full_name, username: user.username },
    });
  } catch (e) {
    return res.status(500).json({ message: "Server xətası", detail: e.message });
  }
});

/** =========================
 *  VISITS - LIST ALL
 *  ========================= */
// app.get("/visits", async (req, res) => {
//   try {
//     const r = await pool.query("SELECT * FROM visits ORDER BY created_at DESC LIMIT 200");
//     res.json(r.rows);
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ error: "Failed to fetch visits" });
//   }
// });

// app.get("/visits", async (req, res) => {
//     try {
//       const q = (req.query.q || "").trim();

//       if (!q) {
//         const r = await pool.query(
//           "SELECT * FROM visits ORDER BY created_at DESC LIMIT 200"
//         );
//         return res.json(r.rows);
//       }

//       const r = await pool.query(
//         `SELECT * FROM visits
//          WHERE first_name ILIKE $1
//             OR last_name  ILIKE $1
//             OR id_number  ILIKE $1
//          ORDER BY created_at DESC
//          LIMIT 200`,
//         [`%${q}%`]
//       );

//       res.json(r.rows);
//     } catch (err) {
//       console.error(err);
//       res.status(500).json({ error: "Failed to fetch visits" });
//     }
//   });

app.get("/visits", requireAuth, async (req, res) => {
    try {
      const q = String(req.query.q || "").trim();
      const status = String(req.query.status || "").trim();
      const date = String(req.query.date || "").trim(); // "YYYY-MM-DD"

      const where = [];
      const params = [];

      // ✅ Fuad admin olsun (username-lə)
   const isAdmin = (req.user?.username === "fuad_badirov");

   // digərləri yalnız öz sorğularını görsün
   if (!isAdmin) {
     params.push(Number(req.user.id));
     where.push(`created_by = $${params.length}`);
   }

      // q axtarış: ad/soyad/id/host
      if (q) {
        params.push(`%${q}%`);
        where.push(`(
          first_name ILIKE $${params.length}
          OR last_name ILIKE $${params.length}
          OR id_number ILIKE $${params.length}
          OR host_person ILIKE $${params.length}
        )`);
      }

      // status filter
      if (status) {
        params.push(status);
        where.push(`status = $${params.length}`);
      }

      // date filter (start_at-in tarix hissəsi)
      if (date) {
        params.push(date);
        where.push(`start_at::date = $${params.length}::date`);
      }

      const sql = `
        SELECT *
        FROM visits
        ${where.length ? "WHERE " + where.join(" AND ") : ""}
        ORDER BY created_at DESC
        LIMIT 200
      `;

      const r = await pool.query(sql, params);
      res.json(r.rows);
    } catch (err) {
      console.error("GET /visits ERROR:", err);
      res.status(500).json({ error: "Failed to fetch visits", detail: err.message });
    }
  });

/** =========================
 *  VISITS - SATEM PENDING LIST
 *  ========================= */
// app.get("/visits/pending", requireAuth, requireRole("SATEM"), async (req, res) => {
//   try {
//     const r = await pool.query(
//       "SELECT * FROM visits WHERE status='SATEM_PENDING' ORDER BY created_at DESC LIMIT 200"
//     );
//     res.json(r.rows);
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ error: "Failed to fetch pending visits" });
//   }
// });

/** =========================
 *  VISITS - CREATE (HR creates)
 *  status default: SATEM_PENDING
 *  created_by: from token or body or default 1
 *  ========================= */
app.post("/visits", requireAuth, requireRole("HR"), upload.single("photo"), async (req, res) => {
    try {
      const {
        first_name,
        last_name,
        father_name,
        id_number,
        nationality,
        purpose,
        host_person,
        start_at,
        end_at,
        created_by,
        car_plate,
        hr_note,
      } = req.body;

      // şəkil məcburidir
      if (!req.file) {
        return res.status(400).json({ message: "Şəkil mütləqdir" });
      }

      const photo_path = `/uploads/${req.file.filename}`;
      const createdBy = Number(req?.user?.id) || Number(created_by) || 1;

      const result = await pool.query(
        `INSERT INTO visits
          (first_name, last_name, father_name, id_number, nationality, purpose, host_person, start_at, end_at, created_by, status, photo_path, car_plate, hr_note)
         VALUES
          ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'APPROVED',$11, $12, $13)
         RETURNING *`,
        [
          first_name,
          last_name,
          father_name,
          id_number,
          nationality,
          purpose,
          host_person,
          start_at,
          end_at,
          createdBy,
          photo_path,
          car_plate || null,
          hr_note || null,
        ]
      );

      const v = result.rows[0];

try {
  await mailer.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: "orxan.i@stdc.az",
    subject: "STDC Security: Yeni qonaq sorğusu",
    text:
`Yeni qonaq sorğusu yaradıldı:

Ad: ${v.first_name} ${v.last_name} ${v.father_name || ""}
ID: ${v.id_number}
Vətəndaşlıq: ${v.nationality || "-"}
Host: ${v.host_person || "-"}
Məqsəd: ${v.purpose || "-"}
Avto: ${v.car_plate || "-"}
Gəliş: ${v.start_at}
Bitmə: ${v.end_at}
Status: ${v.status}
Sorğunu yaradan (HR id): ${v.created_by}
Sorğu ID: ${v.id}
`,
  });
} catch (mailErr) {
  console.error("MAIL SEND ERROR:", mailErr?.message || mailErr);
}






      res.status(201).json(result.rows[0]);
    } catch (err) {
      console.error("CREATE VISIT ERROR:", err);
      res.status(500).json({ error: "Failed to create visit", detail: err?.message });
    }
  });



  app.put("/visits/:id", requireAuth, requireRole("HR"), async (req, res) => {
    try {
      const id = Number(req.params.id);

      // Fuad hamısını edit etsin, qalanlar yalnız özününkünü
      const isAdmin = (req.user?.username === "fuad_badirov");

      const vR = await pool.query(`SELECT * FROM visits WHERE id=$1`, [id]);
      const visit = vR.rows[0];
      if (!visit) return res.status(404).json({ message: "Sorğu tapılmadı" });

      // ✅ Edit limiti: GUARD prosesindən sonra bağla
      // Yəni INSIDE və LEFT olanda edit OLMAZ
      if (visit.status === "INSIDE" || visit.status === "LEFT") {
        return res.status(400).json({ message: "Bu sorğunu artıq düzəltmək olmur (qonaq prosesdədir)" });
      }

      // icazə yoxlaması
      if (!isAdmin && Number(visit.created_by) !== Number(req.user.id)) {
        return res.status(403).json({ message: "Bu sorğunu düzəltməyə icazəniz yoxdur" });
      }

      const {
        first_name,
        last_name,
        father_name,
        id_number,
        nationality,
        purpose,
        host_person,
        start_at,
        end_at,
        car_plate,
        hr_note
      } = req.body;

      const uR = await pool.query(
        `UPDATE visits SET
          first_name=$2,
          last_name=$3,
          father_name=$4,
          id_number=$5,
          nationality=$6,
          purpose=$7,
          host_person=$8,
          start_at=$9,
          end_at=$10,
          car_plate=$11,
          hr_note=$12,
          updated_at=NOW()
        WHERE id=$1
        RETURNING *`,
        [
          id,
          first_name,
          last_name,
          father_name,
          id_number,
          nationality,
          purpose,
          host_person,
          start_at,
          end_at,
          car_plate || null,
          hr_note || null
        ]
      );

      res.json(uR.rows[0]);
    } catch (err) {
      console.error("PUT /visits/:id ERROR:", err);
      res.status(500).json({ message: "Edit xətası", detail: err.message });
    }
  });
/** =========================
 *  SATEM - APPROVE
 *  ========================= */
// app.post("/visits/:id/approve", requireAuth, requireRole("SATEM"), async (req, res) => {
//   try {
//     const id = Number(req.params.id);
//     const satemBy = Number(req?.user?.id) || 1;
//
//     const r = await pool.query(
//       `UPDATE visits
//        SET status='APPROVED',
//            satem_approved_by=$2,
//            satem_approved_at=NOW(),
//            updated_at=NOW()
//        WHERE id=$1 AND status='SATEM_PENDING'
//        RETURNING *`,
//       [id, satemBy]
//     );
//
//     if (!r.rows[0]) return res.status(400).json({ message: "Visit tapılmadı" });
//     res.json(r.rows[0]);
//   } catch (err) {
//     console.error("APPROVE ERROR:", err);
//     res.status(500).json({ error: "Failed to approve", detail: err.message });
//   }
// });

/** =========================
 *  SATEM - REJECT
 *  body: { reason }
 *  ========================= */
// app.post("/visits/:id/reject", requireAuth, requireRole("SATEM"), async (req, res) => {
//   try {
//     const id = Number(req.params.id);
//     const { reason } = req.body || {};
//     const satemBy = Number(req?.user?.id) || 1;
//
//     const r = await pool.query(
//       `UPDATE visits
//        SET status='REJECTED',
//            reject_reason=$2,
//            satem_approved_by=$3,
//            satem_approved_at=NOW(),
//            updated_at=NOW()
//        WHERE id=$1 AND status='SATEM_PENDING'
//        RETURNING *`,
//       [id, reason || "", satemBy]
//     );
//
//     if (!r.rows[0]) return res.status(404).json({ message: "Visit tapılmadı" });
//     res.json(r.rows[0]);
//   } catch (err) {
//     console.error("REJECT ERROR:", err);
//     res.status(500).json({ error: "Failed to reject", detail: err.message });
//   }
// });


// =========================
// GUARD - CHECKIN (APPROVED -> INSIDE)
// =========================
// app.post("/visits/:id/checkin", async (req, res) => {
//     try {
//       const id = Number(req.params.id);
//       const guardBy = Number(req.user?.id) || 1;

//       const r = await pool.query(
//         `UPDATE visits
//          SET status='INSIDE',
//              checkin_by=$2,
//              checkin_at=NOW(),
//              updated_at=NOW()
//          WHERE id=$1 AND status='APPROVED'
//          RETURNING *`,
//         [id, guardBy]
//       );

//       if (!r.rows[0]) {
//         return res.status(400).json({ message: "Check-in mümkün deyil (status APPROVED olmalıdır)" });
//       }

//       res.json(r.rows[0]);
//     } catch (err) {
//       console.error("CHECKIN ERROR:", err);
//       res.status(500).json({ error: "Failed to checkin", detail: err.message });
//     }
//   });


  // =========================
  // GUARD - CHECKOUT (INSIDE -> LEFT)
  // =========================
//   app.post("/visits/:id/checkout", async (req, res) => {
//     try {
//       const id = Number(req.params.id);
//       const guardBy = Number(req.user?.id) || 1;

//       const r = await pool.query(
//         `UPDATE visits
//          SET status='LEFT',
//              checkout_by=$2,
//              checkout_at=NOW(),
//              updated_at=NOW()
//          WHERE id=$1 AND status='INSIDE'
//          RETURNING *`,
//         [id, guardBy]
//       );

//       if (!r.rows[0]) {
//         return res.status(400).json({ message: "Check-out mümkün deyil (status INSIDE olmalıdır)" });
//       }

//       res.json(r.rows[0]);
//     } catch (err) {
//       console.error("CHECKOUT ERROR:", err);
//       res.status(500).json({ error: "Failed to checkout", detail: err.message });
//     }
//   });

  app.post("/visits/:id/checkin", requireAuth, requireRole("GUARD"), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const guardBy = Number(req?.user?.id) || 1;

      const r = await pool.query(
        `UPDATE visits
         SET status='INSIDE',
             checkin_by=$2,
             checkin_at=NOW(),
             updated_at=NOW()
         WHERE id=$1 AND status='APPROVED'
         RETURNING *`,
        [id, guardBy]
      );

      if (!r.rows[0]) {
        return res.status(400).json({ message: "Check-in mümkün deyil" });
      }

      res.json(r.rows[0]);
    } catch (err) {
      console.error("CHECKIN ERROR:", err);
      res.status(500).json({ message: "Check-in xətası" });
    }
  });

  app.post("/visits/:id/checkout", requireAuth, requireRole("GUARD"), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const guardBy = Number(req?.user?.id) || 1;

      const r = await pool.query(
        `UPDATE visits
         SET status='LEFT',
             checkout_by=$2,
             checkout_at=NOW(),
             updated_at=NOW()
         WHERE id=$1 AND status='INSIDE'
         RETURNING *`,
        [id, guardBy]
      );

      if (!r.rows[0]) {
        return res.status(400).json({ message: "Check-out mümkün deyil" });
      }

      res.json(r.rows[0]);
    } catch (err) {
      console.error("CHECKOUT ERROR:", err);
      res.status(500).json({ message: "Check-out xətası" });
    }
  });
  // =========================
// GUARD - LIST (only SATEM-approved flow)
// =========================
app.get("/guard/visits", requireAuth, requireRole("GUARD"), async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    const date = String(req.query.date || "").trim(); // YYYY-MM-DD
    const tz = "Asia/Baku";

    const where = [`status IN ('APPROVED','INSIDE','LEFT')`];
    const params = [];

    // axtarış
    if (q) {
      params.push(`%${q}%`);
      where.push(`(
        first_name ILIKE $${params.length}
        OR last_name ILIKE $${params.length}
        OR id_number ILIKE $${params.length}
        OR host_person ILIKE $${params.length}
      )`);
    }

    // ✅ TARİX FİLTRİ (Baku vaxtı ilə)
    // date seçilibsə onu götür, yoxdursa bugünü götür
    // date filter
    if (date) {
       params.push(date);
       where.push(`(start_at AT TIME ZONE '${tz}')::date = $${params.length}::date`);
     } else {
       where.push(`(start_at AT TIME ZONE '${tz}')::date = (NOW() AT TIME ZONE '${tz}')::date`);
     }

     const r = await pool.query(
       `SELECT *
        FROM visits
        WHERE ${where.join(" AND ")}
        ORDER BY start_at DESC
        LIMIT 200`,
       params
     );

    res.json(r.rows);
  } catch (err) {
    console.error("GUARD VISITS ERROR:", err);
    res.status(500).json({ message: "Failed to fetch guard visits", detail: err.message });
  }
});



//   app.post("/schedules/:id/approve", requireAuth, requireRole("SATEM"), async (req, res) => {
//   const client = await pool.connect();
//   try {
//     const scheduleId = Number(req.params.id);
//     const satemBy = Number(req.user?.id) || 1;
//
//     await client.query("BEGIN");
//
//     // 1) schedule-i götür (və pending olmasını yoxla)
//     const schR = await client.query(
//       `SELECT *
//        FROM visit_schedules
//        WHERE id=$1 AND status='SATEM_PENDING'
//        FOR UPDATE`,
//       [scheduleId]
//     );
//
//     const schedule = schR.rows[0];
//     if (!schedule) {
//       await client.query("ROLLBACK");
//       return res.status(404).json({ message: "Schedule tapılmadı və ya artıq təsdiqlənib" });
//     }
//
//     // 2) schedule statusunu APPROVED elə
//     await client.query(
//       `UPDATE visit_schedules
//        SET status='APPROVED',
//            satem_approved_by=$2,
//            satem_approved_at=NOW()
//        WHERE id=$1`,
//       [scheduleId, satemBy]
//     );
//
//     // 3) həmin schedule-dan visits yarat
//     for (const date of schedule.dates) {
//       await client.query(
//         `INSERT INTO visits (
//           schedule_id,
//           first_name, last_name, father_name,
//           id_number, nationality,
//           purpose, host_person,
//           car_plate, photo_path,
//           start_at, end_at,
//           status, created_by
//         )
//         VALUES (
//           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
//           ($11::date + $12::time),
//           ($11::date + $13::time),
//           'APPROVED',$14
//         )`,
//         [
//           schedule.id,
//           schedule.first_name,
//           schedule.last_name,
//           schedule.father_name,
//           schedule.id_number,
//           schedule.nationality,
//           schedule.purpose,
//           schedule.host_person,
//           schedule.car_plate,
//           schedule.photo_path,
//           date,                 // $11
//           schedule.start_time,  // $12
//           schedule.end_time,    // $13
//           schedule.created_by   // $14
//         ]
//       );
//     }
//
//     await client.query("COMMIT");
//     return res.json({ message: "Schedule approved, visits created", schedule_id: scheduleId });
//   } catch (err) {
//     await pool.query("ROLLBACK");
//     console.error("SCHEDULE APPROVE ERROR:", err);
//     return res.status(500).json({ message: "Xəta", detail: err.message });
//   } finally {
//     client.release();
//   }
// });


// app.post("/schedules", requireAuth, requireRole("HR"), async (req, res) => {
//   try {
//     const body = req.body;
//
//     // dates array mütləq olmalıdır
//     if (!Array.isArray(body.dates) || body.dates.length === 0) {
//       return res.status(400).json({ message: "dates boş ola bilməz" });
//     }
//
//     const createdBy = Number(req.user?.id) || 1;
//
//     const r = await pool.query(
//       `INSERT INTO visit_schedules(
//         first_name,last_name,father_name,id_number,nationality,
//         purpose,host_person,car_plate,photo_path,
//         dates,start_time,end_time,
//         status,created_by
//       ) VALUES (
//         $1,$2,$3,$4,$5,
//         $6,$7,$8,$9,
//         $10,$11,$12,
//         'SATEM_PENDING',$13
//       ) RETURNING *`,
//       [
//         body.first_name, body.last_name, body.father_name,
//         body.id_number, body.nationality,
//         body.purpose, body.host_person,
//         body.car_plate || null,
//         body.photo_path || null,
//         body.dates,
//         body.start_time,
//         body.end_time,
//         createdBy
//       ]
//     );
//
//     res.status(201).json(r.rows[0]);
//   } catch (err) {
//     console.error("CREATE SCHEDULE ERROR:", err);
//     res.status(500).json({ message: "Schedule yaradılmadı", detail: err.message });
//   }
// });




app.listen(process.env.PORT || 3000, () => {
  console.log(`API running on http://localhost:${process.env.PORT || 3000}`);
});
