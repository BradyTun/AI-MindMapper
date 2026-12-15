import pg from 'pg';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL, enableChannelBinding: true, max: 1 });
try {
  const dir = fileURLToPath(new URL('../migrations', import.meta.url));
  const files = (await readdir(dir)).filter(f => f.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = await readFile(path.join(dir, file), 'utf8');
    try { await pool.query(sql); console.log(`Applied ${file}`); }
    catch(e){ console.error('FAILED', file); console.error(sql.slice(0,120)); throw e; }
  }
  console.log('Database migration complete.');
} finally { await pool.end(); }
