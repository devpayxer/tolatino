// Prueba al revés de compaSoloPrellena y linkSinSesion (9w-11p). Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const C = 'apps/web/lib/mandao-compa.ts', P = 'apps/web/app/(app)/mandao/Mandao.tsx', D = 'apps/web/app/envio/[token]';
const casos = [
  ['compaSoloPrellena', C, 'export type GenteCompa', 'import { mPedir } from "@/app/(app)/mandao/acciones";\nexport type GenteCompa', 'El Compa importa algo'],
  ['compaSoloPrellena', C, 'if (t.length < 3) return null;', 'if (t.length < 3) return null; void fetch("/x");', 'El Compa llama a la red'],
  ['compaSoloPrellena', P, 'x.paso = b.paso; x.vuelta = b.vuelta;', 'x.paso = b.paso; x.vuelta = b.vuelta; void mPedir(x as never);', 'El Compa pide el Mandao'],
  ['linkSinSesion', `${D}/acciones.ts`, 'import { dispositivo } from "@/lib/cuenta";', 'import { dispositivo, yo } from "@/lib/cuenta";\nvoid yo();', 'las acciones del link usan la sesión'],
  ['linkSinSesion', `${D}/page.tsx`, 'dispositivo(', 'mismoOrigen(); dispositivo(', 'la página del link usa el origen de cuentas'],
  ['linkSinSesion', `${D}/page.tsx`, 'no-referrer', 'origin', 'el link manda referrer'],
  ['linkSinSesion', `${D}/EnvioLink.tsx`, '{v.soyQuienPaga && tramo.precioCents != null ?', '{tramo.precioCents != null ?', 'el precio se pinta aunque no le toque pagar'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0];
  console.log(`  ${ok ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
