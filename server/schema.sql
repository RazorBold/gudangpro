CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY,
  username text NOT NULL UNIQUE,
  name text NOT NULL,
  roles text[] NOT NULL,
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS vehicles (
  id serial PRIMARY KEY,
  name text NOT NULL,
  plate text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS items (
  id serial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  unit text NOT NULL,
  stock numeric(14,3) NOT NULL DEFAULT 0 CHECK (stock >= 0),
  min_stock numeric(14,3) NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS notas (
  id serial PRIMARY KEY,
  no text NOT NULL UNIQUE,
  nota_date date NOT NULL,
  customer text NOT NULL,
  phone text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  kind text NOT NULL CHECK (kind IN ('antar','ambil')),
  driver_id int REFERENCES users(id),
  vehicle_id int REFERENCES vehicles(id),
  status text NOT NULL,
  note text NOT NULL DEFAULT '',
  receiver text NOT NULL DEFAULT '',
  return_pending boolean NOT NULL DEFAULT false,
  created_by int REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz,
  CHECK (kind = 'ambil' OR (driver_id IS NOT NULL AND vehicle_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS notas_status ON notas(status);
CREATE INDEX IF NOT EXISTS notas_driver ON notas(driver_id);
CREATE INDEX IF NOT EXISTS notas_tanggal ON notas(nota_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS notas_diperbarui ON notas(updated_at DESC);
-- Jumlah tiap tahap disimpan terpisah supaya terlihat di mana selisih terjadi.
CREATE TABLE IF NOT EXISTS nota_items (
  id serial PRIMARY KEY,
  nota_id int NOT NULL REFERENCES notas(id) ON DELETE CASCADE,
  item_id int NOT NULL REFERENCES items(id),
  qty numeric(14,3) NOT NULL CHECK (qty > 0),
  loaded numeric(14,3),
  checked numeric(14,3),
  received numeric(14,3),
  returned numeric(14,3),
  reason text NOT NULL DEFAULT '',
  UNIQUE (nota_id, item_id)
);
CREATE TABLE IF NOT EXISTS photos (
  id serial PRIMARY KEY,
  nota_id int NOT NULL REFERENCES notas(id) ON DELETE CASCADE,
  stage text NOT NULL,
  user_id int REFERENCES users(id),
  mime text NOT NULL,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS photos_nota ON photos(nota_id);
CREATE TABLE IF NOT EXISTS events (
  id serial PRIMARY KEY,
  nota_id int NOT NULL REFERENCES notas(id) ON DELETE CASCADE,
  user_id int REFERENCES users(id),
  type text NOT NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_nota ON events(nota_id);
CREATE TABLE IF NOT EXISTS stock_moves (
  id serial PRIMARY KEY,
  item_id int NOT NULL REFERENCES items(id),
  qty numeric(14,3) NOT NULL,
  kind text NOT NULL,
  nota_id int REFERENCES notas(id),
  user_id int REFERENCES users(id),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stock_moves_item ON stock_moves(item_id);
CREATE INDEX IF NOT EXISTS stock_moves_waktu ON stock_moves(created_at DESC, id DESC);
