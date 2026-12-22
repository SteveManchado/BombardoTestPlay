// Copia el catálogo (packages/engine/src/cosmetics.ts) en supabase/schema.sql
// Uso: npm run catalog   (y después, pega schema.sql en Supabase)
import { readFileSync, writeFileSync } from 'node:fs';
import { GOALS, ITEMS } from '../packages/engine/src/cosmetics.ts';

const FILE = new URL('../supabase/schema.sql', import.meta.url);
const [OPEN, CLOSE] = ['-- <catálogo>\n', '-- </catálogo>'];

export const catalogSql = () => `insert into public.bombardo_items (id, price) values
${ITEMS.map((i) => `  ('${i.id}', ${i.price})`).join(',\n')}
on conflict (id) do update set price = excluded.price;
insert into public.bombardo_goals (id, metric, goal, coins, items) values
${GOALS.map((g) => `  ('${g.id}', '${g.metric}', ${g.goal}, ${g.coins}, '{${g.items.join(',')}}')`).join(',\n')}
on conflict (id) do update set metric = excluded.metric, goal = excluded.goal, coins = excluded.coins, items = excluded.items;
`;

const sql = readFileSync(FILE, 'utf8');
const [from, to] = [sql.indexOf(OPEN) + OPEN.length, sql.indexOf(CLOSE)];
const next = sql.slice(0, from) + catalogSql() + sql.slice(to);
if (process.argv.includes('--check')) {
  if (next !== sql) throw new Error('schema.sql no tiene el catálogo al día: ejecuta npm run catalog');
} else writeFileSync(FILE, next);
console.log(`${ITEMS.length} cosméticos y ${GOALS.length} retos`);
