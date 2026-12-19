// Aturan alur nota: siapa boleh melakukan apa, dari status mana, dan efeknya ke stok.
export class AppError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (s, m) => { throw new AppError(s, m); };

const RULES = {
  muat:    { from: ['menunggu_muat'], role: 'kepala', photo: true, items: 'qty' },
  serah:   { from: ['menunggu_serah'], role: 'kepala', photo: true, items: 'qty' },
  cek:     { from: ['menunggu_cek'], role: 'supir', items: 'loaded' },
  tiba:    { from: ['diantar'], role: 'supir', photo: true },
  bongkar: { from: ['tiba'], role: 'supir', photo: true, items: 'loaded' },
  gagal:   { from: ['diantar', 'tiba'], role: 'supir', photo: true, reason: true },
  kembali: { from: ['gagal', 'selisih'], role: 'kepala,admin', items: 'sisa' },
  batal:   { from: ['menunggu_muat', 'menunggu_serah', 'menunggu_cek'], role: 'admin,pemilik', reason: true },
};

const MAX_PHOTO = 1_500_000;
function decodePhotos(list) {
  if (!Array.isArray(list)) fail(400, 'Format foto tidak dikenali');
  if (list.length > 5) fail(400, 'Maksimal 5 foto per tahap');
  return list.map((s) => {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(s));
    if (!m) fail(400, 'Foto harus berformat JPEG');
    const buf = Buffer.from(m[1], 'base64');
    if (buf[0] !== 0xff || buf[1] !== 0xd8) fail(400, 'File foto rusak, ambil ulang');
    if (buf.length > MAX_PHOTO) fail(413, 'Ukuran foto terlalu besar');
    return buf;
  });
}

const r3 = (n) => Math.round(n * 1000) / 1000;

export async function moveStock(tx, { itemId, qty, kind, notaId = null, userId, note = '' }) {
  if (!qty) return;
  const { rows } = await tx.query(
    'UPDATE items SET stock = stock + $2::numeric WHERE id = $1 AND stock + $2::numeric >= 0 RETURNING id', [itemId, qty]);
  if (!rows.length) {
    const it = (await tx.query('SELECT name, unit, stock::float8 AS stock FROM items WHERE id=$1', [itemId])).rows[0];
    if (!it) fail(404, 'Barang tidak ditemukan');
    fail(409, `Stok ${it.name} tercatat ${it.stock} ${it.unit}, kurang dari ${Math.abs(qty)} yang akan keluar. Minta pemilik mengoreksi stok dulu.`);
  }
  await tx.query('INSERT INTO stock_moves(item_id,qty,kind,nota_id,user_id,note) VALUES($1,$2,$3,$4,$5,$6)',
    [itemId, qty, kind, notaId, userId, note]);
}

export async function runAction(db, user, id, body) {
  const type = body?.type;
  const rule = Object.hasOwn(RULES, type ?? '') ? RULES[type] : fail(400, 'Tindakan tidak dikenal');
  if (!rule.role.split(',').some((r) => user.roles.includes(r))) fail(403, 'Akun ini tidak boleh melakukan tindakan tersebut');
  const note = String(body.note ?? '').trim().slice(0, 500);
  const photos = decodePhotos(body.photos ?? []);
  if (rule.photo && !photos.length) fail(400, 'Ambil minimal 1 foto dulu');
  if (rule.reason && !note) fail(400, 'Isi alasannya dulu');

  return db.tx(async (tx) => {
    // Baris dikunci: kiriman ganda akan melihat status baru dan ditolak, stok tidak terpotong dua kali.
    const nota = (await tx.query('SELECT * FROM notas WHERE id=$1 FOR UPDATE', [id])).rows[0];
    if (!nota) fail(404, 'Nota tidak ditemukan');
    if (rule.role === 'supir' && nota.driver_id !== user.id) fail(403, 'Nota ini bukan tugas Anda');
    if (!rule.from.includes(nota.status)) fail(409, 'Nota sudah diproses di perangkat lain. Muat ulang untuk melihat status terbaru.');
    if (type === 'kembali' && !nota.return_pending) fail(409, 'Barang kembali sudah dikonfirmasi');

    const rows = (await tx.query(`SELECT ni.id, ni.item_id, i.name, ni.qty::float8 AS qty, ni.loaded::float8 AS loaded,
      ni.received::float8 AS received FROM nota_items ni JOIN items i ON i.id=ni.item_id WHERE nota_id=$1 ORDER BY ni.item_id`, [id])).rows;

    let sama = true;
    if (rule.items) {
      const sent = new Map((Array.isArray(body.items) ? body.items : []).map((x) => [x.id, x]));
      for (const r of rows) {
        r.expected = rule.items === 'sisa' ? r3((r.loaded ?? 0) - (r.received ?? 0)) : r[rule.items];
        const s = sent.get(r.id);
        if (!s || typeof s.qty !== 'number' || !Number.isFinite(s.qty) || s.qty < 0) fail(400, `${r.name} belum diceklis`);
        r.actual = r3(s.qty);
        r.reason = String(s.reason ?? '').trim().slice(0, 200);
        if (r.actual > r.expected && type !== 'cek') fail(400, `Jumlah ${r.name} melebihi ${r.expected}`);
        if (r.actual !== r.expected) {
          sama = false;
          if (!r.reason) fail(400, `Isi alasan selisih untuk ${r.name}`);
        }
      }
      if (['muat', 'serah'].includes(type) && !rows.some((r) => r.actual > 0)) fail(400, 'Tidak ada barang yang dimuat. Batalkan nota jika memang tidak jadi.');
    }
    const save = async (col) => {
      for (const r of rows) await tx.query(
        `UPDATE nota_items SET ${col}=$2, reason = CASE WHEN $3::text <> '' THEN $3::text ELSE reason END WHERE id=$1`, [r.id, r.actual, r.reason]);
    };
    const out = async (kind, sign, key) => {
      for (const r of rows) await moveStock(tx, { itemId: r.item_id, qty: sign * r[key], kind, notaId: id, userId: user.id, note: nota.no });
    };

    let status, pending = false, done = false, event = type;
    if (type === 'muat') { await save('loaded'); status = 'menunggu_cek'; }
    if (type === 'serah') {
      await save('loaded');
      await tx.query('UPDATE nota_items SET received=loaded WHERE nota_id=$1', [id]);
      await out('keluar', -1, 'actual');
      status = sama ? 'selesai' : 'selisih'; done = true;
    }
    if (type === 'cek') {
      if (sama) { await save('checked'); await out('keluar', -1, 'loaded'); status = 'diantar'; }
      else {
        await save('checked');
        await tx.query('UPDATE nota_items SET loaded=NULL WHERE nota_id=$1', [id]);
        status = 'menunggu_muat'; event = 'tolak';
      }
    }
    if (type === 'tiba') status = 'tiba';
    if (type === 'bongkar') {
      await save('received');
      status = rows.every((r) => r.actual === r.qty) ? 'selesai' : 'selisih';
      pending = !sama; done = true;
    }
    if (type === 'gagal') {
      await tx.query('UPDATE nota_items SET received=0 WHERE nota_id=$1', [id]);
      status = 'gagal'; pending = true; done = true;
    }
    if (type === 'kembali') { await save('returned'); await out('kembali', 1, 'actual'); status = nota.status === 'gagal' ? 'kembali' : 'selisih'; }
    if (type === 'batal') { status = 'batal'; done = true; }

    const selisih = rows.filter((r) => r.reason && r.actual !== r.expected).map((r) => `${r.name} ${r.actual} dari ${r.expected} (${r.reason})`);
    const eventNote = [...selisih, note].filter(Boolean).join('. ');
    await tx.query(`UPDATE notas SET status=$2, return_pending=$3, updated_at=now(),
      done_at = CASE WHEN $4::boolean THEN now() ELSE done_at END, receiver = CASE WHEN $5::text <> '' THEN $5::text ELSE receiver END WHERE id=$1`,
      [id, status, pending, done, type === 'bongkar' || type === 'serah' ? String(body.receiver ?? '').trim().slice(0, 100) : '']);
    for (const p of photos) await tx.query('INSERT INTO photos(nota_id,stage,user_id,mime,data) VALUES($1,$2,$3,$4,$5)', [id, type, user.id, 'image/jpeg', p]);
    await tx.query('INSERT INTO events(nota_id,user_id,type,note) VALUES($1,$2,$3,$4)', [id, user.id, event, eventNote]);
    return { status };
  });
}
