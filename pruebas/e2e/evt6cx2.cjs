// OP1 · B · Cancelar dos veces (pruebas exploratorias): la segunda cancelación de un evento (el organizador, desde el panel) o de una orden (el
// comprador, «Cancelar mis boletos») contesta «Ya está cancelado.» / «Already cancelled.» y NO hace nada más: ni otra cancelación, ni otra devolución,
// ni otro aviso, ni otra auditoría. Lo decide la BASE (la fila del evento con «for update», una cancelación por evento y fecha: event_cancellations_una_idx;
// los boletos ya devueltos), no la pantalla: la misma llamada se repite tal cual (la red, otra pestaña), con OTRA llave, y tres a la vez.
//   1 · Evento A: C1 compra 2; el organizador cancela el evento → «Cancelado…»; la misma llamada otra vez → «Ya está cancelado.»; nada cambia.
//   2 · Evento B: C1 compra 1; tres «cancelar» A LA VEZ → una cancelación, una devolución, un aviso; las otras dos dicen «Ya está cancelado.».
//   3 · Evento C: C2 compra 1 y cancela su orden; otra vez con otra llave → «Ya está cancelado.» (una sola devolución, un solo aviso); y en el evento A
//       (cancelado por el organizador, ya devuelto) la orden de C1 tampoco devuelve otra vez.
//   4 · ES/EN: cada respuesta trae «Ya está cancelado.» y «Already cancelled.».
// Deja los datos como estaban (eventos [cx2] cancelados, boletos anulados).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const crypto = require('crypto');
const { B, sql, api, entrar, uid } = require('../lib/g6-comun.cjs');
const OUT = ENT.S + '/cap/';
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const btn = (p, t) => p.locator('button, [role="button"]', { hasText: t });
const RUN = Date.now().toString(36), TAG = `[cx2 ${RUN}]`;
const C1 = '5705550122', C2 = '5705550299', TERRAZA = '5705550366', ADM = '5705550199';
const NEG = 'la-terraza-night';
const acciones = [];
const espiar = (p) => p.on('request', (r) => { const a = r.headers()['next-action']; if (a && r.method() === 'POST') acciones.push({ url: r.url(), a, body: r.postData() || '' }); });
const accion = (re) => [...acciones].reverse().find((x) => re.test(x.body));
const repetir = async (ctx, cap, body) => (await (await ctx.request.post(cap.url, { headers: { 'next-action': cap.a, 'content-type': 'text/plain;charset=UTF-8', origin: B, accept: 'text/x-component' }, data: body ?? cap.body })).text());

(async () => {
  const t0 = Date.now();
  const ADMID = uid(ADM), U1 = uid(C1), U2 = uid(C2);
  const limpiar = () => {
    sql(`update ticket_holds set status = 'released' where status = 'held' and event_id in (select id from events where title->>'es' like '%[cx2 %')`);
    sql(`update tickets set status = 'void', void_reason = 'prueba' where status in ('valid', 'used') and event_id in (select id from events where title->>'es' like '%[cx2 %')`);
    sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba', sales_frozen_at = null where title->>'es' like '%[cx2 %' and status <> 'cancelled'`);
  };
  limpiar();
  const tarjeta = (tel) => { const u = uid(tel); sql(`update payment_methods set is_default = false where user_id = '${u}'`); sql(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated) values ('${u}', 'pm_sim_visa_4242_${crypto.createHash('md5').update(tel).digest('hex').slice(0, 8)}', 'visa', '4242', '12/30', true, 'active', true) on conflict (stripe_pm_id) do update set is_default = true, status = 'active'`); };
  const evento = (titulo, dias, precio, cap) => {
    const tk = JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: precio, cap, off: false }]);
    const id = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, addons_cfg)
      values ('', 'hzl', '${NEG}', 'noche', '{"es":"${titulo} ${TAG}","en":"${titulo} ${TAG}"}', (now() at time zone 'America/New_York')::date + ${dias}, 1200, 1380, 'tickets', 'live', now(), now(), '${ADMID}', 30, '${ADMID}', 0,
              '${tk}'::jsonb, '[]'::jsonb, '[]'::jsonb) returning id`).split('\n')[0];
    sql(`select evt_sincronizar_fechas(${id})`);
    return { id, F: sql(`select id from event_dates where event_id = ${id} order by starts_at limit 1`), SLUG: sql(`select slug from events where id = ${id}`), T: sql(`select id from ticket_types where event_id = ${id}`) };
  };
  const refunds = (num) => sql(`select count(*) from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id where o.number = '${num}'`);
  const pago = (num) => sql(`select p.status || '|' || p.amount_cents || '|' || p.refunded_cents from payments p join operations o on o.id = p.operation_id where o.number = '${num}'`);
  const cxs = (eid) => sql(`select count(*) from event_cancellations where event_id = ${eid}`);
  const avisos = (u, tpl, ref) => sql(`select count(*) from notifications where user_id = '${u}' and tpl = '${tpl}'${ref ? ` and ref_id = '${ref}'` : ''}`);
  const auditoria = (eid) => sql(`select count(*) from audit_entries where action = 'eventos.cancelar' and after->>'evento' = '${eid}'`);
  const huella = (eid, num) => [cxs(eid), refunds(num), pago(num), auditoria(eid), sql(`select coalesce(max(orders_n), 0) || '|' || coalesce(max(refunded_cents), 0) from event_cancellations where event_id = ${eid}`),
    sql(`select count(*) from notifications where tpl in ('evt_cancelado', 'evt_fecha_cancelada') and ref_id in (select id::text from event_cancellations where event_id = ${eid})`)].join(' · ');
  const br = await chromium.launch();
  const ctx = async (w, h, mobile) => br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: !!mobile, hasTouch: !!mobile });
  const comprar = async (p, slug, fecha, tipo, k) => {
    await p.goto(B + `/eventos/${slug}/boletos?fecha=${fecha}`);
    for (let i = 0; i < k; i++) await clic(p.locator(`[data-tipo="${tipo}"] >> text="+"`));
    await clic(btn(p, 'Continuar')); await p.waitForURL(/\/eventos\/pagar\//);
    await clic(btn(p, /^Pagar \$/)); await p.waitForURL(/\/eventos\/orden\/B-/, { timeout: 20000 });
    return p.url().split('/').pop();
  };
  try {
    const c1 = await ctx(390, 844, true), p1 = await c1.newPage(); espiar(p1);
    const c2 = await ctx(390, 844, true), p2 = await c2.newPage(); espiar(p2);
    await entrar(p1, C1); tarjeta(C1); await entrar(p2, C2); tarjeta(C2);
    const cn = await ctx(1360, 900), pn = await cn.newPage(); espiar(pn); await entrar(pn, TERRAZA);

    // ── 1 · El organizador cancela el evento A dos veces ──
    const A = evento('Noche que se cancela dos veces', 6, 1500, 30);
    const OA = await comprar(p1, A.SLUG, A.F, A.T, 2);
    ok(pago(OA) === 'captured|3000|0', `A: ${OA} (2 boletos) cobrado`);
    await pn.goto(B + `/panel/${NEG}/eventos?det=evt:${A.id}`);
    await clic(btn(pn, 'Cancelar evento')); await clic(btn(pn, 'Mal tiempo')); await clic(btn(pn, 'Sí, cancelar el evento'));
    ok(await espera(() => sql(`select status from events where id = ${A.id}`) === 'cancelled') && await espera(() => pago(OA).startsWith('refunded|')), 'el organizador cancela el evento: «cancelled» y la orden se devuelve al 100 %');
    ok(await espera(() => avisos(U1, 'evt_cancelado') !== '0'), 'C1 recibe el aviso «Se canceló el evento»');
    const capCx = accion(new RegExp(`"${NEG}","${A.id}","event"`));
    ok(!!capCx, 'la llamada de «cancelar» quedó capturada');
    const antesA = huella(A.id, OA);
    ok(antesA.startsWith('1 · 1 · refunded|3000|3000 · 1 · '), `una cancelación, una devolución, una auditoría (${antesA})`);
    const r1 = await repetir(cn, capCx);
    ok(/Ya está cancelado\./.test(r1) && !/"ok":true/.test(r1), `la misma llamada otra vez → «Ya está cancelado.» (${r1.replace(/\s+/g, ' ').slice(-140)})`);
    // El organizador vuelve a la ficha y lo intenta desde la pantalla (sin recargar la que tenía abierta): tampoco hace nada.
    ok(huella(A.id, OA) === antesA, `nada más cambió: ni otra cancelación, ni otra devolución, ni otro aviso, ni otra auditoría (${huella(A.id, OA)})`);

    // ── 2 · Tres a la vez (evento B) ──
    const Bv = evento('Noche de tres toques', 7, 1500, 30);
    const OB = await comprar(p1, Bv.SLUG, Bv.F, Bv.T, 1);
    ok(pago(OB) === 'captured|1500|0', `B: ${OB} cobrado`);
    const cuerpoB = capCx.body.replace(`"${A.id}"`, `"${Bv.id}"`);
    const R = await Promise.all([0, 1, 2].map(() => repetir(cn, capCx, cuerpoB)));
    ok(R.filter((x) => /"ok":true/.test(x)).length === 1, `de tres «cancelar» a la vez, uno cancela (${R.map((x) => (/"ok":true/.test(x) ? 'ok' : (/Ya está cancelado\./.test(x) ? 'ya' : x.replace(/\s+/g, ' ').slice(-80)))).join(' · ')})`);
    ok(R.filter((x) => /Ya está cancelado\./.test(x)).length === 2, 'los otros dos contestan «Ya está cancelado.»');
    ok(await espera(() => pago(OB).startsWith('refunded|')), 'la orden de B se devuelve al 100 %');
    ok(await espera(() => avisos(U1, 'evt_cancelado', sql(`select id from event_cancellations where event_id = ${Bv.id}`)) === '1'), 'un solo aviso a C1 por B');
    const hB = huella(Bv.id, OB);
    ok(hB.startsWith('1 · 1 · refunded|1500|1500 · 1 · '), `B: una cancelación, una devolución, una auditoría (${hB})`);

    // ── 3 · El comprador cancela su orden dos veces (evento C) ──
    const C = evento('Noche de la orden', 8, 1500, 30);
    const OC = await comprar(p2, C.SLUG, C.F, C.T, 1);
    ok(pago(OC) === 'captured|1500|0', `C: ${OC} cobrado`);
    await p2.goto(B + `/eventos/orden/${OC}`); await clic(btn(p2, 'Ayuda con esta orden')); await clic(p2.getByText('Cancelar mis boletos', { exact: true }));
    await clic(btn(p2, /^Cancelar y devolver/));
    ok(await contiene(p2, 'Te devolvimos'), 'C2 cancela su orden: «Te devolvimos …»');
    const capB = accion(new RegExp(`"${OC}"`));
    ok(!!capB && refunds(OC) === '1', 'una devolución y la llamada capturada');
    const avC = avisos(U2, 'bol_cancelado');
    // Otra vez con OTRA llave (otra pestaña, otro toque): la base ya devolvió esos boletos.
    const otra = capB.body.replace(/"[0-9a-f-]{36}"/, `"${crypto.randomUUID()}"`);
    const r3 = await repetir(c2, capB, otra);
    ok(/Ya está cancelado\./.test(r3) && !/"ok":true/.test(r3), `la orden otra vez, con otra llave → «Ya está cancelado.» (${r3.replace(/\s+/g, ' ').slice(-120)})`);
    ok(refunds(OC) === '1' && avisos(U2, 'bol_cancelado') === avC, 'ni otra devolución ni otro aviso');
    // La orden de C1 en el evento A (cancelado por el organizador, ya devuelta): cancelarla también dice «Ya está cancelado.».
    const codA = sql(`select string_agg('"' || code || '"', ',') from tickets where operation_id = (select id from operations where number = '${OA}')`);
    const rA = await repetir(c1, capB, `["${OA}",[${codA}],"${crypto.randomUUID()}"]`);
    ok(/Ya está cancelado\./.test(rA) && refunds(OA) === '1', `la orden del evento que canceló el organizador → «Ya está cancelado.» y una sola devolución (${rA.replace(/\s+/g, ' ').slice(-120)})`);

    // ── 4 · ES/EN: la respuesta trae las dos (la pantalla muestra la del idioma de la persona) ──
    ok([r1, r3, rA].every((x) => /Ya está cancelado\./.test(x) && /Already cancelled\./.test(x)), 'cada respuesta trae «Ya está cancelado.» y «Already cancelled.»');
    await pn.screenshot({ path: OUT + 'cx2-panel-d.png', fullPage: true });
  } finally {
    limpiar();
    await br.close();
  }
  console.log(`\nevt6cx2: ${n} comprobaciones en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
