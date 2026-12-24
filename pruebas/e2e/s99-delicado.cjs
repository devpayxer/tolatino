// 24 dic · Seguridad · S-99 · Las listas del equipo dicen «Reservado» y el caso se ve completo solo abriéndolo con motivo (10 minutos). Se mira lo que contesta el SERVIDOR (lib/* real,
// con pruebas/lib/ts-servidor.cjs y la base local), no la pantalla. Cinco negocios: un consultorio, un despacho, una iglesia con su evento, un dealer y uno normal, que se ve igual que
// siempre. Cada regla, una comprobación. Crea sus negocios, personas y filas; al terminar las cierra. Guardián: loDelicadoTapadoAlEquipo.
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { sql, telLibre } = require('../lib/negocio-nuevo.cjs');
process.env.DATABASE_URL = ENT.DBURL; process.env.AUTH_SECRET = process.env.AUTH_SECRET || ENT.AUTH_SECRET || 'solo-pruebas-solo-pruebas-solo-pruebas';
let n = 0, malos = 0; const ok = (c, m) => { n++; console.log(`  ${c ? '✓' : '✗'}`, m); if (!c) malos++; };
const uno = (q) => sql(q).split('\n')[0], S = Date.now().toString(36).slice(-6), J = (o) => `'${JSON.stringify(o)}'::jsonb`;
const IDI = { idioma: async () => 'es' }, app = (rel) => cargarApp(rel, { 'apps/web/lib/idioma.ts': IDI });
const persona = (nom, tel = telLibre()) => uno(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), '${nom}', 'Zz${S}', 'hzl', true) returning id`);
const T1 = telLibre(), T2 = telLibre(), E = persona('Equipo', T1), E2 = persona('Otra', T2), D = persona('Dueña');
for (const x of [E, E2]) sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${x}', 'admin', '{}', 'active', '${x}')`);
sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${T1}', 's99-delicado'), ('+1${T2}', 's99-delicado') on conflict do nothing`);
const staff = (id) => ({ id, role: 'admin', first_name: 'Equipo', cities: [], ciudadesRol: [], puede: () => true }), eq = staff(E), otra = staff(E2);
const MOTIVO = 'La persona pidió que revisemos su caso.';
/* [clave, categoría de la que se copia, tipo de operación, rubro, reservado] */
const CASOS = [['salud', "category_id = 'NEG-SALUD'", 'appointment', 'salud', true], ['legal', "category_id = 'NEG-PRO' and negocio_delicado(id)", 'appointment', 'pro', true],
  ['iglesia', "category_id = 'NEG-FE'", 'enrollment', 'fe', true], ['dealer', "category_id = 'NEG-DEALER'", 'visit', 'dealer', true], ['normal', "category_id = 'NEG-FOOD'", 'order', null, false]];
const hechos = [];
function armar([k, donde, kind, rubro, del], i) {
  const id = `zzs99-${S}-${k}`, nombre = `Lugar ${k} ${S}`, TXT = `zztexto${k}${S}`, SVC = `zzsvc${k}${S}`; hechos.push(id);
  sql(`insert into businesses select (jsonb_populate_record(b, jsonb_build_object('id', '${id}', 'name', '${nombre}', 'owner_user_id', '${D}'))).* from businesses b where b.id = (select id from businesses where ${donde} and status = 'live' order by id limit 1)`);
  sql(`insert into business_members (business_id, user_id, kind, display_name, status) values ('${id}', '${D}', 'owner', 'Dueña', 'active')`);
  const U = persona(`Persona${k}`), num = `${kind === 'order' ? '' : 'C-'}${uno(`select nextval('operations_appt_seq')`)}9${i}`;
  // El dealer es reservado por lo que se pidió (la propia operación lo dice), no por su categoría.
  const det = { svc: { es: SVC, en: SVC }, ...(rubro ? { rubro } : {}), ...(k === 'dealer' ? { neutro: true, what: 'visita', dia: '2027-01-05', min: 600, item: { es: SVC, en: SVC } } : {}) };
  const op = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, sent_at, confirmed_at)
    values ('${num}', '${kind}', 'hzl', '${id}', '${U}', 'confirmed', now() + interval '3 days', 30, ${J(det)}, 8517, 8517, 8517, 'app', gen_random_uuid(), true, now(), now()) returning id`);
  const pago = uno(`insert into payments (operation_id, user_id, business_id, amount_cents, status, kind, captured_at) values (${op}, '${U}', '${id}', 8517, 'captured', 'full', now()) returning id`);
  const hid = uno(`insert into help_requests (number, operation_id, user_id, business_id, city_id, reason, wants, body, status, escalated_at, escalated_by) values ('AY-${k}${S}', ${op}, '${U}', '${id}', 'hzl', 'otro', 'avisar', '${TXT}', 'escalated', now(), 'user') returning id`);
  const cola = (q, sk, sid) => uno(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('${q}', '${sk}', '${sid}', '${id}', 'hzl') on conflict do nothing returning id`) || uno(`select id from queue_items where queue = '${q}' and subject_id = '${sid}' and status = 'open'`);
  const qAy = cola('sop', 'help_request', hid);
  const tk = `TK-7${String(Date.now()).slice(-8)}${i}`, kid = uno(`insert into support_cases (number, user_id, business_id, city_id, topic, operation_id, summary, sla_due_at) values ('${tk}', '${U}', '${id}', 'hzl', 'pago', ${op}, '${TXT}', now() + interval '1 day') returning id`);
  sql(`insert into support_messages (case_id, city_id, sender, user_id, body) values (${kid}, 'hzl', 'user', '${U}', '${TXT}')`);
  const dis = uno(`insert into disputes (payment_id, operation_id, business_id, city_id, stripe_dispute_id, amount_cents, reason, status, evidence_due_by) values (${pago}, ${op}, '${id}', 'hzl', 'dp_s99_${k}${S}', 8517, 'general', 'needs_response', now() + interval '5 days') returning id`), qDi = cola('disputa', 'dispute', dis);
  const hilo = uno(`insert into chat_threads (business_id, user_id, city_id) values ('${id}', '${U}', 'hzl') returning id`);
  sql(`insert into chat_messages (thread_id, sender, sender_user_id, body) values (${hilo}, 'user', '${U}', '${TXT}'); insert into content_reports (target_kind, target_id, city_id, reporter_user_id, reason) values ('chat', '${hilo}', 'hzl', '${U}', 'spam')`);
  const qCh = cola('chat', 'chat_thread', hilo);
  sql(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', '${E}', 'transacciones.devolver', 'operation', '${num}', 'hzl', ${J({ monto: TXT })}, '${TXT}')`);
  return { k, del, id, nombre, TXT, SVC, U, num, op, pago, hid, tk, kid, dis, hilo, qAy, qDi, qCh, ay: `AY-${k}${S}` };
}
const F = (q, tab = 'all') => ({ tab, q, st: [], pag: 1, sub: null });
const Cola = async (C, eqx, cola) => { const v = []; for (let pag = 1; pag <= 20; pag++) { const r = await C.listaCasos(eqx, { cola, pag }); v.push(...r.casos); if (pag * r.porPagina >= r.hay) break; } return v; };

(async () => {
  const V = CASOS.map(armar);
  const TX = app('apps/web/lib/admin-tx.ts'), DI = app('apps/web/lib/admin-dinero.ts'), US = app('apps/web/lib/admin-usuarios.ts'), SO = app('apps/web/lib/soporte-equipo.ts'), C = app('apps/web/lib/admin-colas.ts');
  const VI = app('apps/web/lib/sistema/vidrio.ts'), BU = app('apps/web/lib/admin-buscar.ts'), DP = app('apps/web/lib/admin-disputas.ts'), CC = app('apps/web/lib/compa/contexto-copiloto.ts'), DE = app('apps/web/lib/delicado-equipo.ts');
  const dice = (x, ...t) => { const s = JSON.stringify(x ?? null); return t.some((y) => s.includes(String(y))); };
  for (const v of V) {
    const R = v.del, q = (a, m) => ok(a, `${v.k}: ${m}`);
    console.log(`· ${v.k}`);
    // Transacciones por la persona (o el número) y por el negocio
    let f = (await TX.listaTx(eq, F(v.num))).filas[0];
    q(R ? f.reservado === 'persona' && f.bname === 'Reservado' && f.num === v.num && f.quien.includes(S) && !dice(f, v.nombre, v.id, v.SVC, 8517) : !f.reservado && f.bname === v.nombre && f.total === 8517, R ? 'Transacciones por número: la persona y «Reservado»' : 'Transacciones, como siempre');
    f = (await TX.listaTx(eq, F(v.nombre))).filas[0];
    q(R ? f.reservado === 'negocio' && f.ref === v.pago && f.bname === v.nombre && !dice(f, v.num, v.U, `Persona${v.k}`) : f.quien.includes(S) && f.num === v.num, R ? 'Transacciones por negocio: la referencia del cobro, sin la persona ni el número' : 'por negocio, como siempre');
    let csv = (await TX.filasExportTx(eq, F(v.num)))[0]; q(R ? csv.includes('Reservado') && !dice(csv, v.nombre, 85.17) : dice(csv, v.nombre), 'el archivo, igual que la lista');
    const bu = (await BU.buscarTodo(eq, v.num)).operaciones.find((x) => dice(x, v.num)); q(!!bu && (R ? !dice(bu, v.nombre, '85.17') : dice(bu, v.nombre)), 'el buscador del equipo');
    // Los dos 360
    const dn = (await DI.datosDinero(eq, v.id)), cb = dn.cobros[0]; q(dn.kpi.cobrado === 8517 && cb.monto === 8517 && (R ? cb.reservado && cb.ref === v.pago && !dice(cb, v.num, 'Persona') : cb.num === v.num), 'Negocio 360 › Dinero cuadra igual');
    const du = await US.dinero360(v.U, E); q(R ? du.cobrado === 0 && du.aparte === 1 && du.cobros[0].reservado && !dice(du.cobros, v.nombre, v.id, 8517) : du.cobrado === 8517 && du.cobros[0].negocio === v.nombre, 'Usuario 360 › Dinero');
    // Soporte
    const ls = (await SO.listaSoporte(eq, { tab: 'open', q: v.tk })).filas[0]; q(!!ls && ls.negocio === (R ? 'Reservado' : v.nombre) && !dice(ls, v.TXT), 'Soporte, la lista');
    q((await SO.listaSoporte(eq, { tab: 'open', q: v.nombre })).filas.length === (R ? 0 : 1), R ? 'Soporte: lo reservado no se encuentra por el negocio' : 'Soporte: se encuentra por el negocio');
    let ca = await SO.casoEquipo(eq, v.tk); q(ca.persona.id === v.U && (R ? ca.reservado && !dice(ca, v.TXT, v.nombre, v.num, 8517) : dice(ca, v.TXT) && dice(ca, v.nombre)), 'Soporte, la ficha');
    const c3 = (await SO.casosDe(eq, { negocio: v.id }))[0]; q(R ? c3.reservado && c3.num === '' : c3.num === v.tk, 'Negocio 360 › Soporte');
    // Colas
    for (const [cola, id] of [['sop', v.qAy], ['disputa', v.qDi], ['chat', v.qCh]]) {
      const x = (await Cola(C, eq, cola)).find((y) => y.id === id); q(!!x && (R ? dice(x, 'Reservado') && !dice(x, v.nombre, v.num, v.TXT) : dice(x, v.nombre)), `Colas › ${cola}, la lista`);
      const k = await C.caso(eq, id); q(!!k && (R ? !!k.reservado && k.negocio === null && k.business_id === null && !dice(k, v.TXT, v.nombre, v.id, v.SVC, 8517) : !k.reservado && k.negocio?.id === v.id), `Colas › ${cola}, la ficha`);
    }
    const fd = (await DP.datosDisputas(eq, 'abiertas', null)).filas.find((x) => x.id === v.dis); q(!!fd && (R ? fd.num === null : fd.num === v.num), 'Disputas');
    // Decidir y contestar
    const ex = await C.exigirCola(eq, v.qAy); q(R ? !!ex && ex.abrir.clase === 'help_request' : ex === null, R ? 'decidir pide abrir el caso' : 'decidir, como siempre');
    const no = await SO.notaInterna(eq, v.tk, 'Nota de la prueba'); q(no.ok === !R, R ? 'contestar pide abrir el caso' : 'contestar, como siempre');
    q(DE.taparAuditoria({ before: null, after: { monto: v.TXT }, reason: v.TXT, target_id: v.num, reservado: uno(`select ${DE.AUDITORIA_DELICADA('a')} from audit_entries a where a.reason = '${v.TXT}' limit 1`) === 't' }, 'Reservado').reason === (R ? 'Reservado' : v.TXT), 'la auditoría');
    if (!R) { q(!(await VI.abrirCaso(eq, 'support_case', v.tk, MOTIVO)).ok, 'un caso normal no se abre con motivo: se ve'); continue; }
    // Con motivo
    q(!(await VI.abrirCaso(eq, 'support_case', v.tk, 'corto')).ok, 'sin un motivo de verdad no se abre');
    q((await VI.abrirCaso(eq, 'support_case', v.tk, MOTIVO)).ok && dice(await SO.casoEquipo(eq, v.tk), v.TXT) && (await SO.casoEquipo(eq, v.tk)).delicado, 'Soporte, abierto: se lee completo');
    q((await SO.casoEquipo(otra, v.tk)).reservado, 'y solo para quien lo abrió');
    q((await SO.notaInterna(eq, v.tk, 'Nota de la prueba')).ok, 'y se atiende');
    q((await CC.contextoCopiloto(eq, { caso: v.tk })) === null, 'al copiloto no va nada, ni abierto');
    q((await VI.abrirCaso(eq, 'help_request', v.hid, MOTIVO)).ok && dice(await C.caso(eq, v.qAy), v.TXT) && (await C.exigirCola(eq, v.qAy)) === null, 'la ayuda, abierta: se lee y se decide');
    q((await CC.contextoCopiloto(eq, { cola: v.qAy })) === null, 'y tampoco va al copiloto');
    q((await VI.abrirCaso(eq, 'dispute', v.dis, MOTIVO)).ok && dice(await C.caso(eq, v.qDi), v.num, `Persona${v.k}`) && (await C.exigirCola(eq, v.qDi)) === null, 'la disputa, abierta: se responde al banco');
    q((await VI.abrirCaso(eq, 'chat_thread', v.hilo, MOTIVO)).ok && dice(await C.caso(eq, v.qCh), v.TXT), 'los mensajes reportados, abiertos');
    const ll = (await TX.listaTx(eq, F(v.num))).filas[0].llave; q((await VI.abrirCaso(eq, 'operation', ll, MOTIVO)).ok, 'la operación se abre con su llave');
    f = (await TX.listaTx(eq, F(v.num))).filas[0]; q(!f.reservado && f.bname === v.nombre && f.pago === 'captured', 'y Transacciones la enseña entera');
    q(!!(await TX.listaTx(otra, F(v.num))).filas[0].reservado, 'a otra persona del equipo, tapada');
    csv = (await TX.filasExportTx(eq, F(v.num)))[0]; q(!dice(csv, v.nombre), 'el archivo sigue tapado');
    q(!(await VI.abrirCaso(eq, 'operation', v.op, MOTIVO)).ok, 'sin la llave sellada no se abre una operación');
    q(uno(`select count(*) from audit_entries where action = 'caso.abrir' and actor_id = '${E}' and target_id in ('${v.kid}', '${v.dis}', '${v.hilo}', '${v.op}') and reason = '${MOTIVO}'`) === '4', 'cada apertura quedó en la auditoría');
    sql(`update break_glass set expires_at = now() - interval '1 second' where staff_id = '${E}' and target_id = '${v.kid}'`); ca = await SO.casoEquipo(eq, v.tk); q(ca.reservado, 'a los 10 minutos se cierra solo');
  }
  console.log('· el evento de la iglesia');
  const ig = V[2], EV = uno(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at) values ('zz-${S}', 'hzl', '${ig.id}', 'comida', ${J({ es: `Retiro ${S}`, en: `Retreat ${S}` })}, current_date + 9, 780, 960, 'tickets', 'live', now()) returning id`);
  const FE = uno(`select id from event_dates where event_id = ${EV} limit 1`) || uno(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date) values (${EV}, 'hzl', now() + interval '9 days', now() + interval '9 days 2 hours', now() + interval '9 days', current_date + 9) returning id`);
  const opB = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, details, total_cents, pay_mode, client_key, is_test, sent_at, confirmed_at) values ('B-88${Date.now().toString().slice(-6)}', 'tickets', 'hzl', '${ig.id}', '${ig.U}', 'confirmed', ${J({ event_id: EV })}, 1675, 'app', gen_random_uuid(), true, now(), now()) returning id`);
  const tt = uno(`insert into ticket_types (event_id, city_id, name, price_cents, capacity) values (${EV}, 'hzl', ${J({ es: 'General', en: 'General' })}, 1500, 20) returning id`);
  const cod = sql(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, admits, kind, price_cents, fee_cents) values (${FE}, ${EV}, 'hzl', ${tt}, ${opB}, '${ig.U}', 1, 'paid', 1500, 175) returning code`).split('\n')[0];
  const BO = app('apps/web/lib/boletos-admin.ts'), EA = app('apps/web/lib/evt-admin.ts');
  const act = await EA.actividadEventos(ig.U); ok(act.boletos.length === 1 && !dice(act.boletos, `Retiro ${S}`, 1500) && act.boletos[0].evento.es === 'Reservado', 'Usuario 360 › Actividad: «Reservado»');
  ok(!dice((await BO.buscarBoletosAdmin(eq, cod)).filas, `Retiro ${S}`) && (await BO.buscarBoletosAdmin(eq, cod)).filas.length === 1, 'Buscar boleto por código: «Reservado»');
  ok((await BO.boletoAdmin(eq, cod)).reservado && !dice(await BO.boletoAdmin(eq, cod), `Retiro ${S}`, 1500), 'la ficha del boleto, cerrada');
  ok(!!(await BO.accionBoletoAdmin(eq, cod, 'anular', MOTIVO)).err, 'actuar sobre el boleto pide abrirlo');
  ok((await VI.abrirCaso(eq, 'ticket', cod, MOTIVO)).ok && dice(await BO.boletoAdmin(eq, cod), `Retiro ${S}`), 'con motivo, completa');
  const ve = await BO.ventasEventoAdmin(EV, E); ok(ve.ordenes.length === 1 && ve.ordenes[0].total === 1675 && !dice(ve.ordenes, cod, 'Persona', 'B-88'), 'las ventas del evento: monto, sin la persona');
  for (const [queue, k] of [['renta', 'rental'], ['entrega', 'incident'], ['firmar', 'drive'], ['medios', 'media']]) ok((await C.reservaDeCaso(eq, { queue, subject_kind: k, subject_id: '0' })) === null, `${queue}: un caso que no existe no es reservado`);
  const s2 = { ...eq, cities: ['zzz'], ciudadesRol: ['zzz'] }; ok(!(await VI.abrirCaso(s2, 'support_case', V[0].tk, MOTIVO)).ok, 'de otra ciudad no se abre');
  ok(!(await VI.abrirCaso({ ...eq, puede: () => false, role: 'solo' }, 'operation', DE.llaveOperacion(V[0].op), MOTIVO)).ok, 'sin el permiso de su pantalla no se abre');
})().catch((e) => { console.error(e); malos++; }).finally(() => {
  const L = hechos.map((x) => `'${x}'`).join(',');
  try { sql(`update queue_items set status = 'decided', decision = 'cerrada', decided_at = now() where status = 'open' and business_id in (${L}); update help_requests set status = 'resolved' where business_id in (${L}) and status <> 'resolved'; update support_cases set status = 'resolved', resolved_by = 'staff', resolved_at = now() where business_id in (${L}) and status <> 'resolved';
    update disputes set status = 'won', closed_at = now() where business_id in (${L}); update staff_members set status = 'removed' where user_id in ('${E}', '${E2}')`); sql(`update businesses set status = 'hidden' where id in (${L})`); } catch (e) { console.log('limpieza:', String(e.message).slice(0, 300)); }
  console.log(`${n - malos}/${n}`); if (malos) process.exit(1); console.log('OK s99-delicado'); process.exit(0);
});
