// Crea el secreto con el que el servidor anota resultados y lo guarda en Cloudflare sin mostrarlo.
// Imprime el SQL con su huella, para pegarlo en Supabase. Se puede repetir para cambiar el secreto
// Uso: npm run results-key
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';

const key = randomBytes(32).toString('hex');
const put = spawnSync('npx wrangler secret put RESULTS_KEY', { cwd: 'apps/server', input: key, shell: true, stdio: ['pipe', 'inherit', 'inherit'] });
if (put.status) process.exit(put.status);
const hash = createHash('sha256').update(key).digest('hex');
console.log(`\ninsert into public.bombardo_private (key_hash) values ('${hash}')\non conflict (only_row) do update set key_hash = excluded.key_hash;`);
