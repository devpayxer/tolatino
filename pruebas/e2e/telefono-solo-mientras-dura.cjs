// 24 dic · Seguridad · S-74 · El teléfono de una persona llega al negocio solo mientras dura: cita, pedido con entrega y empleo, por los lectores REALES del servidor contra la base.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/telefono-solo-mientras-dura.cjs
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const C = cargarApp('apps/web/lib/citas-panel.ts'), P = cargarApp('apps/web/lib/pedidos.ts'), J = cargarApp('apps/web/lib/jobs.ts');
  const BIZ = negocioSinDueno('barberia-el-primo', 'Telefono').id, tel = telLibre(), U = sql(`insert into users (phone, first_name, phone_verified_at) values ('+1${tel}', 'Cliente', now()) returning id`).split('\n')[0];
  const num = 9e7 + Math.floor(Math.random() * 9e6), op = (kind, nro, extra = {}) => { const c = { number: `'${nro}'`, kind: `'${kind}'`, business_id: `'${BIZ}'`, user_id: `'${U}'`, city_id: "'hzl'", status: "'confirmed'", subtotal_cents: 2000, total_cents: 2000, deposit_cents: 0, service_fee_cents: 0, small_order_fee_cents: 0, pay_mode: "'local'", client_key: 'gen_random_uuid()', details: `'{"svc":{"es":"Corte","en":"Cut"},"para":"me"}'`, sent_at: 'now()', confirmed_at: 'now()', ...extra };
    return sql(`insert into operations (${Object.keys(c).join(', ')}) values (${Object.values(c).join(', ')}) returning id`).split('\n')[0]; };
  const CASOS = [
    ['por confirmar', "status = 'pending', confirmed_at = null, scheduled_at = now() + interval '3 days'", false],
    ['confirmada', "status = 'confirmed', confirmed_at = now(), scheduled_at = now() + interval '3 days'", true],
    ['terminada hace 47 horas', "status = 'done', scheduled_at = now() - interval '48 hours', done_at = now() - interval '47 hours'", true],
    ['terminada hace 49 horas', "status = 'done', done_at = now() - interval '49 hours'", false],
    ['cancelada hace 1 hora', "status = 'cancelled', done_at = null, cancelled_at = now() - interval '1 hour', cancelled_by = 'user'", true],
    ['cancelada hace 3 días', "status = 'cancelled', cancelled_at = now() - interval '3 days'", false],
    ['cancelada sin llegar a confirmarse', "status = 'cancelled', confirmed_at = null, cancelled_at = now() - interval '1 hour'", false],
  ];
  console.log('La cita');
  const nc = `C-${num}`, cita = op('appointment', nc, { scheduled_at: "now() + interval '3 days'", duration_min: 30 }), telCita = async () => (await C.citaPanel(BIZ, nc)).tel;
  for (const [q, set, si] of CASOS) { sql(`update operations set ${set} where id = ${cita}`); ok((await telCita() === `+1${tel}`) === si && (si || await telCita() === null), `${q}: ${si ? 'se ve' : 'no se ve'}`); }
  sql(`update operations set status = 'done', confirmed_at = now() - interval '9 days', cancelled_at = null, cancelled_by = null, done_at = now() - interval '9 days' where id = ${cita}`); ok(await telCita() === null, 'nueve días después: no');
  sql(`insert into help_requests (number, operation_id, user_id, business_id, city_id, reason, status) values ('H-${num}', ${cita}, '${U}', '${BIZ}', 'hzl', 'noatendio', 'open')`); ok(await telCita() === `+1${tel}`, 'con un reclamo abierto: mientras dure');
  sql(`update help_requests set status = 'resolved' where operation_id = ${cita}`); ok(await telCita() === null, 'resuelto: ya no');
  sql(`update help_requests set status = 'answered', reply = 'Te llamo', reply_at = now() - interval '2 hours' where operation_id = ${cita}`); ok(await telCita() === `+1${tel}`, 'contestado hace 2 horas: todavía');
  sql(`update help_requests set reply_at = now() - interval '49 hours' where operation_id = ${cita}`); const cv = await C.citaPanel(BIZ, nc); ok(cv.tel === null && cv.telYa === true, 'contestado hace 49 horas: ya no, y la pantalla lo dice');
  console.log('El pedido con entrega');
  const np = String(num), ped = op('order', np, { mode: "'delivery'", details: `'{"to":{"street":"1 Main St","zip":"18201"}}'` }), telPed = async (ver = false) => (await P.pedidoNegocio(BIZ, np, ver)).telCliente;
  ok(await telPed() === `+1${tel}` && await telPed(true) === null, 'aceptado: el negocio sí; el equipo mirando el panel, no');
  sql(`update operations set confirmed_at = now() - interval '49 hours' where id = ${ped}`); ok(await telPed() === null, 'aceptado hace 49 horas y nadie lo cerró: ya no');
  sql(`update operations set status = 'done', done_at = now() - interval '30 hours' where id = ${ped}`); const x = await P.pedidoNegocio(BIZ, np); ok(x.telCliente === `+1${tel}` && !x.entrega.to, 'a las 30 horas: el teléfono sí, la calle ya no');
  sql(`update operations set done_at = now() - interval '49 hours' where id = ${ped}`); ok(await telPed() === null, 'a las 49 horas: tampoco el teléfono');
  console.log('El empleo');
  const job = sql(`insert into job_postings (business_id, city_id, title, pay_from_cents, days, start_min, end_min, status) values ('${BIZ}', 'hzl', '{"es":"Barbero","en":"Barber"}', 1500, '{1,2}', 540, 1020, 'live') returning id`).split('\n')[0];
  const app = sql(`insert into job_applications (number, job_id, business_id, city_id, user_id, name, phone, experience, days, languages) values ('J-${num}', ${job}, '${BIZ}', 'hzl', '${U}', 'Cliente', '+1${tel}', 1, '{1}', '{es}') returning id`).split('\n')[0];
  const telJob = async () => (await J.vacantePanel(BIZ, job)).solicitudes[0].phone;
  for (const st of ['sent', 'seen', 'contact', 'interview']) { sql(`update job_applications set status = '${st}' where id = ${app}`); ok(!!(await telJob()), `${st}: se ve`); }
  sql(`update job_postings set status = 'paused' where id = ${job}`); ok(!!(await telJob()), 'vacante en pausa: se ve');
  for (const st of ['not_selected', 'withdrawn']) { sql(`update job_applications set status = '${st}' where id = ${app}`); ok(await telJob() === null, `${st}: no se ve`); }
  sql(`update job_applications set status = 'interview' where id = ${app}`); const r = await J.pasoVacante(BIZ, job, 'cubrir'); ok(r.ok && !!(await telJob()), 'cubierta, con quien tuvo entrevista: se ve');
  sql(`update job_applications set status = 'not_selected' where id = ${app}`); const re = await J.responderSolicitud(BIZ, app, 'contact'); ok(!re.ok && await telJob() === null, 'cubierta: no se retoma a quien no se seleccionó');
  sql(`update job_applications set status = 'interview' where id = ${app}`); sql(`update job_postings set hidden_at = now() where id = ${job}`); ok(await telJob() === null, 'ocultada por el equipo: no se ve'); sql(`update job_postings set hidden_at = null where id = ${job}`);
  sql(`update job_postings set filled_at = now() - interval '31 days' where id = ${job}`); ok(await telJob() === null, 'a los 31 días: ya no');
  ok((await J.miSolicitud(`J-${num}`, U)).phone.replace(/\D/g, '').endsWith(tel), 'quien aplicó siempre ve el suyo');
  console.log(`\n${n} comprobaciones: el teléfono, solo mientras dura`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
