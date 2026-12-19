// Server khusus tes: 3081 mode demo, 3082 mode biasa, satu database yang sama.
// Tanpa E2E_DATABASE_URL memakai database sementara di memori. Jangan arahkan ke database demo: tes mengubah data.
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';

const url = process.env.E2E_DATABASE_URL ?? '';
const db = await openDb(url, 'memory://');
if (!url) await seed(db, process.env.E2E_PASSWORD);
createApp(db, { demo: false, secure: false }).listen(3082);
createApp(db, { demo: true, secure: false }).listen(3081);
