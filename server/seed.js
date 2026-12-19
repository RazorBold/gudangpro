// Data contoh untuk presentasi. Hanya berjalan pada database kosong.
import { pathToFileURL } from 'node:url';
import { openDb } from './db.js';
import { hashPassword } from './auth.js';
import { runAction, moveStock } from './flow.js';

const USERS = [['budi', 'Pak Budi', ['pemilik']], ['sari', 'Sari', ['admin']], ['hendra', 'Hendra', ['kepala']], ['andi', 'Andi', ['supir']], ['rudi', 'Rudi', ['supir']], ['joko', 'Joko', ['supir']]];
const CARS = [['Colt Diesel', 'B 1234 XX'], ['L300 Pick Up', 'B 9081 YZ'], ['Engkel Bak', 'B 6620 QW']];
const ITEMS = [
  ['SMN-50', 'Semen Portland 50 kg', 'Semen', 'sak', 198, 60], ['SMN-40', 'Semen Instan 40 kg', 'Semen', 'sak', 95, 30],
  ['BSI-10', 'Besi Beton 10 mm', 'Besi', 'batang', 420, 100], ['BSI-08', 'Besi Beton 8 mm', 'Besi', 'batang', 510, 100],
  ['BTA-MR', 'Bata Merah', 'Bata', 'buah', 9200, 2000], ['HBL-10', 'Hebel 10 cm', 'Bata', 'buah', 640, 200],
  ['PSR-CR', 'Pasir Cor', 'Pasir', 'm³', 18.5, 6], ['CAT-25', 'Cat Tembok Putih 25 kg', 'Cat', 'pail', 34, 10],
  ['PIP-3', 'Pipa PVC 3 inci', 'Pipa', 'batang', 120, 40], ['KRM-40', 'Keramik 40×40 Krem', 'Keramik', 'dus', 210, 50],
  ['TRP-9', 'Triplek 9 mm', 'Kayu', 'lembar', 33, 25], ['PKU-5', 'Paku 5 cm', 'Paku', 'kg', 62.5, 15],
];
// [nomor, customer, hp, alamat, supir|null, [[indeks barang, jumlah]], langkah, menit sejak input]
const N = [
  ['INV-0238', 'Bengkel Las Jaya', '0812 1000 2238', 'Jl. Melati 14, Bekasi Timur', 0, [[2, 40], [3, 30]], 'muat cek tiba bongkar', 2900],
  ['INV-0239', 'Ibu Wulan', '0812 1000 2239', 'Perum Griya Asri C7, Tambun', 1, [[9, 24], [1, 10]], 'muat cek tiba bongkar', 2700],
  ['INV-0241', 'Proyek Ruko Cendana', '0812 1000 2241', 'Jl. Cendana Raya 3, Cibitung', 2, [[4, 800], [0, 15]], 'muat cek tiba gagal', 1500],
  ['INV-0243', 'Pak Darto', '0812 1000 2243', 'Kp. Rawa Bambu RT 4, Bekasi Utara', 0, [[0, 20], [6, 2.5]], 'muat cek tiba bongkar', 1380],
  ['INV-0245', 'Toko Maju Lancar', '0812 1000 2245', 'Jl. Kartini 88, Bekasi', 1, [[7, 4], [11, 5]], 'muat cek tiba bongkar', 230],
  ['INV-0246', 'Bu Lilis', '0812 1000 2246', '', null, [[11, 2.5], [8, 3]], 'serah', 210],
  ['INV-0247', 'CV Karya Beton', '0812 1000 2247', 'Kawasan MM2100 Blok F, Cikarang', 2, [[2, 60], [0, 20]], 'muat cek tiba bongkar', 205],
  ['INV-0248', 'UD Sumber Rejeki', '0812 1000 2248', 'Jl. Pahlawan 21, Tambun Selatan', 0, [[9, 18], [1, 8], [7, 2]], 'muat cek tiba selisih', 190],
  ['INV-0249', 'Pak Slamet', '0812 1000 2249', 'Jl. Anggrek 5, Cikarang Barat', 1, [[0, 12], [5, 60]], 'muat cek', 120],
  ['INV-0250', 'Musala Al-Ikhlas', '0812 1000 2250', 'Kp. Pulo RT 2, Setu', 0, [[0, 15], [6, 1.5], [4, 400]], 'muat cek', 105],
  ['INV-0251', 'Toko Berkah', '0812 1000 2251', 'Jl. Raya Setu 40, Bekasi', 2, [[10, 8], [8, 12], [11, 4]], '', 60],
  ['INV-0252', 'Bu Ratna', '0812 1000 2252', '', null, [[7, 1], [11, 1]], 'serah', 95],
  ['INV-0253', 'CV Makmur', '0812 1000 2253', 'Jl. Industri Selatan 9, Cikarang', 1, [[2, 36], [3, 24], [0, 10]], 'muat cek tiba', 100],
  ['INV-0254', 'Toko Sinar Jaya', '0812 1000 2254', 'Jl. Juanda 112, Bekasi Timur', 0, [[0, 14], [9, 12], [7, 3]], 'muat cek', 75],
  ['INV-0255', 'Pak Hasan', '0812 1000 2255', 'Perum Mutiara Blok B2, Tambun', 2, [[0, 10], [4, 600], [8, 6]], 'muat', 50],
  ['INV-0256', 'Ibu Nur', '0812 1000 2256', '', null, [[10, 2]], '', 25],
  ['INV-0257', 'Rumah Pak Agus', '0812 1000 2257', 'Jl. Flamboyan 17, Bekasi Selatan', 2, [[0, 18], [6, 2], [2, 20], [7, 2]], '', 15],
];
const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';
const LABEL = { muat: 'Setelah dimuat', serah: 'Diserahkan ke customer', tiba: 'Tiba di lokasi', bongkar: 'Setelah dibongkar', gagal: 'Gagal antar' };

// Pengganti foto yang jelas ditandai sebagai contoh, bukan menyerupai bukti asli.
function samplePhoto(stage, no, seed) {
  const sky = { muat: '#8fa1b3', serah: '#93a7a0', tiba: '#a9c3d6', bongkar: '#b4c9cf', gagal: '#a3a9b5' }[stage];
  const ground = ['bongkar', 'serah'].includes(stage);
  let boxes = '';
  for (let i = 0; i < 12; i++) {
    const x = (ground ? 60 : 92) + (i % 6) * 46, y = (ground ? 232 : 168) - Math.floor(i / 6) * 30;
    boxes += `<rect x="${x}" y="${y}" width="43" height="27" rx="5" fill="${['#cdbf9f', '#b9a987', '#d6cbb0', '#a8674a'][(i + seed) % 4]}"/>`;
  }
  const truck = ground ? '' : '<path d="M78 198h300v34H78z" fill="#2f6f5c"/><path d="M382 140h52l30 46v46h-82z" fill="#d9dde2"/><path d="M394 152h34l20 32h-54z" fill="#5d7183"/><circle cx="140" cy="240" r="24" fill="#23282f"/><circle cx="420" cy="240" r="24" fill="#23282f"/>';
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 350" font-family="Arial,sans-serif"><rect width="520" height="350" fill="${sky}"/><path d="M0 110h520v120H0z" fill="#7b8894" opacity=".35"/><path d="M0 258h520v92H0z" fill="#8d8a82"/>${boxes}${truck}<path d="M0 290h520v60H0z" fill="#101c2e" opacity=".82"/><text x="18" y="315" fill="#fff" font-size="18" font-weight="700">${no}, ${LABEL[stage]}</text><text x="18" y="337" fill="#d5dde8" font-size="14">Foto contoh untuk demo</text></svg>`);
}

export async function seed(db, password) {
  if ((await db.query('SELECT 1 FROM users LIMIT 1')).rows.length) return false;
  const hash = await hashPassword(password), uid = {}, users = {};
  for (const [u, n, r] of USERS) {
    const row = (await db.query('INSERT INTO users(username,name,roles,password_hash) VALUES($1,$2,$3,$4) RETURNING id, roles', [u, n, r, hash])).rows[0];
    uid[u] = row.id; users[u] = row;
  }
  const cars = [], items = [];
  for (const c of CARS) cars.push((await db.query('INSERT INTO vehicles(name,plate) VALUES($1,$2) RETURNING id', c)).rows[0].id);
  for (const [code, name, cat, unit, stock, min] of ITEMS) {
    const id = (await db.query('INSERT INTO items(code,name,category,unit,min_stock) VALUES($1,$2,$3,$4,$5) RETURNING id', [code, name, cat, unit, min])).rows[0].id;
    items.push(id);
    await db.tx((tx) => moveStock(tx, { itemId: id, qty: stock, kind: 'awal', userId: uid.budi, note: 'Stok awal' }));
  }
  await db.query(`UPDATE stock_moves SET created_at = now() - interval '4 days'`);
  const drivers = ['andi', 'rudi', 'joko'];
  for (const [k, [no, customer, phone, address, d, list, steps, ago]] of N.entries()) {
    const antar = d !== null;
    const id = (await db.query(`INSERT INTO notas(no,nota_date,customer,phone,address,kind,driver_id,vehicle_id,status,note,created_by)
      VALUES($1,((now()-make_interval(mins=>$2::int)) AT TIME ZONE 'Asia/Jakarta')::date,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
    [no, ago, customer, phone, address, antar ? 'antar' : 'ambil', antar ? uid[drivers[d]] : null, antar ? cars[d] : null, antar ? 'menunggu_muat' : 'menunggu_serah',
      no === 'INV-0257' ? 'Turunkan di samping rumah, jangan menutup pagar tetangga.' : '', uid.sari])).rows[0].id;
    for (const [i, q] of list) await db.query('INSERT INTO nota_items(nota_id,item_id,qty) VALUES($1,$2,$3)', [id, items[i], q]);
    await db.query(`INSERT INTO events(nota_id,user_id,type) VALUES($1,$2,'input')`, [id, uid.sari]);
    const seq = steps.split(' ').filter(Boolean);
    const rows = (await db.query('SELECT id, qty::float8 AS qty FROM nota_items WHERE nota_id=$1 ORDER BY id', [id])).rows;
    for (const s of seq) {
      const type = s === 'selisih' ? 'bongkar' : s;
      await runAction(db, ['muat', 'serah'].includes(type) ? users.hendra : users[drivers[d]], id, {
        type, photos: type === 'cek' ? [] : [JPG], receiver: type === 'bongkar' ? customer : '',
        note: type === 'gagal' ? 'Gerbang proyek terkunci, mandor tidak bisa dihubungi' : '',
        items: rows.map((r, i) => (s === 'selisih' && i === 0 ? { id: r.id, qty: r.qty - 2, reason: 'Rusak di jalan' } : { id: r.id, qty: r.qty })),
      });
    }
    // Sebar waktu kejadian supaya riwayatnya masuk akal.
    const gap = seq.length ? Math.min(22, Math.floor((ago - 4) / seq.length)) : 0;
    await db.query(`UPDATE events e SET created_at=now() - make_interval(mins => ($2::int - x.rn::int * $3::int))
      FROM (SELECT id, row_number() OVER (ORDER BY id)-1 AS rn FROM events WHERE nota_id=$1) x WHERE x.id=e.id`, [id, ago, gap]);
    await db.query('UPDATE photos p SET created_at=e.created_at FROM events e WHERE p.nota_id=$1 AND e.nota_id=$1 AND e.type=p.stage', [id]);
    await db.query(`UPDATE stock_moves m SET created_at=e.created_at FROM events e WHERE m.nota_id=$1 AND e.nota_id=$1 AND e.type IN ('cek','serah')`, [id]);
    await db.query(`UPDATE notas n SET created_at=x.a, updated_at=x.b, done_at=CASE WHEN n.done_at IS NULL THEN NULL ELSE x.b END
      FROM (SELECT min(created_at) a, max(created_at) b FROM events WHERE nota_id=$1) x WHERE n.id=$1`, [id]);
    for (const p of (await db.query('SELECT id, stage FROM photos WHERE nota_id=$1', [id])).rows) {
      await db.query(`UPDATE photos SET mime='image/svg+xml', data=$2 WHERE id=$1`, [p.id, samplePhoto(p.stage, no, k)]);
    }
  }
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pw = process.env.SEED_PASSWORD;
  if (!pw || pw.length < 8) { console.error('Isi SEED_PASSWORD (minimal 8 karakter) di .env dulu'); process.exit(1); }
  const db = await openDb();
  console.log((await seed(db, pw)) ? 'Data contoh sudah dibuat' : 'Database sudah berisi data, tidak ada yang diubah');
  await db.close();
}
