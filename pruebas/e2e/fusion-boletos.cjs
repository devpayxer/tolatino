// 23 dic · ADM-17 y ADM-18 · Fusionar dos cuentas se lleva lo pagado y lo vivo: un boleto COMPRADO de verdad (simulador de pagos), su RSVP, un boleto enviado que nadie recibió, su lista de
// espera y un cupón canjeado pasan a la cuenta que queda; con QR NUEVO (el anterior ya no entra), el mismo nombre escrito, y entra UNA vez; un boleto anulado y la tarjeta se quedan; el RSVP repetido suelta su lugar. Antes, quien aprueba ve
// las dos cuentas y «Se mueve / Se queda» (y sin usr:ver no se prueba aquí: Ana y Beto lo tienen). Una orden sin boletos en esta cuenta no dice «¡Listo, vas!». Un Mandao programado frena.
// ADM-16: la nota de Usuarios 360° dice «Pedido de fusión», no «de borrado». ADM-15: el aforo del día en 0 dice «sin límite».
// Precondiciones propias: cuentas nuevas (teléfonos 555 libres), Beto del equipo (equipo()), sus eventos en La Terraza (cancelados al final). Nada depende de otra prueba.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium } = require('playwright'); const { execSync } = require('child_process'); const crypto = require('crypto');
const jsQR = require(ENT.rec('jsqr/package/dist/jsQR.js'));
const { entrarComo, telLibre, equipo } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT, NEG = 'la-terraza-night', ADM = '5705550199', BETO = '5705550188', TERRAZA = '5705550366';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const uid = (t) => sql(`select id from users where phone = '+1${t}'`);
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const espera = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const contiene = (p, x) => espera(async () => (await texto(p)).toLowerCase().includes(x.toLowerCase()));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { let x = null; await espera(async () => !!(x = await vis(l))); if (!x) throw new Error('no visible: ' + l); await x.click(); };
const t = (p, x) => p.getByText(x, { exact: true }).last();
const confirmar = async (a, { motivo, cta }) => { await a.locator('textarea').last().fill(motivo); await t(a, cta).click(); };
const RUN = Date.now().toString(36), TAG = `[fusb ${RUN}]`;
const ctxTel = (b) => b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const ctxDesk = (b) => b.newContext({ viewport: { width: 1360, height: 900 } });
const shot = (p, nom) => p.screenshot({ path: OUT + `fusb-${nom}.png`, fullPage: true });
// El QR del SVG (TicketQR) → jsQR, como en evt6c.
async function leerQR(p, sel) {
  const d = await p.evaluate((s) => { const el = document.querySelector(s), svg = el && el.querySelector('svg[role="img"]'), path = svg && svg.querySelector('path'); return path ? { d: path.getAttribute('d'), vb: svg.getAttribute('viewBox') } : null; }, sel);
  if (!d) return null;
  const sz = Number(d.vb.split(' ')[2]), sc = 6, N = sz * sc, px = new Uint8ClampedArray(N * N * 4).fill(255);
  for (const m of d.d.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) for (let a = 0; a < sc; a++) for (let b = 0; b < sc; b++) { const i = ((+m[2] * sc + a) * N + (+m[1] * sc + b)) * 4; px[i] = px[i + 1] = px[i + 2] = 0; }
  const r = jsQR(px, N, N); return r ? r.data : null;
}

(async () => {
  equipo(BETO);
  const ADMID = uid(ADM), DUE = uid(TERRAZA), EVS = `(select id from events where title->>'es' like '%[fusb %')`;
  const limpiar = () => {
    sql(`update door_sessions set ended_at = now(), ended_by = 'system' where ended_at is null and event_id in ${EVS}`);
    sql(`update ticket_transfers set status = 'cancelled', ended_at = now() where status = 'pending' and event_date_id in (select id from event_dates where event_id in ${EVS})`);
    sql(`update tickets set status = 'void', void_reason = 'prueba' where status in ('valid', 'used') and event_id in ${EVS}`);
    sql(`update rsvps set status = 'cancelled' where status = 'going' and event_id in ${EVS}`);
    sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where status <> 'cancelled' and id in ${EVS}`);
    sql(`update coupons set status = 'ended', ended_by = 'admin', ended_reason = 'prueba', ended_at = now() where title->>'es' like '%[fusb %' and status <> 'ended'`);
  };
  limpiar();
  // Un evento de La Terraza que empieza en 1 h (la puerta ya se puede abrir).
  const evento = (titulo, entry) => {
    const tk = entry === 'tickets' ? JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 20, off: false }]) : '[]';
    const id = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, rsvp_capacity, party_max)
      values ('', 'hzl', '${NEG}', 'noche', '{"es":"${titulo} ${TAG}","en":"${titulo} ${TAG}"}', (now() at time zone 'America/New_York')::date, 1200, 1380, '${entry}', 'live', now(), now(), '${ADMID}', 0, '${ADMID}', 0, '${tk}'::jsonb, '[]'::jsonb, 0, 4) returning id`).split('\n')[0];
    sql(`select evt_sincronizar_fechas(${id})`);
    sql(`update event_dates set starts_at = now() + interval '60 minutes', doors_at = now() + interval '60 minutes', ends_at = now() + interval '4 hours' where event_id = ${id}`);
    return { id, f: sql(`select id from event_dates where event_id = ${id}`), slug: sql(`select slug from events where id = ${id}`) };
  };
  const V = telLibre(), Q = telLibre(), W = telLibre(), Z = telLibre();
  const b = await chromium.launch();
  try {
    // ── 0 · La cuenta que se va compra de verdad ──
    console.log('0 · La cuenta que se va: compra, RSVP, envío, espera y cupón');
    const cv = await ctxTel(b), pv = await cv.newPage(); await entrarComo(pv, V, { nombre: 'Rosa', apellido: 'Vieja' });
    const cq = await ctxTel(b), pq = await cq.newPage(); await entrarComo(pq, Q, { nombre: 'Rosa', apellido: 'Nueva' });
    const UV = uid(V), UQ = uid(Q);
    sql(`update users set home_city_id = 'hzl', is_test = true where id in ('${UV}', '${UQ}')`);
    sql(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated) values ('${UV}', 'pm_sim_visa_4242_${crypto.createHash('md5').update(V + RUN).digest('hex').slice(0, 8)}', 'visa', '4242', '12/30', true, 'active', true)`);
    const E = evento('Boletos', 'tickets'), E2 = evento('Lugares', 'rsvp'), E3 = evento('Espera', 'tickets');
    const TT = sql(`select id from ticket_types where event_id = ${E.id} and cfg_key = 'gen'`);
    await pv.goto(B + `/eventos/${E.slug}?fecha=${E.f}`); await clic(pv.locator('button, [role="button"]', { hasText: /^Boletos$/ })); await pv.waitForURL(/\/boletos\?fecha=/);
    for (let i = 0; i < 3; i++) await clic(pv.locator(`[data-tipo="${TT}"] >> text="+"`));
    await clic(pv.locator('button, [role="button"]', { hasText: 'Continuar' })); await pv.waitForURL(/\/eventos\/pagar\//);
    await clic(pv.locator('button, [role="button"]', { hasText: /^Pagar \$/ })); await pv.waitForURL(/\/eventos\/orden\/B-/, { timeout: 20000 });
    const ORD = pv.url().split('/').pop();
    const [T1, T2, T3] = sql(`select string_agg(id::text, ',' order by id) from tickets where operation_id = (select id from operations where number = '${ORD}')`).split(',');
    const C1 = sql(`select code from tickets where id = ${T1}`);
    ok(await contiene(pv, '¡Listo, vas!') && !!T3, 'compra 3 boletos con la tarjeta del simulador: «¡Listo, vas!»');
    const QR0 = await leerQR(pv, `[data-boleto="${C1}"]`); ok(/^TL1\./.test(QR0 ?? ''), 'el QR del primer boleto se lee');
    sql(`update tickets set holder_name = 'Rosa en la puerta' where id = ${T1}`);
    // El segundo lo tiene enviado (nadie lo recibió); el tercero está anulado.
    sql(`insert into ticket_transfers (ticket_id, operation_id, event_date_id, city_id, from_user_id, to_phone_enc, to_phone_hash, to_last2, claim_hash, expires_at) select id, operation_id, event_date_id, city_id, '${UV}', '\\x00'::bytea, repeat('a', 64), '00', md5('${RUN}') || md5('x${RUN}'), now() + interval '50 minutes' from tickets where id = ${T2}`);
    sql(`update tickets set status = 'void', void_reason = 'prueba' where id = ${T3}`);
    sql(`insert into rsvps (event_id, event_date_id, user_id, party, status) values (${E2.id}, ${E2.f}, '${UV}', 2, 'going'), (${E2.id}, ${E2.f}, '${UQ}', 1, 'going')`);
    sql(`update ticket_stock set sold_n = quantity where event_date_id = ${E3.f}`); // agotado: la espera no recibe una oferta a mitad de la prueba
    const WL = sql(`insert into waitlist (event_date_id, event_id, city_id, user_id, party) select id, event_id, city_id, '${UV}', 1 from event_dates where id = ${E3.f} returning id`).split('\n')[0];
    const CP = sql(`insert into coupons (business_id, city_id, kind, title, cost_coins, monthly_stock, valid_days, status) values ('${NEG}', 'hzl', 'coins', '{"es":"Entrada ${TAG}","en":"Entry ${TAG}"}', 80, 10, 30, 'live') returning id`).split('\n')[0];
    sql(`select mon_bienvenida('${UV}')`); sql(`select mon_ajustar('${UV}', 300, '${ADMID}', 'Prueba ${TAG}')`);
    const CJ = sql(`select canje from cup_canjear('${UV}', ${CP})`);
    ok(sql(`select status from coupon_redemptions where id = ${CJ}`) === 'issued', 'tiene un RSVP (la otra cuenta también), una espera, un boleto enviado y un cupón sin usar');

    // La cuenta que queda ya tenía un boleto del MISMO evento; el tope por persona (3) ya está lleno entre las dos.
    const OQ = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, confirmed_at, client_key, is_test, pay_status)
      select 'B-' || nextval('ticket_order_seq'), 'tickets', 'hzl', '${NEG}', '${UQ}', 'confirmed', jsonb_build_object('event_id', '${E.id}', 'event_date_id', '${E.f}'), 1500, 1500, 'app', now(), gen_random_uuid(), true, 'captured' returning id`).split('\n')[0];
    sql(`update ticket_stock set sold_n = sold_n + 1 where ticket_type_id = ${TT} and event_date_id = ${E.f}`);
    const TQ = sql(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, admits, kind, price_cents, fee_cents) values (${E.f}, ${E.id}, 'hzl', ${TT}, ${OQ}, '${UQ}', 1, 'paid', 1500, 175) returning id`).split('\n')[0];
    sql(`update events set max_per_person = 3 where id = ${E.id}`);

    // ── 1 · Se pide, y la nota dice qué se pidió (ADM-16) ──
    console.log('1 · Se pide la fusión');
    const ca = await ctxDesk(b), adm = await ca.newPage(); await entrarComo(adm, ADM);
    await adm.goto(B + `/admin/usuarios/${UV}?tab=privacidad`); await adm.getByText('FUSIONAR CUENTAS').first().waitFor(); await t(adm, 'Fusionar con otra cuenta').click();
    await adm.locator('input[aria-label^="TELÉFONO DE LA OTRA CUENTA"]').fill(Q); await confirmar(adm, { motivo: `Cambió de número ${TAG}`, cta: 'Enviar a la cola' });
    await adm.getByText(/Pedido de fusión en Cambios sensibles/).first().waitFor();
    await adm.goto(B + `/admin/usuarios/${UV}`); ok(await contiene(adm, 'Pedido de fusión con otra cuenta en Cambios sensibles'), 'Usuarios 360° dice «Pedido de fusión con otra cuenta»');
    ok(!(await texto(adm)).includes('Pedido de borrado en Cambios sensibles'), 'y no «Pedido de borrado»');

    // ── 2 · Quien aprueba ve las dos cuentas y qué se mueve (ADM-18) ──
    console.log('2 · La ficha de quien aprueba');
    const cb = await ctxDesk(b), bt = await cb.newPage(); await entrarComo(bt, BETO);
    const abrir = async (p) => { await p.goto(B + '/admin/colas?cola=cambio'); await p.locator('text=/Fusionar cuentas · Rosa Vieja/').first().click(); await p.locator('[data-screen-label="Cambio · las dos cuentas"]').first().waitFor(); };
    await abrir(bt);
    const D = await texto(bt), tel = (x) => `(${x.slice(0, 3)}) ${x.slice(3, 6)}-${x.slice(6)}`;
    ok(D.includes('Rosa Vieja') && D.includes('Rosa Nueva') && D.includes(tel(V)) && D.includes(tel(Q)), 'las dos cuentas, cada una con su nombre y su teléfono');
    ok(/Se va: ya no podrá entrar/.test(D) && /Queda · /.test(D) && (D.match(/Hazleton · alta/g) ?? []).length >= 2, 'cuál se va y cuál queda, con su ciudad y su fecha de alta');
    ok(/SE MUEVE A LA CUENTA QUE QUEDA/i.test(D) && /BOLETOS DE EVENTOS QUE NO HAN PASADO/i.test(D) && /CUPONES CANJEADOS SIN USAR/i.test(D) && /BOLETOS ENVIADOS QUE NADIE HA RECIBIDO/i.test(D), '«Se mueve»: boletos, el enviado y el cupón');
    ok(/SE QUEDA EN LA CUENTA QUE SE VA/i.test(D) && /TARJETAS GUARDADAS/i.test(D) && /MONEDAS/i.test(D), '«Se queda»: la tarjeta y las monedas');
    await shot(bt, 'aprobar-1360');
    { const cm = await ctxTel(b), pm = await cm.newPage(); await entrarComo(pm, BETO); await abrir(pm); await shot(pm, 'aprobar-390'); await cm.close(); }

    // ── 3 · Se aplica ──
    console.log('3 · Se aplica');
    await t(bt, 'Aplicar cambio').click(); await confirmar(bt, { motivo: `Confirmado con la persona ${TAG}`, cta: 'Aplicar' }); await bt.getByText(/Las cuentas quedaron fusionadas/).first().waitFor();
    ok(sql(`select status || '|' || merged_into from users where id = '${UV}'`) === `merged|${UQ}`, 'la cuenta quedó fusionada');
    ok(sql(`select string_agg(holder_user_id::text, ',' order by id) from tickets where id in (${T1}, ${T2}, ${T3})`) === `${UQ},${UQ},${UV}`, 'los dos boletos vivos pasan; el anulado se queda');
    ok(sql(`select string_agg(qr_ver::text || ':' || status, ',' order by id) from tickets where id in (${T1}, ${T2})`) === '2:valid,1:valid', 'el QR del boleto que entra es nuevo; el enviado no cambia');
    ok(sql(`select holder_name from tickets where id = ${T1}`) === 'Rosa en la puerta', 'el nombre escrito en el boleto no cambia');
    ok(sql(`select holder_user_id || '|' || qr_ver || '|' || status from tickets where id = ${TQ}`) === `${UQ}|1|valid`, 'el boleto que ya tenía del mismo evento también queda, sin tocarse');
    ok(sql(`select count(*) from notifications where user_id = '${UQ}' and tpl = 'cuenta_fusionada' and body like '%QR nuevo%'`) === '1', 'le llega el aviso «Juntamos tus dos cuentas», con el QR nuevo');
    ok(sql(`select after->>'boletos' from audit_entries where action = 'usuario.fusionar' and target_id = '${UV}' order by id desc limit 1`) === '2', 'la auditoría dice cuántos boletos pasaron');
    ok(sql(`select user_id from operations where number = '${ORD}'`) === UQ, 'su orden pasa con ellos');
    ok(sql(`select from_user_id || '|' || status from ticket_transfers where ticket_id = ${T2}`) === `${UQ}|pending`, 'el envío sigue en camino y ahora lo puede deshacer la cuenta que queda');
    ok(sql(`select count(*) from ticket_log where kind = 'fusion' and ticket_id in (${T1}, ${T2})`) === '2', 'la historia de cada boleto dice por qué cambió de cuenta');
    ok(sql(`select user_id || '|' || status from waitlist where id = ${WL}`) === `${UQ}|waiting`, 'su lugar en la lista de espera pasa');
    ok(sql(`select user_id || '|' || status from coupon_redemptions where id = ${CJ}`) === `${UQ}|issued`, 'el cupón sin usar pasa');
    ok(sql(`select string_agg(user_id || ':' || status || ':' || party, ',' order by status) from rsvps where event_date_id = ${E2.f}`) === `${UV}:cancelled:2,${UQ}:going:1`, 'el RSVP repetido suelta su lugar: una persona, un lugar');
    ok(sql(`select count(*) from payment_methods where user_id = '${UV}' and status = 'active'`) === '1' && sql(`select count(*) from payment_methods where user_id = '${UQ}'`) === '0', 'la tarjeta no pasa');
    ok(sql(`select (tables ? 'tickets.holder_user_id')::text || '|' || (tables ? 'coupon_redemptions.user_id')::text || '|' || (stayed ? 'rsvps.user_id')::text from account_merges where from_user_id = '${UV}'`) === 'true|true|true', 'account_merges lo anota');

    // ── 4 · La cuenta que queda entra al evento, una vez ──
    console.log('4 · El boleto en la cuenta que queda');
    await pq.goto(B + `/eventos/orden/${ORD}`); ok(await contiene(pq, '¡Listo, vas!'), 'abre la orden: «¡Listo, vas!»');
    const QR1 = await leerQR(pq, `[data-boleto="${C1}"]`);
    ok(/^TL1\./.test(QR1 ?? '') && QR1 !== QR0, 'el QR es nuevo'); await shot(pq, 'orden-390');
    await pq.goto(B + '/cuenta/boletos'); ok(await contiene(pq, 'Boletos ' + TAG), 'Mi cuenta › Boletos lo muestra');
    await pv.goto(B + `/eventos/orden/${ORD}`).catch(() => undefined); ok(await leerQR(pv, `[data-boleto="${C1}"]`) === null, 'el teléfono con la sesión vieja ya no muestra el QR');
    await pq.goto(B + `/eventos/${E.slug}/boletos?fecha=${E.f}`); await clic(pq.locator(`[data-tipo="${TT}"] >> text="+"`)).catch(() => undefined);
    ok(await contiene(pq, 'Elige al menos un boleto o una mesa'), 'con el tope por persona lleno entre las dos, ya no compra más');
    const SES = sql(`insert into door_sessions (event_date_id, user_id, member_user_id, door_name) values (${E.f}, '${DUE}', '${DUE}', 'Principal') returning id`).split('\n')[0];
    const entra = (v) => sql(`select result from puerta_entrada('${crypto.randomUUID()}'::uuid, ${SES}, '${DUE}', ${T1}, ${v}, null, 'in', null, null)`);
    ok(entra(1) === 'replaced' && entra(2) === 'valid' && entra(2) === 'already_used', 'en la puerta: el QR viejo no entra; el nuevo entra una vez y la segunda dice «ya entró»');

    // ── 5 · Una orden sin boletos en esta cuenta no promete nada ──
    console.log('5 · Orden sin boletos en esta cuenta');
    const cw = await ctxTel(b), pw = await cw.newPage(); await entrarComo(pw, W, { nombre: 'Sin', apellido: 'Boletos' });
    const N2 = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, confirmed_at, client_key, is_test, pay_status)
      select 'B-' || nextval('ticket_order_seq'), 'tickets', 'hzl', '${NEG}', '${uid(W)}', 'confirmed', jsonb_build_object('event_id', '${E.id}', 'event_date_id', '${E.f}'), 1500, 1500, 'app', now(), gen_random_uuid(), true, 'captured' returning number`).split('\n')[0];
    await pw.goto(B + `/eventos/orden/${N2}`); ok(await contiene(pw, 'Los boletos de esta orden no están en esta cuenta'), 'lo dice y manda a la Ayuda');
    { const x = await texto(pw); ok(!x.includes('¡Listo, vas!') && !x.includes('0/0'), 'sin «¡Listo, vas!» ni 0/0'); } await shot(pw, 'orden-sin-boletos-390');

    // ── 6 · Un Mandao programado frena la fusión ──
    console.log('6 · Lo que frena');
    sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${Z}', now(), 'Con', 'Mandao', 'hzl', true)`);
    const UZ = uid(Z), MO = sql(`select s.operation_id from shipments s join operations o on o.id = s.operation_id where s.business_id is null and o.status in ('pending', 'change_proposed', 'confirmed') order by s.operation_id desc limit 1`);
    if (MO) {
      const antes = sql(`select requested_by from shipments where operation_id = ${MO}`);
      sql(`do $$ begin perform set_config('session_replication_role', 'replica', true); update shipments set requested_by = '${UZ}' where operation_id = ${MO}; end $$`);
      try {
        sql(`insert into sensitive_changes (type, target_kind, target_id, payload, requested_by, reason) values ('mergeUser', 'user', '${UZ}', jsonb_build_object('into', '${UQ}'), '${ADMID}', 'Prueba ${TAG}')`);
        sql(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) select 'cambio', 'sensitive_change', id::text, 'hzl', 'normal' from sensitive_changes where target_id = '${UZ}'`);
        await bt.goto(B + '/admin/colas?cola=cambio'); await bt.locator('text=/Fusionar cuentas · Con Mandao/').first().click();
        ok(await contiene(bt, 'La cuenta que se va tiene un Mandao en camino o programado'), 'la ficha lo avisa antes de aplicar');
        await t(bt, 'Aplicar cambio').click(); await confirmar(bt, { motivo: `Prueba ${TAG}`, cta: 'Aplicar' });
        ok(await contiene(bt, 'La cuenta que se va tiene un Mandao en camino o programado') && sql(`select status from users where id = '${UZ}'`) === 'active', 'y no se fusiona');
      } finally { sql(`do $$ begin perform set_config('session_replication_role', 'replica', true); update shipments set requested_by = '${antes}' where operation_id = ${MO}; end $$`); }
    } else console.log('  (sin un Mandao vivo en la base: este paso NO corrió)');

    // ── 7 · ADM-15 · El aforo del día en 0 es «sin límite» ──
    console.log('7 · Aforo del día sin límite');
    sql(`insert into event_day_stock (event_date_id, event_id, city_id, capacity) select id, event_id, city_id, 0 from event_dates where id = ${E.f} on conflict (event_date_id) do update set capacity = 0`);
    await adm.goto(B + `/admin/eventos/${E.id}`); await adm.getByText(/CUPOS ·/).first().waitFor();
    { const x = await texto(adm); ok(/Aforo del día/i.test(x) && /sin límite de lugares/.test(x) && !/Aforo del día[^/]{0,80}AGOTADO/i.test(x), 'el aforo en 0 dice «sin límite», no «AGOTADO»'); } await shot(adm, 'cupos-1360');
    console.log(`\n${n} comprobaciones en verde`);
  } finally { limpiar(); await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
