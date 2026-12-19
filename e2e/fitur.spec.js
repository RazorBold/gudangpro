import fs from 'node:fs';
import { HP, ambilFoto, api, barang, beda, berangkat, buatNota, centang, expect, foto, muat, nomor, status, tekan, test, tiba } from './bantu.js';

const BIASA = { baseURL: 'http://localhost:3082' }; // mode demo mati
async function login(p, u, pw) { await p.getByLabel('Username').fill(u); await p.getByLabel('Password').fill(pw); await tekan(p, 'Masuk'); }

test.describe('1. Login dan akun', () => {
  test('1.1 password salah ditolak, password benar masuk, lalu keluar', async ({ buka }) => {
    const p = await buka();
    await login(p, 'budi', 'salah-sekali');
    await expect(p.getByRole('alert')).toHaveText('Username atau password salah');
    await login(p, 'budi', process.env.E2E_PASSWORD);
    await expect(p.getByRole('heading', { name: 'Dashboard Operasional' })).toBeVisible();
    await tekan(p, 'Keluar');
    await expect(p.getByRole('heading', { name: 'Masuk ke akun' })).toBeVisible();
    expect((await api(p, '/me')).status).toBe(401);
  });
  test('1.2 login dikunci setelah 8 kali salah', async ({ buka }) => {
    const p = await buka();
    for (let i = 0; i < 8; i++) expect((await api(p, '/login', { username: 'tidakada', password: 'x' })).status).toBe(401);
    await login(p, 'tidakada', 'x');
    await expect(p.getByRole('alert')).toContainText('Terlalu banyak percobaan');
  });
  test('1.3 tombol akun contoh hanya ada di mode demo', async ({ buka }) => {
    const a = await buka(); await expect(a.locator('.demo-list button')).toHaveCount(6);
    const b = await buka(null, BIASA); await expect(b.getByLabel('Username')).toBeVisible(); await expect(b.locator('.demo-list')).toHaveCount(0);
  });
  test('1.4 sesi habis: kembali ke halaman login', async ({ buka }) => {
    const p = await buka('Sari'); await p.context().clearCookies();
    await p.getByRole('link', { name: 'Stok Barang' }).click();
    await expect(p.getByRole('heading', { name: 'Masuk ke akun' })).toBeVisible();
  });
});

test.describe('2. Batasan akun', () => {
  const MENU = { 'Pak Budi': ['Dashboard', 'Nota & Pengiriman', 'Stok Barang', 'Barang Masuk', 'Riwayat Barang', 'Laporan', 'Pengaturan'], Sari: ['Dashboard', 'Nota & Pengiriman', 'Stok Barang', 'Barang Masuk', 'Riwayat Barang', 'Laporan'], Hendra: ['Dashboard', 'Nota & Pengiriman', 'Stok Barang', 'Barang Masuk', 'Riwayat Barang'], Andi: ['Tugas Saya'] };
  for (const [nama, menu] of Object.entries(MENU)) test(`2.1 menu ${nama}`, async ({ buka }) => {
    const p = await buka(nama); await expect(p.locator('.side nav a')).toHaveText(menu);
  });
  test('2.2 halaman terlarang dialihkan walau alamatnya diketik', async ({ buka }) => {
    const s = await buka('Andi');
    for (const u of ['/nota', '/nota/baru', '/stok', '/riwayat', '/laporan', '/pengaturan']) { await s.goto(u); await expect(s.getByRole('heading', { name: 'Tugas saya' })).toBeVisible(); }
    const h = await buka('Hendra'); await h.goto('/laporan'); await expect(h.getByRole('heading', { name: 'Dashboard Operasional' })).toBeVisible();
  });
  test('2.3 supir tidak bisa membuka nota supir lain', async ({ buka }) => {
    const a = await buka('Sari'), id = await buatNota(a, [['PKU-5', 1]], { supir: 'Rudi' });
    const s = await buka('Andi'); await s.goto(`/nota/${id}`); await expect(s.getByRole('alert')).toContainText('Nota tidak ditemukan');
  });
  test('2.4 pemilik dan admin tidak mendapat tombol ceklis', async ({ buka }) => {
    const a = await buka('Sari'), id = await buatNota(a, [['PKU-5', 1]]);
    await a.goto(`/nota/${id}`); await expect(a.getByText('Menunggu kepala gudang memuat dan menceklis barang.')).toBeVisible(); await expect(a.locator('.ceklis')).toHaveCount(0);
  });
});

test.describe('3. Dashboard', () => {
  test('3.1 angka tiap tahap sama dengan isi daftar nota', async ({ buka }) => {
    const p = await buka('Pak Budi'), tahap = p.locator('.alur ol a');
    await expect(tahap.first()).toBeVisible();
    for (let i = 0; i < await tahap.count(); i++) {
      const angka = Number(await tahap.nth(i).locator('strong').innerText());
      await tahap.nth(i).click();
      if (angka) await expect(p.locator('.pager > span')).toContainText(`dari ${angka} nota`); else await expect(p.locator('.empty')).toBeVisible();
      await p.goto('/'); await expect(tahap.first()).toBeVisible();
    }
  });
  test('3.2 perlu perhatian dan posisi supir bisa dibuka', async ({ buka }) => {
    const p = await buka('Pak Budi');
    await p.getByRole('link', { name: /Gagal antar, INV-0241/ }).click(); await status(p, 'Gagal antar');
    await p.goto('/'); await p.getByRole('link', { name: /Stok menipis, Triplek/ }).click(); await expect(p.getByLabel('Yang menipis saja')).toBeChecked();
    await p.goto('/'); await p.locator('.jalur').filter({ hasText: 'Rudi' }).click(); await status(p, 'Tiba di lokasi');
  });
});

test.describe('4. Daftar nota', () => {
  test('4.1 cari, saring status, supir, dan tanggal', async ({ buka }) => {
    const p = await buka('Sari'); await p.goto('/nota'); const baris = p.locator('tbody tr');
    await p.getByPlaceholder('Cari nomor nota').fill('inv-0253'); await expect(baris).toHaveCount(1); await expect(baris).toContainText('CV Makmur');
    await p.getByPlaceholder('Cari nomor nota').fill('ratna'); await expect(baris).toHaveCount(1); await expect(baris).toContainText('Bu Ratna');
    await p.getByPlaceholder('Cari nomor nota').fill('100%'); await expect(p.getByText('Tidak ada nota yang cocok')).toBeVisible();
    await tekan(p, 'Hapus saringan'); await expect(baris).toHaveCount(10);
    await tekan(p, 'Gagal'); await expect(baris.first()).toContainText('Gagal antar');
    await tekan(p, 'Semua'); await p.getByLabel('Supir').selectOption({ label: 'Rudi' }); await expect(p.locator('tbody .supir').first()).toContainText('Rudi');
    await expect.poll(async () => (await p.locator('tbody tr').allInnerTexts()).every((t) => t.includes('Rudi'))).toBe(true);
    await p.getByLabel('Tanggal nota').fill('2020-01-01'); await expect(p.getByText('Tidak ada nota yang cocok')).toBeVisible();
  });
  test('4.3 saringan yang dipilih tepat setelah mengetik atau menghapus tidak hilang', async ({ buka }) => {
    const p = await buka('Sari'); await p.goto('/nota'); const cari = p.getByPlaceholder('Cari nomor nota'), supir = p.getByLabel('Supir');
    await expect(supir.locator('option')).not.toHaveCount(1);
    // Dua tindakan dalam satu kedipan, lebih cepat dari jeda pencarian 0,3 detik.
    await cari.fill('inv'); await tekan(p, 'Selesai');
    await expect.poll(() => new URL(p.url()).search).toContain('q=inv'); expect(new URL(p.url()).searchParams.get('status')).toBe('selesai');
    await p.evaluate(() => {
      [...document.querySelectorAll('button')].find((b) => b.textContent === 'Hapus saringan').click();
      [...document.querySelectorAll('.tabs button')].find((b) => b.textContent === 'Di jalan').click();
    });
    await p.waitForTimeout(600); // lewati jeda pencarian
    expect(new URL(p.url()).search).toBe('?status=jalan'); await expect(cari).toHaveValue('');
  });
  test('4.2 pindah halaman', async ({ buka }) => {
    const p = await buka('Sari'); await p.goto('/nota'); const awal = await p.locator('.nota-link').first().innerText();
    await expect(p.getByRole('button', { name: 'Halaman sebelumnya' })).toBeDisabled();
    await tekan(p, 'Halaman berikutnya'); await expect(p.locator('.pager')).toContainText('2 /'); await expect(p.locator('.nota-link').first()).not.toHaveText(awal);
  });
});

test.describe('5. Input nota', () => {
  const isi = async (p, no) => {
    await p.goto('/nota/baru'); await p.getByLabel('Nomor nota').fill(no); await p.getByLabel('Nama customer').fill('Bu <b>Tes</b>'); await p.getByLabel('Nomor HP').fill('0812');
    await p.getByLabel('Supir', { exact: true }).selectOption({ label: 'Andi' }); await p.getByLabel('Mobil').selectOption({ index: 1 }); await p.getByLabel('Alamat').fill('Jl. Input 1');
  };
  test('5.1 simpan nota dengan dua barang dan jumlah desimal', async ({ buka }) => {
    const p = await buka('Sari'), no = nomor(); await isi(p, no.toLowerCase());
    await p.getByLabel('Barang 1', { exact: true }).fill('Pasir Cor (PSR-CR)'); await p.getByLabel('Jumlah (m³)').fill('1,5');
    await tekan(p, 'Tambah barang'); await p.getByLabel('Barang 2', { exact: true }).fill('Paku 5 cm (PKU-5)'); await p.getByLabel('Jumlah (kg)').fill('2');
    await tekan(p, 'Simpan nota'); await status(p, 'Menunggu muat');
    await expect(p.getByRole('heading', { name: 'Bu <b>Tes</b>' })).toBeVisible(); // teks tidak boleh jadi HTML
    await expect(p.locator('.page-head')).toContainText(no); await expect(p.locator('.jumlah')).toContainText('1,5 m³');
  });
  test('5.2 barang kosong, tidak dikenal, nol, dan ganda ditolak', async ({ buka }) => {
    const p = await buka('Sari'); await isi(p, nomor()); const salah = p.locator('.note.red');
    await tekan(p, 'Simpan nota'); await expect(salah).toContainText('minimal 1 barang');
    await p.getByLabel('Barang 1', { exact: true }).fill('Barang ngawur'); await p.locator('.baris-qty input').fill('1'); await tekan(p, 'Simpan nota'); await expect(salah).toContainText('belum dipilih dari daftar');
    await p.getByLabel('Barang 1', { exact: true }).fill('Paku 5 cm (PKU-5)'); await p.locator('.baris-qty input').fill('0'); await tekan(p, 'Simpan nota'); await expect(salah).toContainText('lebih dari 0');
    await p.locator('.baris-qty input').fill('1'); await tekan(p, 'Tambah barang'); await p.getByLabel('Barang 2', { exact: true }).fill('Paku 5 cm (PKU-5)'); await p.locator('.baris-qty input').nth(1).fill('1');
    await tekan(p, 'Simpan nota'); await expect(salah).toContainText('tertulis dua kali');
  });
  test('5.3 nomor nota ganda ditolak dan menyebut pemiliknya', async ({ buka }) => {
    const p = await buka('Sari'); await isi(p, 'inv-0253'); await p.getByLabel('Barang 1', { exact: true }).fill('Paku 5 cm (PKU-5)'); await p.locator('.baris-qty input').fill('1');
    await tekan(p, 'Simpan nota'); await expect(p.locator('.note.red')).toContainText('Nota INV-0253 sudah ada atas nama CV Makmur');
  });
  test('5.4 stok kurang memberi peringatan, kolom supir hilang saat diambil', async ({ buka }) => {
    const p = await buka('Sari'); await isi(p, nomor()); await p.getByLabel('Barang 1', { exact: true }).fill('Triplek 9 mm (TRP-9)'); await p.locator('.baris-qty input').fill('9999');
    await expect(p.getByText(/Stok tersedia hanya .* Nota tetap bisa disimpan/)).toBeVisible();
    await p.getByLabel('Diambil customer').check(); await expect(p.getByLabel('Mobil')).toHaveCount(0); await expect(p.getByLabel('Alamat')).toHaveCount(0);
  });
  test('5.5 ubah nota sebelum dimuat, terkunci sesudahnya', async ({ buka }) => {
    const a = await buka('Sari'), id = await buatNota(a, [['PKU-5', 2]]); await a.goto(`/nota/${id}`); await a.getByRole('link', { name: 'Ubah nota' }).click();
    await a.locator('.baris-qty input').fill('3'); await a.getByLabel('Supir', { exact: true }).selectOption({ label: 'Joko' }); await tekan(a, 'Simpan nota');
    await expect(a.locator('.jumlah')).toContainText('3 kg'); await expect(a.getByRole('heading', { name: 'Joko' })).toBeVisible(); await expect(a.locator('.riwayat')).toContainText('Nota diubah');
    const k = await buka('Hendra', HP); await muat(k, id);
    await a.reload(); await status(a, 'Menunggu cek supir'); await expect(a.getByRole('link', { name: 'Ubah nota' })).toHaveCount(0);
  });
});

test.describe('6. Alur antar dari gudang sampai selesai', () => {
  test('6.1 semua langkah, foto, stok, dan sinkron antar perangkat', async ({ buka }) => {
    const a = await buka('Sari'), s0 = await barang(a, 'SMN-40'), id = await buatNota(a, [['SMN-40', 4], ['PKU-5', 1.5]], { customer: 'Alur Penuh' });
    expect((await barang(a, 'SMN-40')).reserved).toBe(s0.reserved + 4);
    const bos = await buka('Pak Budi'); await bos.goto(`/nota/${id}`); await status(bos, 'Menunggu muat'); // tidak pernah dimuat ulang
    const k = await buka('Hendra', HP); await k.goto(`/nota/${id}`); const selesai = k.getByRole('button', { name: 'Selesai muat' });
    await expect(selesai).toBeDisabled(); await k.locator('.ceklis-main').first().click(); await expect(k.getByText('1 dari 2')).toBeVisible();
    await k.reload(); await expect(k.locator('.ceklis li.ok')).toHaveCount(1); // ceklis tersimpan di HP
    await centang(k); await expect(selesai).toBeDisabled(); await expect(k.getByText('foto belum diambil')).toBeVisible();
    await ambilFoto(k); await k.getByLabel('Catatan').fill('Semen ditutup terpal'); await selesai.click(); await status(k, 'Menunggu cek supir');
    await status(bos, 'Menunggu cek supir'); await expect(bos.locator('.riwayat')).toContainText('Semen ditutup terpal');
    expect((await barang(a, 'SMN-40')).stock).toBe(s0.stock);

    const s = await buka('Andi', HP); await s.locator('.tugas a').filter({ hasText: 'Alur Penuh' }).click();
    await expect(s.locator('.ceklis li.ok')).toHaveCount(0); await centang(s); await tekan(s, 'Semua sesuai, berangkat'); await status(s, 'Sedang diantar'); await status(bos, 'Sedang diantar');
    expect(await barang(a, 'SMN-40')).toMatchObject({ stock: s0.stock - 4, reserved: s0.reserved });
    await expect(s.getByRole('button', { name: 'Simpan, mulai bongkar' })).toBeDisabled(); await tiba(s); await status(bos, 'Tiba di lokasi');
    await centang(s); await ambilFoto(s); await s.getByLabel('Nama penerima').fill('Mandor Udin'); await tekan(s, 'Selesaikan pengantaran'); await status(s, 'Selesai'); await status(bos, 'Selesai');
    await expect(bos.getByText('Mandor Udin')).toBeVisible(); await expect(bos.locator('.fotos img')).toHaveCount(3); await expect(bos.locator('.steps .done')).toHaveCount(5);

    // Keterangan benar-benar tertempel: bagian bawah foto jadi gelap, bagian atas tetap oranye.
    const warna = await bos.locator('.fotos img').first().evaluate(async (el) => {
      const i = new Image(); i.src = el.src; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(i, 0, 0); return { w: c.width, atas: [...g.getImageData(9, 9, 1, 1).data], bawah: [...g.getImageData(c.width - 4, c.height - 8, 1, 1).data] };
    });
    expect(warna.w).toBe(1280); expect(warna.atas[0]).toBeGreaterThan(230); expect(warna.bawah[0]).toBeLessThan(110);
    await bos.locator('.fotos button').first().click(); await expect(bos.getByRole('dialog')).toContainText('Supir Andi'); await bos.keyboard.press('Escape'); await expect(bos.getByRole('dialog')).toHaveCount(0);
    await s.goto('/'); await expect(s.locator('.tugas a').filter({ hasText: 'Alur Penuh' })).toHaveCount(0); await tekan(s, 'Riwayat'); await expect(s.locator('.tugas a').filter({ hasText: 'Alur Penuh' })).toBeVisible();
  });
});

test('7. Diambil customer: serah terima dan stok', async ({ buka }) => {
  const a = await buka('Sari'), s0 = await barang(a, 'KRM-40'), id = await buatNota(a, [['KRM-40', 3]], { ambil: true });
  const k = await buka('Hendra', HP); await k.goto(`/nota/${id}`); await status(k, 'Menunggu diambil'); await centang(k); await ambilFoto(k); await tekan(k, 'Selesai diserahkan'); await status(k, 'Selesai');
  expect((await barang(a, 'KRM-40')).stock).toBe(s0.stock - 3);
});

test.describe('8. Kalau tidak sesuai', () => {
  test('8.1 supir menemukan selisih sebelum berangkat', async ({ buka }) => {
    const a = await buka('Sari'), s0 = await barang(a, 'BSI-08'), id = await buatNota(a, [['BSI-08', 10]]), k = await buka('Hendra', HP); await muat(k, id);
    const s = await buka('Andi', HP); await s.goto(`/nota/${id}`); await beda(s, 'Besi Beton 8 mm', '9', 'Jumlah kurang'); await tekan(s, 'Laporkan selisih ke gudang'); await status(s, 'Menunggu muat');
    await expect(s.locator('.riwayat')).toContainText('Besi Beton 8 mm 9 dari 10 (Jumlah kurang)'); expect((await barang(a, 'BSI-08')).stock).toBe(s0.stock);
    await muat(k, id); await berangkat(s, id); expect((await barang(a, 'BSI-08')).stock).toBe(s0.stock - 10);
  });
  test('8.2 gudang memuat kurang dari nota', async ({ buka }) => {
    const a = await buka('Sari'), id = await buatNota(a, [['BSI-10', 10]]), k = await buka('Hendra', HP); await k.goto(`/nota/${id}`);
    await beda(k, 'Besi Beton 10 mm', '12', 'Stok kurang'); await ambilFoto(k); await tekan(k, 'Selesai muat'); await expect(k.locator('.note.red')).toContainText('melebihi 10');
    await k.getByLabel('Jumlah sebenarnya').fill('7'); await tekan(k, 'Selesai muat'); await status(k, 'Menunggu cek supir');
    const s = await buka('Andi', HP); await s.goto(`/nota/${id}`); await expect(s.locator('.ceklis-main')).toContainText('7 batang');
    await berangkat(s, id); await tiba(s); await centang(s); await ambilFoto(s); await tekan(s, 'Selesaikan pengantaran'); await status(s, 'Ada selisih');
  });
  test('8.3 sebagian ditolak customer, sisanya kembali ke stok', async ({ buka }) => {
    const a = await buka('Sari'), s0 = await barang(a, 'PIP-3'), id = await buatNota(a, [['PIP-3', 5]]), k = await buka('Hendra', HP), s = await buka('Andi', HP);
    await muat(k, id); await berangkat(s, id); await tiba(s); await beda(s, 'Pipa PVC', '3', 'Ditolak customer'); await ambilFoto(s); await tekan(s, 'Selesaikan pengantaran'); await status(s, 'Ada selisih');
    expect((await barang(a, 'PIP-3')).stock).toBe(s0.stock - 5);
    await k.goto(`/nota/${id}`); await expect(k.locator('.ceklis-main')).toContainText('2 batang'); await centang(k); await tekan(k, 'Terima ke stok'); await expect(k.locator('.ceklis')).toHaveCount(0);
    expect((await barang(a, 'PIP-3')).stock).toBe(s0.stock - 3);
  });
  test('8.4 gagal antar, satu barang rusak saat kembali', async ({ buka }) => {
    const a = await buka('Sari'), s0 = await barang(a, 'HBL-10'), id = await buatNota(a, [['HBL-10', 6]]), k = await buka('Hendra', HP), s = await buka('Andi', HP);
    await muat(k, id); await berangkat(s, id); await s.getByRole('button', { name: /Lapor gagal antar/ }).click(); const kirim = s.getByRole('button', { name: 'Kirim laporan gagal' });
    await ambilFoto(s); await expect(kirim).toBeDisabled(); await s.getByLabel('Kenapa tidak bisa diantar?').fill('Rumah kosong'); await kirim.click(); await status(s, 'Gagal antar');
    await a.goto('/'); await expect(a.locator('.perhatian')).toContainText('Rumah kosong');
    await k.goto(`/nota/${id}`); await beda(k, 'Hebel', '5', 'Rusak, tidak bisa dijual'); await tekan(k, 'Terima ke stok'); await status(k, 'Kembali ke gudang'); expect((await barang(a, 'HBL-10')).stock).toBe(s0.stock - 1);
  });
  test('8.5 batalkan nota: pesanan stok dilepas', async ({ buka }) => {
    const a = await buka('Sari'), s0 = await barang(a, 'CAT-25'), id = await buatNota(a, [['CAT-25', 2]]); await a.goto(`/nota/${id}`); await tekan(a, 'Batalkan nota');
    const ya = a.locator('.tindakan .btn.danger'); await expect(ya).toBeDisabled(); await a.getByLabel('Alasan pembatalan').fill('Customer batal beli'); await ya.click(); await status(a, 'Dibatalkan'); expect(await barang(a, 'CAT-25')).toMatchObject({ stock: s0.stock, reserved: s0.reserved });
  });
  test('8.6 nota diproses dari dua HP: hanya satu yang berlaku', async ({ buka }) => {
    const a = await buka('Sari'), id = await buatNota(a, [['PKU-5', 1]]), k1 = await buka('Hendra', HP), k2 = await buka('Hendra', HP);
    for (const k of [k1, k2]) { await k.goto(`/nota/${id}`); await centang(k); await ambilFoto(k); }
    await Promise.all([k1, k2].map((k) => tekan(k, 'Selesai muat'))); for (const k of [k1, k2]) await status(k, 'Menunggu cek supir');
    const n = (await api(a, `/notas/${id}`)).body; expect(n.events.filter((e) => e.type === 'muat')).toHaveLength(1); expect(n.photos).toHaveLength(1);
  });
  test('8.7 sinyal putus saat mengirim: pesan jelas, isian tidak hilang, bisa dikirim ulang', async ({ buka }) => {
    const a = await buka('Sari'), id = await buatNota(a, [['PKU-5', 1]]), k = await buka('Hendra', HP); await k.goto(`/nota/${id}`); await centang(k); await ambilFoto(k);
    await k.context().setOffline(true); await tekan(k, 'Selesai muat'); await expect(k.locator('.tindakan .note.red')).toContainText('Tidak ada koneksi'); await expect(k.locator('.ambil figure')).toHaveCount(1);
    await k.context().setOffline(false); await tekan(k, 'Selesai muat'); await status(k, 'Menunggu cek supir');
  });
});

test('9. Foto: maksimal 5, bisa dihapus, file bukan gambar ditolak', async ({ buka }) => {
  const a = await buka('Sari'), id = await buatNota(a, [['PKU-5', 1]]), k = await buka('Hendra', HP); await k.goto(`/nota/${id}`); await centang(k);
  await k.locator('input[type=file]').setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('bukan foto') }); await expect(k.getByText('Foto tidak bisa dibaca')).toBeVisible();
  for (let i = 0; i < 5; i++) await ambilFoto(k);
  await expect(k.locator('input[type=file]')).toHaveCount(0); await tekan(k, 'Hapus foto 2'); await expect(k.locator('.ambil figure')).toHaveCount(4); await ambilFoto(k);
  await tekan(k, 'Selesai muat'); await status(k, 'Menunggu cek supir'); await expect(k.locator('.fotos img')).toHaveCount(5);
  expect((await api(await buka('Andi'), `/notas/${id}/aksi`, { type: 'muat', photos: [(await foto(k)).buffer.toString('base64')] })).status).toBe(403);
});

test.describe('10. Stok dan barang masuk', () => {
  test('10.1 cari, saring menipis, dan riwayat', async ({ buka }) => {
    const p = await buka('Pak Budi'); await p.goto('/stok'); const baris = p.locator('.stok tbody tr:not(.row-open)');
    await p.getByPlaceholder('Cari nama, kode').fill('bsi'); await expect(baris).toHaveCount(2); await p.getByPlaceholder('Cari nama, kode').fill('');
    await p.getByLabel('Yang menipis saja').check(); await expect(baris.filter({ hasText: 'Triplek' })).toBeVisible(); await expect(baris.filter({ hasText: 'Bata Merah' })).toHaveCount(0);
    await p.getByLabel('Yang menipis saja').uncheck(); await baris.filter({ hasText: 'Bata Merah' }).getByRole('button').click(); await p.locator('.mutasi a').first().click(); await expect(p.locator('.steps')).toBeVisible();
  });
  test('10.2 barang baru dan kode ganda', async ({ buka }) => {
    const p = await buka('Sari'), kode = nomor(); await p.goto('/stok');
    for (const ulang of [false, true]) {
      await tekan(p, 'Barang baru'); await p.getByLabel('Kode').fill(kode); await p.getByLabel('Nama barang').fill(`Barang ${kode}`); await p.getByLabel('Satuan').fill('buah'); await p.getByLabel('Stok awal').fill('12,5'); await tekan(p, 'Simpan barang');
      if (ulang) await expect(p.locator('.note.red')).toContainText('Kode barang sudah dipakai'); else await expect(p.locator('.stok')).toContainText(`Barang ${kode}`);
    }
    expect((await barang(p, kode)).stock).toBe(12.5);
  });
  test('10.3 stok tercatat kurang menahan mobil, koreksi pemilik membukanya', async ({ buka }) => {
    const b = await buka('Pak Budi'), kode = nomor(); await api(b, '/items', { code: kode, name: `Genteng ${kode}`, category: 'Lainnya', unit: 'buah', stock: 2, min_stock: 0 });
    const id = await buatNota(b, [[kode, 5]]), k = await buka('Hendra', HP), s = await buka('Andi', HP); await muat(k, id); await s.goto(`/nota/${id}`); await centang(s); await tekan(s, 'Semua sesuai, berangkat');
    await expect(s.locator('.tindakan .note.red')).toContainText('Minta pemilik mengoreksi stok'); await status(s, 'Menunggu cek supir');
    await b.goto('/stok'); await b.getByPlaceholder('Cari nama, kode').fill(kode); await tekan(b, 'Rincian'); await b.getByLabel('Jumlah fisik di gudang').fill('20'); await b.getByLabel('Alasan').fill('Hitung ulang'); await tekan(b, 'Simpan koreksi');
    await expect(b.locator('.mutasi')).toContainText('+18'); await tekan(s, 'Semua sesuai, berangkat'); await status(s, 'Sedang diantar'); expect((await barang(b, kode)).stock).toBe(15);
  });
  test('10.4 hanya pemilik yang melihat form koreksi', async ({ buka }) => {
    const p = await buka('Hendra'); await p.goto('/stok'); await p.getByRole('button', { name: 'Rincian' }).first().click(); await expect(p.locator('.mutasi li').first()).toBeVisible(); await expect(p.getByText('Koreksi stok', { exact: true })).toHaveCount(0); await expect(p.getByRole('button', { name: 'Barang baru' })).toHaveCount(0);
  });
  test('10.5 barang masuk menambah stok', async ({ buka }) => {
    const p = await buka('Sari'), s0 = await barang(p, 'SMN-50'); await p.goto('/barang-masuk'); await p.getByLabel('Supplier').fill('PT Semen Tes'); await p.getByLabel('Barang 1', { exact: true }).fill('Semen Portland 50 kg (SMN-50)'); await p.getByLabel('Jumlah (sak)').fill('25');
    await tekan(p, 'Tambah ke stok'); await expect(p.locator('.mutasi li').first()).toContainText('+25 sak'); await expect(p.locator('.mutasi li').first()).toContainText('PT Semen Tes'); expect((await barang(p, 'SMN-50')).stock).toBe(s0.stock + 25);
  });
});

test('11. Laporan: rentang tanggal dan unduhan Excel', async ({ buka }) => {
  const p = await buka('Pak Budi'); await api(p, '/items', { code: 'RUMUS', name: '=1+1', category: 'Lainnya', unit: 'buah', stock: 1 }); await buatNota(p, [['RUMUS', 1]], { ambil: true, customer: 'Cek "kutip"; titik koma' });
  await p.goto('/laporan'); await expect(p.locator('.harian li').first()).toBeVisible();
  const d = p.waitForEvent('download'); await p.getByRole('link', { name: 'Unduh untuk Excel' }).click(); const csv = fs.readFileSync(await (await d).path(), 'utf8');
  expect(csv.charCodeAt(0)).toBe(0xfeff); expect(csv).toContain('"INV-0254"'); expect(csv).toContain(`"'=1+1"`); expect(csv).toContain('"Cek ""kutip""; titik koma"');
  await tekan(p, '30 hari'); await expect(p.getByRole('button', { name: '30 hari' })).toHaveAttribute('aria-pressed', 'true');
  await p.getByLabel('Dari').fill('2020-01-01'); await p.getByLabel('Sampai').fill('2020-01-02'); await expect(p.getByText('Tidak ada nota pada rentang ini')).toBeVisible();
});

test('11.2 cari barang: terlihat kapan keluar masuk, siapa pembelinya, dan stok ikut berubah', async ({ buka }) => {
  const a = await buka('Sari'), kode = nomor(), nama = `Semen ${kode}`, pembeli = `Pembeli ${kode}`;
  await api(a, '/items', { code: kode, name: nama, category: 'Semen', unit: 'sak', stock: 10 });
  await api(a, '/barang-masuk', { supplier: `Supplier ${kode}`, items: [{ item_id: (await barang(a, kode)).id, qty: 20 }] });
  const id = await buatNota(a, [[kode, 6]], { customer: pembeli }), k = await buka('Hendra', HP), s = await buka('Andi', HP);
  const p = await buka('Pak Budi'); await p.getByRole('link', { name: 'Riwayat Barang' }).click(); await p.getByPlaceholder('Barang, pembeli').fill(nama);
  const baris = p.locator('.riwayat-barang tbody tr'); await expect(baris).toHaveCount(2); await expect(baris.first()).toContainText(`Supplier ${kode}`);
  await muat(k, id); await berangkat(s, id);
  await expect(baris).toHaveCount(3, { timeout: 12000 }); // muncul sendiri tanpa memuat ulang
  await expect(baris.first()).toContainText('−6 sak'); await expect(baris.first()).toContainText(pembeli); expect((await barang(a, kode)).stock).toBe(24);
  await p.getByPlaceholder('Barang, pembeli').fill(`${kode} sem`); await expect(baris).toHaveCount(3); const jenis = (n) => p.locator('.tabs').getByRole('button', { name: n }).click(); await jenis('Masuk'); await expect(baris).toHaveCount(1); await jenis('Keluar'); await expect(baris).toHaveCount(1);
  await p.setViewportSize({ width: 320, height: 700 }); expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await baris.getByRole('link').click(); await expect(p.locator('.page-head')).toBeVisible(); await expect(p).toHaveURL(new RegExp(`/nota/${id}$`));
  await k.goto('/stok'); await k.getByPlaceholder('Cari nama, kode').fill(kode); await tekan(k, 'Rincian'); await expect(k.locator('.mutasi')).toContainText(pembeli);
  await k.getByRole('link', { name: 'Lihat semua riwayat' }).click(); await expect(k.locator('.riwayat-barang tbody tr')).toHaveCount(3);
});

test.describe('12. Pengaturan', () => {
  test('12.1 mode demo: akun dan mobil dikunci', async ({ buka }) => {
    const p = await buka('Pak Budi'); await p.goto('/pengaturan'); await expect(p.getByText(/Mode demo:/)).toBeVisible(); await expect(p.getByRole('button', { name: 'Nonaktifkan' })).toHaveCount(0); expect((await api(p, '/vehicles', { name: 'x', plate: 'x' })).status).toBe(403);
  });
  test('12.2 tambah akun dua peran, masuk, lalu nonaktifkan', async ({ buka }) => {
    const p = await buka(null, BIASA), u = `tes${Date.now().toString(36)}`; await login(p, 'budi', process.env.E2E_PASSWORD); await p.getByRole('link', { name: 'Pengaturan' }).click();
    await p.getByLabel('Nama', { exact: true }).fill(`Tes ${u}`); await p.getByLabel('Username').fill(u); await p.getByLabel('Password').fill('rahasia-123'); await p.getByLabel('Kepala gudang').check(); await p.getByLabel('Supir', { exact: true }).check(); await tekan(p, 'Tambah akun');
    const baris = p.locator('.daftar li').filter({ hasText: u }); await expect(baris).toContainText('Kepala gudang dan Supir');
    const q = await buka(null, BIASA); await login(q, u, 'rahasia-123'); await expect(q.locator('.side nav a')).toHaveText(['Dashboard', 'Nota & Pengiriman', 'Stok Barang', 'Barang Masuk', 'Riwayat Barang', 'Tugas Saya']); await q.getByRole('link', { name: 'Tugas Saya' }).click(); await expect(q.getByText('Tidak ada tugas')).toBeVisible();
    await baris.getByRole('button', { name: 'Nonaktifkan' }).click(); await expect(baris).toContainText('nonaktif'); await q.reload(); await login(q, u, 'rahasia-123'); await expect(q.getByRole('alert')).toContainText('salah');
  });
  test('12.3 tambah mobil, plat ganda, nonaktif tidak bisa dipilih', async ({ buka }) => {
    const p = await buka(null, BIASA), plat = `T ${Date.now() % 10000} ES`; await login(p, 'budi', process.env.E2E_PASSWORD); await p.getByRole('link', { name: 'Pengaturan' }).click();
    await p.getByRole('button', { name: /^Mobil/ }).click();
    for (const ulang of [false, true]) { await p.getByLabel('Nama mobil').fill('Truk Tes'); await p.getByLabel('Plat nomor').fill(plat.toLowerCase()); await tekan(p, 'Tambah mobil'); if (ulang) await expect(p.locator('.note.red')).toContainText('sudah terdaftar'); else await expect(p.locator('.daftar').last()).toContainText(plat); }
    await p.locator('.daftar li').filter({ hasText: plat }).getByRole('button').click(); await expect(p.locator('.daftar li').filter({ hasText: plat })).toContainText('Nonaktif'); expect((await api(p, '/ref')).body.vehicles.some((v) => v.plate === plat)).toBe(false);
  });
});

test.describe('13. Tampilan HP', () => {
  test('13.1 menu buka tutup, Escape menutup', async ({ buka }) => {
    const p = await buka('Pak Budi', HP); await tekan(p, 'Buka menu'); await p.getByRole('link', { name: 'Laporan' }).click(); await expect(p.getByRole('heading', { name: 'Laporan' })).toBeVisible(); await expect(p.locator('.side nav')).toBeHidden();
    await tekan(p, 'Buka menu'); await p.keyboard.press('Escape'); await expect(p.locator('.side nav')).toBeHidden();
  });
  for (const lebar of [320, 390, 800, 860, 960, 1024, 1180]) test(`13.2 tidak ada halaman yang melebar di ${lebar}px`, async ({ buka }) => {
    const p = await buka('Pak Budi', { viewport: { width: lebar, height: 800 } }), id = (await api(p, '/notas?q=INV-0248')).body.rows[0].id, lebih = []; await buatNota(p, [['PKU-5', 1]], { customer: 'PT Pembangunan-Perumahan-Sejahtera Abadi' });
    for (const u of ['/', '/nota', '/nota/baru', `/nota/${id}`, '/stok', '/barang-masuk', '/riwayat', '/laporan', '/pengaturan']) {
      await p.goto(u); await expect(p.locator('.page-head h1')).toBeVisible(); await expect(p.locator('.skeleton')).toHaveCount(0);
      const x = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (x > 0) lebih.push(`${u} +${x}px`);
    }
    expect(lebih).toEqual([]);
  });
});
