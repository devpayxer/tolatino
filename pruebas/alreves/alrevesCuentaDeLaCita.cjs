// Prueba al revés de cuentaDeLaCita (24 dic; guardianes/fragmentos/cuenta-de-la-cita.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje. Una sola cuenta para el cliente y el negocio.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/cita-cuenta.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cuentaDeLaCita', DB = 'apps/web/lib/cita-cuenta-db.ts', TX = 'apps/web/lib/cita-cuenta.ts', PG = 'apps/web/app/(app)/cita/[num]/page.tsx', ES = 'apps/web/app/(app)/cita/[num]/Estado.tsx',
  CP = 'apps/web/lib/citas-panel.ts', PC = 'apps/web/app/panel/Citas.tsx';
// [archivo, texto (una vez), cambio, mensaje que tiene que salir (null = control)]
const casos = [
  [DB, 'coalesce(cita_en_persona(x.id), 0)', 'greatest(0, x.total - x.dep_cobrado)', 'no es el de cita_en_persona'],
  [DB, 'greatest(0, x.total - x.deposito - x.tarjeta - x.retenido)', 'greatest(0, x.total - x.deposito)', 'no quita lo que ya se cobró'],
  [DB, "cita_deposito(o.id) + case when o.status <> 'done'", "coalesce(o.deposit_cents, 0) + case when o.status <> 'done'", 'no es el de la base'],
  [DB, "then f.total else o.total_cents end as total", 'then o.total_cents else o.total_cents end as total', 'no es el que pondría el cierre'],
  [PG, 'await cuentaCita({ usuario: u.id }, num)', 'null', 'la cita del cliente no pide'],
  [CP, 'await cuentaCita({ negocio }, numero)', 'null', 'el panel no pide'],
  [ES, 'const rest = q ? q.persona : c.total', 'const rest = Math.max(0, c.total - c.dep)', 'no enseña el número del servidor'],
  ['apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx', '{cuentaTxt(es, q) && <div data-screen-label="Cita · la cuenta"', '{false && <div data-screen-label="Cita · la cuenta"', 'la hoja del estimado no enseña la cuenta'],
  ['apps/web/app/(app)/cita/[num]/limpio/Estimado.tsx', '{cuentaTxt(es, p.cuenta) && <p data-screen-label="Cita · la cuenta"', '{false && <p data-screen-label="Cita · la cuenta"', 'la hoja nueva del estimado no enseña la cuenta'],
  [ES, 'dinero(faltaCon(q, siNoTot))', 'dinero(Math.max(0, siNoTot - c.dep))', 'resta el depósito por su cuenta'],
  [PC, 'faltaCon(x.cuenta, fin);', 'fin - dep;', 'pregunta por otro monto'],
  [PC, '"Cobras en el local"} ${x.desde ? "desde " : ""}${money(x.cuenta?.persona ?? x.total)}', '"Cobras en el local"} ${x.desde ? "desde " : ""}${money(x.total - x.dep)}', 'en los dos idiomas'],
  [TX, 'Math.max(0, total - (q?.abono ?? 0))', 'Math.max(0, total)', 'con otro total'],
  [TX, '!q || !(q.devuelto || q.banco) || !q.persona', '!q || !q.despues || !q.persona', 'siempre que algo volvió'],
  [TX, 'export const faltaCon', '// con otro total\nexport const faltaCon', null],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = msg === null ? l.length === 0 : l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg ?? 'control: no cae'}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos bien · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
