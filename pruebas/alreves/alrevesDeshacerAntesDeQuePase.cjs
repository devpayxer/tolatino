// Prueba al revés de deshacerAntesDeQuePase (23 dic, ADM-20 y ADM-40; guardianes/fragmentos/deshacer-antes-de-que-pase.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/admin-retirar-y-anular.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'deshacerAntesDeQuePase', A = 'apps/web/app/admin/', L = 'apps/web/lib/', M = 'packages/db/migrations/1165_anular_y_retirar.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [A + 'acciones-retirar.ts', 'if (!sc.suya) return', 'if (false) return', 'fuera de orden «if (!sc.suya'],
  [A + 'acciones-retirar.ts', '"usr" : "neg", "editar")) return', '"usr" : "neg", "ver")) return', 'fuera de orden «if (!s.puede('],
  [A + 'acciones-retirar.ts', 'from sensitive_changes where id = $1 for update', 'from sensitive_changes where id = $1', 'fuera de orden «from sensitive_changes'],
  [A + 'acciones-retirar.ts', 'q.status !== "open" || sc.status !== "pending"', 'q.status !== "open"', 'fuera de orden «if (q.status'],
  [A + 'acciones-retirar.ts', "set status = 'withdrawn'", "set status = 'applied'", 'retirar solo retira'],
  [A + 'acciones-retirar.ts', 'action: "cambio.retirar"', 'action: "cambio"', 'fuera de orden «await auditar'],
  [A + 'acciones-colas.ts', 'if (sc.requested_by === s.id) return', 'if (false) return', 'lo decide OTRA persona'],
  [L + 'comision-anular.ts', 's.puede("plan", "aprobar")', 's.puede("plan", "ver")', 'anular una comisión: falta'],
  [L + 'comision-anular.ts', 'from fee_rules where id = $1::bigint for update', 'from fee_rules where id = $1::bigint', 'anular una comisión: falta'],
  [L + 'comision-anular.ts', 'if (f.rige) return YA_RIGE();', '', 'fuera de orden «if (f.rige) return'],
  [L + 'cobros.ts', 'where kind = $1 and effective_from <= now() and voided_at is null order by', 'where kind = $1 and effective_from <= now() order by', 'cuenta una comisión anulada (falta'],
  [L + 'cobros.ts', 'import "server-only";', 'import "server-only";\nexport const malo = `delete from fee_rules where id = 1`;', 'no se borra: se anula'],
  [L + 'margenes.ts', 'import "server-only";', 'import "server-only";\nexport const malo = `update fee_rules set voided_at = null`;', 'solo lib/comision-anular.ts'],
  [M, 'if old.effective_from <= clock_timestamp() then', 'if false then', 'solo se anula una vez y antes de regir'],
  [M, 'f.effective_from <= now() and f.voided_at is null', 'f.effective_from <= now()', 'margen_comision_hoy cuenta'],
  [M, 'if cuenta_que_queda(new.decided_by) is distinct from cuenta_que_queda(old.requested_by) then', 'if false then', 'solo quien pidió un cambio lo retira'],
  [L + 'comision-aviso.ts', 'and (exists (select 1 from notif_once n where n.key = $1::text || b.id)', 'and (true', 'solo a quien recibió'],
  [L + 'comision-aviso.ts', 'ref: ["fee_rule", `anulada:${x.id}`], unaVez: `${k}${b.id}`', 'ref: ["fee_rule", `anulada:${x.id}`]', 'una sola vez por negocio'],
  [L + 'comision-aviso.ts', 'where r.effective_from > now() and r.voided_at is null', 'where r.effective_from > now()', 'no se sigue anunciando'],
  [A + 'acciones-planes.ts', 'after(() => avisarComisionesAnuladas(String(id))', 'void (() => avisarComisionesAnuladas(String(id))', 'se avisa en el acto'],
];
casos.push([A + 'acciones-retirar.ts', 'cuenta_que_queda(requested_by) = cuenta_que_queda($2::uuid) as suya', 'true as suya', 'fuera de orden «cuenta_que_queda']);
casos.push([L + 'comision-anular.ts', ", voided_from = effective_from, effective_from = 'infinity' where", ' where', 'fuera de orden «update fee_rules set voided_at'],
  [L + 'comision-anular.ts', 'if (f.ya) return POR_REGIR();', '', 'fuera de orden «if (f.ya) return'],
  [M, "or new.effective_from is distinct from 'infinity'::timestamptz ", '', 'solo se anula una vez y antes de regir'],
  [M, "if old.effective_from <= clock_timestamp() + interval '1 minute' then", 'if false then', 'solo se anula una vez y antes de regir'],
  [L + 'comision-aviso.ts', 'diaComision("r.voided_from", "DD/MM/YYYY", "z.tz")', 'diaComision("r.effective_from", "DD/MM/YYYY", "z.tz")', 'dice la fecha original'],
  [L + 'comision-aviso.ts', 'diaComision("r.voided_from", "DD/MM/YYYY", "z.tz")', 'diaComision("r.voided_from", "DD/MM/YYYY")', 'dice la fecha original']);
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
