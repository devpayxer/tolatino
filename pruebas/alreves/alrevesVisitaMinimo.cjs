// Prueba al revés de minimoLaVisita (23 dic, decisión IP; guardianes/fragmentos/minimo-la-visita.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/visita-minimo.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'minimoLaVisita', L = 'apps/web/lib/', E = L + 'estimados.ts', T = L + 'cuenta-cita.ts', P = 'apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx', M = 'packages/db/migrations/0733_minimo_la_visita.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [M, 'when p_minimo then least(p_visita, greatest(0, p_lineas)) else p_visita', 'when p_minimo then p_visita else p_visita', 'cita_descuento(8900, 3180, true, true) no da 3180'], // el fallo real: $31.80 y no se paga la visita
  [M, 'else p_visita end)::integer', 'else least(p_visita, greatest(0, p_lineas)) end)::integer', 'cita_descuento(8900, 3180, true, false) no da 8900'], // cambiaría lo ya aprobado
  [T, 'minimo ? Math.min(visita, Math.max(0, lineas)) : visita', 'Math.min(visita, Math.max(0, lineas))', 'descuentoVisita(8900, 3180, true, false) no da 8900'],
  [T, '!aprobo ? 0 : ', '', 'descuentoVisita(8900, 5000, false, true) no da 0'],
  [T, 'x.minimo) + x.lineas', 'x.minimo)', 'totalCita: lo reservado'],
  [M, 'l.aprobo, coalesce(e.visit_min, false)) + l.fin', 'l.aprobo, true) + l.fin', 'con la regla con que se aprobó'],
  [E, 'apTotal = r.base - apCredito + aprobado;', 'apTotal = r.base - r.credit + aprobado;', 'salen del mismo descuento'],
  [E, '{ base: e.base, credit: e.credit, minimo: e.minimo }', '{ base: e.base, credit: e.credit, minimo: true }', 'no la de hoy'],
  [L + 'resenas.ts', '  const ok = o.ok == null', '  const zz = o.total - o.credit; const ok = o.ok == null', 'nadie resta la visita por su cuenta'],
  [L + 'admin-tx.ts', 'coalesce(o.surplus_cents, 0) as "sobra"', '(select max(credit_cents) from estimates) as cr, coalesce(o.surplus_cents, 0) as "sobra"', 'la lee solo la cuenta de la cita'],
  [M, 'visit_min boolean not null default false', 'visit_min boolean not null default true', 'la marca nace en la regla de antes'],
  [E, 'answered_at = now(), visit_min = true where', 'answered_at = now() where', 'en el momento de aprobar'],
  [E, 'if (!vioMinimo && ', 'if (false && ', 'no se guarda nada'],
  [P, 'estimadoDecidir(c.numero, sel, pm, est.minimo)', 'estimadoDecidir(c.numero, sel, pm)', 'se dice antes de aprobar'],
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
