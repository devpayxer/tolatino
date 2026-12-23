// Prueba al revés del guardián enVivoCadaQuien (Seguridad · S-28, 23 dic). Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'enVivoCadaQuien';
const L = 'apps/web/lib/';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  ...['ruta', 'puerta', 'avisos', 'mensajes', 'comunidad', 'panel'].map((x) => [`${L}${x}-vivo.ts`, 'const f: Cb = AsyncResource.bind(cb);', 'const f: Cb = cb;', 'atada a la petición']),
  [L + 'ruta-vivo.ts', 's.add(f);', 's.add(cb);', 'atada a la petición'],
  [L + 'mensajes-vivo.ts', 'x.delete(f);', 'x.delete(cb);', 'atada a la petición'],
  [L + 'avisos-vivo.ts', 'import { AsyncResource } from "node:async_hooks";', 'const AsyncResource = { bind: (x: any) => x };', 'es el de node:async_hooks'],
  [L + 'puerta-vivo.ts', 'export function escuchar(', 'export function atender(', 'sin una función escuchar'],
  [L + 'ruta-vivo.ts', 'await c.query("listen ruta");', 'await c.query(LISTEN);', 'solo encontré 5'],
  ['apps/web/app/api/ruta/vivo/route.ts', 'import { escucharRuta } from "@/lib/ruta-vivo";', 'import { escucharRuta } from "@/lib/ruta-vivo";\nimport { alCambiarConfig } from "@/lib/cambios-config"; alCambiarConfig(() => undefined);', 'una ruta no escucha la recarga'],
];
let bien = 0, total = 0;
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
