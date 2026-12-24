// Prueba al revés de planUnMesUnPago (24 dic, KG + JP pieza 1; guardianes/fragmentos/plan-un-mes-un-pago.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/plan-meses-base.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'planUnMesUnPago', S = 'packages/db/migrations/1270_plan_meses.sql', T = 'apps/web/lib/plan-meses.ts', I = 'scripts/datos/plan-meses-en-seco.mjs';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [S, 'constraint plan_months_un_mes unique (plan_id, month)', 'constraint plan_months_un_mes unique (id, month)', 'perdió una llave'],
  [S, "create unique index if not exists plan_months_un_pago_un_mes", "create index if not exists plan_months_un_pago_un_mes", 'perdió una llave'],
  [S, "check (state not in ('paid', 'refunded') or payment_id is not null)", "check (state not in ('refunded') or payment_id is not null)", 'perdió una llave'],
  [S, "if p.op is distinct from s.op or p.kind is distinct from 'plan' then", "if p.op is distinct from s.op then", 'pago de otro plan'],
  [S, "if new.state = 'paid' and p.status not in ('captured', 'partially_refunded') then", 'if false then', 'pago de otro plan'],
  [S, 'create trigger plan_months_no_borra before delete on plan_months for each row execute function plan_months_no_borra();', '', 'falta el disparador plan_months_no_borra'],
  [S, "and not (old.state = 'review' and new.motivo = 'equipo')", "and old.state <> 'review'", 'vuelve a cobrarse solo'],
  [T, "update plan_months set state = 'paid', payment_id = $2::bigint", "update plan_months set state = 'open', payment_id = $2::bigint", "la app pone un mes en 'open'"],
  [T, "m.state = 'open' and coalesce(m.counted_on, d.dia) is not null", "m.state in ('open', 'review') and coalesce(m.counted_on, d.dia) is not null", 'no está abierta'],
  [T, "greatest(coalesce(m.counted_on, d.dia), m.charge_from)", 'coalesce(m.counted_on, d.dia)', 'antes de lo anunciado'],
  [S, "(p_det->>'reponeDe')::date, ", '', 'en el mes en que cae'],
  [S, "case when p_det ? 'repuestaPor' then 'fuera'\n              when", 'case when', 'además de su repuesta'],
  [T, 'const v = await mesDeVisita(c, cita);', 'const v = { plan: cita, mes: cita };', 'no mira la fila'],
  [T, 'if (duda) return { ok: false, porque: duda };', '', 'sin mirar sus devoluciones'],
  [T, "  await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))`, [planId]);", '', 'sin mirar sus devoluciones'],
  [T, "status in ('pending', 'done') and left(purpose, 16) = $2", "status = 'pending' and left(purpose, 16) = $2", 'un cobro en camino o hecho'],
  [T, 'left(purpose, 16) = $2', 'purpose = $2', 'un cobro en camino o hecho'],
  [T, 'f.estado === "open" && !(await conCobro(c, planId, f.mes))', 'f.estado === "open"', 'un cobro en camino o hecho'],
  [S, "and r.status = 'pending') then 'devolucion_en_camino'", "and false) then 'devolucion_en_camino'", 'pasa por limpio'],
  [S, "  perform acceso_exigir_ve_todo('plan_meses_calcular');", '', 'parecería sin pagar'],
  [S, 'x.contada, x.estado, x.pago, x.desde, x.motivo from plan_subscriptions s', "x.contada, 'open', x.pago, x.desde, x.motivo from plan_subscriptions s", 'no inserta exactamente'],
  [I, 'begin transaction isolation level repeatable read read only', 'begin', 'el informe en seco escribe'],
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
