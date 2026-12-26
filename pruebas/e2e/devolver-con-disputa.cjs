// 24 dic · Seguridad · S-98 · Devolver un cobro que el banco tiene en disputa, o que ya devolvió: la misma regla en toda vía (0617, lib/cobros.ts).
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/devolver-con-disputa.cjs [--todo: sigue tras un rojo]
const crypto = require('crypto');
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
const TODO = process.argv.includes('--todo');
let n = 0, mal = 0;
const ok = (x, m) => { n++; if (x) return console.log('  ✓', m); mal++; console.log('  ✗', m); if (!TODO) throw new Error('ASSERT ' + m); };
const app = (f) => cargarApp(`apps/web/lib/${f}.ts`);
(async () => {
  const CO = app('cobros'), DI = app('disputas'), DS = app('devolucion-sola'), AY = app('ayuda-cita'), SP = app('soporte-equipo'), CI = app('citas'), BO = app('boletos-despues'), SO = app('deposito-sobra'), { db, tx } = app('db'), { ponerAcceso } = app('acceso-db');
  const persona = (nom) => sql(`insert into users (phone, first_name, phone_verified_at) values ('+1${telLibre()}', '${nom}', now()) returning id`).split('\n')[0];
  const U = persona('Rosa'), BIZ = negocioSinDueno('barberia-el-primo', 'Disputa').id, EQ = persona('Equipo'); sql(`insert into staff_members (user_id, role, status) values ('${EQ}', 'admin', 'active')`);
  sql(`insert into staff_mfa_pruebas (phone, note) select phone, 'devolver-con-disputa' from users where id = '${EQ}' on conflict do nothing`);
  const staff = { id: EQ, role: 'admin', colas: ['sop'], cities: ['hzl'], ciudadesRol: ['hzl'], ver: () => true, puede: () => true };
  let seq = 0;
  const nace = ({ kind = 'appointment', st = 'done', det = {}, total = 3000 } = {}) => {
    const cita = kind === 'appointment', num = cita ? 'C-' + sql(`select nextval('operations_appt_seq')`) : 'B-' + String(Date.now()).slice(-7) + ++seq;
    const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, client_key, sent_at, confirmed_at, is_test)
      values ('${num}', '${kind}', 'hzl', '${BIZ}', '${U}', '${st}', ${cita && st === 'done' ? `'done'` : 'null'}, now() - interval '1 hour', 30, '${JSON.stringify({ svc: { es: 'Corte', en: 'Cut' }, para: 'me', ...det })}'::jsonb,
        ${total}, ${total}, ${cita ? 3000 : 0}, 'app', 'captured', gen_random_uuid(), now(), now(), true) returning id`).split('\n')[0];
    if (st === 'done') sql(`set session_replication_role = replica; update operations set done_at = now() where id = ${op}`);
    if (st === 'cancelled') sql(`set session_replication_role = replica; update operations set cancelled_at = now(), cancelled_by = 'business', cancel_reason = 'negocio' where id = ${op}`);
    const pi = `pi_sim_dsp_${op}`;
    sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('${pi}', 3000, 0, 'acct_sim_dsp', 'succeeded', 3000, 'pm_sim_visa_4242')`);
    const pid = sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
      values (${op}, '${U}', '${BIZ}', 'hzl', '${cita ? 'deposit' : 'full'}', 'card', '${pi}', 3000, 3000, 0, 'captured', 'visa', '4242', now(), now(), true) returning id`).split('\n')[0];
    return { num, op, pi, pid };
  };
  const real = (x) => Number(sql(`select refunded_cents from sim_intents where id = '${x.pi}'`));
  /* La disputa entra y se cierra por el mismo camino que el aviso de Stripe. */
  const disputa = async (x, monto = 3000, estado = 'needs_response') => { const id = `dp_dsp_${x.op}_${++seq}`; await DI.registrarDisputa({ stripeId: id, pi: x.pi, amount: monto, reason: 'general', status: estado, dueBy: null, simulated: true }); return id; };
  const cierra = (id, st) => DI.cerrarDisputa(id, st);
  const caso = (x) => { const tk = 'TK-' + String(Date.now()).slice(-8) + ++seq; sql(`insert into support_cases (number, user_id, business_id, city_id, topic, operation_id, sla_due_at) values ('${tk}', '${U}', '${BIZ}', 'hzl', 'pago', ${x.op}, now() + interval '8 hours')`); return tk; };
  const ayuda = (x) => sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, status, respond_by) values ('H-9${String(Date.now()).slice(-8)}${++seq}', ${x.op}, '${BIZ}', 'hzl', '${U}', 'cobro', 'devolver', 'open', now() + interval '1 day') returning number`).split('\n')[0];
  const suelta = (x, c, k = 'a') => CO.devolverPago({ paymentId: x.pid, centavos: c, por: 'admin', actorId: null, motivo: 'Prueba', idem: `dsp-${k}-${x.op}` });
  const opera = (x, c, k = 'o') => CO.devolverOperacion({ opId: x.op, centavos: c, kinds: ['deposit'], por: 'admin', actorId: null, motivo: 'Prueba', idem: `dspo-${k}-${x.op}` });
  const barre = async (x) => { sql(`update refund_dues set created_at = now() - interval '10 minutes', next_at = now() where operation_id = ${x.op}`); await DS.barrerDeudas(x.num); };
  const BANCO = /El banco tiene una disputa de este cobro/, YA = /El banco ya le devolvió este cobro/;

  for (const [estado, dice, que] of [['needs_response', BANCO, 'abierta'], ['under_review', BANCO, 'en revisión'], ['lost', YA, 'perdida']]) {
    console.log(`Disputa ${que}: ninguna vía devuelve`);
    const x = nace(), tk = caso(x), h = ayuda(x), d = await disputa(x); if (estado !== 'needs_response') await (estado === 'lost' ? cierra(d, 'lost') : DI.registrarDisputa({ stripeId: d, pi: x.pi, amount: 3000, reason: 'general', status: estado, dueBy: null, simulated: true }));
    const r1 = await suelta(x, 1000), r2 = await opera(x, 1000); ok(!r1.ok && dice.test(r1.msg.es) && !r2.ok && dice.test(r2.msg.es), `la puerta común lo dice: ${r1.msg?.es}`);
    const s = await SP.resolverYDevolver(staff, tk, '10.00', crypto.randomUUID(), 'Te devolvemos.', null); ok(!s.ok && dice.test(JSON.stringify(s)), `Soporte no la manda y lo dice: ${s.mensaje ?? JSON.stringify(s)}`);
    const v = await SP.casoEquipo(staff, tk); ok(v.pago && (estado === 'lost' ? v.pago.queda === 0 && v.pago.banco === 3000 : v.pago.disputa === true), 'la pantalla de Soporte lo sabe antes de ofrecerlo');
    const a = await AY.ayudaCitaPanel(BIZ, x.num); ok(a.devolvible === 0 && a.banco === (estado === 'lost' ? 'devuelto' : 'disputa'), 'el panel del negocio no la ofrece');
    const y = await AY.responderAyudaCita(BIZ, x.num, { decision: 'ok', texto: 'Tienes razón, disculpa.', monto: '10', clave: crypto.randomUUID() }, U, true).catch((e) => ({ error: e.message })); ok(y.ok === false && dice.test(y.msg?.es ?? ''), `el negocio tampoco puede aceptarla: ${y.msg?.es ?? y.error}`);
    const c = await AY.ayudaDeCita(U, x.num); ok(c.devolvible === 0 && c.banco === a.banco, 'la persona lo ve en su Ayuda');
    const t = await CI.citaVista(U, x.num); ok(estado === 'lost' ? t.banco.devolvio === 3000 && !t.banco.abierta : t.banco.abierta, 'y en su cita');
    let err = ''; try { sql(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values (${x.pid}, 100, 'x', 'admin', 'pending', 'dsp-dir-${x.op}')`); } catch (e) { err = String(e.stderr ?? e.message); }
    ok((estado === 'lost' ? /devolucion_del_banco/ : /devolucion_en_disputa/).test(err), 'la base tampoco la deja anotar'); ok(real(x) === 0 && h, 'no salió nada'); }

  console.log('Perdida por una parte: vuelve solo el resto');
  { const x = nace(), d = await disputa(x, 2000); await cierra(d, 'lost');
    const r = await suelta(x, 1500); ok(!r.ok && /hasta \$10/.test(r.msg.es), `más del resto, no: ${r.msg.es}`); const r2 = await suelta(x, 1000, 'b'); ok(r2.ok && real(x) === 1000, 'los $10 que quedan, sí');
    const r3 = await suelta(x, 100, 'c'); ok(!r3.ok && real(x) === 1000, 'y nada más'); }
  { const x = nace(); await suelta(x, 1000); const d = await disputa(x, 2000); await cierra(d, 'accepted'); const r = await suelta(x, 100, 'b'); ok(!r.ok && real(x) === 1000, 'devuelto antes y aceptada después: no queda nada'); }

  console.log('Ganada: se puede, una vez');
  { const x = nace(), d = await disputa(x); ok(!(await suelta(x, 3000)).ok, 'antes, no'); await cierra(d, 'won'); const r = await suelta(x, 3000, 'b'), r2 = await suelta(x, 3000, 'b'), r3 = await suelta(x, 3000, 'c'); ok(r.ok && r2.ok && !r3.ok && real(x) === 3000, 'después vuelve entero y una sola vez'); }

  console.log('Consulta previa del banco, sin dinero retirado');
  { const x = nace(), d = await disputa(x, 3000, 'warning_needs_response'); ok(!(await suelta(x, 1000)).ok, 'abierta: se espera, como en Transacciones'); await cierra(d, 'warning_closed');
    const r = await suelta(x, 3000, 'b'); ok(r.ok && real(x) === 3000, `cerrada: no cuenta como perdida (${sql(`select status from disputes where payment_id = ${x.pid}`)})`); }

  console.log('A la vez: la disputa y la devolución');
  for (const espera of [0, 0, 4, 15, 60]) { const x = nace(); const [r] = await Promise.all([suelta(x, 3000), new Promise((z) => setTimeout(z, espera)).then(() => disputa(x))]);
    const st = sql(`select coalesce(string_agg(status, ','), '') from refunds where payment_id = ${x.pid}`); ok(r.ok ? real(x) === 3000 : real(x) === 0 && !/pending|done/.test(st), `${r.ok ? 'salió antes de la disputa' : 'la disputa llegó antes: no salió'} (${st || 'sin fila'})`); }
  { const x = nace(); // anotada, y la disputa entra antes de mandarla
    const a = await tx(async (c) => { await ponerAcceso(c, { sistema: 'cobros' }); return CO.anotarDevolucionPago(c, { paymentId: x.pid, centavos: 3000, por: 'admin', actorId: null, motivo: 'Prueba', idem: `dsp-e-${x.op}` }); });
    await disputa(x); const r = await CO.ejecutarDevolucionPago(a.id); ok(!r.ok && BANCO.test(r.msg.es) && real(x) === 0 && sql(`select status from refunds where id = ${a.id}`) === 'failed', 'anotada y todavía sin mandar: no se manda y libera el saldo'); }

  console.log('Lo automático no se pierde: espera al banco');
  for (const fin of ['won', 'lost']) { const x = nace({ st: 'cancelled' }), d = await disputa(x);
    const r = await CO.devolverAlCancelar({ id: x.op, pay: 'captured', pid: x.pid, amount: 3000, refunded: 0 }, { actorId: null, motivo: 'La cita se canceló', idem: `cx-${x.op}` }).catch((e) => ({ e: e.message }));
    ok(r.e === 'disputada' && sql(`select status from refund_dues where operation_id = ${x.op}`) === 'open', `cancelar lo deja como deuda (${r.e})`); await barre(x); ok(real(x) === 0, '… mientras sigue abierta no sale nada'); sql(`update refund_dues set next_at = now() + interval '6 hours' where operation_id = ${x.op}`);
    await cierra(d, fin); ok(sql(`select next_at <= now() from refund_dues where operation_id = ${x.op}`) === 't', '… al cerrar el banco se mira en la vuelta siguiente, no a las 6 horas'); await barre(x); await barre(x); ok(real(x) === (fin === 'won' ? 3000 : 0) && sql(`select status from refund_dues where operation_id = ${x.op}`) === 'done', fin === 'won' ? '… ganada, vuelve sola y una vez' : '… perdida, se cierra: el banco ya lo devolvió'); }
  { const x = nace({ st: 'confirmed', det: { rubro: 'hogar' } }), d = await disputa(x); sql(`update operations set status = 'done', status_detail = 'done', done_at = now(), total_cents = 1000 where id = ${x.op}`);
    await SO.barrerSobras(); ok(real(x) === 0, 'la sobra del depósito espera'); await cierra(d, 'won'); await SO.barrerSobras(); ok(real(x) === 2000, '… y ganada vuelven los $20 que sobran'); }

  console.log('HGR-46 · La evidencia de una cita: un servicio dado, no un pedido');
  { const x = nace({ st: 'confirmed', det: { rubro: 'hogar', casa: { dir: '777 Calle Privada', tenure: 'dueno' }, win: 600 }, total: 21000 }), NOTA = 'la llave está debajo de la maceta';
    sql(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values (${x.op}, '{"es":"Destape de drenaje","en":"Drain unclogging"}'::jsonb, 1, 8900, 8900, 0, '[]'::jsonb)`);
    sql(`update operations set customer_note = '${NOTA}' where id = ${x.op}`);
    const ev = (k, actor, min, nota) => sql(`insert into operation_events (operation_id, kind, actor, at, note) values (${x.op}, '${k}', '${actor}', now() - interval '${min} minutes', ${nota ? `'${JSON.stringify(nota)}'::jsonb` : 'null'})`);
    ev('sent', 'user', 300); ev('accepted', 'member', 290); ev('on_the_way', 'member', 120); ev('arrived', 'member', 100); ev('estimate_sent', 'member', 95); ev('ready', 'member', 20); ev('final_adjusted', 'member', 15, { es: 'Nota interna del negocio', en: 'Internal note' }); ev('done', 'user', 10, { es: 'Revisó el trabajo: todo bien', en: 'Checked the work: all good' });
    const es = sql(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents) values (${x.op}, 'hzl', 1, 'sent', 9000, 600, 0, 0, 0) returning id`).split('\n')[0];
    const li = (c, extra) => sql(`insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts, parts_cents, labor_hours, is_extra) values (${es}, ${x.op}, 1, 'now', '{"es":"Trabajo","en":"Work"}', '{"es":"Hace falta","en":"Needed"}', '[]', ${c}, 0, ${extra}) returning id`).split('\n')[0], a = li(15000, false), b = li(5000, true);
    sql(`update estimate_lines set decision = 'ok', decided_at = now() - interval '90 minutes' where id = ${a}`); sql(`update estimate_lines set decision = 'ok', decided_at = now() - interval '60 minutes' where id = ${b}`); sql(`update estimates set status = 'answered', answered_at = now() - interval '90 minutes' where id = ${es}`);
    sql(`update operations set status = 'done', status_detail = 'done', done_at = now() where id = ${x.op}`); await disputa(x); const D = sql(`select id from disputes where payment_id = ${x.pid}`), e = await DI.evidenciaDe(D, EQ);
    const orden = (L, R) => { let i = -1; return R.every((r) => { const k = L.findIndex((t, j) => j > i && r.test(t)); if (k < 0) { console.log('    falta', String(r), L); return false; } i = k; return true; }); };
    ok(orden(e.lineas, [/^Cita #/, /^Servicio: 1 × Destape de drenaje$/, /^Fecha y franja de llegada: .+–\d+:\d\d [AP]M$/, /^Reservada por Rosa/, /^Cita confirmada · /, /salió en camino · /, /llegó a donde el cliente · /, /mandó el precio por escrito · /, /aprobó el precio en la app: \$159 · /, /aprobó un trabajo más en la app: \$53 · /, /terminó el trabajo · /, /«Todo bien» · /, /no pidió ayuda/]), 'en orden: servicio, fecha y franja, en camino, llegó, precio aprobado con su monto, terminado y «Todo bien»');
    ok(orden(e.lineasEn, [/^Appointment #/, /^Service: 1 × Drain unclogging$/, /^Date and arrival window: /, /on the way · /, /arrived at the customer's place · /, /approved the price in the app: \$159 · /, /finished the work · /, /“All good” · /, /did not ask for help/]) && e.lineas.length === e.lineasEn.length, 'lo mismo en inglés'); ok(e.resumen.indexOf('Appointment #') === 0 && e.resumen.includes('Cita #'), 'el texto para el banco va en los dos, primero en inglés');
    ok(!/Lo que pidió|Listo para recoger|Pedido #/.test(e.resumen), 'nada habla de un pedido'); ok(!/Calle Privada|maceta|Nota interna|\+1\d{10}/.test(JSON.stringify(e)) && e.envio === null, 'ni la dirección, ni cómo entrar, ni la nota del negocio, ni un teléfono');
    ok(e.fecha === sql(`select (scheduled_at at time zone 'America/New_York')::date::text from operations where id = ${x.op}`), 'la fecha del servicio es la de la visita');
    const { evidenciaStripe } = app('pagos/pasarela'), z = evidenciaStripe({ texto: 'x', producto: e.producto, cliente: e.cliente, fecha: e.fecha, cita: true, archivos: { entrega: 'file_1' } }), z2 = evidenciaStripe({ texto: 'x', producto: 'x', cliente: 'x', fecha: 'x', archivos: { entrega: 'file_1' } });
    ok(z.service_documentation === 'file_1' && !z.shipping_documentation && z2.shipping_documentation === 'file_1' && !z2.service_documentation, 'a Stripe va como constancia de un servicio; la de un pedido, como entrega');
    ayuda(x); const e2 = await DI.evidenciaDe(D, EQ); ok(e2.lineas.some((t) => /pidió ayuda en la app · /.test(t)) && !e2.lineas.some((t) => /no pidió ayuda/.test(t)), 'con una Ayuda, se dice');
    sql(`update operations set details = details || '{"neutro":true}'::jsonb where id = ${x.op}`); const e3 = await DI.evidenciaDe(D, EQ); ok(!/Destape|Drain/.test(JSON.stringify(e3)), 'delicada: no se nombra el servicio');
    sql(`update operations set details = details - 'neutro' where id = ${x.op}`); const K = (L) => L.map((a) => a.kind).join(), a1 = await DI.archivosEvidencia(D, EQ); ok(K(a1) === 'recibo,entrega' && !a1.some((a) => /Calle Privada|maceta/.test(a.cuerpo.toString('latin1'))), 'a domicilio, la conversación no se manda: puede llevar la dirección o cómo entrar', K(a1));
    sql(`update operations set details = (details - 'casa') || '{"neutro":true,"rubro":"bell"}'::jsonb where id = ${x.op}`); const a2 = await DI.archivosEvidencia(D, EQ); ok(K(a2) === 'recibo,entrega' && !/Trabajo \(|Destape/.test(a2[0].cuerpo.toString('latin1')), 'delicada: ni la conversación, ni lo aprobado con su nombre en el recibo', K(a2));
    sql(`update operations set details = details - 'neutro' where id = ${x.op}`); ok(K(await DI.archivosEvidencia(D, EQ)) === 'recibo,conversacion,entrega', 'en el local y sin nada delicado, sí va');
    // «Se hizo», dicho después, no es la hora de la llegada.
    const y = nace({ st: 'confirmed', det: { rubro: 'hogar' } }); sql(`insert into operation_events (operation_id, kind, actor, note) values (${y.op}, 'arrived', 'member', '{"es":"Dijiste que sí se hizo","en":"You said it happened"}'::jsonb)`); await disputa(y); const e4 = await DI.evidenciaDe(sql(`select id from disputes where payment_id = ${y.pid}`), EQ);
    ok(e4.lineas.some((t) => /dijo después que la cita se hizo/.test(t)) && !e4.lineas.some((t) => /llegó a donde/.test(t)), 'lo dicho después no se presenta como llegada'); }

  console.log('Mercados: un pedido cancelado con una disputa perdida en parte');
  { const MC = app('mercado'), x = nace({ kind: 'market_order', st: 'cancelled' }), d = await disputa(x, 2000); await MC.dineroDelCancelado(x.op, { es: 'Prueba', en: 'Test' }); ok(real(x) === 0, 'abierta: no sale nada');
    await cierra(d, 'lost'); const L = await MC.dineroDelCancelado(x.op, { es: 'Prueba', en: 'Test' }); await MC.dineroDelCancelado(x.op, { es: 'Prueba', en: 'Test' }); ok(real(x) === 1000, `perdida en parte: vuelve el resto, una vez (${JSON.stringify(L)})`); }

  console.log('Colas › Ayuda con dos cobros: ofrece lo que puede salir de uno, y sale de ese');
  { const ST = { 'apps/web/lib/admin.ts': { staff: async () => staff, requerir: async () => staff, auditar: async () => undefined }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };
    const ACO = cargarApp('apps/web/app/admin/acciones-colas.ts', ST), COL = cargarApp('apps/web/lib/admin-colas.ts', ST);
    const dos = () => { const x = nace({ kind: 'market_order' }), pi2 = `${x.pi}_mas`; sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('${pi2}', 800, 0, 'acct_sim_dsp', 'succeeded', 800, 'pm_sim_visa_4242')`);
      const pid2 = sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated) values (${x.op}, '${U}', '${BIZ}', 'hzl', 'extra', 1, 'card', '${pi2}', 800, 800, 0, 'captured', 'visa', '4242', now(), now(), true) returning id`).split('\n')[0];
      const h = ayuda(x), q = sql(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', (select id from help_requests where number = '${h}'), '${BIZ}', 'hzl') returning id`).split('\n')[0]; return { ...x, q, mas: { ...x, pi: pi2, pid: pid2 } }; };
    const ve = async (x) => { const h = (await COL.caso(staff, x.q)).ayuda; return `${h.pago} ${h.otros} ${h.banco}`; }, da = (x, m) => ACO.decidirSop(x.q, 'Tienes razón: te lo devolvemos.', m, crypto.randomUUID(), null, null, sql(`select extract(epoch from h.updated_at)::text from help_requests h join queue_items q on h.id::text = q.subject_id where q.id = ${x.q}`));
    let x = dos(); ok(await ve(x) === '3000 800 null', `ofrece $30, el mayor de los dos, y dice los otros $8 (${await ve(x)})`); let r = await da(x, '30.00'); ok(r.ok && real(x) === 3000 && real(x.mas) === 0, `los $30 salen del cobro que alcanza (${JSON.stringify(r)})`);
    x = dos(); r = await da(x, '38.00'); ok(!r.ok && real(x) === 0 && real(x.mas) === 0, `más de lo que cabe en uno: no sale nada (${r.mensaje})`); r = await da(x, '5.00'); ok(r.ok && real(x.mas) === 500 && real(x) === 0, 'lo que cabe en los dos sale del más nuevo');
    x = dos(); await disputa(x.mas, 800); if (await ve(x) !== '3000 0 parte') ok(false, `con lo de más en disputa: ${await ve(x)}`); r = await da(x, '30.00'); ok(r.ok && real(x) === 3000 && real(x.mas) === 0, 'con el más nuevo en disputa: ofrece y devuelve el otro');
    x = dos(); const dp = await disputa(x, 3000); ok(await ve(x) === '800 0 parte', `con el primero en disputa solo ofrece los $8 (${await ve(x)})`); await cierra(dp, 'lost'); ok(await ve(x) === '800 0 devuelto', `perdida: el banco ya devolvió ese (${await ve(x)})`);
    // MER-60 · Si ninguno alcanza, el mensaje dice el tope de la ficha ($30), no el del más nuevo ($8), ni que no se devuelve nada porque ese está en disputa.
    for (const enDisputa of [false, true]) { x = dos(); if (enDisputa) await disputa(x.mas, 800); const f = await ve(x); r = await da(x, '35.00');
      ok(f.startsWith('3000 ') && !r.ok && /\$30(?:\.00)?(?!\d)/.test(r.mensaje) && !BANCO.test(r.mensaje) && !/\$8/.test(r.mensaje) && real(x) === 0 && real(x.mas) === 0, `$35${enDisputa ? ', con el de $8 en disputa' : ''}: no sale nada y dice $30 (${r.mensaje})`);
      r = await da(x, '30.00'); ok(r.ok && real(x) === 3000 && real(x.mas) === 0, '… y $30, sí'); }
    x = dos(); await disputa(x, 3000); await disputa(x.mas, 800); ok(await ve(x) === '0 0 disputa', `los dos en disputa: nada (${await ve(x)})`);

    console.log('Colas › Ayuda: lo que enseña la ficha es lo que decidirSop acepta, en los tres tipos');
    // Un cobro ($30), o dos ($30 y $8) en el pedido del mercado y en la cita. Cada caso: un centavo más, no sale nada; justo lo que dice la ficha, sale entero.
    const con = (kind, mas) => { const y = nace({ kind }), L = [y]; if (mas) { const pi2 = `${y.pi}_mas`; sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('${pi2}', 800, 0, 'acct_sim_dsp', 'succeeded', 800, 'pm_sim_visa_4242')`);
        const pid2 = sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated) values (${y.op}, '${U}', '${BIZ}', 'hzl', 'extra', 1, 'card', '${pi2}', 800, 800, 0, 'captured', 'visa', '4242', now(), now(), true) returning id`).split('\n')[0]; L.push({ ...y, pi: pi2, pid: pid2 }); }
      const h = ayuda(y), q = sql(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', (select id from help_requests where number = '${h}'), '${BIZ}', 'hzl') returning id`).split('\n')[0]; return { ...y, q, L }; };
    const salio = (y) => y.L.reduce((s, z) => s + real(z), 0), usd = (c) => (c / 100).toFixed(2), ficha = async (y) => (await COL.caso(staff, y.q)).ayuda;
    const ANTES = [['limpio', async () => undefined], ['$5 ya devueltos', async (y) => { const z = await suelta(y, 500, 'fx'); if (!z.ok) throw new Error(JSON.stringify(z)); }], ['$10 perdidos en el banco', async (y) => cierra(await disputa(y, 1000), 'lost')], ['el primero en disputa', async (y) => disputa(y)]];
    const ESPERA = { order: [3000, 2500, 2000, 0], 'market_order+': [3000, 2500, 2000, 800], 'appointment+': [3800, 3300, 2800, 800], market_order: [3000, 2500, 2000, 0], appointment: [3000, 2500, 2000, 0] };
    for (const [tipo, E] of Object.entries(ESPERA)) for (const [i, [nom, pon]] of ANTES.entries()) {
      const y = con(tipo.replace('+', ''), tipo.endsWith('+')); await pon(y); const f = await ficha(y), a0 = salio(y);
      ok(f.pago === E[i], `${tipo} · ${nom}: la ficha dice $${usd(f.pago)}`);
      const de = await da(y, usd(f.pago + 1)); ok(!de.ok && salio(y) === a0, `… un centavo más, no sale nada (${de.mensaje})`);
      if (f.pago) { const si = await da(y, usd(f.pago)); ok(si.ok && salio(y) === a0 + f.pago, `… justo eso, sale entero (${JSON.stringify(si).slice(0, 140)})`); } }
    // Lo que ya salió por el caso (la respuesta se perdió antes de cerrarlo): la ficha lo dice y es lo único que se admite.
    { const y = con('market_order', true); sql(`insert into refunds (payment_id, amount_cents, reason, status, initiated_by, idem_key) values (${y.pid}, 1200, 'Prueba', 'pending', 'admin', 'sop-q${y.q}')`);
      const f = await ficha(y); ok(f.ya?.salido === 1200 && f.ya.sigue === false, `pedido del mercado con $12 ya anotados por el caso: la ficha lo dice (${JSON.stringify(f.ya)})`);
      const otro = await da(y, '20.00'); ok(!otro.ok && /ya hay una devolución de \$12\.00/.test(otro.mensaje) && salio(y) === 0, 'otro monto, no'); const ese = await da(y, '12.00'); ok(ese.ok && salio(y) === 1200, `ese, sí y una vez (${JSON.stringify(ese).slice(0, 140)})`); } }

  console.log('Envíos y viajes');
  { const RD = app('repartidor-dinero'), DR = persona('Repartidor');
    const tramo = () => { const leg = 900000000 + crypto.randomInt(90000000), pi = `pi_sim_dst_${leg}`;
      sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('${pi}', 1500, 0, 'plataforma', 'succeeded', 1500, 'pm_sim_visa_4242')`);
      const id = sql(`set session_replication_role = replica; insert into leg_charges (leg_id, kind, city_id, payer_user, amount_cents, driver_cents, platform_cents, transfer_group, status, idem_key, pi, held_at, captured_at, driver_user, simulated)
        values (${leg}, 'tip', 'hzl', '${U}', 1500, 1500, 0, 'leg-${leg}', 'captured', 'dst-${leg}', '${pi}', now(), now(), '${DR}', true) returning id`).split('\n').find((l) => /^\d+$/.test(l)); return { op: `t${leg}`, id, pi }; };
    const dev = (x, c) => RD.devolverTramo(staff, x.id, c, 'Prueba del equipo', crypto.randomUUID());
    { const x = tramo(), d = await disputa(x, 1500), r = await dev(x, 500); ok(!r.ok && BANCO.test(r.msg.es) && real(x) === 0, `abierta: ${r.msg?.es}`);
      let err = ''; try { sql(`insert into leg_charge_refunds (charge_id, amount_cents, reason, idem_key, created_by) values (${x.id}, 100, 'Prueba', 'dst-dir-${x.id}', '${EQ}')`); } catch (e) { err = String(e.stderr ?? e.message); } ok(/devolucion_en_disputa/.test(err), 'la base tampoco la deja anotar');
      await cierra(d, 'won'); const r2 = await dev(x, 500); ok(r2.ok && real(x) === 500, 'ganada, sí'); }
    { const x = tramo(), d = await disputa(x, 1000); await cierra(d, 'lost'); const r = await dev(x, 700); ok(!r.ok && YA.test(r.msg.es) && real(x) === 0, `perdida en parte, más del resto no: ${r.msg?.es}`); const r2 = await dev(x, 500), r3 = await dev(x, 100); ok(r2.ok && !r3.ok && real(x) === 500, 'el resto, sí, y nada más'); }
    { const x = tramo(), id = sql(`insert into leg_charge_refunds (charge_id, amount_cents, reason, idem_key, created_by) values (${x.id}, 500, 'Prueba', 'dst-esp-${x.id}', '${EQ}') returning id`).split('\n')[0]; await disputa(x, 1500);
      const r = await RD.ejecutarDevolucionTramo(id); ok(r === 'failed' && real(x) === 0, `anotada y sin mandar: no se manda (${r})`); } }

  console.log('Boletos');
  { const x = nace({ kind: 'tickets', st: 'confirmed' });
    const [e, f] = [1].map(() => { const e = sql(`set session_replication_role = replica; insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at) values ('dsp-${x.op}', 'hzl', '${BIZ}', 'noche', '{"es":"Prueba","en":"Test"}'::jsonb, current_date + 10, 1200, 1320, 'tickets', 'live', now()) returning id`).split('\n').find((l) => /^\d+$/.test(l));
      const f = sql(`set session_replication_role = replica; insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date) values (${e}, 'hzl', now() + interval '10 days', now() + interval '10 days 2 hours', now() + interval '10 days', current_date + 10) returning id`).split('\n').find((l) => /^\d+$/.test(l)); return [e, f]; })[0];
    const tt = sql(`insert into ticket_types (event_id, city_id, cfg_key, name, price_cents, quantity) values (${e}, 'hzl', 'gen', '{"es":"General","en":"General"}'::jsonb, 1500, 10) returning id`).split('\n')[0];
    const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ', cod = () => `TL-${Array.from({ length: 3 }, () => AL[crypto.randomInt(AL.length)]).join('')}-${Array.from({ length: 4 }, () => 2 + crypto.randomInt(8)).join('')}`, C = [cod(), cod()];
    sql(`set session_replication_role = replica; update operations set details = '{"event_id": ${e}, "event_date_id": ${f}}'::jsonb where id = ${x.op}`);
    for (const k of C) sql(`set session_replication_role = replica; insert into tickets (code, event_id, event_date_id, city_id, operation_id, ticket_type_id, holder_user_id, admits, kind, price_cents, fee_cents, status) values ('${k}', ${e}, ${f}, 'hzl', ${x.op}, ${tt}, '${U}', 1, 'paid', 1500, 0, 'valid')`);
    const d = await disputa(x), k = crypto.randomUUID(), r = await BO.cancelarBoletos(U, x.num, [C[0]], k), r2 = await BO.devolverDesdePanel(BIZ, U, x.num, [C[0]], crypto.randomUUID()).catch((er) => ({ ok: false, msg: { es: er.message } }));
    ok(!r.ok && BANCO.test(r.msg.es) && !r2.ok && BANCO.test(r2.msg.es) && sql(`select status from tickets where code = '${C[0]}'`) === 'valid', `con la disputa abierta ni la persona ni el organizador devuelven, y el boleto sigue valiendo: ${r.msg?.es}`);
    await cierra(d, 'won'); const r3 = await BO.cancelarBoletos(U, x.num, [C[0]], crypto.randomUUID()); ok(r3.ok && real(x) === 1500, `ganada, se cancela y vuelve lo suyo (${JSON.stringify(r3)})`); }

  console.log(mal ? `${mal} de ${n} MAL` : `TODO BIEN · ${n}`); await db().end?.(); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
