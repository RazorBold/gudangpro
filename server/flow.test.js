import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db.js';
import { seed } from './seed.js';
import { createApp } from './app.js';

const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';
let db, server, base, n = 0;
const cookie = {};
async function call(user, method, url, body) {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', cookie: cookie[user] ?? '' }, body: body && JSON.stringify(body) });
  if (url.endsWith('login') && r.ok) cookie[user] = r.headers.get('set-cookie').split(';')[0];
  return { status: r.status, body: await r.json().catch(() => null) };
}
const stock = async (id) => (await db.query('SELECT stock::float8 s FROM items WHERE id=$1', [id])).rows[0].s;
async function buat(qty = 5, extra = {}) {
  const r = await call('sari', 'POST', '/notas', { no: `T-${++n}`, nota_date: '2026-12-19', customer: 'Tes', phone: '08', address: 'Jl', kind: 'antar', driver_id: 4, vehicle_id: 1, items: [{ item_id: 1, qty }], ...extra });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return (await call('sari', 'GET', `/notas/${r.body.id}`)).body;
}
const aksi = (u, nota, type, qty, extra = {}) => call(u, 'POST', `/notas/${nota.id}/aksi`, { type, photos: [JPG], items: nota.items.map((i) => ({ id: i.id, qty: qty ?? i.qty })), ...extra });

test.before(async () => {
  db = await openDb('', 'memory://');
  await seed(db, 'rahasia-tes');
  server = createApp(db, { demo: false, secure: false }).listen(0);
  base = `http://localhost:${server.address().port}/api`;
  for (const u of ['budi', 'sari', 'hendra', 'andi', 'rudi']) assert.equal((await call(u, 'POST', '/login', { username: u, password: 'rahasia-tes' })).status, 200);
});
test.after(async () => { server.closeAllConnections(); server.close(); await db.close(); });

test('alur antar lengkap, stok terpotong sekali saat supir berangkat', async () => {
  const s0 = await stock(1), nota = await buat(5);
  assert.equal((await aksi('andi', nota, 'cek')).status, 409);
  assert.equal((await aksi('hendra', nota, 'muat', undefined, { photos: [] })).status, 400);
  assert.equal((await aksi('hendra', nota, 'muat')).body.status, 'menunggu_cek');
  assert.equal(await stock(1), s0);
  const dua = await Promise.all([aksi('andi', nota, 'cek'), aksi('andi', nota, 'cek')]);
  assert.deepEqual(dua.map((r) => r.status).sort(), [200, 409]);
  assert.equal(await stock(1), s0 - 5);
  assert.equal((await aksi('andi', nota, 'bongkar')).status, 409);
  assert.equal((await aksi('andi', nota, 'tiba')).body.status, 'tiba');
  assert.equal((await aksi('andi', nota, 'bongkar')).body.status, 'selesai');
});

test('supir menemukan selisih: kembali ke gudang, stok tetap', async () => {
  const s0 = await stock(1), nota = await buat(5);
  await aksi('hendra', nota, 'muat');
  assert.equal((await aksi('andi', nota, 'cek', 4)).status, 400);
  const r = await call('andi', 'POST', `/notas/${nota.id}/aksi`, { type: 'cek', items: [{ id: nota.items[0].id, qty: 4, reason: 'Kurang 1' }] });
  assert.equal(r.body.status, 'menunggu_muat');
  assert.equal(await stock(1), s0);
});

test('gagal antar lalu barang kembali: stok pulih dan hanya sekali', async () => {
  const s0 = await stock(1), nota = await buat(5);
  await aksi('hendra', nota, 'muat');
  await aksi('andi', nota, 'cek');
  assert.equal((await aksi('andi', nota, 'gagal')).status, 400);
  assert.equal((await aksi('andi', nota, 'gagal', undefined, { note: 'Rumah kosong' })).body.status, 'gagal');
  assert.equal(await stock(1), s0 - 5);
  assert.equal((await aksi('hendra', nota, 'kembali')).body.status, 'kembali');
  assert.equal((await aksi('hendra', nota, 'kembali')).status, 409);
  assert.equal(await stock(1), s0);
});

test('sebagian ditolak customer: sisanya bisa diterima kembali', async () => {
  const s0 = await stock(1), nota = await buat(5);
  await aksi('hendra', nota, 'muat');
  await aksi('andi', nota, 'cek');
  await aksi('andi', nota, 'tiba');
  await call('andi', 'POST', `/notas/${nota.id}/aksi`, { type: 'bongkar', photos: [JPG], items: [{ id: nota.items[0].id, qty: 3, reason: 'Ditolak' }] });
  assert.equal((await aksi('hendra', nota, 'kembali', 2)).body.status, 'selisih');
  assert.equal(await stock(1), s0 - 3);
});

test('stok catatan kurang: mobil tidak bisa berangkat', async () => {
  const s0 = await stock(1), nota = await buat(s0 + 1);
  await aksi('hendra', nota, 'muat');
  const r = await aksi('andi', nota, 'cek');
  assert.equal(r.status, 409);
  assert.match(r.body.error, /mengoreksi stok/);
  assert.equal(await stock(1), s0);
  assert.equal((await aksi('sari', nota, 'batal', undefined, { note: 'Tes' })).body.status, 'batal');
});

test('diambil customer: langsung selesai dan stok berkurang', async () => {
  const s0 = await stock(1), nota = await buat(2, { kind: 'ambil', phone: '', address: '' });
  assert.equal((await aksi('hendra', nota, 'serah')).body.status, 'selesai');
  assert.equal(await stock(1), s0 - 2);
});

test('batasan akun', async () => {
  const nota = await buat(1);
  assert.equal((await call('rudi', 'GET', `/notas/${nota.id}`)).status, 404);
  await aksi('hendra', nota, 'muat');
  assert.equal((await aksi('rudi', nota, 'cek')).status, 403);
  assert.equal((await aksi('budi', nota, 'cek')).status, 403);
  assert.equal((await call('andi', 'GET', '/dashboard')).status, 403);
  assert.equal((await call('sari', 'GET', '/users')).status, 403);
  assert.equal((await call('sari', 'POST', '/items/1/koreksi', { stock: 1, note: 'x' })).status, 403);
  assert.equal((await call('anon', 'GET', '/notas')).status, 401);
  assert.equal((await call('anon', 'POST', '/demo-login', { username: 'budi' })).status, 404);
  const foto = (await db.query(`SELECT p.id FROM photos p JOIN notas n ON n.id=p.nota_id WHERE n.driver_id=4 LIMIT 1`)).rows[0].id;
  assert.equal((await call('rudi', 'GET', `/photos/${foto}`)).status, 404);
  assert.equal((await call('budi', 'PATCH', '/users/5', { active: false })).status, 200);
  assert.equal((await call('rudi', 'GET', '/me')).status, 401);
});

test('nomor nota ganda ditolak, dashboard cocok dengan daftar', async () => {
  await buat(1, { no: 'GANDA-1' });
  const r = await call('sari', 'POST', '/notas', { no: 'ganda-1', nota_date: '2026-12-19', customer: 'B', kind: 'ambil', items: [{ item_id: 1, qty: 1 }] });
  assert.equal(r.status, 409);
  const d = (await call('budi', 'GET', '/dashboard')).body;
  assert.equal((await call('budi', 'GET', '/notas?hari=1')).body.total, d.total);
  for (const g of Object.keys(d.stages)) assert.equal((await call('budi', 'GET', `/notas?hari=1&status=${g}`)).body.total, d.stages[g]);
  assert.equal((await call('budi', 'GET', '/laporan?dari=2026-01-01&sampai=2027-12-31')).status, 200);
  assert.equal((await call('budi', 'GET', '/laporan.csv?dari=2026-01-01&sampai=2027-12-31')).status, 200);
  assert.equal((await call('budi', 'GET', '/items')).status, 200);
});

test('riwayat barang menampilkan pembeli dan supplier, dan jumlahnya sama dengan stok', async () => {
  const nota = await buat(4, { customer: 'Bu Zubaidah 100%' }), hari = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  const cari = async (q, u = 'budi', r = `dari=${hari}&sampai=${hari}`) => call(u, 'GET', `/riwayat?${r}&q=${encodeURIComponent(q)}`);
  assert.equal((await cari('bu zubaidah')).body.rows.length, 0); // belum berangkat, belum keluar
  await aksi('hendra', nota, 'muat'); await aksi('andi', nota, 'cek');
  const [keluar] = (await cari('zubaidah 100%')).body.rows;
  assert.deepEqual([keluar.customer, keluar.qty, keluar.nota_id, keluar.kind], ['Bu Zubaidah 100%', -4, nota.id, 'keluar']);
  await call('sari', 'POST', '/barang-masuk', { supplier: 'PT Uji Pasok', items: [{ item_id: 1, qty: 7 }] });
  const [masuk] = (await cari('uji pasok')).body.rows;
  assert.deepEqual([masuk.qty, masuk.customer, masuk.note], [7, null, 'PT Uji Pasok']);
  assert.equal((await cari('%')).body.rows.every((m) => m.customer?.includes('%')), true);
  assert.equal((await cari('zubaidah', 'budi', 'dari=2020-01-01&sampai=2020-01-02')).body.rows.length, 0);
  assert.equal((await cari('', 'hendra')).status, 200); assert.equal((await cari('', 'andi')).status, 403);
  assert.equal((await cari('semen zubaidah')).body.total, 1); // semua kata harus cocok
  assert.equal((await cari('', 'budi', 'jenis=masuk')).body.rows.every((m) => m.kind === 'masuk'), true);
  assert.equal((await cari('', 'budi', 'dari=kemarin')).status, 400);
  assert.equal((await call('hendra', 'GET', '/items/1/mutasi')).body.find((m) => m.nota_id === nota.id).customer, 'Bu Zubaidah 100%');
  const total = (await db.query('SELECT sum(qty)::float8 s FROM stock_moves WHERE item_id=1')).rows[0].s;
  assert.equal(total, await stock(1));
});

test('data banyak: halaman tidak terpotong atau dobel, tugas supir tampil semua', async () => {
  const semua = [], a = (await call('budi', 'GET', '/riwayat')).body;
  for (let h = 1; h <= Math.ceil(a.total / a.size); h++) semua.push(...(await call('budi', 'GET', `/riwayat?page=${h}`)).body.rows.map((m) => m.id));
  assert.equal(semua.length, a.total); assert.equal(new Set(semua).size, a.total); assert.ok(a.total > a.size);
  const andi = (await call('andi', 'GET', '/me')).body.id;
  for (let i = 0; i < 12; i++) await buat(1, { driver_id: andi });
  const t = (await call('andi', 'GET', '/notas?supir=' + andi + '&status=aktif')).body;
  assert.ok(t.total >= 12); assert.equal(t.rows.length, t.total);
  const bulanan = (await call('budi', 'GET', '/laporan?dari=2026-01-01&sampai=2026-12-31')).body.days, harian = (await call('budi', 'GET', '/laporan?dari=2026-12-01&sampai=2026-12-31')).body.days;
  const jumlah = (l) => l.reduce((x, d) => x + d.selesai + d.selisih + d.gagal + d.proses, 0);
  assert.match(bulanan[0].tgl, /^\d{4}-\d{2}$/); assert.match(harian[0].tgl, /^\d{4}-\d{2}-\d{2}$/); assert.ok(jumlah(bulanan) >= jumlah(harian));
});
