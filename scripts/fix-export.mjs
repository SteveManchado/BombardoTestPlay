// En Windows, `next build` exporta los archivos de precarga como carpetas (__next.reglas/__PAGE__.txt)
// y el navegador los pide con puntos (__next.reglas.__PAGE__.txt). Aquí se ponen con su nombre.
// En Linux y macOS ya salen bien y esto no hace nada
import { readdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

function flatten(dir, into, prefix) {
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    if (f.isDirectory()) flatten(join(dir, f.name), into, `${prefix}.${f.name}`);
    else renameSync(join(dir, f.name), join(into, `${prefix}.${f.name}`));
  }
}

for (const f of readdirSync('out', { recursive: true, withFileTypes: true })) {
  if (!f.isDirectory() || !f.name.startsWith('__next.')) continue;
  const dir = join(f.parentPath, f.name);
  flatten(dir, dirname(dir), f.name);
  rmSync(dir, { recursive: true });
}
