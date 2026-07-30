CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('HR','SATEM','GUARD')),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS visits (
  id SERIAL PRIMARY KEY,

  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  father_name TEXT NOT NULL,
  nationality TEXT NOT NULL,
  id_number TEXT NOT NULL,

  start_at TIMESTAMP NOT NULL,
  end_at TIMESTAMP NOT NULL,

  host_person TEXT NOT NULL,
  purpose TEXT NOT NULL,

  photo_path TEXT,
  car_plate VARCHAR(20),
  hr_note TEXT,

  status TEXT NOT NULL CHECK (status IN (
    'SATEM_PENDING','REJECTED','APPROVED','INSIDE','LEFT','EXPIRED'
  )) DEFAULT 'SATEM_PENDING',

  reject_reason TEXT,

  created_by INTEGER NOT NULL REFERENCES users(id),

  satem_approved_by INTEGER REFERENCES users(id),
  satem_approved_at TIMESTAMP,

  checkin_by INTEGER REFERENCES users(id),
  checkin_at TIMESTAMP,

  checkout_by INTEGER REFERENCES users(id),
  checkout_at TIMESTAMP,

  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_visits_status ON visits(status);
CREATE INDEX IF NOT EXISTS idx_visits_start_at ON visits(start_at);
CREATE INDEX IF NOT EXISTS idx_visits_id_number ON visits(id_number);
