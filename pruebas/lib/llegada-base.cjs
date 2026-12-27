// 24 dic (Seguridad · S-87) · Lo que comparten llegada-devuelve y llegada-tope: personas y negocios por SQL (sin navegador), citas a un minuto exacto y el código de verdad (lib/) contra la base de prueba.
const X = require('./citas-negocio-base.cjs'), { cargarApp } = require('./ts-servidor.cjs'), { telLibre } = require('./negocio-nuevo.cjs');
const { sql, op, deOp, primero } = X;
let n = 0; const fallas = [];
/* Sigue hasta el final y al terminar dice todo lo que no cuadró. */
const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas.push(m); console.log('  ✗', m); } return !!x; };
const fin = (que) => { X.limpiar(); if (fallas.length) { console.error(`ASSERT ${fallas.length} de ${n}:\n- ${fallas.join('\n- ')}`); process.exit(1); } console.log(`\n${n} comprobaciones · ${que}`); process.exit(0); };
const persona = (nombre) => ({ id: primero(sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${telLibre()}', now(), '${nombre}', 'Prueba', 'hzl', true) returning id`)) });
/* La cita empieza dentro de `min` minutos y 5 segundos antes de cumplirse el siguiente: el minuto no cambia mientras corre la comprobación. La franja, 2 h (`dura`). */
const pon = (num, min, dura = 120) => sql(`with z as (select now() + interval '${min} minutes' - interval '5 seconds' as t) update operations o set scheduled_at = z.t,
    details = case when o.details ? 'win' then o.details || jsonb_build_object('win', ${X.M0('z.t')} + ${dura}) else o.details end from z where o.number = '${num}'`);
/* La cancelación (y lo que quedó anotado) pasó hace ese tiempo: lo que el barrido mira. La cita, además, se corre a `cita`. */
const hace = (num, t, cita = null) => { sql(`update operations set cancelled_at = cancelled_at - interval '${t}'${cita ? `, scheduled_at = now() - interval '${cita}'` : ''} where number = '${num}'`);
  if (hayDeudas()) sql(`update refund_dues set created_at = created_at - interval '${t}', next_at = now() - interval '1 second' where operation_id = ${deOp(num)}`); };
const devs = (num) => sql(`select coalesce(string_agg(r.idem_key || ' ' || r.amount_cents || ' ' || r.status, ',' order by r.id), 'ninguna') from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${deOp(num)}`);
/* Lo que se debe de esa cita: su llave, cómo está y si las dos partes ya lo saben. `yaToca`: la próxima vuelta es ahora. */
const hayDeudas = () => sql(`select to_regclass('refund_dues') is not null`) === 't';
const debe = (num) => (hayDeudas() ? sql(`select coalesce(string_agg(d.idem_key || ' ' || d.status || case when d.told_at is null then ' sin decir' else '' end, ','), 'nada') from refund_dues d where d.operation_id = ${deOp(num)}`) : 'sin tabla');
const yaToca = (num) => sql(`update refund_dues set next_at = now() - interval '1 second' where status <> 'done' and operation_id = ${deOp(num)}`);
const pi = (num) => sql(`select stripe_payment_intent from payments where kind = 'deposit' and operation_id = ${deOp(num)}`);
const avisa = (num, tpl) => Number(sql(`select count(*) from notifications where tpl = '${tpl}' and ref_id = '${num}'`));
const alertas = (num) => Number(sql(`select count(*) from money_alerts where kind = 'refund_stuck' and (subject_id like '%${num}' or subject_id in (select 'refund:' || r.id from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${deOp(num)}))`));
const ayuda = (num, reason, estado = 'open') => primero(sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status) select 'H-' || nextval('help_request_number_seq'), id, business_id, city_id, user_id, '${reason}', 'devolver', 'Prueba de la llegada.', '${estado}' from operations where number = '${num}' returning id`));
/* El código de verdad. `corta`: la pasarela no contesta y el proceso se cae justo después de guardar la cancelación. */
function app(corta = false) {
  const st = { 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false } };
  if (corta) { const CO = cargarApp('apps/web/lib/cobros.ts'), cae = async () => { throw new Error('se cortó'); }; st['apps/web/lib/cobros.ts'] = { ...CO, devolverPago: cae, soltarRetencion: cae }; const DS = cargarApp('apps/web/lib/devolucion-sola.ts'); st['apps/web/lib/devolucion-sola.ts'] = { ...DS, saldar: cae }; }
  const F = cargarApp('apps/web/lib/citas-flujo.ts', st), S = cargarApp('apps/web/lib/citas-salidas.ts', st), N = cargarApp('apps/web/lib/citas-negocio.ts', st), NA = cargarApp('apps/web/lib/citas-no-atendida.ts', st), V = cargarApp('apps/web/lib/citas.ts', st), DB = cargarApp('apps/web/lib/db.ts', st), AC = cargarApp('apps/web/lib/acceso-db.ts', st), D = cargarApp('apps/web/lib/devolucion-sola.ts', st);
  return { F, S, N, NA, V, DB, AC, D, barre: async (num) => { await S.barrerSalidas(F.AVISOS, num); await D.barrerDeudas(num); } };
}
const texto = (r) => r?.msg?.es ?? JSON.stringify(r);
module.exports = { ...X, ok, fin, persona, pon, hace, devs, debe, yaToca, pi, avisa, alertas, ayuda, app, texto, op };
