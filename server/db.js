import fs from 'node:fs';

const schema = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

// Neon di produksi; PGlite (Postgres lokal) untuk pengembangan dan tes. SQL-nya sama.
export async function openDb(url = process.env.DATABASE_URL, dir = '.data') {
  let db;
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 5 });
    pool.on('error', (e) => console.error('Koneksi database terputus:', e.message));
    db = {
      query: (t, p) => pool.query(t, p),
      exec: (t) => pool.query(t),
      close: () => pool.end(),
      async tx(fn) {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const r = await fn(c);
          await c.query('COMMIT');
          return r;
        } catch (e) {
          await c.query('ROLLBACK').catch(() => {});
          throw e;
        } finally {
          c.release();
        }
      },
    };
  } else {
    if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL belum diisi');
    const { PGlite } = await import('@electric-sql/pglite');
    const lite = new PGlite(dir);
    db = { query: (t, p) => lite.query(t, p), exec: (t) => lite.exec(t), close: () => lite.close(), tx: (fn) => lite.transaction(fn) };
  }
  await db.exec(schema);
  return db;
}
