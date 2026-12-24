// Prueba al revés de montoVacioNoEsCero (24 dic; guardianes/fragmentos/monto-vacio.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda
// limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/citas-deposito-guardar.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'montoVacioNoEsCero', L = 'apps/web/lib/', P = 'apps/web/app/panel/';
const casos = [
  [P + 'acciones-oficios.ts', 'const D = depositoCita(p);', 'const cent = (v: unknown, max: number) => { const n = Math.round(Number(v)); return n <= max ? n : null; }; const D = depositoCita(p);', 'un número opcional se lee con montoDe'],
  [P + 'acciones-oficios.ts', 'const { dep, big, bigOver, min } = D.v;', 'const { dep, bigOver, min } = D.v, big = Number(p?.big);', 'guarda lo que da depositoCita'],
  [P + 'acciones-oficios.ts', 'if ("mal" in D) return no(D.mal.es, D.mal.en);', 'if ("mal" in D) return null;', 'guarda lo que da depositoCita'],
  [P + 'Oficios.tsx', 'valid: !("mal" in D) && !falta', 'valid: true', 'la pantalla de Citas usa la misma regla'],
  [L + 'monto.ts', 'if (v === null || v === undefined || v === "") return null;', '', 'vacío es null'],
  [L + 'monto.ts', 'n % paso === 0 ? n : false;', 'n % paso === 0 ? n : null;', 'vacío es null'],
  [P + 'acciones-oficios.ts', 'const D = depositoCita(p);', 'function cent(v: unknown) { return Math.round(Number(v)); } const D = depositoCita(p);', 'un número opcional se lee con montoDe'],
  [P + 'acciones-oficios.ts', 'const D = depositoCita(p);', 'const cent = (v?: unknown) => {\n  return Math.round(Number(v));\n}; const D = depositoCita(p);', 'un número opcional se lee con montoDe'],
  [P + 'acciones-oficios.ts', 'const D = depositoCita(p);', 'const x = Math.round(Number(p?.big)); const D = depositoCita(p);', 'un número opcional se lee con montoDe'],
  [L + 'oficios.ts', 'if (pasados[0]) return { ok: false,', 'if (false) return { ok: false,', 'un precio que pasa del tope se rechaza'],
  [L + 'oficios.ts', 'if (n) tope(200_000,', 'if (n) void (200_000,', 'un precio que pasa del tope se rechaza'],
  [L + 'estimados.ts', '[k, v === null || v === "" ? NaN : Math.round(Number(v))]', '[k, Math.round(Number(v))]', 'un monto vacío se pide y se rechaza'],
  [P + 'Estimado.tsx', 'off: !!malo || !!vacia || !!confuso ||', 'off: !!malo || !!vacia ||', 'un monto vacío se pide y se rechaza'],
  [L + 'noche.ts', 'const dinero = (v: unknown, hi: number) => { const n = Math.round(Number(v));', 'const dinero = (v: unknown, hi: number) => { const n = v == null ? NaN : Math.round(Number(v));', 'ya no tiene 1 lector(es)'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
