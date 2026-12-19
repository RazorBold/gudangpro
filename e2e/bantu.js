import { test as dasar, expect } from '@playwright/test';

export { expect };
export const HP = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

export const test = dasar.extend({
  // buka('Hendra', HP) = perangkat baru yang sudah masuk. Error JavaScript atau server menggagalkan tes.
  buka: async ({ browser, baseURL }, use, info) => {
    const semua = [], masalah = [];
    await use(async (nama, opsi = {}) => {
      const ctx = await browser.newContext({ baseURL, locale: 'id-ID', timezoneId: 'Asia/Jakarta', ...opsi });
      const p = await ctx.newPage();
      semua.push([nama ?? 'tamu', p]);
      p.on('pageerror', (e) => masalah.push(`${nama}: ${e.message}`));
      p.on('response', (r) => r.status() >= 500 && masalah.push(`${nama}: ${r.status()} ${r.url()}`));
      await p.goto('/');
      if (nama) {
        await p.locator('.demo-list button').filter({ has: p.getByText(nama, { exact: true }) }).click();
        await expect(p.locator('.page-head h1')).toBeVisible();
      }
      return p;
    });
    if (info.status !== info.expectedStatus) for (const [n, p] of semua) await info.attach(n, { body: await p.screenshot({ fullPage: true }), contentType: 'image/png' }).catch(() => {});
    for (const [, p] of semua) await p.context().close();
    expect(masalah, 'error di browser atau server').toEqual([]);
  },
});

export async function api(p, url, data, method = data ? 'POST' : 'GET') {
  const r = await p.request.fetch(`/api${url}`, { method, data });
  return { status: r.status(), body: await r.json().catch(() => null) };
}
export const barang = async (p, kode) => (await api(p, '/items')).body.find((i) => i.code === kode);

let n = 0;
export const nomor = () => `E2E-${Date.now().toString(36)}-${++n}`.toUpperCase();
export async function buatNota(p, isi, { supir = 'Andi', ambil = false, customer = 'Tes Otomatis' } = {}) {
  const items = [];
  for (const [kode, qty] of isi) items.push({ item_id: (await barang(p, kode)).id, qty });
  const ref = (await api(p, '/ref')).body;
  const r = await api(p, '/notas', {
    no: nomor(), nota_date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }), customer, phone: '0812', address: 'Jl. Tes 1', kind: ambil ? 'ambil' : 'antar',
    driver_id: ref.drivers.find((d) => d.name === supir).id, vehicle_id: ref.vehicles[0].id, items,
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.id;
}

let jpg;
export async function foto(p) {
  if (!jpg) {
    const t = await p.context().newPage();
    await t.setViewportSize({ width: 1600, height: 1200 });
    await t.setContent('<body style="margin:0;background:#ff8000">');
    jpg = await t.screenshot({ type: 'jpeg' });
    await t.close();
  }
  return { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: jpg };
}
export async function ambilFoto(p) {
  const f = p.locator('.ambil figure'), ada = await f.count();
  await p.locator('input[type=file]').setInputFiles(await foto(p));
  await expect(f).toHaveCount(ada + 1);
}
export async function centang(p) {
  const l = p.locator('.ceklis li:not(.ok):not(.beda) .ceklis-main');
  await expect(p.locator('.ceklis-main').first()).toBeVisible();
  while (await l.count()) await l.first().click();
}
export async function beda(p, nama, jumlah, alasan) {
  const li = p.locator('.ceklis li').filter({ hasText: nama });
  await li.getByRole('button', { name: 'Jumlah berbeda' }).click();
  await li.getByLabel('Jumlah sebenarnya').fill(jumlah);
  await li.getByLabel('Alasan').selectOption(alasan);
}
export const tekan = (p, name) => p.getByRole('button', { name, exact: true }).click();
export const status = (p, t) => expect(p.locator('.page-head .status')).toHaveText(t);
export async function muat(p, id) { await p.goto(`/nota/${id}`); await centang(p); await ambilFoto(p); await tekan(p, 'Selesai muat'); await status(p, 'Menunggu cek supir'); }
export async function berangkat(p, id) { await p.goto(`/nota/${id}`); await centang(p); await tekan(p, 'Semua sesuai, berangkat'); await status(p, 'Sedang diantar'); }
export async function tiba(p) { await ambilFoto(p); await tekan(p, 'Simpan, mulai bongkar'); await status(p, 'Tiba di lokasi'); }
