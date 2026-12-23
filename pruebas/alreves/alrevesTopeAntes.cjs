// Prueba al revés de Hogar (23 dic): topeAntesDeTerminar. Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base). Lo que pasa de verdad en la base y con las devoluciones: pruebas/e2e/deposito-tope.cjs; la cuenta: pruebas/e2e/deposito-tope-cuenta.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const LOTE = require('../lib/guardian-lote.cjs');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
const G = 'topeAntesDeTerminar', C = 'apps/web/lib/deposito-tope-comun.ts', D = 'apps/web/lib/deposito-tope.ts', M = 'packages/db/migrations/0835_tope_antes_de_terminar.sql';
const casos = [
  [G, C, 'cuentan.length > 0 && R > cabe', 'false'], // lo ya retenido de más se queda
  [G, C, 'Math.min(quiere, ...cuentan)', 'quiere'], // se retiene todo lo que falta
  [G, C, 'T > r.over', 'T > 100000'], // el monto escrito en el código
  [G, D, 'if (!o || o.rubro !== "hogar") return [];', 'if (!o) return [];'], // alcanza a Auto
  [G, D, 'L.some((r) => !r) ? "cero"', 'L.some((r) => !r) ? []'], // un estado sin regla queda sin tope
  [G, D, 'coalesce(cap_excess_cents, 0) + $2::int', '$2::int'], // la segunda borra la primera
  [G, D, "and o.status = 'confirmed' and", 'and'], // devuelve con la cita cerrada
  [G, D, "d.status in ('needs_response', 'under_review')", 'false'], // no espera la disputa
  [G, D, "- coalesce((select sum(d.amount_cents) from disputes d", "- 0 * coalesce((select sum(d.amount_cents) from disputes d"], // sale otra vez lo que devolvió el banco
  [G, D, 'kinds: ["deposit"]', 'kinds: ["deposit", "estimate"]'],
  [G, D, '`dtp-${opId}-${o.n}`', '`dtp-${opId}-${n}`'], // dos a la vez salen las dos
  [G, 'apps/web/lib/barrido.ts', '["depositoTope", async', '["depositoTopeNo", async'],
  [G, 'apps/web/lib/deposito-sobra.ts', 'export async function barrerSobras', 'const mal = `update operations set cap_excess_cents = 0`;\nexport async function barrerSobras'], // lo escribe otro
  [G, M, 'default true', 'default false'],
  [G, D, '/* Los estados que tocan', '/* Los estados que tocan hoy', false], // control: un comentario
];
let bien = 0;
if (!SOLO_TEXTOS) LOTE.preparar(casos.map((c) => c[0]), R); // un proceso por guardián, con el árbol limpio
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { if (SOLO_TEXTOS) execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(g, R); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer && (!falla || out.includes(g));
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
LOTE.cerrar();
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
