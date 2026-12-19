import { defineConfig } from '@playwright/test';

process.env.E2E_PASSWORD ??= 'tes-lokal-123';

export default defineConfig({
  testDir: 'e2e',
  workers: 1, // semua tes berbagi satu database
  timeout: 60_000,
  expect: { timeout: 12_000 }, // layar menyegarkan data tiap 8 detik
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { channel: 'chrome', locale: 'id-ID', timezoneId: 'Asia/Jakarta', screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  projects: [
    { name: 'fitur', testMatch: 'fitur.spec.js', use: { baseURL: 'http://localhost:3081' } },
    { name: 'online', testMatch: 'online.spec.js', use: { baseURL: process.env.LIVE_URL ?? 'https://gudangpro.onrender.com' } },
  ],
  webServer: process.env.LIVE_ONLY ? undefined : { command: 'node e2e/server.js', url: 'http://localhost:3081/healthz', timeout: 60_000 },
});
