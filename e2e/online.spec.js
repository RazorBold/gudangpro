// Pemeriksaan situs yang sudah online. Hanya membaca: tidak membuat atau mengubah nota dan stok.
import { HP, api, expect, test } from './bantu.js';

test.setTimeout(120_000); // server gratis bisa perlu waktu untuk bangun

for (const [nama, halaman] of [['Pak Budi', ['/', '/nota', '/nota/baru', '/stok', '/barang-masuk', '/riwayat', '/laporan', '/pengaturan']], ['Sari', ['/', '/nota', '/stok', '/riwayat', '/laporan']], ['Hendra', ['/', '/nota', '/stok', '/barang-masuk', '/riwayat']], ['Andi', ['/']], ['Rudi', ['/']], ['Joko', ['/']]]) {
  test(`online: ${nama} membuka semua halamannya di HP`, async ({ buka }) => {
    const p = await buka(nama, HP);
    for (const u of halaman) { await p.goto(u); await expect(p.locator('.page-head h1')).toBeVisible(); await expect(p.locator('.skeleton')).toHaveCount(0); await expect(p.locator('.note.red')).toHaveCount(0); }
  });
}
test('online: detail nota, foto, dan unduhan laporan', async ({ buka }) => {
  const p = await buka('Pak Budi'); await p.goto('/nota'); await p.getByPlaceholder('Cari nomor nota').fill('INV-0248'); await expect(p.locator('tbody tr')).toHaveCount(1); await p.getByRole('link', { name: 'INV-0248' }).click();
  await p.locator('.fotos').scrollIntoViewIfNeeded(); await expect.poll(() => p.locator('.fotos img').evaluateAll((l) => l.filter((i) => i.naturalWidth).length)).toBe(3);
  await p.goto('/laporan'); const d = p.waitForEvent('download'); await p.getByRole('link', { name: 'Unduh untuk Excel' }).click(); expect((await d).suggestedFilename()).toMatch(/^laporan-.*\.csv$/);
});
test('online: pembatasan akses dan cookie aman', async ({ buka }) => {
  const tamu = await buka(); expect((await api(tamu, '/notas')).status).toBe(401);
  const s = await buka('Andi'); for (const u of ['/dashboard', '/items', '/users', '/laporan?dari=2026-01-01&sampai=2026-12-31']) expect((await api(s, u)).status, u).toBe(403);
  expect((await s.context().cookies()).find((c) => c.name === 'sid')).toMatchObject({ secure: true, httpOnly: true, sameSite: 'Lax' });
});
