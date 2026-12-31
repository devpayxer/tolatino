// 24 dic · Seguridad · S-99 · Las listas del equipo dicen «Reservado» y el caso se ve completo solo abriéndolo con motivo (10 minutos). Se mira lo que contesta el SERVIDOR (lib/* real,
// con pruebas/lib/ts-servidor.cjs y la base local), no la pantalla. Cinco negocios: un consultorio, un despacho, una iglesia con su evento, un dealer y uno normal, que se ve igual que
// siempre. Cada regla, una comprobación. Crea sus negocios, personas y filas; al terminar las cierra. Guardián: loDelicadoTapadoAlEquipo.
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { sql, telLibre } = require('../lib/negocio-nuevo.cjs');
process.env.DATABASE_URL = ENT.DBURL; process.env.AUTH_SECRET = process.env.AUTH_SECRET || ENT.AUTH_SECRET || 'solo-pruebas-solo-pruebas-solo-pruebas';
let n = 0, malos = 0; const ok = (c, m) => { n++; console.log(`  ${c ? '✓' : '✗'}`, m); if (!c) malos++; };
const uno = (q) => sql(q).split('\n')[0], S = Date.now().toString(36).slice(-6), J = (o) => `'${JSON.stringify(o)}'::jsonb`;
// 26 dic · Una sola conexión a la base para todas las cargas de abajo (como el servidor): cada cargarApp trae la suya, de hasta 10, y con más de veinte seguidas en una máquina rápida
// se llenaban las 100 de la base y el inicio de sesión del equipo fallaba.
const BASE = cargarApp('apps/web/lib/db.ts'), ANALISIS = cargarApp('apps/web/lib/db-analisis.ts', { 'apps/web/lib/db.ts': BASE });
const IDI = { idioma: async () => 'es' }, app = (rel) => cargarApp(rel, { 'apps/web/lib/db.ts': BASE, 'apps/web/lib/db-analisis.ts': ANALISIS, 'apps/web/lib/idioma.ts': IDI, 'apps/web/lib/compa/ayuda-indice.ts': { titulosVisibles: async () => ({}) } });
const persona = (nom, tel = telLibre()) => uno(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), '${nom}', 'Zz${S}', 'hzl', true) returning id`);
const T1 = telLibre(), T2 = telLibre(), E = persona('Equipo', T1), E2 = persona('Otra', T2), MIRA = persona('Mira'), D = persona('Dueña');
for (const x of [E, E2]) sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${x}', 'admin', '{}', 'active', '${x}')`);
sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${MIRA}', 'lectura', '{}', 'active', '${E}')`);
sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${T1}', 's99-delicado'), ('+1${T2}', 's99-delicado') on conflict do nothing`);
const staff = (id) => ({ id, role: 'admin', first_name: 'Equipo', cities: [], ciudadesRol: [], colas: ['sop', 'ticket', 'disputa', 'chat', 'medios', 'renta', 'entrega', 'firmar'], puede: () => true }), eq = staff(E), otra = staff(E2);
const MOTIVO = 'La persona pidió que revisemos su caso.';
/* [clave, categoría de la que se copia, tipo de operación, rubro, reservado] */
const CASOS = [['salud', "category_id = 'NEG-SALUD'", 'appointment', 'salud', true], ['legal', "category_id = 'NEG-PRO' and negocio_delicado(id)", 'appointment', 'pro', true],
  ['iglesia', "category_id = 'NEG-FE'", 'enrollment', 'fe', true], ['dealer', "category_id = 'NEG-DEALER' and not negocio_delicado(id)", 'visit', 'dealer', true], ['normal', "category_id = 'NEG-FOOD'", 'order', null, false]];
const hechos = [];
function armar([k, donde, kind, rubro, del], i) {
  const id = `zzs99-${S}-${k}`, nombre = `Lugar ${k} ${S}`, TXT = `zztexto${k}${S}`, SVC = `zzsvc${k}${S}`; hechos.push(id);
  sql(`insert into businesses select (jsonb_populate_record(b, jsonb_build_object('id', '${id}', 'name', '${nombre}', 'owner_user_id', '${D}'))).* from businesses b where b.id = (select id from businesses where ${donde} and status = 'active' order by id limit 1)`);
  sql(`insert into business_members (business_id, user_id, kind, display_name, status) values ('${id}', '${D}', 'owner', 'Dueña', 'active')`);
  const U = persona(`Persona${k}`), num = `${kind === 'order' ? '' : 'C-'}${uno(`select nextval('operations_appt_seq')`)}9${i}`;
  // El dealer es reservado por lo que se pidió (la propia operación lo dice), no por su categoría.
  const det = { svc: { es: SVC, en: SVC }, ...(rubro ? { rubro } : {}), ...(k === 'dealer' ? { neutro: true, what: 'visita', dia: '2027-01-05', min: 600, item: { es: SVC, en: SVC } } : {}) };
  const op = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, sent_at, confirmed_at)
    values ('${num}', '${kind}', 'hzl', '${id}', '${U}', 'confirmed', now() + interval '3 days', 30, ${J(det)}, 9243, 9243, 9243, 'app', gen_random_uuid(), true, now(), now()) returning id`);
  const pago = uno(`insert into payments (operation_id, user_id, business_id, amount_cents, status, kind, captured_at) values (${op}, '${U}', '${id}', 9243, 'captured', 'full', now()) returning id`);
  const hid = uno(`insert into help_requests (number, operation_id, user_id, business_id, city_id, reason, wants, body, status, escalated_at, escalated_by) values ('AY-${k}${S}', ${op}, '${U}', '${id}', 'hzl', 'otro', 'avisar', '${TXT}', 'escalated', now(), 'user') returning id`);
  const cola = (q, sk, sid) => uno(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('${q}', '${sk}', '${sid}', '${id}', 'hzl') on conflict do nothing returning id`) || uno(`select id from queue_items where queue = '${q}' and subject_id = '${sid}' and status = 'open'`);
  const qAy = cola('sop', 'help_request', hid);
  const tk = `TK-7${String(Date.now()).slice(-8)}${i}`, kid = uno(`insert into support_cases (number, user_id, business_id, city_id, topic, operation_id, summary, sla_due_at) values ('${tk}', '${U}', '${id}', 'hzl', 'pago', ${op}, '${TXT}', now() + interval '1 day') returning id`);
  sql(`insert into support_messages (case_id, city_id, sender, user_id, body) values (${kid}, 'hzl', 'user', '${U}', '${TXT}')`);
  const dis = uno(`insert into disputes (payment_id, operation_id, business_id, city_id, stripe_dispute_id, amount_cents, reason, status, evidence_due_by) values (${pago}, ${op}, '${id}', 'hzl', 'dp_s99_${k}${S}', 9243, 'general', 'needs_response', now() + interval '5 days') returning id`), qDi = cola('disputa', 'dispute', dis);
  const hilo = uno(`insert into chat_threads (business_id, user_id, city_id) values ('${id}', '${U}', 'hzl') returning id`);
  sql(`insert into chat_messages (thread_id, sender, sender_user_id, body) values (${hilo}, 'user', '${U}', '${TXT}'); insert into content_reports (target_kind, target_id, city_id, reporter_user_id, reason) values ('chat', '${hilo}', 'hzl', '${U}', 'spam')`);
  const qCh = cola('chat', 'chat_thread', hilo);
  sql(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', '${E}', 'transacciones.devolver', 'operation', '${num}', 'hzl', ${J({ monto: TXT })}, '${TXT}')`);
  return { k, del, id, nombre, TXT, SVC, U, num, op, pago, hid, tk, kid, dis, hilo, qAy, qDi, qCh, ay: `AY-${k}${S}` };
}
const COMO = { rot: 'Reservado', motivo: 'Motivo reservado', ve: false };
const F = (q, tab = 'all') => ({ tab, q, st: [], pag: 1, sub: null });
const sqlFalla = async (q) => { try { sql(q); return null; } catch (e) { return String(e.message); } };
const canje = (v, i) => { const c = sql(`set session_replication_role = replica; insert into coupons (business_id, city_id, kind, title, cost_coins, monthly_stock, valid_days, status) values ('${v.id}', 'hzl', 'coins', ${J({ es: `Cupón ${v.k}${S}`, en: `Coupon ${v.k}${S}` })}, 80, 10, 30, 'live') returning id`).split('\n').find((x) => /^\d+$/.test(x));
  sql(`set session_replication_role = replica; insert into coin_entries (user_id, city_id, delta, reason_key, ref_kind, ref_id) values ('${v.U}', 'hzl', 500, 'welcome', 'x', 's99${S}${i}')`);
  const m = sql(`set session_replication_role = replica; insert into coin_entries (user_id, city_id, delta, reason_key, ref_kind, ref_id) values ('${v.U}', 'hzl', -80, 'canje', 'x', 'c99${S}${i}') returning id`).split('\n').find((x) => /^\d+$/.test(x)), code = Array.from({ length: 5 }, () => '23456789ABCDEFGHJKMNPQRSTUVWXYZ'[Math.floor(Math.random() * 31)]).join('');
  sql(`set session_replication_role = replica; insert into coupon_redemptions (coupon_id, business_id, city_id, user_id, code, cost_coins, coin_entry_id, expires_at) values (${c}, '${v.id}', 'hzl', '${v.U}', 'TL-CQ-${code}', 80, ${m}, now() + interval '20 days')`); };
const vivo = async (DR, dd) => { for (const estado of ['todas']) { let despues = null; for (let i = 0; i < 20; i++) { const r = await DR.operacionVivoDrive(eq, { ciudad: null, estado, despues }).catch(() => null); const x = r?.filas.find((y) => y.id === dd); if (x) return x; despues = r?.mas ?? null; if (!despues) break; } } return null; };
/* Lo SERVIDO: el panel de un negocio reservado, visto por el equipo. Las secciones con personas dicen «Reservado» y no llevan ni un dato; la página se abre. */
async function panelEquipo(V) {
  let galleta = ''; const pide = async (u, b) => { const r = await fetch(ENT.B + u, { redirect: 'manual', headers: { cookie: galleta, ...(b ? { 'content-type': 'application/json', origin: ENT.B } : {}) }, ...(b ? { method: 'POST', body: JSON.stringify(b) } : {}) }); const g = r.headers.getSetCookie().map((x) => x.split(';')[0]); if (g.length) galleta = [galleta, ...g].filter(Boolean).join('; '); return r; };
  const a = await (await pide('/api/cuenta/codigo', { telefono: T1 })).json(); await pide('/api/cuenta/verificar', { telefono: T1, codigo: a.codigoPrueba });
  for (const v of V.filter((x) => x.del && x.k !== 'dealer')) {
    // En un detalle, el número va en la propia dirección pedida y vuelve en la respuesta: ahí se mira lo demás.
    for (const s of ['hoy', 'clientes', 'mensajes', 'eventos', 'cobros', 'hoy?det=cita:' + v.num, 'vendes?det=ped:' + v.num]) { const t = await (await pide(`/panel/${v.id}/${s}${s.includes('?') ? '&' : '?'}equipo=1`)).text(); ok((s.startsWith('vendes') || t.includes('Esta parte es reservada')) && ![...(s.includes('?') ? [] : [v.num]), v.TXT, v.SVC, `Persona${v.k}`].some((y) => t.includes(y)), `${v.k}: el panel del equipo, ${s.split('=')[0]}`); }
    const m = await (await pide(`/panel/${v.id}?equipo=1`)).text(); ok(!m.includes('Esta parte es reservada') && m.includes(v.nombre) && !m.includes(`Persona${v.k}`), `${v.k}: su página sí se abre, sin personas`);
  }
  const x = V.find((y) => !y.del), h = await (await pide(`/panel/${x.id}/hoy?equipo=1`)).text(); ok(!h.includes('Esta parte es reservada') && h.includes(x.num), 'normal: el panel del equipo, como siempre');
}
/* S-155 · Toda clase de renglón de la auditoría, con lo que tiene detrás. Las filas se arman y se deshacen en la misma transacción: nada queda en la base. Pregunta el rol de la app, sin decir quién pide: una regla que
   leyera una tabla con permisos por fila diría aquí que nada es reservado. Las dos mitades: lo
   reservado, tapado; lo normal, a la vista. El dealer es un negocio normal con una operación reservada: lo que mira solo el negocio falla ahí. */
function renglones(DE, v, i, LISTA) {
  const otra = uno(`select number from operations where number ~ '^[A-Z]{1,2}-[0-9]+$' and business_id is not null and not negocio_delicado(business_id) and coalesce(details->>'neutro', '') <> 'true' limit 1`); // una operación normal, nombrada antes que la suya
  const Z = 8e12 + i * 100, id = (k) => Z + k, b = v.id, R = v.del, ND = uno(`select negocio_delicado('${b}')`) === 't', X = (t, cols, vals) => `insert into ${t} (${cols}) overriding system value values (${vals});`;
  // Un cobro del reparto tiene su propia tabla: el suyo lleva aquí el mismo número que un cobro de la app de lo contrario (reservado si este negocio es normal, y al revés).
  const ajeno = uno(`select p.id from payments p join operations o on o.id = p.operation_id where p.business_id is not null and (negocio_delicado(p.business_id) or coalesce(o.details->>'neutro', '') = 'true') = ${!R} and not exists (select 1 from leg_charges k where k.id = p.id) order by p.id desc limit 1`);
  const solo = /^\d+$/.test(v.num), cifras = solo ? v.num : `7${String(Date.now()).slice(-8)}${i}`, pi = (k) => `pi_zz${S}${i}${k}`;
  /* [tipo, sujeto, lo que dice su texto]: una por cada forma en que una alerta habla de UNA operación. */
  const ALERTAS = [['gateway_review', `tramo-cancelado:${ajeno}`, `El tramo ${id(3)} se canceló con su viaje ya cobrado (cobro ${ajeno}, $1)`], ['hold_stuck', `mdo-vence:${id(4)}`, `Lo retenido del Mandao zz (cobro ${id(4)}, $1)`],
    ['gateway_review', `cobro-tramo:${id(4)}`, `Lo del repartidor en el tramo ${id(3)}: el cobro ${id(4)} no se pudo cobrar`], ['gateway_review', `capturado:leg_charges:${id(4)}`, `El tramo ${id(3)} (cobro ${id(4)})`], ['gateway_review', `leg_charges:${id(4)}`],
    ['gateway_review', `captura-tramo:${id(4)}`, `El cobro ${id(4)} del tramo ${id(3)}`], ['gateway_review', `asiento-viejo:${id(4)}`, `El cobro ${id(4)} del tramo ${id(3)}`], ['gateway_review', `propina-sin-viaje:${id(4)}`, `La propina ${id(4)} del tramo ${id(3)}`],
    ['hold_stuck', `suelta:${pi('t')}`, `El tramo ${id(3)} (cobro ${id(40)})`], ['hold_stuck', `suelta:${pi('v')}`, 'Cobro'], ['hold_stuck', `suelta:${pi('x')}`, `Renovación de la retención (operación ${v.op}; la vieja)`], ['gateway_review', `vuelta:${id(3)}`], ['gateway_review', `asiento-tramo:${id(3)}`],
    ['refund_stuck', `rebaja:${v.hid}`], ['refund_stuck', `disputa:drive-dev-${id(2)}`], ['gateway_review', `drive-recogida-tardia:${id(2)}`], ['refund_stuck', `drive-decidido:${id(2)}`], ['transfer_reversal_stuck', `drive-parte:${id(41)}`], ['transfer_reversal_stuck', `drive-parte-de-fallida:${id(41)}`],
    ['notice_stuck', `fallo:${id(13)}`], ['notice_stuck', `tarjeta:${id(13)}`], ['offsession_stuck', `zzzzoffs${S}${i}`], ['gateway_review', `offsession_charges:${id(13)}`], ['notice_stuck', `verifica:${pi('v')}`], ['extra_refund_stuck', id(14)], ['gateway_review', `gateway_refunds:${id(14)}`],
    ['gateway_review', `hold_renewals:${id(12)}`], ['gateway_review', `refunds:${id(6)}`], ['gateway_review', `capturado:payments:${v.pago}`], ['cash_late_stuck', `cobro:${id(42)}`, `zz dice que cobró $1 en efectivo del pedido ${solo ? v.num : `#${v.num}`} de zz`], ['served_unbilled', `plan:${id(10)}:2026-12`], ['refund_stuck', `plan-visita:${id(10)}`], ['notice_stuck', `espera:${id(10)}:2026-12-31T00:00:00Z`],
    ['refund_stuck', `cancelacion:drive-vivo-${v.op}`], ['dispute_due', id(43)], ['driver_hold', `disputa-fraude:${id(43)}`], ['notice_stuck', `disputa:${v.dis}`], ['transfer_reversal_stuck', 'zz:1', `Hay que descontarle $1 del pedido #${cifras} a este negocio`], ['refund_stuck', `deuda:${id(44)}`]];
  const arma = [
    X('rentals', 'id, operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method', `${id(1)}, ${v.op}, '${b}', '${v.U}', 'hzl', 1, '{}'::jsonb, 100, 0, 1, 100, current_date, current_date, now(), 'pm_zzz'`),
    X('drive_deliveries', 'id, city_id, business_id, operation_id, attempt, external_delivery_id, status', `${id(2)}, 'hzl', '${b}', ${v.op}, 1, 'tl-zz${S}-${i}', 'cancelled'`),
    X('delivery_legs', 'id, operation_id, seq, city_id, pickup_kind, dropoff_kind, dropoff_party_id, status', `${id(3)}, ${v.op}, 1, 'hzl', 'business', 'party', 1, 'cancelled'`),
    X('leg_charges', 'id, leg_id, kind, city_id, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents, transfer_group, idem_key', `${id(4)}, ${id(3)}, 'leg', 'hzl', ${v.op}, '${v.U}', 1, 100, 80, 20, 'leg-${id(3)}', 'zz${S}${i}'`),
    X('shipment_links', 'id, operation_id, city_id, role, token_hash, expires_at', `${id(5)}, ${v.op}, 'hzl', 'follow', md5('a${S}${i}') || md5('b${S}${i}'), now() + interval '1 day'`),
    X('refunds', 'id, payment_id, amount_cents, initiated_by, idem_key', `${id(6)}, ${v.pago}, 100, 'admin', 'zzrf${S}${i}'`),
    X('service_requests', 'id, number, mode, user_id, city_id, category_id, rubro, form, respond_by', `${id(7)}, 'P-9${String(Date.now()).slice(-7)}${i}', 'pre', '${v.U}', 'hzl', 'NEG-HOGAR', 'hogar', '{}'::jsonb, now()`),
    `update service_requests set operation_id = ${v.op} where id = ${id(7)};`,
    X('recon_diffs', 'id, run_id, day, kind, problem, diff_key, ledger_ref', `${id(8)}, 1, current_date, 'payment_intent', 'monto', 'payment_intent:monto:zz${S}${i}', 'payment:${v.pago}'`),
    X('drive_reconciliation_diffs', 'id, run_id, day, city_id, diff_key, clase, external_delivery_id, diff_cents, delivery_id', `${id(9)}, 1, current_date, 'hzl', 'fee:tl-zz${S}-${i}', 'fee', 'tl-zz${S}-${i}', 5, ${id(2)}`),
    X('plan_subscriptions', 'id, operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, payment_method', `${id(10)}, ${v.op}, '${b}', '${v.U}', 'hzl', 1, 100, 1, 1, 60, 1, current_date, 'pm_zzz'`),
    X('delivery_incidents', 'id, operation_id, driver_user, business_id, city_id, kind, note', `${id(11)}, ${v.op}, '${D}', '${b}', 'hzl', 'ubicacion', '{}'::jsonb`),
    X('hold_renewals', 'id, payment_id, kind, operation_id, business_id, amount_cents, idem_key, old_held_at', `${id(12)}, ${v.pago}, 'renta', ${v.op}, '${b}', 100, 'zzzzhold${S}${i}', now()`),
    X('offsession_charges', 'id, kind, ref_id, purpose, operation_id, business_id, payer_user_id, amount_cents, pm, idem_key', `${id(13)}, 'plan', '1', 'x', ${v.op}, '${b}', '${v.U}', 100, 'pm_zzz', 'zzzzoffs${S}${i}'`),
    X('gateway_refunds', 'id, subject_kind, subject_id, medio, plataforma, stripe_id, amount_cents, idem_key', `${id(14)}, 'offsession_charges', ${id(13)}, 'refund', false, 're_zzz${i}', 100, 'zzzzgref${S}${i}'`),
    X('mandao_recurrences', 'id, city_id, user_id, source_operation_id, weekday, window_start, window_end, status', `${id(15)}, 'hzl', '${v.U}', ${v.op}, 1, '10:00', '12:00', 'paused'`),
    X('door_incidents', 'id, event_date_id, event_id, business_id, city_id, kind, by_user', `${id(16)}, 1, 1, '${b}', 'hzl', 'otro', '${D}'`),
    X('chat_messages', 'id, thread_id, sender, sender_user_id, body', `${id(17)}, ${v.hilo}, 'user', '${v.U}', 'zz'`),
    ...[['renta', 'rental', 1], ['entrega', 'delivery_incident', 11], ['firmar', 'drive_delivery', 2]].map(([q, k, x], j) => X('queue_items', 'id, queue, subject_kind, subject_id, city_id', `${id(20 + j)}, '${q}', '${k}', '${id(x)}', 'hzl'`)),
    ...[['sop', 'help_request', v.hid], ['ticket', 'support_case', v.kid], ['disputa', 'dispute', v.dis]].map(([q, k, x], j) => X('queue_items', 'id, queue, subject_kind, subject_id, city_id, status, decision, decided_at', `${id(23 + j)}, '${q}', '${k}', '${x}', 'hzl', 'decided', 'x', now()`)),
    ...[['dispute_due', v.dis], ['hold_stuck', `liberar:${v.pago}`], ['entrega_stuck', `abierto:${v.op}`], ['refund_stuck', id(6)], ['hold_stuck', id(12)], ['refund_failed', `leg_charge_refunds:${id(18)}`], ['refund_stuck', `tope:${v.op}`], ['refund_stuck', 'cancelacion:zz', v.num], ['refund_failed', id(6), otra]].map(([k, x, num], j) => X('money_alerts', 'id, kind, subject_id, city_id, amount_cents, detail', `${id(30 + j)}, '${k}', '${x}', 'hzl', 1, ${J(num === otra ? { es: `Después de ${otra} revisa ${v.num}`, en: '' } : num ? { es: `Cita ${num}: revisa`, en: '' } : {})}`)),
    X('leg_charges', 'id, leg_id, kind, city_id, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents, transfer_group, idem_key', `${ajeno}, ${id(3)}, 'return', 'hzl', ${v.op}, '${v.U}', 1, 100, 80, 20, 'leg-${id(3)}', 'zzaj${S}${i}'`),
    X('leg_charges', 'id, leg_id, kind, city_id, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents, transfer_group, idem_key, pi', `${id(40)}, ${id(3)}, 'cancel', 'hzl', ${v.op}, '${v.U}', 1, 100, 80, 20, 'leg-${id(3)}', 'zzpi${S}${i}', '${pi('t')}'`),
    X('drive_recoveries', 'id, city_id, business_id, operation_id, delivery_id, kind, amount_cents, idem_key, reason', `${id(41)}, 'hzl', '${b}', ${v.op}, ${id(2)}, 'reverse', 100, 'zzdr${S}${i}', 'zz prueba'`),
    X('delivery_late_steps', 'id, operation_id, assignment_id, driver_id, driver_user, business_id, city_id', `${id(42)}, ${v.op}, 1, 1, '${D}', '${b}', 'hzl'`),
    X('disputes', 'id, stripe_dispute_id, city_id, amount_cents, leg_charge_id', `${id(43)}, 'dp_zz${S}${i}', 'hzl', 100, ${id(4)}`),
    X('refund_dues', 'id, operation_id, reason, idem_key, initiated_by', `${id(44)}, ${v.op}, '{"es":"","en":""}'::jsonb, 'zzdu${S}${i}', 'policy'`),
    `insert into payment_actions (pi, user_id, kind, amount_cents, base_idem, idem, expires_at, operation_id) values ('${pi('v')}', '${v.U}', 'en_sesion', 100, 'zzbi${S}${i}', 'zzid${S}${i}', now(), ${v.op});`,
    solo ? '' : `insert into operations overriding system value select (jsonb_populate_record(o, jsonb_build_object('id', ${id(45)}, 'number', '${cifras}', 'client_key', gen_random_uuid()))).* from operations o where o.id = ${v.op};`,
    ...ALERTAS.map(([k, x, es], j) => X('money_alerts', 'id, kind, subject_id, city_id, amount_cents, detail', `${id(50 + j)}, '${k}', '${x}', 'hzl', 1, ${J({ es: es ?? 'zz', en: 'zz' })}`)),
    X('leg_charge_refunds', 'id, charge_id, city_id, amount_cents, reason, idem_key', `${id(18)}, ${id(4)}, 'hzl', 10, 'zz prueba', 'zzlcr${S}${i}'`),
  ];
  const ay = `AY-${v.k}${S}`;
  /* [clase, id del renglón, después, acción, antes, ¿tapado?] */
  const F = [
    ['rental', v.num, {}, 'renta.dano_descontar', null, R], ['rental', id(1), {}, '', null, R], ['drive_delivery', id(2), {}, 'drive.decidir', null, R], ['delivery_leg', id(3), {}, 'reparto.rebuscar', null, R],
    ['leg_charge', id(4), {}, 'repartidor.devolver_tramo', null, R], ['leg_charge', id(3), {}, 'repartidor.devolucion_hecha', null, R], ['leg_charges', id(4), {}, 'dinero.consulta.cerrar', null, R], ['leg_charge_refunds', id(18), {}, 'dinero.consulta.cerrar', null, R],
    ['shipment_link', id(5), {}, 'reparto.link.revocar', null, R], ['refund', id(6), {}, 'dinero.devolucion.ya_la_tiene', null, R], ['refunds', id(6), {}, 'dinero.consulta.cerrar', null, R], ['service_request', id(7), {}, 'solicitud.cerrar', null, R],
    ['recon_diff', `payment_intent:monto:zz${S}${i}`, {}, 'conciliacion.resuelta', null, R], ['drive_reconciliation_diff', `hzl:2026-12-30:fee:tl-zz${S}-${i}`, {}, '', null, R], ['plan_subscription', id(10), {}, 'plan.periodo_al_dia', null, R],
    ['hold_renewals', id(12), {}, '', null, R], ['offsession_charges', id(13), {}, '', null, R], ['gateway_refunds', id(14), {}, '', null, R], ['mandao_recurrence', id(15), {}, '', null, R], ['door_incident', id(16), {}, 'puerta.incidencia', null, ND],
    ['chat_message', id(17), { mensaje: 'oculto', hilo: v.hilo }, 'mensaje.ocultar', null, R], ['chat_message', id(17), { mensaje: 'oculto' }, 'mensaje.ocultar', null, true], ['support_thread', v.tk, {}, 'mensajes.leer', null, R], ['queue_item', id(20), {}, 'cola.tomado_vencio', null, R],
    ['case', id(20), {}, 'cola.tomar', null, R], ['case', id(21), {}, 'cola.tomar', null, R], ['case', id(22), {}, 'cola.tomar', null, R], ['case', id(23), {}, 'cola.tomar', null, R], ['case', id(24), {}, 'cola.tomar', null, R], ['case', id(25), {}, 'cola.tomar', null, R],
    ...[30, 31, 32, 33, 34, 35, 36, 37, 38].map((x) => ['money_alert', id(x), {}, 'dinero.alerta.resuelta', null, R]),
    ...ALERTAS.map(([k, x], j) => ['money_alert', id(50 + j), {}, `${k} ${String(x).replace(/[0-9]+/g, 'N')}`, null, R]), ['dispute', id(43), {}, 'disputa.consulta_corregida', null, R],
    ['user', D, { incidencia: String(id(11)) }, 'repartidor.incidencia.resolver', null, R], ['user', D, { incidencia: String(id(11)), pedido: v.num }, 'repartidor.incidencia.abrir', null, R], ['user', D, { sancion: 'aviso', incidencia: String(id(11)) }, 'repartidor.sancion.aviso', null, R],
    ['user', D, { monto: 'x', tramo: String(id(3)) }, 'repartidor.reclamo', null, R], ['user', D, { estado: 'activa' }, 'usuario.levantar', null, false], ['user', D, { pedido: v.op, monto: 'x' }, 'repartidor.ajuste_pedido', null, false],
    ['media', 'zz', { cola: 'renta', caso: `rental:${id(1)}` }, 'fotos.privada.ver', null, R], ['media', 'zz', { cola: 'sop', caso: `help_request:${v.hid}` }, 'fotos.privada.ver', null, R], ['media', 'zz', { cola: 'cot', caso: `service_request:${id(7)}` }, 'fotos.privada.ver', null, R],
    ['media', 'zz', null, 'ayuda.fotos.purga', { ayuda: ay }, R], ['media', 'zz', { foto: 'quitada', negocio: b }, 'negocio.foto.quitar', null, false],
    ['business', b, { cita: v.num }, 'cita.llamar', null, R], ['business', b, null, 'cita.llamar', { cita: v.num }, R], ['business', b, { horario: 'nuevo' }, 'panel.horario', null, false],
    ['semana_cliente', '1', { pedido: `#${v.num}` }, 'semana.devolver_una', null, R], ['dispute', v.dis, { orden: v.num }, 'disputa.devuelta', null, R],
    ['business', b, null, 'pago.revision.dejar', { pago: v.num, estado: 'pendiente' }, R], ['business', b, { seccion: 'hoy', detalle: `cit:${v.num}` }, 'negocio.ver_panel', null, R], ['business', b, { seccion: 'hoy', detalle: null }, 'negocio.ver_panel', null, false],
    ['file', 'zz', { nota: `Es por ${v.num}, la de ayer` }, 'zz', null, R], ['file', 'zz', { nota: 'Es por la de ayer' }, 'zz', null, false], ['file', 'zz', {}, 'zz.motivo', null, R, `Lo pidió por ${v.num}`],
    ['category', 'NEG-SALUD', { estado: 'encendida' }, 'catalogo.cat', null, false], ['event', '1', { venta: 'abierta' }, 'evento.venta', null, false], ['staff', E, { role: 'admin' }, 'equipo.miembro', null, false], ['zz_clase_nueva', '1', { estado: 'x' }, 'zz', null, true],
  ];
  const lit = (x) => (x === null ? 'null::jsonb' : J(x));
  const r = sql(`begin; set local session_replication_role = replica; delete from money_alerts where kind = 'dispute_due' and subject_id = '${v.dis}'; delete from money_alerts where subject_id in (${ALERTAS.map(([, x]) => `'${x}'`).join(', ')}); update chat_threads set compa_reservado_at = ${R ? 'coalesce(compa_reservado_at, now())' : 'null'} where id = ${v.hilo}; ${arma.join(' ')} select 'L' || a.id || '=' || (z.num is not null) from money_alerts a left join lateral (${LISTA}) z on true where a.id between ${id(30)} and ${id(99)}; set local role tolatino_app; select 'R' || a.n || '=' || coalesce(${DE.AUDITORIA_DELICADA('a')}, false) from (values ${F.map((x, j) => `(${j}, '${x[0]}'::text, '${x[1]}'::text, ${lit(x[2])}, '${x[3]}'::text, ${lit(x[4])}, '${x[6] ?? ''}')`).join(', ')}) a (n, target_kind, target_id, after, action, before, reason) order by a.n; rollback;`);
  const m = new Map([...r.matchAll(/^R(\d+)=(true|false)$/gm)].map((x) => [Number(x[1]), x[2] === 'true']));
  // La lista de alertas dice lo mismo que la auditoría: el número que hay que tapar en la de una operación reservada, ninguno en la normal.
  const l = [...r.matchAll(/^L(\d+)=(true|false)$/gm)], mal = l.filter((x) => (x[2] === 'true') !== R).map((x) => { const j = Number(x[1]) - id(50); return j >= 0 ? ALERTAS[j].slice(0, 2).join(' ') : `la ${j + 20}`; });
  ok(l.length === ALERTAS.length + 9 && !mal.length, `${v.k}: la lista de alertas ${R ? 'reconoce las reservadas' : 'no tapa ninguna'} (${l.length})${mal.length ? ` · mal: ${mal.join(' | ')}` : ''}`);
  F.forEach((x, j) => ok(m.get(j) === x[5], `${v.k}: la auditoría de ${x[0]} (${x[3] || 'sin acción'}${x[4] ? ', en lo de antes' : ''}), ${x[5] ? 'tapada' : 'a la vista'}`));
}
const Cola = async (C, eqx, cola) => { const v = []; for (let pag = 1; pag <= 20; pag++) { const r = await C.listaCasos(eqx, { cola, pag }); v.push(...r.casos); if (pag * r.porPagina >= r.hay) break; } return v; };

(async () => {
  const V = CASOS.map(armar);
  const TX = app('apps/web/lib/admin-tx.ts'), DI = app('apps/web/lib/admin-dinero.ts'), US = app('apps/web/lib/admin-usuarios.ts'), SO = app('apps/web/lib/soporte-equipo.ts'), C = app('apps/web/lib/admin-colas.ts');
  const VI = app('apps/web/lib/sistema/vidrio.ts'), BU = app('apps/web/lib/admin-buscar.ts'), DP = app('apps/web/lib/admin-disputas.ts'), CC = app('apps/web/lib/compa/contexto-copiloto.ts'), DE = app('apps/web/lib/delicado-equipo.ts');
  const CO = app('apps/web/lib/compa/admin-compa.ts'), DR = app('apps/web/lib/drive-admin.ts'), VC = app('apps/web/lib/admin-vecinos.ts'), PU = app('apps/web/lib/puerta-flujo.ts');
  const N3 = app('apps/web/lib/admin-negocios.ts'), AL = app('apps/web/lib/dinero-alertas.ts'), PC = app('apps/web/lib/admin-pedidos-cierre.ts');
  const dice = (x, ...t) => { const s = JSON.stringify(x ?? null); return t.some((y) => s.includes(String(y))); };
  for (const v of V) {
    const R = v.del, q = (a, m) => ok(a, `${v.k}: ${m}`);
    console.log(`· ${v.k}`);
    // Transacciones por la persona (o el número) y por el negocio
    const PE = R ? `Persona${v.k} Zz${S}` : v.num; // lo reservado no se encuentra por su número: se busca a la persona
    for (const tab of ['all', v.k === 'salud' ? 'sal' : v.k === 'legal' ? 'pro' : 'all']) q((await TX.listaTx(eq, F(v.num, tab))).filas.length === (R ? 0 : 1), `Transacciones, buscar por el número (${tab})`);
    let f = (await TX.listaTx(eq, F(PE))).filas[0];
    q(R ? f.reservado === 'persona' && f.bname === 'Reservado' && f.quien.includes(S) && f.ref === v.pago && f.total === 9243 && f.at.endsWith('T12:00:00Z') && !dice(f, v.num, v.nombre, v.id, v.SVC) : !f.reservado && f.bname === v.nombre && f.total === 9243, R ? 'Transacciones por número: la persona, su cobro y su monto; sin el negocio ni el número' : 'Transacciones, como siempre');
    f = (await TX.listaTx(eq, F(v.nombre))).filas[0];
    q(R ? f.reservado === 'negocio' && f.ref === v.pago && f.total === 9243 && f.bname === v.nombre && !dice(f, v.num, v.U, `Persona${v.k}`) : f.quien.includes(S) && f.num === v.num, R ? 'Transacciones por negocio: la referencia del cobro, sin la persona ni el número' : 'por negocio, como siempre');
    q((await TX.filasExportTx(eq, F(v.num))).length === (R ? 0 : 1), 'el archivo, por el número');
    let csv = (await TX.filasExportTx(eq, F(PE)))[0]; q(R ? csv.includes('Reservado') && csv[0] === `Cobro ${v.pago}` && dice(csv, '92.43') && !dice(csv, v.nombre, v.num) : dice(csv, v.nombre), 'el archivo, igual que la lista');
    const bu = (await BU.buscarTodo(eq, v.num)).operaciones.find((x) => dice(x, v.num)); q(!!bu && (R ? !dice(bu, v.nombre, '92.43') : dice(bu, v.nombre)), 'el buscador del equipo');
    // Los dos 360
    const dn = (await DI.datosDinero(eq, v.id)), cb = dn.cobros[0]; q(dn.kpi.cobrado === 9243 && cb.monto === 9243 && (R ? cb.reservado && cb.ref === v.pago && !dice(cb, v.num, 'Persona') : cb.num === v.num), 'Negocio 360 › Dinero cuadra igual');
    const du = await US.dinero360(v.U, E); q(R ? du.cobrado === 0 && du.aparte.n === 1 && du.aparte.cobrado === 9243 && du.cobros[0].reservado && du.cobros[0].id === v.pago && du.cobros[0].cents === 9243 && !dice(du.cobros, v.nombre, v.id, v.num) : du.cobrado === 9243 && du.cobros[0].negocio === v.nombre, 'Usuario 360 › Dinero');
    // Soporte
    const ls = (await SO.listaSoporte(eq, { tab: 'open', q: v.tk })).filas[0]; q(!!ls && ls.negocio === (R ? 'Reservado' : v.nombre) && !dice(ls, v.TXT), 'Soporte, la lista');
    q((await SO.listaSoporte(eq, { tab: 'open', q: v.nombre })).filas.length === (R ? 0 : 1), R ? 'Soporte: lo reservado no se encuentra por el negocio' : 'Soporte: se encuentra por el negocio');
    const ca = await SO.casoEquipo(eq, v.tk); q(ca.persona.id === v.U && (R ? ca.reservado && !dice(ca, v.TXT, v.nombre, v.num, 9243) : dice(ca, v.TXT) && dice(ca, v.nombre)), 'Soporte, la ficha');
    const c3 = (await SO.casosDe(eq, { negocio: v.id }))[0]; q(R ? c3.reservado && c3.num === '' && c3.tema === null && c3.at.endsWith('T12:00:00Z') : c3.num === v.tk, 'Negocio 360 › Soporte');
    // Colas
    for (const [cola, id] of [['sop', v.qAy], ['disputa', v.qDi], ['chat', v.qCh]]) {
      const x = (await Cola(C, eq, cola)).find((y) => y.id === id); q(!!x && (R ? dice(x, 'Reservado') && !dice(x, v.nombre, v.num, v.TXT) : dice(x, v.nombre)), `Colas › ${cola}, la lista`);
      const k = await C.caso(eq, id); q(!!k && (R ? !!k.reservado && k.negocio === null && k.business_id === null && !dice(k, v.TXT, v.nombre, v.id, v.SVC, v.num, v.ay, 9243, '"salud":true', '"wants"', `Persona${v.k}`, v.U) : !k.reservado && k.negocio?.id === v.id), `Colas › ${cola}, la ficha`);
    }
    // El caso de Soporte en Colas: cerrado también, sin el negocio
    { const qT = uno(`select id from queue_items where queue = 'ticket' and subject_id = '${v.kid}'`) || uno(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('ticket', 'support_case', '${v.kid}', '${v.id}', 'hzl') returning id`), k = await C.caso(eq, qT);
      q(!!k && k.tk === v.tk && (R ? k.reservado?.clase === 'support_case' && k.reservado.id === v.tk && !dice(k, v.id, v.nombre) : k.negocio?.id === v.id), 'Colas › ticket, la ficha'); }
    // Negocio 360 › Confianza: lo reservado, solo cuántos por cola
    { const N = await N3.negocio360(eq, v.id); q(R ? N.casos.every((x) => ![v.qAy, v.qDi, v.qCh].includes(x.id)) && ['sop', 'disputa', 'chat'].every((c) => N.casosReservados.some((x) => x.queue === c && x.n === 1)) && !dice(N.casosReservados, v.qAy, v.qDi) : [v.qAy, v.qDi, v.qCh].every((i) => N.casos.some((x) => x.id === i)) && !N.casosReservados.length, 'Negocio 360 › Confianza, los casos'); }
    // Una entrega y una firma en la lista de Colas, y la alerta de la disputa
    { const inc = uno(`insert into delivery_incidents (operation_id, driver_user, business_id, city_id, kind, note) values (${v.op}, '${D}', '${v.id}', 'hzl', 'otro', ${J({ es: v.TXT, en: v.TXT })}) returning id`), qE = uno(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('entrega', 'delivery_incident', '${inc}', '${v.id}', 'hzl') returning id`);
      const x = (await Cola(C, eq, 'entrega')).find((y) => y.id === qE); q(!!x && dice(x, v.num) === !R, 'Colas › entrega, la lista: el número'); q(!!x && dice(x, v.TXT) === !R && dice(x.en, v.TXT) === !R && dice(x, v.nombre) === !R, 'Colas › entrega, la lista: la nota (ES y EN) y el negocio');
      q(uno(`select coalesce(${DE.AUDITORIA_DELICADA('a')}, false) from (select 'case'::text as target_kind, '${qE}'::text as target_id, ''::text as action, '{}'::jsonb as after, null::jsonb as before, null::text as reason) a`) === (R ? 't' : 'f'), 'la auditoría de un caso de entrega'); }
    { sql(`insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail) values ('dispute_due', '${v.dis}', '${v.id}', 'hzl', 9243, ${J({ es: `Disputa del pedido ${v.num} sin responder`, en: `Dispute for order ${v.num} unanswered` })})`);
      const a = (await AL.alertasDinero(eq, true, null, 200)).filas.find((y) => y.kind === 'dispute_due' && dice(y, v.id)); q(!!a && (R ? !dice(a, v.num) && a.detalle.es.includes(`cobro ${v.pago}`) : dice(a, v.num)), 'la alerta de la disputa'); }
    const fd = (await DP.datosDisputas(eq, 'abiertas', null)).filas.find((x) => x.id === v.dis); q(!!fd && (R ? fd.num === null : fd.num === v.num), 'Disputas');
    // Decidir y contestar
    const ex = await C.exigirCola(eq, v.qAy); q(R ? !!ex && ex.abrir.clase === 'help_request' : ex === null, R ? 'decidir pide abrir el caso' : 'decidir, como siempre');
    const no = await SO.notaInterna(eq, v.tk, 'Nota de la prueba'); q(no.ok === !R, R ? 'contestar pide abrir el caso' : 'contestar, como siempre');
    q(DE.taparAuditoria({ action: 'transacciones.devolver', target_kind: 'operation', before: null, after: { monto: v.TXT }, reason: v.TXT, target_id: v.num, reservado: uno(`select ${DE.AUDITORIA_DELICADA('a')} from audit_entries a where a.reason = '${v.TXT}' limit 1`) === 't' }, COMO).reason === (R ? 'Reservado' : v.TXT), 'la auditoría');
    // Un cobro y una conversación en la auditoría: solo si el negocio o el servicio es reservado
    for (const [tk, tid] of [['payment', v.pago], ['chat_thread', v.hilo]]) q(uno(`select coalesce(${DE.AUDITORIA_DELICADA('a')}, false) from (select '${tk}'::text as target_kind, '${tid}'::text as target_id, ''::text as action, '{}'::jsonb as after, null::jsonb as before, null::text as reason) a`) === (R ? 't' : 'f'), `la auditoría de ${tk}`);
    // El Compa: lo que no supo
    const cp = `CP-${uno(`select nextval('compa_conversation_seq')`)}`, cv = uno(`insert into compa_conversations (number, use, channel, surface, user_id, city_id, lang, operation_id, business_id) values ('${cp}', 'neighbor', 'app', 'support_page', '${v.U}', 'hzl', 'es', ${v.op}, '${v.id}') returning id`);
    const antes = (await CO.resumenCompa(eq)).noSupoReservadas; sql(`insert into compa_unknowns (conversation_id, city_id, audience, query_tapada) values (${cv}, 'hzl', 'vecino', '${v.TXT}')`);
    const rc = await CO.resumenCompa(eq); q(R ? !dice(rc, v.TXT, cp) && rc.noSupoReservadas === antes + 1 : dice(rc, v.TXT) && rc.noSupoReservadas === antes, 'El Compa: las preguntas sin respuesta');
    // S-155 · Los otros dos historiales que leen la auditoría: el de Usuario 360 y el de El Compa (sus 15 últimos).
    for (const [tk, tid, ac, d] of [['user', v.U, 'repartidor.incidencia.abrir', { cita: v.num, nota: v.TXT }], ['user', v.U, 'usuario.nota', { nota: `libre${v.TXT}` }], ['compa_conversation', cp, 'compa.marcar', { nota: v.TXT }]])
      sql(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', '${E}', '${ac}', '${tk}', '${tid}', 'hzl', ${J(d)}, '${v.TXT}')`);
    { const h = (await US.usuario360(eq, v.U)).historial, x = h.find((y) => y.action === 'repartidor.incidencia.abrir'), z = h.find((y) => y.action === 'usuario.nota');
      q(!!x && dice(x, v.num, v.TXT) === !R, 'Usuario 360, el historial: lo reservado'); q(!!z && dice(z, `libre${v.TXT}`), 'Usuario 360, el historial: lo demás, a la vista');
      const c = (await CO.datosCompaAdmin(eq, { uso: null, resultado: null, antes: null })).historial.filter((y) => y.accion === 'compa.marcar'); q(c.length > 0 && c.some((y) => dice(y, v.TXT, cp)) === !R, 'El Compa, el historial'); }
    q((await VI.operacionCerrada(E, v.num)) === R, 'llamadas y recorrido piden la operación abierta');
    // Reparto: la ficha con personas va sin el negocio
    q((await DE.envioConPersonas({ negocio: v.nombre }, uno(`select ${DE.OPERACION_DELICADA('o')} from operations o where id = ${v.op}`) === 't')).negocio === (R ? 'Reservado' : v.nombre), 'la ficha de un envío');
    // Quien solo mira no abre nada (y la base tampoco lo deja)
    const L0 = { ...staff(MIRA), role: 'lectura', puede: (_s, a) => a === 'ver' };
    for (const [cl, id] of [['support_case', v.tk], ['help_request', v.hid], ['dispute', v.dis], ['chat_thread', v.hilo], ['compa_conversation', cp], ['operation', DE.llaveOperacion(v.op)]]) q(!(await VI.abrirCaso(L0, cl, id, MOTIVO)).ok, `solo lectura no abre ${cl}`);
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
    const ll = (await TX.listaTx(eq, F(PE))).filas[0].llave; q((await VI.abrirCaso(eq, 'operation', ll, MOTIVO)).ok, 'la operación se abre con su llave');
    f = (await TX.listaTx(eq, F(v.num))).filas[0]; q(!f.reservado && f.bname === v.nombre && f.pago === 'captured', 'y Transacciones la enseña entera');
    q(!!(await TX.listaTx(otra, F(PE))).filas[0].reservado && !(await TX.listaTx(otra, F(v.num))).filas.length, 'a otra persona del equipo, tapada, y no la encuentra por el número');
    csv = (await TX.filasExportTx(eq, F(v.num)))[0]; q(!dice(csv, v.nombre), 'el archivo sigue tapado');
    q(!(await VI.abrirCaso(eq, 'operation', v.op, MOTIVO)).ok, 'sin la llave sellada no se abre una operación');
    q(!(await VI.operacionCerrada(E, v.num)), 'y sus llamadas y su recorrido se leen');
    q((await VI.abrirCaso(eq, 'compa_conversation', cp, MOTIVO)).ok, 'la conversación de El Compa, abierta');
    q(uno(`select count(*) from audit_entries where action = 'caso.abrir' and actor_id = '${E}' and (target_kind, target_id) in (('support_case', '${v.kid}'), ('dispute', '${v.dis}'), ('chat_thread', '${v.hilo}'), ('operation', '${v.op}')) and reason = '${MOTIVO}'`) === '4', 'cada apertura quedó en la auditoría');
    sql(`insert into break_glass (staff_id, target_kind, target_id, reason, at, expires_at) values ('${E2}', 'support_case', '${v.kid}', '${MOTIVO}', now() - interval '11 minutes', now() - interval '1 minute')`); q((await SO.casoEquipo(otra, v.tk)).reservado, 'a los 10 minutos se cierra solo');
  }
  console.log('· el evento de la iglesia');
  const ig = V[2], EV = uno(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at, approved_by) values ('zz-${S}', 'hzl', '${ig.id}', 'comida', ${J({ es: `Retiro ${S}`, en: `Retreat ${S}` })}, current_date + 9, 780, 960, 'tickets', 'live', now(), '${E}') returning id`);
  const FE = uno(`select id from event_dates where event_id = ${EV} limit 1`) || uno(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date) values (${EV}, 'hzl', now() + interval '9 days', now() + interval '9 days 2 hours', now() + interval '9 days', current_date + 9) returning id`);
  const opB = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, details, total_cents, pay_mode, client_key, is_test, sent_at, confirmed_at) values ('B-88${Date.now().toString().slice(-6)}', 'tickets', 'hzl', '${ig.id}', '${ig.U}', 'confirmed', ${J({ event_id: EV })}, 1675, 'app', gen_random_uuid(), true, now(), now()) returning id`);
  const tt = uno(`insert into ticket_types (event_id, city_id, cfg_key, name, price_cents, quantity) values (${EV}, 'hzl', 'general', ${J({ es: 'General', en: 'General' })}, 1500, 20) returning id`);
  const cod = sql(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, admits, kind, price_cents, fee_cents) values (${FE}, ${EV}, 'hzl', ${tt}, ${opB}, '${ig.U}', 1, 'paid', 1500, 175) returning code`).split('\n')[0];
  const BO = app('apps/web/lib/boletos-admin.ts'), EA = app('apps/web/lib/evt-admin.ts');
  // Filas 3, 4 y 11: el archivo y «Ver como» del equipo, y Negocio 360 › Operación
  const Y = app('apps/web/lib/datos/exportar.ts'), VCO = app('apps/web/lib/ver-como.ts'), AD = app('apps/web/lib/acceso-db.ts'), OP = app('apps/web/lib/admin-negocio-oper.ts');
  for (const v of V) {
    const q = (a, m) => ok(a, `${v.k}: ${m}`);
    sql(`insert into favorites (user_id, kind, target_id) values ('${v.U}', 'business', '${v.id}'); insert into notifications (user_id, city_id, tpl, title, body, href) select '${v.U}', 'hzl', key, '${v.TXT}', '${v.TXT}', '/n/${v.id}' from notif_templates order by key limit 1; update help_requests set reply = '${v.TXT}' where id = ${v.hid}`);
    const T = ['operations', 'help_requests', 'payments', 'support_cases', 'support_messages', 'favorites', 'notifications', 'chat_threads', 'chat_messages'], D = await Y.datosDeCuenta(v.U), de = (L) => L.filter((z) => T.includes(z.tabla));
    const lee = (L) => AD.txAcceso({ usuario: v.U }, (c) => Y.vistaPrevia(de(L), c, 50)), su = await lee(D), eqv = await lee(Y.paraElEquipo(D)), par = (L, k) => L.find((z) => z.k === k)?.filas ?? [];
    q(T.every((t) => dice(par(su, D.find((z) => z.tabla === t).nombre), v.TXT, v.id, 9243)), 'el archivo de la persona, completo');
    q(de(D).every((z) => par(su, z.nombre).length === par(eqv, z.nombre).length), 'el del equipo trae las mismas filas');
    // Lo guardado sigue al negocio: un dealer normal que la persona guardó no dice qué le pidió. Todo lo demás, por la operación.
    const sinG = eqv.filter((z) => z.k !== 'guardados'); q(dice(par(eqv, 'guardados'), v.id) === (uno(`select negocio_delicado('${v.id}')`) === 'f'), 'lo guardado, tapado solo si el negocio es reservado');
    q(v.del ? !dice(sinG, v.TXT, v.id, 9243, v.SVC) && !dice(eqv, v.TXT, 9243, v.SVC) : dice(par(eqv, 'pagos'), v.id) && dice(par(eqv, 'casos_de_soporte'), v.TXT) && dice(par(eqv, 'ayudas_con_pedidos'), v.TXT) && !dice(par(eqv, 'avisos'), v.TXT), 'el del equipo, tapado solo en lo reservado');
    const vc = await AD.txAcceso({ equipo: E }, (c) => VCO.vistaPrevia(Y.paraElEquipo(D), c, eq)); q(dice(vc.find((z) => z.k === 'pagos').filas, 9243) === !v.del && !dice(vc, v.TXT), '«Ver como»: el monto');
    const o = (await OP.operacion360(v.id, 'all', null)).filas; q(o.length > 0 && (v.del ? o.every((z) => z.reservado && !z.num && z.total === null && z.quien === 'Reservado' && z.at.endsWith('T12:00:00Z')) : dice(o, v.num, `Persona${v.k}`)), 'Negocio 360 › Operación');
  }
  // Un pago en revisión de un negocio frenado: por la referencia de su cobro; se decide con su llave
  const PR = app('apps/web/lib/pago-en-revision.ts');
  for (const v of [V[0], V[4]]) {
    sql(`set session_replication_role = replica; insert into payment_reviews (operation_id, business_id, city_id, due_at) values (${v.op}, '${v.id}', 'hzl', now() + interval '20 hours')`);
    const x = (await PR.revisionesDe(v.id))[0]; ok(!!x && (v.del ? x.ref === v.pago && !dice(x, v.num) : x.ref === null && x.numero === v.num), `${v.k}: el pago en revisión`);
    ok((await PR.dejarPago(eq, v.id, x.numero, MOTIVO)).err === null && !(await PR.revisionesDe(v.id)).length, `${v.k}: se decide`);
  }
  // Sin contestar ahora: el negocio y su teléfono, para llamar; el número reservado, no
  for (const R of [true, false]) { const v = V[4], num = `89${uno(`select nextval('operations_appt_seq')`)}`, tel = uno(`select phone from businesses where id = '${v.id}'`);
    const op = uno(`insert into operations (number, kind, mode, city_id, business_id, user_id, status, details, total_cents, pay_mode, client_key, is_test, sent_at, answer_from, respond_by) values ('${num}', 'order', 'pickup', 'hzl', '${v.id}', '${v.U}', 'pending', ${J(R ? { neutro: true } : {})}, 2100, 'local', gen_random_uuid(), true, now() - interval '9 minutes', now() - interval '9 minutes', now() + interval '20 minutes') returning id`);
    const T = []; let mas = null; do { const x = await PC.sinContestar(eq, mas); T.push(...x.filas); mas = x.mas; } while (mas);
    const f = T.find((x) => x.biz === v.id); ok(!!f && f.bname === v.nombre && f.tel === (tel || null) && f.num === (R ? null : num), `Sin contestar ahora, ${R ? 'reservado' : 'normal'}`);
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where id = ${op}`); }
  // Un chat que quedó reservado en un negocio sin nada delicado: el equipo no lo lee; la persona, sí
  { const v = V[4]; sql(`update chat_threads set compa_reservado_at = now(), last_text = '${v.TXT}' where id = ${v.hilo}`);
    const D = (await Y.datosDeCuenta(v.U)).filter((z) => ['chat_threads', 'chat_messages'].includes(z.tabla)), lee = (L) => AD.txAcceso({ usuario: v.U }, (c) => Y.vistaPrevia(L, c, 50));
    const su = await lee(D), e = await lee(Y.paraElEquipo(D)); ok(su.length === 2 && su.every((z) => dice(z, v.TXT)) && e.length === 2 && !dice(e, v.TXT), 'un chat que quedó reservado: la persona lo tiene completo; el equipo, no');
    const k = await C.caso(eq, v.qCh), x = (await Cola(C, eq, 'chat')).find((y) => y.id === v.qCh); ok(k.reservado?.clase === 'chat_thread' && k.negocio === null && !dice(k, v.TXT) && !!x && dice(x, 'Reservado'), 'y en Colas sale cerrado');
    ok((await VI.abrirCaso(eq, 'chat_thread', v.hilo, MOTIVO)).ok && dice(await C.caso(eq, v.qCh), v.TXT), 'con motivo, se lee'); }
  // Quién abrió qué: siempre con su clase y su referencia; el motivo, solo con el permiso más alto
  for (const v of V.filter((x) => x.del)) {
    const A = JSON.parse(uno(`select json_agg(json_build_object('action', action, 'target_kind', target_kind, 'target_id', target_id, 'before', before, 'after', after, 'reason', reason, 'reservado', true)) from audit_entries where action = 'caso.abrir' and actor_id = '${E}' and (target_kind, target_id) in (('support_case', '${v.kid}'), ('operation', '${v.op}'))`));
    const a = A.map((x) => DE.taparAuditoria(x, COMO)), b = A.map((x) => DE.taparAuditoria(x, { ...COMO, ve: true }));
    ok(a.length === 2 && a.some((x) => x.target_id === v.tk) && a.some((x) => x.target_id === `Cobro ${v.pago}`) && a.every((x) => x.reason === 'Motivo reservado') && b.every((x) => x.reason === MOTIVO) && !dice(b, v.nombre, v.num), `${v.k}: la apertura en la auditoría`);
  }
  ok(!!(await sqlFalla(`insert into break_glass (staff_id, target_kind, target_id, reason, expires_at) values ('${MIRA}', 'dispute', '${V[0].dis}', '${MOTIVO}', now() + interval '5 minutes')`)), 'la base no deja abrir a quien solo mira');
  // DoorDash: una entrega reservada (lo dice la propia operación) y una normal del mismo negocio
  for (const R of [true, false]) {
    const v = V[4], num = `88${uno(`select nextval('operations_appt_seq')`)}`, op = uno(`insert into operations (number, kind, mode, city_id, business_id, user_id, status, details, total_cents, pay_mode, client_key, is_test, sent_at, confirmed_at) values ('${num}', 'order', 'delivery', 'hzl', '${v.id}', '${v.U}', 'confirmed', ${J(R ? { neutro: true } : {})}, 2100, 'app', gen_random_uuid(), true, now(), now()) returning id`);
    const dd = sql(`set session_replication_role = replica; insert into operation_drive_splits (operation_id, business_id, city_id, rule_id, customer_mode, base_cents, customer_cents, tip_cents, business_cap_cents) values (${op}, '${v.id}', 'hzl', 1, 'fixed', 700, 500, 0, 0); insert into drive_deliveries (city_id, business_id, operation_id, attempt, external_delivery_id, status, accepted_at, fee_cents, tax_cents, tip_cents) values ('hzl', '${v.id}', ${op}, 1, 'tl-hzl-${num}-1', 'created', now(), 700, 0, 0) returning id`).split('\n').find((x) => /^\d+$/.test(x)), que = R ? 'reservada' : 'normal';
    const dv = (await DR.driveDeNegocio(eq, v.id)).filas[0]; ok(R ? dv.reservado && dv.ref === dd && !dice(dv, num) : dv.numero === num, `Negocio 360 › DoorDash, ${que}`);
    const vv = await vivo(DR, dd); ok(!!vv && (R ? vv.reservado && vv.seguir === null && vv.creada.endsWith('T12:00:00Z') && !dice(vv, num) : vv.numero === num), `Transacciones › DoorDash, ${que}`);
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where id = ${op}`);
  }
  console.log('· cada clase de renglón de la auditoría');
  const LISTA = app('apps/web/lib/dinero-alertas.ts').RESERVADA_DE_LA_ALERTA;
  V.forEach((v, i) => renglones(DE, v, i, LISTA));
  // Un Mandao no tiene negocio: no es reservado
  ok(uno(`select ${DE.OPERACION_DELICADA('o')} from (select null::text as business_id, '{}'::jsonb as details) o`) === 'f', 'un Mandao, sin negocio, no se tapa');
  // Fila 30: en una pestaña que dice el rubro no se encuentra a una persona
  ok((await TX.listaTx(eq, F('Personasalud', 'sal'))).filas.length === 0 && (await TX.listaTx(eq, F(V[0].nombre, 'sal'))).filas.length === 1, 'la pestaña de Salud no busca personas');
  // Fila 31: los cupones de la ficha de una persona
  [V[0], V[4]].forEach(canje);
  for (const v of [V[0], V[4]]) { const x = (await VC.comunidad360(E, v.U)); ok(v.del ? dice(x, 'Reservado') && !dice(x, v.nombre, `Cupón ${v.k}${S}`) : dice(x, v.nombre), `${v.k}: los cupones de su ficha`); }
  const act = await EA.actividadEventos(ig.U); ok(act.boletos.length === 1 && !dice(act.boletos, `Retiro ${S}`, 1500) && act.boletos[0].evento.es === 'Reservado' && act.boletos[0].dia === '' && !act.boletos[0].num, 'Usuario 360 › Actividad: «Reservado»');
  ok(!dice((await BO.buscarBoletosAdmin(eq, cod)).filas, `Retiro ${S}`) && (await BO.buscarBoletosAdmin(eq, cod)).filas.length === 1 && (await BO.buscarBoletosAdmin(eq, cod)).filas[0].dia === '', 'Buscar boleto por código: «Reservado», sin el día');
  ok((await BO.buscarBoletosAdmin(eq, `Retiro ${S}`)).filas.every((x) => !dice(x, 'Personaiglesia')), 'Buscar boleto por el evento: sin la persona');
  ok((await BO.boletoAdmin(eq, cod)).reservado && !dice(await BO.boletoAdmin(eq, cod), `Retiro ${S}`, 1500), 'la ficha del boleto, cerrada');
  ok(!!(await BO.accionBoletoAdmin(eq, cod, 'anular', MOTIVO)).err, 'actuar sobre el boleto pide abrirlo');
  ok((await VI.abrirCaso(eq, 'ticket', cod, MOTIVO)).ok && dice(await BO.boletoAdmin(eq, cod), `Retiro ${S}`), 'con motivo, completa');
  const ve = await BO.ventasEventoAdmin(EV, E); ok(ve.ordenes.length === 1 && ve.ordenes[0].total === 1675 && !dice(ve.ordenes, cod, 'Persona', 'B-88'), 'las ventas del evento: monto, sin la persona');
  // Fila 28: el archivo de la puerta
  for (const tipo of ['asistencia', 'historial']) { const x = await PU.exportarAdmin(eq, FE, tipo, MOTIVO); ok(x.ok !== false && !dice(x, 'Personaiglesia', cod.slice(-4)), `el archivo de la puerta (${tipo}): sin nombres ni códigos`); }
  await panelEquipo(V);
  for (const [queue, k] of [['renta', 'rental'], ['entrega', 'incident'], ['firmar', 'drive'], ['medios', 'media']]) ok((await C.reservaDeCaso(eq, { queue, subject_kind: k, subject_id: '0' })) === null, `${queue}: un caso que no existe no es reservado`);
  const s2 = { ...eq, cities: ['zzz'], ciudadesRol: ['zzz'] }; ok(!(await VI.abrirCaso(s2, 'support_case', V[0].tk, MOTIVO)).ok, 'de otra ciudad no se abre');
  ok(!(await VI.abrirCaso({ ...eq, puede: () => false, role: 'solo' }, 'operation', DE.llaveOperacion(V[0].op), MOTIVO)).ok, 'sin el permiso de su pantalla no se abre');
})().catch((e) => { console.error(e); malos++; }).finally(() => {
  const L = hechos.map((x) => `'${x}'`).join(',');
  try { sql(`update queue_items set status = 'decided', decision = 'cerrada', decided_at = now() where status = 'open' and business_id in (${L}); update help_requests set status = 'resolved' where business_id in (${L}) and status <> 'resolved'; update support_cases set status = 'resolved', resolved_by = 'staff', resolved_at = now() where business_id in (${L}) and status <> 'resolved';
    update disputes set status = 'won', closed_at = now() where business_id in (${L}); update staff_members set status = 'removed' where user_id in ('${E}', '${E2}', '${MIRA}')`); sql(`update businesses set status = 'hidden' where id in (${L})`);
    // En la app nadie cobra una visita ni lo de una iglesia: las de esta prueba, con su cobro, se guardan como cita (vis4ie comprueba que no hay ninguno en la base).
    sql(`set session_replication_role = replica; update operations set kind = 'appointment' where kind in ('visit', 'enrollment') and business_id in (${L})`); } catch (e) { console.log('limpieza:', String(e.message).slice(0, 300)); }
  console.log(`${n - malos}/${n}`); if (malos) process.exit(1); console.log('OK s99-delicado'); process.exit(0);
});
