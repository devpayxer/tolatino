// 24 dic · Fusionar dos cuentas no deja dinero atrás: con saldo de repartidor, un pago en camino, un ajuste, un premio, un Mandao de cada semana, una retención, una devolución o un reclamo
// sin resolver, la hoja de Colas dice QUÉ falta (cada cosa por separado) y el servidor no fusiona; lo que nace mientras se aplica, tampoco se cuela; con todo en cero, se fusiona. Una cuenta ya
// fusionada con algo atrás sale en Colas (Todas y Cambios sensibles) y deja de salir al resolverlo; quien solo ve otra ciudad no la ve.
// Precondiciones propias: cuentas nuevas (teléfonos 555 libres), Beto del equipo (equipo()). Las filas de dinero se ponen a mano (sin disparadores) y se quitan al final. Nada depende de otra prueba.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium } = require('playwright'); const { execSync, spawn } = require('child_process');
const { entrarComo, telLibre, equipo } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT, ADM = '5705550199', BETO = '5705550188';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -v ON_ERROR_STOP=1 -U tolatino -d tolatino -At`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const sinDisp = (q) => sql(`begin; set local session_replication_role = 'replica'; ${q}; commit;`);
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const uid = (t) => sql(`select id from users where phone = '+1${t}'`);
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const espera = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const contiene = (p, x) => espera(async () => (await texto(p)).toLowerCase().includes(x.toLowerCase()));
const t = (p, x) => p.getByText(x, { exact: true }).last();
const RUN = Date.now().toString(36), TAG = `[fusd ${RUN}]`, NOM = `Vieja${RUN.slice(-5)}`, NUM = 9_000_000_000 + (Date.now() % 900_000_000);
const shot = (p, nom) => p.screenshot({ path: OUT + `fusd-${nom}.png`, fullPage: true });

(async () => {
  equipo(BETO);
  const ADMID = uid(ADM), V = telLibre(), Q = telLibre();
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${V}', now(), '${NOM}', 'Atrás', 'hzl', true), ('+1${Q}', now(), 'Rosa', 'Nueva', 'hzl', true)`);
  const U = uid(V), H = uid(Q), OP = sql(`select id from operations order by id limit 1`), NEG = sql(`select id from businesses where status <> 'merged' order by id limit 1`);
  // [lo que dice la hoja, cómo se pone, cómo se quita]
  const cobro = (id, st, quien) => `insert into leg_charges (id, leg_id, kind, city_id, payer_user, driver_user, amount_cents, driver_cents, platform_cents, transfer_group, idem_key, status, quote_id, pi, captured_at) overriding system value
    values (${id}, ${id}, 'leg', 'hzl', ${quien === 'paga' ? `'${U}', '${ADMID}'` : `'${ADMID}', '${U}'`}, 900, 700, 200, 'leg-${id}', 'fusd-${RUN}-${id}', '${st}', 1, 'pi_fusd_${RUN}_${id}', now())`;
  const gw = (id, de, st) => `insert into gateway_refunds (id, review_id, subject_kind, subject_id, medio, plataforma, stripe_id, amount_cents, idem_key, status, city_id) overriding system value values (${id}, 1, '${de}', ${id}, 'refund', true, 'pi_fusd_${RUN}_${id}', 900, 'fusd-${RUN}-g${id}', '${st}', 'hzl')`;
  const cobroSolo = (id) => `insert into offsession_charges (id, kind, ref_id, purpose, business_id, city_id, payer_user_id, amount_cents, pm, idem_key, status) overriding system value values (${id}, 'renta', '${id}', 'prueba', '${NEG}', 'hzl', '${U}', 900, 'pm_fusd', 'fusd-${RUN}-o${id}', 'done')`;
  const patDev = (id, st) => `insert into sponsorship_payments (id, kind, ref_id, business_id, city_id, payer_user_id, amount_cents, pi, idem_key, reason) overriding system value values (${id}, 'negocio', ${id}, '${NEG}', 'hzl', '${U}', 900, 'pi_fusd_${RUN}_${id}', 'fusd-${RUN}-sp${id}', 'compra');
    insert into sponsorship_refunds (id, kind, ref_id, payment_id, business_id, city_id, pi, amount_cents, idem_key, status) overriding system value values (${id}, 'negocio', ${id}, ${id}, '${NEG}', 'hzl', 'pi_fusd_${RUN}_${id}', 300, 'fusd-${RUN}-sr${id}', '${st}')`;
  const quitaPat = (id) => `delete from money_alerts where subject_id = 'sponsorship_refunds:${id}'; delete from sponsorship_refunds where id = ${id}; delete from sponsorship_payments where id = ${id}`;
  const PM = `pm_sim_visa_fusd${RUN}`, PM2 = `pm_sim_visa_fusdq${RUN}`, PLAN = 'Un plan que se cobra cada mes con su tarjeta', RENTA = 'Una renta sin cerrar que se cobra a su tarjeta', EVENTO = 'Un evento con comida al que le falta un pago';
  const ITEM = sql(`select id from items where business_id = '${NEG}' order by id limit 1`) || sql(`select id from items order by id limit 1`);
  const plan = (id, { st = 'active', hasta = 'null', razon = 'null', de = U } = {}) => `insert into plan_subscriptions (id, operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_charge_on, status, paused_until, pause_reason, payment_method, fail_count)
    overriding system value values (${id}, ${id}, '${NEG}', '${de}', 'hzl', ${ITEM}, 4500, 2, 1, 600, 5, current_date, current_date + 20, '${st}', ${hasta}, ${razon}, '${PM}', ${st === 'paused' && hasta === 'null' && razon === 'null' ? 3 : 0})`;
  const quitaPlan = (id) => `delete from plan_subscriptions where id = ${id}`, quitaRenta = (id) => `delete from rentals where id = ${id}`;
  const renta = (id, st, tarde = 'null', de = U) => `insert into rentals (id, operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, status, payment_method, late_status, late_asked_cents) overriding system value
    values (${id}, ${id}, '${NEG}', '${de}', 'hzl', ${ITEM}, '{"es":"Taladro","en":"Drill"}', 2500, 0, 1, 2500, current_date, current_date + 1, now() + interval '2 days', '${st}', '${PM}', ${tarde}, ${tarde === 'null' ? 0 : 500})`;
  sinDisp(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, status, simulated) values ('${U}', '${PM}', 'visa', '4242', '12/30', 'active', true), ('${H}', '${PM2}', 'visa', '1111', '12/30', 'active', true)`);
  const C = [
    ['Saldo de repartidor sin pagar', `insert into driver_balances (user_id, city_id, balance_cents) values ('${U}', 'hzl', 2500)`, `delete from driver_balances where user_id = '${U}'`],
    ['Saldo de repartidor sin pagar', cobro(NUM, 'captured', 'reparte'), `delete from leg_charges where id = ${NUM}`],
    ['Un pago de repartidor en camino', `insert into driver_payouts (user_id, city_id, kind, amount_cents, stripe_account_id, idempotency_key, status) values ('${U}', 'hzl', 'instant', 1000, 'acct_fusd', 'fusd-${RUN}', 'in_transit')`, `delete from driver_payouts where user_id = '${U}'`],
    ['Un ajuste de su saldo', `insert into driver_adjust_requests (user_id, city_id, amount_cents, note, idempotency_key, requested_by) values ('${U}', 'hzl', 500, 'Prueba', 'fusd-${RUN}', '${ADMID}')`, `delete from driver_adjust_requests where user_id = '${U}'`],
    ['Un premio por recomendar un negocio', `insert into business_referrals (promoter_user_id, code, business_id, city_id, status, reward_cents) values ('${U}', 'FUSD', 'fusd-${RUN}', 'hzl', 'calificado', 2000)`, `delete from business_referrals where promoter_user_id = '${U}'`],
    ['Un Mandao de cada semana sin terminar', `insert into mandao_recurrences (city_id, user_id, source_operation_id, weekday, window_start, window_end, status) values ('hzl', '${U}', ${OP}, 1, '10:00', '11:00', 'paused')`, `delete from mandao_recurrences where user_id = '${U}'`],
    ['Dinero retenido en su tarjeta', `insert into payments (operation_id, user_id, business_id, amount_cents, status, seq) values (${OP}, '${U}', '${NEG}', 1500, 'held', 499)`, `delete from payments where user_id = '${U}'`],
    ['Una devolución sin terminar', `${cobro(NUM + 1, 'captured', 'paga')}; insert into leg_charge_refunds (charge_id, city_id, amount_cents, reason, idem_key, status) values (${NUM + 1}, 'hzl', 100, 'Prueba', 'fusd-${RUN}', 'pending')`, `delete from leg_charge_refunds where charge_id = ${NUM + 1}; delete from leg_charges where id = ${NUM + 1}`],
    ['Un reclamo abierto', `insert into delivery_incidents (driver_user, city_id, kind, note) values ('${U}', 'hzl', 'otro', '{"es":"Prueba","en":"Test"}')`, `delete from delivery_incidents where driver_user = '${U}'`],
    ['Un reclamo abierto', `insert into delivery_late_steps (operation_id, business_id, city_id, assignment_id, driver_id, driver_user, cash_cents) values (${OP}, '${NEG}', 'hzl', ${NUM}, ${NUM}, '${U}', 2300)`, `delete from delivery_late_steps where driver_user = '${U}'`],
    ['La garantía de una mesa sin cerrar', `insert into reservation_guarantees (operation_id, city_id, business_id, user_id, per_person_cents, party_size, amount_cents, cancel_free_h, free_until, pm, terms) values (${NUM}, 'hzl', '${NEG}', '${U}', 1000, 2, 2000, 24, now(), 'pm_fusd_${RUN}', '{}')`, `delete from reservation_guarantees where user_id = '${U}'`],
    // 24 dic (S-113) · Lo que vuelve porque un cobro salió de más, buscado por quien pagó: en camino, rechazado con su alerta abierta, y el de soporte.
    ['Una devolución sin terminar', `${gw(NUM + 2, 'offsession_charges', 'pending')}; ${cobroSolo(NUM + 2)}`, `delete from gateway_refunds where id = ${NUM + 2}; delete from offsession_charges where id = ${NUM + 2}`],
    ['Una devolución sin terminar', `${gw(NUM + 3, 'offsession_charges', 'failed')}; ${cobroSolo(NUM + 3)}; insert into money_alerts (kind, subject_id) values ('extra_refund_stuck', '${NUM + 3}')`, `delete from money_alerts where subject_id = '${NUM + 3}'; delete from gateway_refunds where id = ${NUM + 3}; delete from offsession_charges where id = ${NUM + 3}`],
    ['Una devolución sin terminar', `${gw(NUM + 4, 'subscription_charges', 'pending')}; insert into subscription_charges (id, business_id, period_start, cycle, amount_cents, pm, payer_user_id, idem_key, status) overriding system value values (${NUM + 4}, '${NEG}', now(), 'month', 900, 'pm_fusd', '${U}', 'fusd-${RUN}-sc', 'done')`, `delete from gateway_refunds where id = ${NUM + 4}; delete from subscription_charges where id = ${NUM + 4}`],
    ['Una devolución sin terminar', `insert into payments (id, operation_id, user_id, business_id, amount_cents, status, seq) overriding system value values (${NUM + 5}, ${OP}, '${U}', '${NEG}', 1500, 'captured', 498); insert into support_refunds (id, case_id, payment_id, idem_key, amount_cents, staff_id, staff_role, cap_cents, status) overriding system value values (${NUM + 5}, 1, ${NUM + 5}, 'tk-' || gen_random_uuid(), 500, '${ADMID}', 'admin', 5000, 'pending')`, `delete from support_refunds where id = ${NUM + 5}; delete from payments where id = ${NUM + 5}`],
    // 24 dic (S-113) · Un patrocinio por quien lo paga, sea o no del equipo del negocio: el que se renueva con su tarjeta, su cobro en camino y lo que se le devuelve.
    ['Un patrocinio que se renueva con su tarjeta', `insert into sponsorships (id, business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew) overriding system value values (${NUM + 6}, '${NEG}', (select id from categories order by id limit 1), 'hzl', now(), now() + interval '20 days', 'month', 'activo', 900, '${U}', 'pm_fusd', true)`, `delete from sponsorships where id = ${NUM + 6}`],
    ['Un patrocinio que se renueva con su tarjeta', `insert into event_sponsorships (id, event_id, business_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew) overriding system value values (${NUM + 7}, (select id from events order by id limit 1), '${NEG}', 'hzl', now() + interval '2 days', now() + interval '9 days', 'week', 'reservado', 900, '${U}', 'pm_fusd', true)`, `delete from event_sponsorships where id = ${NUM + 7}`],
    ['Un cobro de una renta, de un plan, de un patrocinio o de una comida por semana en camino', cobroSolo(NUM + 8).replace("'renta'", "'patrocinio_negocio'").replace("'done'", "'pending'"), `delete from offsession_charges where id = ${NUM + 8}`],
    ['Una devolución sin terminar', patDev(NUM + 9, 'pending'), quitaPat(NUM + 9)],
    ['Una devolución sin terminar', `${patDev(NUM + 10, 'failed')}; insert into money_alerts (kind, subject_id) values ('refund_stuck', 'sponsorship_refunds:${NUM + 10}')`, quitaPat(NUM + 10)],
    // 24 dic (S-82) · Un cobro que el equipo tiene que decidir y que solo quedó en su alerta (cerrada deja de contar: purga-devolucion).
    ['Una devolución sin terminar', `insert into payments (id, operation_id, user_id, business_id, amount_cents, status, seq) overriding system value values (${NUM + 11}, ${OP}, '${U}', '${NEG}', 1500, 'captured', 497); insert into money_alerts (kind, subject_id, detail) values ('refund_stuck', 'revisada:${NUM + 11}', '{"es":"Prueba","en":"Test"}')`, `delete from money_alerts where subject_id = 'revisada:${NUM + 11}'; delete from payments where id = ${NUM + 11}`],
    // 25 dic · Lo que se cobra después con la tarjeta guardada: un plan activo o en una pausa que termina sola, y una renta apartada, en la calle o devuelta sin cerrar.
    [PLAN, plan(NUM + 12), quitaPlan(NUM + 12)],
    [PLAN, plan(NUM + 13, { st: 'paused', hasta: 'current_date + 20' }), quitaPlan(NUM + 13)],
    [PLAN, plan(NUM + 14, { st: 'paused', razon: "'servicio'" }), quitaPlan(NUM + 14)],
    // 28 dic · La comida por semana sin terminar (al día, en pausa o detenida), y su cobro en camino aunque el plan ya terminó.
    ...['activo', 'pausa', 'detenido'].map((st, i) => ['Un plan de comida por semana sin terminar', `insert into semana_clientes (plan_id, business_id, city_id, user_id, dias, pm, estado, pausa_hasta) values (${NUM + 18 + i}, '${NEG}', 'hzl', '${U}', 5, 'pm_fusd', '${st}', ${st === 'pausa' ? 'current_date + 20' : 'null'})`, `delete from semana_clientes where plan_id = ${NUM + 18 + i} and user_id = '${U}'`]),
    ['Un cobro de una renta, de un plan, de un patrocinio o de una comida por semana en camino', cobroSolo(NUM + 21).replace("'renta'", "'semana'").replace("'done'", "'pending'"), `delete from offsession_charges where id = ${NUM + 21}`],
    // 31 dic · Un evento con comida con el resto por cobrar o que falló, el chef de cada semana (al día o en pausa), y los cobros en camino de un evento y de una mesa.
    ...['por_cobrar', 'fallo'].map((st, i) => [EVENTO, `insert into operations (id, number, kind, city_id, business_id, user_id, status, pay_mode, client_key, details, subtotal_cents, total_cents) overriding system value values (${NUM + 22 + i}, 'EP-F${NUM + 22 + i}', 'private_event', 'hzl', '${NEG}', '${U}', 'confirmed', 'app', gen_random_uuid(), '{}', 5000, 5000);
      insert into catering_eventos (operation_id, business_id, city_id, clase, modo, zona, estado_lugar, resto, plazo_dias, plazo_at, pm, autorizo_at, resto_hasta) values (${NUM + 22 + i}, '${NEG}', 'hzl', 'catering', 'bandeja', '18201', 'PA', '${st}', 3, now() + interval '1 day', 'pm_fusd', now(), ${st === 'fallo' ? "now() + interval '2 days'" : 'null'})`, `delete from catering_eventos where operation_id = ${NUM + 22 + i}; delete from operations where id = ${NUM + 22 + i}`]),
    ...['activo', 'pausa'].map((st, i) => [EVENTO, `insert into chef_semanas (origen_id, propuesta_id, user_id, business_id, city_id, total_cents, pm, estado, motivo) values (${NUM + 24 + i}, ${NUM + 24 + i}, '${U}', '${NEG}', 'hzl', 5000, 'pm_fusd', '${st}', ${st === 'pausa' ? "'persona'" : 'null'})`, `delete from chef_semanas where origen_id = ${NUM + 24 + i}`]),
    ...['catering', 'mesa_qr'].map((k, i) => ['Un cobro de una renta, de un plan, de un patrocinio o de una comida por semana en camino', cobroSolo(NUM + 26 + i).replace("'renta'", `'${k}'`).replace("'done'", "'pending'"), `delete from offsession_charges where id = ${NUM + 26 + i}`]),
    [RENTA, renta(NUM + 15, 'held'), quitaRenta(NUM + 15)], [RENTA, renta(NUM + 16, 'out'), quitaRenta(NUM + 16)], [RENTA, renta(NUM + 17, 'back', "'accepted'"), quitaRenta(NUM + 17)],
  ];
  const limpiar = () => { for (const [, , q] of C) try { sinDisp(q); } catch (e) { console.log('  (limpiar)', String(e.stderr ?? e).slice(0, 160)); } };
  const b = await chromium.launch();
  try {
    const tel = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), pt = await tel.newPage(); await entrarComo(pt, BETO);
    const esc = await b.newContext({ viewport: { width: 1360, height: 900 } }), pe = await esc.newPage(); await entrarComo(pe, BETO);
    sql(`insert into sensitive_changes (type, target_kind, target_id, city_id, payload, requested_by, reason) values ('mergeUser', 'user', '${U}', 'hzl', jsonb_build_object('into', '${H}'), '${ADMID}', 'Prueba ${TAG}')`);
    sql(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) select 'cambio', 'sensitive_change', id::text, 'hzl', 'normal' from sensitive_changes where target_id = '${U}'`);
    await pt.goto(B + '/admin/colas?cola=cambio'); await pt.locator(`text=/Fusionar cuentas · ${NOM}/`).first().click(); await pt.waitForURL(/caso=/); const URLC = pt.url();

    console.log('1 · La hoja dice qué falta, cada cosa por separado');
    for (const [frase, pone, quita] of C) {
      sinDisp(pone); await pt.goto(URLC); await contiene(pt, 'Se mueve a la cuenta que queda');
      const x = await texto(pt), otras = [...new Set(C.map((y) => y[0]))].filter((y) => y !== frase && x.includes(y));
      ok(x.includes(frase) && /FALTA RESOLVER ANTES DE FUSIONAR/i.test(x) && !otras.length, `«${frase}», y nada más${otras.length ? ` (también: ${otras})` : ''}`);
      sinDisp(quita);
    }

    console.log('2 · Con algo pendiente, el servidor no fusiona');
    for (const [, pone] of C) sinDisp(pone);
    const aplicar = async (p) => { await p.goto(URLC); await t(p, 'Aplicar cambio').click(); await p.locator('textarea').last().fill(`Prueba ${TAG}`); await t(p, 'Aplicar').click(); };
    await pt.goto(URLC); await contiene(pt, 'Un reclamo abierto'); await shot(pt, 'falta-390'); await pe.goto(URLC); await contiene(pe, 'Un reclamo abierto'); await shot(pe, 'falta-1360');
    await aplicar(pe); ok(await contiene(pe, 'No se pueden unir todavía.') && (await texto(pe)).includes('Saldo de repartidor sin pagar'), 'lo dice al aplicar');
    ok(sql(`select status from users where id = '${U}'`) === 'active' && sql(`select count(*) from account_merges where from_user_id = '${U}'`) === '0', 'la cuenta sigue activa y no hay fusión');
    const dile = await texto(pe); await pe.goto(URLC); await contiene(pe, PLAN); const hoja = await texto(pe);
    ok(/abre tu plan y toca Cancelar el plan/.test(dile) && /toca Ya no la necesito, o pídele al negocio que la cancele/.test(hoja) && /si tu chef va cada semana, termina el plan/.test(hoja) && hoja.includes('Dile lo que arriba dice «Dile» solo si escribe con la cuenta que se va') && hoja.includes('No se pueden unir ahora; escríbenos'), 'y trae qué decirle a la persona del plan y de la renta');
    limpiar();

    console.log('3 · Lo que nace mientras se aplica no se cuela');
    // La otra sesión toma la cuenta como la toma una llave foránea (for key share), escribe el saldo y tarda en confirmar.
    const otra = spawn('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-At'], { stdio: ['pipe', 'pipe', 'ignore'] });
    const lista = new Promise((r) => otra.stdout.on('data', (d) => { if (String(d).includes('PUESTO')) r(); })), fin = new Promise((r) => otra.on('close', r));
    otra.stdin.end(`begin; set local session_replication_role = 'replica'; select 1 from users where id = '${U}' for key share; ${C[0][1]}; select 'PUESTO'; select pg_sleep(8); commit;\n`);
    await lista; await aplicar(pe); await fin;
    ok(await contiene(pe, 'Saldo de repartidor sin pagar') && sql(`select status from users where id = '${U}'`) === 'active', 'espera a la otra escritura, ve el saldo y no fusiona');
    limpiar();

    console.log('4 · Con todo en cero, se fusiona');
    // El plan que paró el banco no cobra más: no frena, pasa, y en la cuenta que queda la persona pone otra tarjeta.
    const PNUM = `PL-${String(NUM).slice(-7)}`;
    sinDisp(`insert into operations (id, number, kind, city_id, business_id, user_id, status, pay_mode, client_key, details, subtotal_cents, total_cents, service_fee_cents, small_order_fee_cents) overriding system value values (${NUM + 18}, '${PNUM}', 'plan', 'hzl', '${NEG}', '${U}', 'confirmed', 'app', gen_random_uuid(), '{"svc":{"es":"Plan de prueba","en":"Test plan"},"casa":{"dir":"1 Main St, 18201"}}', 4500, 4500, 0, 0); ${plan(NUM + 18, { st: 'paused' })}; ${renta(NUM + 19, 'back')}; update rentals set gap_cents = 100, gap_decided_cents = 0 where id = ${NUM + 19}`); // y una renta devuelta a la que el equipo no le aprobó nada: tampoco frena
    await pe.goto(URLC); await contiene(pe, 'Se mueve a la cuenta que queda'); ok(!/FALTA RESOLVER/i.test(await texto(pe)), 'la hoja ya no pide nada');
    await aplicar(pe); ok(await espera(async () => sql(`select status from users where id = '${U}'`) === 'merged'), 'la cuenta queda fusionada');
    ok(sql(`select user_id::text || status from plan_subscriptions where id = ${NUM + 18}`) === `${H}paused` && sql(`select status from payment_methods where stripe_pm_id = '${PM}'`) === 'active', 'el plan parado por el banco pasó, y la tarjeta se quedó');
    sinDisp(`update plan_subscriptions set status = 'active', fail_count = 0 where id = ${NUM + 18}`); // aunque siga activo y todavía no haya fallado ningún cobro
    const cr = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), pr = await cr.newPage(); await entrarComo(pr, Q); await pr.goto(B + `/plan/${PNUM}`);
    ok(await contiene(pr, 'Elegir otra tarjeta'), 'en la cuenta que queda, su plan pide una tarjeta suya'); await shot(pr, 'plan-queda-390'); sinDisp(`update plan_subscriptions set status = 'paused', pause_reason = null, fail_count = 3 where id = ${NUM + 18}`);

    console.log('5 · Las ya fusionadas con algo atrás, en Colas');
    await pe.goto(B + '/admin/colas?cola=cambio'); await contiene(pe, 'Colas'); ok(!(await texto(pe)).includes(`${NOM} Atrás → Rosa Nueva`), 'sin nada atrás, no sale');
    // Las que se unieron antes con un plan o una renta que sigue con la tarjeta de la que se fue: salen hasta que la persona ponga una suya.
    const sale = async (x) => { await pe.goto(B + '/admin/colas?cola=cambio'); await contiene(pe, 'Colas'); const y = await texto(pe); return y.includes(`${NOM} Atrás → Rosa Nueva`) && y.includes(x); };
    sinDisp(plan(NUM + 12, { de: H })); ok(await sale(PLAN), 'un plan que pasó y sigue con la tarjeta de la que se fue, sale');
    sinDisp(`update plan_subscriptions set payment_method = '${PM2}' where id = ${NUM + 12}`); ok(!(await sale(PLAN)), 'con una tarjeta suya, deja de salir'); sinDisp(quitaPlan(NUM + 12));
    sinDisp(renta(NUM + 15, 'out', 'null', H)); ok(await sale(RENTA), 'y una renta, igual'); sinDisp(quitaRenta(NUM + 15));
    sinDisp(C[0][1]); sinDisp(C[8][1]);
    for (const [p, nom] of [[pt, '390'], [pe, '1360']]) { await p.goto(B + '/admin/colas?cola=cambio'); ok(await contiene(p, `${NOM} Atrás → Rosa Nueva`) && /Saldo de repartidor sin pagar · Un reclamo abierto/.test(await texto(p)), `sale con lo que falta (${nom})`); await shot(p, `atras-${nom}`); }
    await pe.goto(B + '/admin/colas'); ok(await contiene(pe, `${NOM} Atrás → Rosa Nueva`), 'y también en «Todas»');
    await pe.getByText(`${NOM} Atrás → Rosa Nueva`).first().click(); ok(await espera(async () => pe.url().includes(`/admin/usuarios/${U}`)), 'tocarla abre su ficha');
    sql(`update users set home_city_id = 'scr' where id = '${U}' and exists (select 1 from cities where id = 'scr')`);
    const M = uid(BETO), antes = sql(`select cities::text from staff_members where user_id = '${M}'`);
    if (sql(`select home_city_id from users where id = '${U}'`) === 'scr') {
      sql(`update staff_members set cities = '{hzl}' where user_id = '${M}'`);
      try { await pe.goto(B + '/admin/colas?cola=cambio'); await contiene(pe, 'Colas'); ok(!(await texto(pe)).includes(`${NOM} Atrás`), 'quien solo ve otra ciudad no la ve'); } finally { sql(`update staff_members set cities = '${antes}' where user_id = '${M}'`); }
    } else throw new Error('no hay otra ciudad con la que probar el rol');
    limpiar(); await pe.goto(B + '/admin/colas?cola=cambio'); await contiene(pe, 'Colas'); ok(!(await texto(pe)).includes(`${NOM} Atrás`), 'al resolverlo deja de salir');
    console.log(`\n${n} comprobaciones en verde`);
  } finally {
    limpiar(); await b.close();
    sinDisp(`delete from plan_subscriptions where id = ${NUM + 18}; delete from rentals where id = ${NUM + 19}; delete from operations where id = ${NUM + 18}; delete from payment_methods where stripe_pm_id in ('${PM}', '${PM2}')`);
    sinDisp(`update queue_items set status = 'decided' where queue = 'cambio' and status = 'open' and subject_id in (select id::text from sensitive_changes where target_id = '${U}')`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
