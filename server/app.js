import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError, runAction, moveStock } from './flow.js';
import { checkPassword, hashPassword, hashToken, newToken } from './auth.js';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const TODAY = `(now() AT TIME ZONE 'Asia/Jakarta')::date`;
const AKTIF = `('menunggu_muat','menunggu_serah','menunggu_cek','diantar','tiba')`;
// Himpunan yang sama dipakai dashboard dan filter "hari ini" supaya angkanya selalu cocok.
const HARI_INI = `(n.status IN ${AKTIF} OR (n.status <> 'batal' AND (n.done_at AT TIME ZONE 'Asia/Jakarta')::date = ${TODAY}))`;
const GROUPS = {
  muat: ['menunggu_muat', 'menunggu_serah'], cek: ['menunggu_cek'], jalan: ['diantar', 'tiba'],
  selesai: ['selesai', 'selisih'], gagal: ['gagal', 'kembali'], batal: ['batal'],
};
const RESERVED = `COALESCE((SELECT sum(CASE WHEN n.status='menunggu_cek' THEN ni.loaded ELSE ni.qty END)
  FROM nota_items ni JOIN notas n ON n.id=ni.nota_id WHERE ni.item_id=i.id AND n.status IN ('menunggu_muat','menunggu_serah','menunggu_cek')),0)::float8`;
const ITEM_COLS = `i.id, i.code, i.name, i.category, i.unit, i.stock::float8 AS stock, i.min_stock::float8 AS min_stock, ${RESERVED} AS reserved`;
const NOTA_COLS = `n.id, n.no, n.nota_date::text AS nota_date, n.customer, n.phone, n.address, n.kind, n.status, n.note, n.receiver,
  n.return_pending, n.driver_id, n.vehicle_id, n.created_at, n.updated_at, n.done_at, d.name AS driver, v.name AS vehicle, v.plate,
  (SELECT count(*)::int FROM nota_items x WHERE x.nota_id=n.id) AS item_count`;
const NOTA_FROM = `FROM notas n LEFT JOIN users d ON d.id=n.driver_id LEFT JOIN vehicles v ON v.id=n.vehicle_id`;

const bad = (m, s = 400) => { throw new AppError(s, m); };
const str = (v, label, { max = 200, required = true } = {}) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) bad(`${label} wajib diisi`);
  if (s.length > max) bad(`${label} terlalu panjang`);
  return s;
};
const num = (v, label, { min = 0, gt = false } = {}) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || (gt && v === min) || v > 1e9) bad(`${label} tidak valid`);
  return Math.round(v * 1000) / 1000;
};
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const intId = (v) => (/^\d{1,9}$/.test(String(v)) ? Number(v) : bad('Data tidak ditemukan', 404));

export function createApp(db, { demo = process.env.DEMO_MODE === 'true', secure = process.env.NODE_ENV === 'production' } = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'",
    });
    next();
  });
  app.get('/healthz', async (_q, res) => { await db.query('SELECT 1'); res.json({ ok: true }); });

  const api = express.Router();
  app.use('/api', api);
  api.use((_q, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.use(express.json({ limit: '11mb' }));

  const publicUser = (u) => ({ id: u.id, name: u.name, username: u.username, roles: u.roles });
  async function startSession(res, user) {
    const token = newToken();
    await db.query('DELETE FROM sessions WHERE expires_at < now()');
    await db.query(`INSERT INTO sessions VALUES($1,$2,now()+interval '14 days')`, [hashToken(token), user.id]);
    res.cookie('sid', token, { httpOnly: true, sameSite: 'lax', secure, maxAge: 14 * 864e5 });
    res.json(publicUser(user));
  }
  const tries = new Map();
  const dummy = hashPassword(newToken());
  api.get('/mode', async (_q, res) => {
    const accounts = demo ? (await db.query('SELECT username, name, roles FROM users WHERE active ORDER BY id LIMIT 6')).rows : [];
    res.json({ demo, accounts });
  });
  api.post('/login', async (req, res) => {
    const username = str(req.body?.username, 'Username').toLowerCase();
    const password = str(req.body?.password, 'Password');
    const key = `${req.ip}|${username}`, now = Date.now();
    if (tries.size > 5000) tries.clear();
    const t = tries.get(key);
    const cur = t && t.until > now ? t : { n: 0, until: now + 10 * 60e3 };
    if (cur.n >= 8) bad('Terlalu banyak percobaan. Coba lagi dalam 10 menit.', 429);
    const u = (await db.query('SELECT * FROM users WHERE username=$1 AND active', [username])).rows[0];
    const ok = await checkPassword(password, u?.password_hash ?? await dummy);
    if (!u || !ok) { cur.n++; tries.set(key, cur); bad('Username atau password salah', 401); }
    tries.delete(key);
    await startSession(res, u);
  });
  api.post('/demo-login', async (req, res) => {
    if (!demo) bad('Tidak ditemukan', 404);
    const u = (await db.query('SELECT * FROM users WHERE username=$1 AND active', [str(req.body?.username, 'Akun')])).rows[0];
    if (!u) bad('Akun tidak ditemukan', 404);
    await startSession(res, u);
  });

  const readToken = (req) => /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie ?? '')?.[1];
  api.use(async (req, _res, next) => {
    const token = readToken(req);
    const u = token && (await db.query(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active`, [hashToken(token)])).rows[0];
    if (!u) bad('Silakan masuk dulu', 401);
    req.user = u;
    next();
  });
  const allow = (...roles) => (req, _res, next) => {
    if (!roles.some((r) => req.user.roles.includes(r))) bad('Akun ini tidak punya akses ke bagian tersebut', 403);
    next();
  };
  const office = allow('pemilik', 'admin', 'kepala');
  const isOffice = (u) => u.roles.some((r) => r !== 'supir');

  api.get('/me', (req, res) => res.json(publicUser(req.user)));
  api.post('/logout', async (req, res) => {
    await db.query('DELETE FROM sessions WHERE token_hash=$1', [hashToken(readToken(req))]);
    res.clearCookie('sid');
    res.json({ ok: true });
  });

  api.get('/dashboard', office, async (_q, res) => {
    const [counts, attention, low, drivers, latest] = await Promise.all([
      db.query(`SELECT n.status, count(*)::int AS c FROM notas n WHERE ${HARI_INI} GROUP BY 1`),
      db.query(`SELECT n.id, n.no, n.customer, n.status, n.return_pending,
        (SELECT e.note FROM events e WHERE e.nota_id=n.id AND e.note<>'' ORDER BY e.id DESC LIMIT 1) AS info
        FROM notas n WHERE n.status='gagal' OR (n.status='selisih' AND (n.return_pending OR n.done_at > now()-interval '2 days')) ORDER BY n.updated_at DESC LIMIT 5`),
      db.query(`SELECT * FROM (SELECT ${ITEM_COLS} FROM items i) i WHERE stock - reserved <= min_stock ORDER BY (stock-reserved)/GREATEST(min_stock,1) LIMIT 4`),
      db.query(`SELECT n.driver_id AS id, d.name, v.plate, n.status, n.id AS nota_id, n.no, n.address, n.updated_at
        ${NOTA_FROM} WHERE n.kind='antar' AND n.status IN ('menunggu_muat','menunggu_cek','diantar','tiba') ORDER BY d.name, n.updated_at DESC`),
      db.query(`SELECT ${NOTA_COLS} ${NOTA_FROM} ORDER BY n.updated_at DESC LIMIT 6`),
    ]);
    const c = Object.fromEntries(counts.rows.map((r) => [r.status, r.c]));
    const stages = Object.fromEntries(Object.entries(GROUPS).filter(([k]) => k !== 'batal').map(([k, l]) => [k, l.reduce((a, s) => a + (c[s] ?? 0), 0)]));
    const rank = { tiba: 4, diantar: 3, menunggu_cek: 2, menunggu_muat: 1 }, by = new Map();
    for (const r of drivers.rows) {
      const d = by.get(r.id);
      if (!d) by.set(r.id, { ...r, count: 1 });
      else by.set(r.id, rank[r.status] > rank[d.status] ? { ...r, count: d.count + 1 } : { ...d, count: d.count + 1 });
    }
    res.json({ stages, total: Object.values(stages).reduce((a, b) => a + b, 0), attention: attention.rows, low: low.rows, drivers: [...by.values()], latest: latest.rows });
  });

  const pageOf = (q) => Math.min(100000, Math.max(1, parseInt(q.page, 10) || 1));
  function notaFilter(req) {
    const w = [], p = [], q = req.query;
    const add = (sql, v) => { p.push(v); w.push(sql.replaceAll('?', `$${p.length}`)); };
    if (!isOffice(req.user)) add('n.driver_id=?', req.user.id);
    if (q.q) add(`(n.no ILIKE ? OR n.customer ILIKE ?)`, `%${String(q.q).slice(0, 80).replace(/[\\%_]/g, '\\$&')}%`);
    if (q.status === 'aktif') w.push(`n.status IN ${AKTIF}`);
    else if (q.status) add('n.status = ANY(?::text[])', Object.hasOwn(GROUPS, q.status) ? GROUPS[q.status] : [String(q.status)]);
    if (q.supir) add('n.driver_id=?', intId(q.supir));
    for (const [k, op] of [['dari', '>='], ['sampai', '<=']]) {
      if (!q[k]) continue;
      if (!isDate(q[k])) bad('Tanggal tidak valid');
      add(`n.nota_date ${op} ?::date`, q[k]);
    }
    if (q.hari === '1') w.push(HARI_INI);
    return { where: w.length ? `WHERE ${w.join(' AND ')}` : '', p };
  }
  api.get('/notas', async (req, res) => {
    const { where, p } = notaFilter(req), size = req.query.status === 'aktif' ? 50 : 10, page = pageOf(req.query); // tugas supir tidak boleh terpotong
    const [rows, total] = await Promise.all([
      db.query(`SELECT ${NOTA_COLS} ${NOTA_FROM} ${where} ORDER BY n.nota_date DESC, n.id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, p),
      db.query(`SELECT count(*)::int AS c FROM notas n ${where}`, p),
    ]);
    res.json({ rows: rows.rows, total: total.rows[0].c, page, size });
  });

  async function getNota(req, id) {
    const n = (await db.query(`SELECT ${NOTA_COLS} ${NOTA_FROM} WHERE n.id=$1`, [id])).rows[0];
    if (!n || (!isOffice(req.user) && n.driver_id !== req.user.id)) bad('Nota tidak ditemukan', 404);
    return n;
  }
  api.get('/notas/:id', async (req, res) => {
    const id = intId(req.params.id), nota = await getNota(req, id);
    const [items, photos, events] = await Promise.all([
      db.query(`SELECT ni.id, ni.item_id, i.name, i.category, i.unit, ni.qty::float8 AS qty, ni.loaded::float8 AS loaded, ni.checked::float8 AS checked,
        ni.received::float8 AS received, ni.returned::float8 AS returned, ni.reason FROM nota_items ni JOIN items i ON i.id=ni.item_id WHERE nota_id=$1 ORDER BY ni.id`, [id]),
      db.query('SELECT p.id, p.stage, p.created_at, u.name AS by FROM photos p LEFT JOIN users u ON u.id=p.user_id WHERE nota_id=$1 ORDER BY p.id', [id]),
      db.query('SELECT e.id, e.type, e.note, e.created_at, u.name AS by FROM events e LEFT JOIN users u ON u.id=e.user_id WHERE nota_id=$1 ORDER BY e.id', [id]),
    ]);
    res.json({ ...nota, items: items.rows, photos: photos.rows, events: events.rows });
  });
  api.get('/photos/:id', async (req, res) => {
    const p = (await db.query('SELECT nota_id, mime, data FROM photos WHERE id=$1', [intId(req.params.id)])).rows[0];
    if (!p) bad('Foto tidak ditemukan', 404);
    await getNota(req, p.nota_id);
    res.set({ 'Content-Type': p.mime, 'Cache-Control': 'private, max-age=86400', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" });
    res.send(Buffer.from(p.data));
  });

  async function saveNota(tx, user, b, id) {
    const kind = ['antar', 'ambil'].includes(b.kind) ? b.kind : bad('Pilih diantar atau diambil');
    const antar = kind === 'antar';
    const no = str(b.no, 'Nomor nota', { max: 40 }).toUpperCase();
    if (!isDate(b.nota_date)) bad('Tanggal nota tidak valid');
    const vals = [no, b.nota_date, str(b.customer, 'Nama customer'), str(b.phone, 'Nomor HP', { max: 30, required: antar }),
      str(b.address, 'Alamat', { max: 500, required: antar }), kind, antar ? intId(b.driver_id || bad('Pilih supir')) : null,
      antar ? intId(b.vehicle_id || bad('Pilih mobil')) : null, antar ? 'menunggu_muat' : 'menunggu_serah', str(b.note, 'Catatan', { max: 500, required: false })];
    const items = Array.isArray(b.items) ? b.items.slice(0, 100) : [];
    if (!items.length) bad('Tambahkan minimal 1 barang');
    if (new Set(items.map((i) => Number(i.item_id))).size !== items.length) bad('Ada barang yang tertulis dua kali. Gabungkan jumlahnya.');
    if (antar) {
      if (!(await tx.query(`SELECT 1 FROM users WHERE id=$1 AND active AND 'supir'=ANY(roles)`, [vals[6]])).rows.length) bad('Supir tidak tersedia');
      if (!(await tx.query('SELECT 1 FROM vehicles WHERE id=$1 AND active', [vals[7]])).rows.length) bad('Mobil tidak tersedia');
    }
    const dup = (await tx.query('SELECT id, customer FROM notas WHERE no=$1 AND id<>$2', [no, id ?? 0])).rows[0];
    if (dup) bad(`Nota ${no} sudah ada atas nama ${dup.customer}`, 409);
    if (id) {
      const cur = (await tx.query('SELECT status FROM notas WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!cur) bad('Nota tidak ditemukan', 404);
      if (!['menunggu_muat', 'menunggu_serah'].includes(cur.status)) bad('Nota yang sudah dimuat tidak bisa diubah', 409);
      await tx.query(`UPDATE notas SET no=$1,nota_date=$2,customer=$3,phone=$4,address=$5,kind=$6,driver_id=$7,vehicle_id=$8,status=$9,note=$10,updated_at=now() WHERE id=$11`, [...vals, id]);
      await tx.query('DELETE FROM nota_items WHERE nota_id=$1', [id]);
    } else {
      id = (await tx.query(`INSERT INTO notas(no,nota_date,customer,phone,address,kind,driver_id,vehicle_id,status,note,created_by)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`, [...vals, user.id])).rows[0].id;
    }
    for (const it of items) await tx.query('INSERT INTO nota_items(nota_id,item_id,qty) VALUES($1,$2,$3)', [id, intId(it.item_id), num(it.qty, 'Jumlah barang', { gt: true })]);
    return id;
  }
  const writeNota = async (req, id, event) => {
    try {
      return await db.tx(async (tx) => {
        const nid = await saveNota(tx, req.user, req.body ?? {}, id);
        await tx.query('INSERT INTO events(nota_id,user_id,type) VALUES($1,$2,$3)', [nid, req.user.id, event]);
        return nid;
      });
    } catch (e) {
      if (e.code === '23505') bad('Nomor nota sudah dipakai', 409);
      if (e.code === '23503') bad('Barang tidak ditemukan');
      throw e;
    }
  };
  api.post('/notas', office, async (req, res) => res.status(201).json({ id: await writeNota(req, null, 'input') }));
  api.put('/notas/:id', office, async (req, res) => res.json({ id: await writeNota(req, intId(req.params.id), 'ubah') }));
  api.post('/notas/:id/aksi', async (req, res) => res.json(await runAction(db, req.user, intId(req.params.id), req.body)));

  api.get('/ref', office, async (_q, res) => {
    const [drivers, vehicles] = await Promise.all([
      db.query(`SELECT id, name FROM users WHERE active AND 'supir'=ANY(roles) ORDER BY name`),
      db.query('SELECT id, name, plate FROM vehicles WHERE active ORDER BY name')]);
    res.json({ drivers: drivers.rows, vehicles: vehicles.rows });
  });

  api.get('/items', office, async (_q, res) => res.json((await db.query(`SELECT ${ITEM_COLS} FROM items i ORDER BY i.category, i.name`)).rows));
  api.post('/items', allow('pemilik', 'admin'), async (req, res) => {
    const b = req.body ?? {};
    const v = [str(b.code, 'Kode', { max: 30 }).toUpperCase(), str(b.name, 'Nama barang'), str(b.category, 'Kategori', { max: 40 }), str(b.unit, 'Satuan', { max: 20 }), num(b.min_stock ?? 0, 'Stok minimum')];
    const stock = num(b.stock ?? 0, 'Stok awal');
    try {
      const id = await db.tx(async (tx) => {
        const nid = (await tx.query('INSERT INTO items(code,name,category,unit,min_stock) VALUES($1,$2,$3,$4,$5) RETURNING id', v)).rows[0].id;
        await moveStock(tx, { itemId: nid, qty: stock, kind: 'awal', userId: req.user.id });
        return nid;
      });
      res.status(201).json({ id });
    } catch (e) {
      if (e.code === '23505') bad('Kode barang sudah dipakai', 409);
      throw e;
    }
  });
  api.get('/items/:id/mutasi', office, async (req, res) => res.json((await db.query(
    `SELECT m.id, m.qty::float8 AS qty, m.kind, m.note, m.created_at, m.nota_id, n.customer, u.name AS by
     FROM stock_moves m LEFT JOIN users u ON u.id=m.user_id LEFT JOIN notas n ON n.id=m.nota_id
     WHERE m.item_id=$1 ORDER BY m.id DESC LIMIT 5`, [intId(req.params.id)])).rows));
  api.post('/items/:id/koreksi', allow('pemilik'), async (req, res) => {
    const id = intId(req.params.id), fisik = num(req.body?.stock, 'Jumlah fisik'), note = str(req.body?.note, 'Alasan');
    await db.tx(async (tx) => {
      const it = (await tx.query('SELECT stock::float8 AS stock FROM items WHERE id=$1 FOR UPDATE', [id])).rows[0] ?? bad('Barang tidak ditemukan', 404);
      await moveStock(tx, { itemId: id, qty: Math.round((fisik - it.stock) * 1000) / 1000, kind: 'koreksi', userId: req.user.id, note });
    });
    res.json({ ok: true });
  });
  api.get('/barang-masuk', office, async (_q, res) => res.json((await db.query(
    `SELECT m.id, i.name, i.unit, m.qty::float8 AS qty, m.note, m.created_at, u.name AS by FROM stock_moves m JOIN items i ON i.id=m.item_id LEFT JOIN users u ON u.id=m.user_id
     WHERE m.kind='masuk' ORDER BY m.id DESC LIMIT 8`)).rows));
  api.post('/barang-masuk', office, async (req, res) => {
    const supplier = str(req.body?.supplier, 'Supplier'), items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 100) : [];
    if (!items.length) bad('Tambahkan minimal 1 barang');
    const list = items.map((i) => ({ itemId: intId(i.item_id), qty: num(i.qty, 'Jumlah barang', { gt: true }) })).sort((a, b) => a.itemId - b.itemId);
    await db.tx(async (tx) => { for (const i of list) await moveStock(tx, { ...i, kind: 'masuk', userId: req.user.id, note: supplier }); });
    res.status(201).json({ ok: true });
  });

  api.get('/riwayat', office, async (req, res) => {
    const q = req.query, w = [], p = [], size = 20, page = pageOf(q);
    const add = (sql, v) => { p.push(v); w.push(sql.replace('?', `$${p.length}`)); };
    // Setiap kata harus cocok, jadi "semen makmur" menemukan semen yang dibeli CV Makmur.
    for (const kata of str(q.q, 'Pencarian', { required: false }).toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8)) {
      add("position(?::text IN lower(concat_ws(' ', i.name, i.code, i.category, n.customer, m.note))) > 0", kata);
    }
    if (q.jenis) add('m.kind = ?', String(q.jenis));
    for (const [k, op, geser] of [['dari', '>=', 0], ['sampai', '<', 1]]) {
      if (!q[k]) continue;
      if (!isDate(q[k])) bad('Tanggal tidak valid');
      add(`m.created_at ${op} (?::date + ${geser})::timestamp AT TIME ZONE 'Asia/Jakarta'`, q[k]);
    }
    const from = `FROM stock_moves m JOIN items i ON i.id=m.item_id LEFT JOIN notas n ON n.id=m.nota_id ${w.length ? `WHERE ${w.join(' AND ')}` : ''}`;
    const [rows, total] = await Promise.all([
      db.query(`SELECT m.id, m.created_at, m.qty::float8 AS qty, m.kind, m.note, m.nota_id, n.customer, i.name, i.unit ${from}
        ORDER BY m.created_at DESC, m.id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, p),
      db.query(`SELECT count(*)::int AS c ${from}`, p),
    ]);
    res.json({ rows: rows.rows, total: total.rows[0].c, page, size });
  });

  const reportRange = (q) => {
    if (!isDate(q.dari) || !isDate(q.sampai)) bad('Pilih rentang tanggal');
    return [q.dari, q.sampai];
  };
  api.get('/laporan', allow('pemilik', 'admin'), async (req, res) => {
    const p = reportRange(req.query);
    // Rentang lebih dari sebulan diringkas per bulan supaya grafiknya tetap pendek.
    const tgl = Date.parse(p[1]) - Date.parse(p[0]) > 31 * 864e5 ? `to_char(nota_date,'YYYY-MM')` : 'nota_date::text';
    const [days, drivers, goods] = await Promise.all([
      db.query(`SELECT ${tgl} AS tgl, count(*) FILTER (WHERE status='selesai')::int AS selesai, count(*) FILTER (WHERE status='selisih')::int AS selisih,
        count(*) FILTER (WHERE status IN ('gagal','kembali'))::int AS gagal, count(*) FILTER (WHERE status IN ${AKTIF})::int AS proses
        FROM notas WHERE nota_date BETWEEN $1::date AND $2::date AND status<>'batal' GROUP BY 1 ORDER BY 1 DESC`, p),
      db.query(`SELECT d.name, count(*)::int AS total, count(*) FILTER (WHERE n.status='selesai')::int AS selesai, count(*) FILTER (WHERE n.status='selisih')::int AS selisih,
        count(*) FILTER (WHERE n.status IN ('gagal','kembali'))::int AS gagal
        FROM notas n JOIN users d ON d.id=n.driver_id WHERE nota_date BETWEEN $1::date AND $2::date AND n.status<>'batal' GROUP BY d.id, d.name ORDER BY total DESC`, p),
      db.query(`SELECT i.id, i.name, i.unit, COALESCE(-sum(m.qty) FILTER (WHERE m.kind='keluar'),0)::float8 AS keluar, COALESCE(sum(m.qty) FILTER (WHERE m.kind='masuk'),0)::float8 AS masuk,
        COALESCE(sum(m.qty) FILTER (WHERE m.kind='kembali'),0)::float8 AS kembali
        FROM stock_moves m JOIN items i ON i.id=m.item_id WHERE (m.created_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN $1::date AND $2::date AND m.kind IN ('keluar','masuk','kembali')
        GROUP BY i.id, i.name, i.unit ORDER BY count(*) DESC, i.name`, p),
    ]);
    res.json({ days: days.rows, drivers: drivers.rows, goods: goods.rows });
  });
  api.get('/laporan.csv', allow('pemilik', 'admin'), async (req, res) => {
    const { rows } = await db.query(`SELECT n.no, n.nota_date::text AS tgl, n.customer, n.kind, d.name AS supir, v.plate, n.status, i.name AS barang, i.unit,
      ni.qty::float8 AS qty, ni.loaded::float8 AS loaded, ni.received::float8 AS received, ni.returned::float8 AS returned, ni.reason
      ${NOTA_FROM} JOIN nota_items ni ON ni.nota_id=n.id JOIN items i ON i.id=ni.item_id WHERE n.nota_date BETWEEN $1::date AND $2::date ORDER BY n.id, ni.id`, reportRange(req.query));
    const cell = (v) => {
      if (v == null) return '';
      if (typeof v === 'number') return String(v).replace('.', ',');
      const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; // cegah rumus ikut jalan saat dibuka di Excel
      return `"${s.replaceAll('"', '""')}"`;
    };
    const head = ['No nota', 'Tanggal', 'Customer', 'Jenis', 'Supir', 'Plat', 'Status', 'Barang', 'Satuan', 'Jumlah nota', 'Dimuat', 'Diterima', 'Kembali', 'Alasan'];
    res.attachment(`laporan-${req.query.dari}-${req.query.sampai}.csv`).type('text/csv; charset=utf-8');
    res.send('\ufeff' + [head.join(';'), ...rows.map((r) => Object.values(r).map(cell).join(';'))].join('\r\n'));
  });

  const ROLES = ['pemilik', 'admin', 'kepala', 'supir'];
  const cleanRoles = (r) => {
    const l = Array.isArray(r) ? [...new Set(r)] : [];
    if (!l.length || l.some((x) => !ROLES.includes(x))) bad('Pilih minimal 1 peran');
    return l;
  };
  const password = (v) => (typeof v === 'string' && v.length >= 8 && v.length <= 200 ? v : bad('Password minimal 8 karakter'));
  // Pada mode demo siapa pun bisa masuk sebagai pemilik, jadi akun contoh tidak boleh dirusak.
  const manage = (_req, _res, next) => { if (demo) bad('Pengelolaan akun dan mobil dikunci di mode demo', 403); next(); };
  api.get('/users', allow('pemilik'), async (_q, res) => res.json((await db.query('SELECT id, username, name, roles, active FROM users ORDER BY active DESC, id')).rows));
  api.post('/users', allow('pemilik'), manage, async (req, res) => {
    const username = str(req.body?.username, 'Username', { max: 30 }).toLowerCase();
    if (!/^[a-z0-9._]+$/.test(username)) bad('Username hanya huruf kecil, angka, titik, dan garis bawah');
    const v = [username, str(req.body.name, 'Nama'), cleanRoles(req.body.roles), await hashPassword(password(req.body.password))];
    try { await db.query('INSERT INTO users(username,name,roles,password_hash) VALUES($1,$2,$3,$4)', v); } catch (e) {
      if (e.code === '23505') bad('Username sudah dipakai', 409);
      throw e;
    }
    res.status(201).json({ ok: true });
  });
  api.patch('/users/:id', allow('pemilik'), manage, async (req, res) => {
    const id = intId(req.params.id), b = req.body ?? {};
    if (typeof b.active === 'boolean') {
      if (id === req.user.id) bad('Akun yang sedang dipakai tidak bisa dinonaktifkan');
      await db.query('UPDATE users SET active=$2 WHERE id=$1', [id, b.active]);
    }
    if (b.password != null) await db.query('UPDATE users SET password_hash=$2 WHERE id=$1', [id, await hashPassword(password(b.password))]);
    if (b.active === false || b.password != null) await db.query('DELETE FROM sessions WHERE user_id=$1 AND user_id<>$2', [id, req.user.id]);
    res.json({ ok: true });
  });
  api.get('/vehicles', allow('pemilik'), async (_q, res) => res.json((await db.query('SELECT * FROM vehicles ORDER BY active DESC, name')).rows));
  api.post('/vehicles', allow('pemilik'), manage, async (req, res) => {
    try {
      await db.query('INSERT INTO vehicles(name,plate) VALUES($1,$2)', [str(req.body?.name, 'Nama mobil'), str(req.body?.plate, 'Plat nomor', { max: 15 }).toUpperCase()]);
    } catch (e) {
      if (e.code === '23505') bad('Plat nomor sudah terdaftar', 409);
      throw e;
    }
    res.status(201).json({ ok: true });
  });
  api.patch('/vehicles/:id', allow('pemilik'), manage, async (req, res) => {
    if (typeof req.body?.active !== 'boolean') bad('Data tidak valid');
    await db.query('UPDATE vehicles SET active=$2 WHERE id=$1', [intId(req.params.id), req.body.active]);
    res.json({ ok: true });
  });
  api.use(() => bad('Tidak ditemukan', 404));

  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
  app.use(express.static(dist));
  app.get('/{*any}', (_q, res) => res.sendFile(path.join(dist, 'index.html')));
  app.use((err, _req, res, _next) => {
    const known = err instanceof AppError;
    const status = known ? err.status : err.type === 'entity.too.large' ? 413 : err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: known ? err.message : status === 413 ? 'Foto terlalu besar. Kurangi jumlahnya.' : status === 500 ? 'Server bermasalah. Coba lagi sebentar.' : 'Permintaan tidak valid' });
  });
  return app;
}
