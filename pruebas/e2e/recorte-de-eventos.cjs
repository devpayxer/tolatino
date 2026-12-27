// 25 dic · Seguridad · S-151 · Lo mismo que recorte-de-cobros.cjs, en Eventos y en Envíos: quien lleva solo «Eventos» trabaja con lo vendido, los precios y el aforo; quien lleva solo «Entrega», con los envíos.
// La comisión, lo devuelto, los pagos de cada fecha, lo que llega y lo que costaron los independientes son de «Cobros». Teléfono y computadora, ES y EN.
// Uso: node pruebas/e2e/recorte-de-eventos.cjs (la app y la base de pruebas arriba). Cada comprobación escribe «✓ …» o «✗ …». Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const { chromium } = require('playwright'), path = require('path');
const { sinAzar: azar } = require('../lib/sin-azar.cjs');
// 27 dic · Una hora con sus fracciones («12:14:43.211324») casa con el monto buscado ($43.21) sin que viaje nada: se quita la fracción de segundo, y nada más.
const sinAzar = (h) => azar(h).replace(/(\d{2}:\d{2}:\d{2})\.\d{1,9}/g, '$1');
const ENT = require('../lib/entorno.cjs'), { arnes } = require('../lib/sq2-comun.cjs'), CAP = process.env.PRUEBAS_CAPTURAS || '';

// 25 dic · La etiqueta de una orden de boletos sale de lo que de verdad pasó (usada, devuelta entera, devuelta en parte o anulada), y dice lo mismo en
// Compradores, en Mi cuenta › Boletos y en el recibo. Antes, una orden con todos sus boletos usados salía «DEVUELTA». Sin Cobros, no dice si se devolvió.
// qué boletos quedan, cuánto se devolvió (de 3000) y lo que tiene que decir: panel, Mis boletos y recibo (ES, EN).
const CASOS = [
  { k: 'todos usados', b: ['used', 'used'], dev: 0, panel: ['USADA', 'USED'], mio: ['USADO', 'USED'], rec: ['PAGADO', 'PAID'] },
  { k: 'todos devueltos (el cargo no vuelve)', b: ['refunded', 'refunded'], dev: 2700, panel: ['DEVUELTA', 'REFUNDED'], mio: ['DEVUELTO', 'REFUNDED'], rec: ['DEVUELTO', 'REFUNDED'] },
  { k: 'uno devuelto y uno por usar', b: ['refunded', 'valid'], dev: 1350, panel: ['DEVUELTA EN PARTE', 'PARTLY REFUNDED'], mio: ['CON QR', 'WITH QR'], x: true, rec: ['DEVUELTO EN PARTE', 'PARTLY REFUNDED'] },
  { k: 'uno devuelto y uno usado', b: ['refunded', 'used'], dev: 1350, panel: ['DEVUELTA EN PARTE', 'PARTLY REFUNDED'], mio: ['USADO', 'USED'], x: true, rec: ['DEVUELTO EN PARTE', 'PARTLY REFUNDED'] },
  { k: 'devuelta una parte del dinero, con sus boletos', b: ['valid', 'valid'], dev: 500, panel: ['DEVUELTA EN PARTE', 'PARTLY REFUNDED'], mio: ['CON QR', 'WITH QR'], rec: ['DEVUELTO EN PARTE', 'PARTLY REFUNDED'] },
  { k: 'uno usado y uno por usar', b: ['used', 'valid'], dev: 0, panel: null, mio: ['CON QR', 'WITH QR'], rec: ['PAGADO', 'PAID'] },
  { k: 'anulados', b: ['void', 'void'], dev: 0, panel: ['ANULADA', 'VOID'], mio: ['ANULADO', 'VOID'], rec: ['PAGADO', 'PAID'] },
];
async function etiquetas(H, b) {
  const { P, q1, db, ok } = H, J = JSON.stringify;
  const dueno = await H.persona('Duena'), soloEv = await H.persona('SoloEventos'), cli = await H.persona('Cliente'), B = (await H.negocio('NEG-NOCHE', dueno, null, 'pro')).id;
  await db.query(`update businesses set modules_on = '{eventos}' where id = $1`, [B]); await P.equipoCon(B, soloEv, ['evt'], 'Prueba');
  const E = (await q1(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, addons_cfg, sales_until)
      values ('', 'hzl', $1, 'noche', '{"es":"Noche de etiquetas","en":"Label night"}', (now() at time zone 'America/New_York')::date + 5, 1200, 1380, 'tickets', 'live', now(), now(), $2, 60, $2, 0, $3::jsonb, '[]'::jsonb, '[]'::jsonb, 'day_before') returning id::text`,
    [B, dueno, J([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 40, off: false }])])).id;
  await q1(`select evt_sincronizar_fechas($1::bigint) as x`, [E]);
  const F = (await q1(`select id::text from event_dates where event_id = $1::bigint`, [E])).id, T = (await q1(`select id::text from ticket_types where event_id = $1::bigint`, [E])).id;
  for (const c of CASOS) {
    const o = await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, confirmed_at, sent_at, client_key, is_test)
      values ('B-' || nextval('ticket_order_seq'), 'tickets', 'hzl', $1, $2, 'confirmed', $3::jsonb, 3000, 3000, 'app', now(), now(), gen_random_uuid(), true) returning id::text, number`, [B, cli, J({ event_id: Number(E), event_date_id: Number(F), title: { es: 'x', en: 'x' } })]);
    const pago = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, refunded_cents, status, card_brand, card_last4, captured_at, simulated, transfer_group)
      values ($1::bigint, $2, $3, 'hzl', 'full', 'card', 'pi_sim_etq_' || $1, 3000, 300, $4::int, case when $4::int = 0 then 'captured' else 'partially_refunded' end, 'visa', '7391', now(), true, 'evt-' || $1) returning id::text`, [o.id, cli, B, c.dev])).id;
    if (c.dev) await db.query(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, done_at) values ($1::bigint, $2::int, 'prueba', 'buyer', 'done', 'etq-' || $1, now())`, [pago, c.dev]);
    for (const st of c.b) {
      await db.query(`update ticket_stock set sold_n = sold_n + 1 where ticket_type_id = $1::bigint and event_date_id = $2::bigint`, [T, F]);
      const t = (await q1(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, admits, kind, price_cents, fee_cents, discount_cents, status) values ($1::bigint, $2::bigint, 'hzl', $3::bigint, $4::bigint, $5, 1, 'paid', 1500, 150, 0, 'valid') returning id::text`, [F, E, T, o.id, cli])).id;
      if (st === 'used') await db.query(`begin; set local session_replication_role = replica; insert into ticket_entries (ticket_id, event_date_id, city_id, admits, entered_n, first_at) values (${t}, ${F}, 'hzl', 1, 1, now()); commit;`); // la entrada la escribe la puerta: aquí, solo su resultado
      if (st !== 'valid') await db.query(`update tickets set status = $2 where id = $1::bigint`, [t, st]);
    }
    c.num = o.number;
  }
  const abre = async (u, lang, w) => { const c = await b.newContext({ viewport: { width: w, height: 844 } }); await c.addCookies([{ name: 'tl_s', value: await P.sesion(u), url: ENT.B }, { name: 'tl_lang', value: lang, url: ENT.B }]); const p = await c.newPage(); p.setDefaultTimeout(15000); return p; };
  const foto = async (p, n) => { if (!CAP) return; await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, `${n}.png`), fullPage: true }); };
  // La fila de esa orden: desde el primer sitio que dice su número y cuántos boletos, hacia arriba mientras no entre otra orden.
  const bloque = async (p, num) => p.evaluate((n) => { const de = (e) => e.innerText ?? '', va = (e) => de(e).includes(n) && /\d (boleto|ticket)/i.test(de(e));
    let x = [...document.querySelectorAll('body *')].find((e) => e.offsetParent && va(e) && ![...e.children].some(va)); if (!x) return '';
    while (x.parentElement && new Set(de(x.parentElement).match(/B-\d+/g)).size === 1) x = x.parentElement; return de(x); }, num);
  const ET = { es: /DEVUELTA EN PARTE|DEVUELTO EN PARTE|DEVUELTA|DEVUELTO|USADA|USADO|ANULADA|ANULADO|CON QR|SIN BOLETOS POR USAR/, en: /PARTLY REFUNDED|REFUNDED|USED|VOID|WITH QR|NO TICKETS LEFT TO USE/ };
  for (const [que, lang, w] of [['teléfono, ES', 'es', 390], ['computadora, EN', 'en', 1366]]) {
    const i = lang === 'es' ? 0 : 1, p = await abre(dueno, lang, w), m = await abre(cli, lang, w), s = await abre(soloEv, lang, w), et = (t) => t.match(ET[lang])?.[0] ?? null;
    await p.goto(`${ENT.B}/panel/${B}/eventos?det=evt:${E}`); await p.getByText(lang === 'es' ? 'COMPRADORES · 7' : 'BUYERS · 7').first().waitFor(); await foto(p, `etq-panel-${lang}`);
    for (const c of CASOS) { const t = await bloque(p, c.num), v = et(t); ok(t && v === (c.panel?.[i] ?? null), `panel (${que}) · ${c.k}: ${c.panel?.[i] ?? 'sin etiqueta'}${v === (c.panel?.[i] ?? null) ? '' : ` (salió ${v} en «${t.replace(/\s+/g, ' ')}»)`}`); }
    await s.goto(`${ENT.B}/panel/${B}/eventos?det=evt:${E}`); await s.getByText(lang === 'es' ? 'COMPRADORES · 7' : 'BUYERS · 7').first().waitFor();
    { const L = []; for (const c of CASOS) L.push(et(await bloque(s, c.num))); const sin = ['SIN BOLETOS POR USAR', 'NO TICKETS LEFT TO USE'][i];
      ok(J(L) === J(CASOS.map((c) => (c.b.includes('valid') ? null : sin))), `panel sin Cobros (${que}): ninguna orden dice si se devolvió ${J(L)}`);
      const html = sinAzar((await (await s.request.get(`${ENT.B}/panel/${B}/eventos?det=evt:${E}`)).text()).replace(/\\/g, '')); ok(!/"estado":"(devuelta|parte|usada|anulada)"/.test(html), `panel sin Cobros (${que}): tampoco viaja`); }
    for (const f of ['proximos', 'pasados']) {
      await m.goto(`${ENT.B}/cuenta/boletos${f === 'pasados' ? '?f=pasados' : ''}`); const suyos = CASOS.filter((c) => c.b.some((x) => x === 'valid' || x === 'used') === (f === 'proximos')); await m.getByText(suyos[0].num).first().waitFor(); await foto(m, `etq-mis-${f}-${lang}`);
      for (const c of suyos) { const t = await bloque(m, c.num), v = et(t), x = /1 (devuelto|refunded)/i.test(t); ok(v === c.mio[i] && x === !!c.x, `Mis boletos (${que}) · ${c.k}: ${c.mio[i]}${c.x ? ' y cuántos se devolvieron' : ''}${v === c.mio[i] && x === !!c.x ? '' : ` (salió ${v} en «${t.replace(/\s+/g, ' ')}»)`}`); }
    }
    for (const c of CASOS) { await m.goto(`${ENT.B}/eventos/orden/${c.num}`); if (w < 900) await m.getByRole('button', { name: i ? 'Receipt' : 'Recibo', exact: true }).click(); const r = m.getByText(/^(PAGADO|PAID|DEVUELTO|REFUNDED|DEVUELTO EN PARTE|PARTLY REFUNDED|NO COBRADO)$/).filter({ visible: true }); await r.first().waitFor(); const L = await r.allInnerTexts();
      ok(L[L.length - 1] === c.rec[i], `recibo (${que}) · ${c.k}: ${c.rec[i]}${L[L.length - 1] === c.rec[i] ? '' : ` (salió ${J(L)})`}`); if (c.k === 'uno devuelto y uno por usar') await foto(m, `etq-recibo-${lang}`); }
  }
}

(async () => {
  const H = arnes(), { P, q1, db, ok } = H, b = await chromium.launch(), J = JSON.stringify; let envio0 = null;
  try {
    const dueno = await H.persona('Duena'), eventos = await H.persona('SoloEventos'), ambos = await H.persona('EventosYCobros'), entrega = await H.persona('SoloEntrega'), entregaCob = await H.persona('EntregaYCobros'), cli = await H.persona('Cliente');
    const B = (await H.negocio('NEG-NOCHE', dueno, null, 'pro')).id; await db.query(`update businesses set modules_on = '{eventos}' where id = $1`, [B]);
    for (const [u, p] of [[eventos, ['evt']], [ambos, ['evt', 'pay']], [entrega, ['dlv']], [entregaCob, ['dlv', 'pay']]]) await P.equipoCon(B, u, p, 'Prueba');
    const como = async (u, lang, w = 390) => { const c = await b.newContext({ viewport: { width: w, height: 844 } }); await c.addCookies([{ name: 'tl_s', value: await P.sesion(u), url: ENT.B }, { name: 'tl_lang', value: lang, url: ENT.B }]); const p = await c.newPage(); p.setDefaultTimeout(15000); return p; };
    const lee = async (p, ruta, espera) => { const url = `${ENT.B}/panel/${B}/${ruta}`, html = sinAzar((await (await p.request.get(url)).text()).replace(/\\/g, '')).replace(/"\d+","static\/chunks|chunks\/[\w.-]*/g, ''); await p.goto(url); await p.getByText(espera).filter({ visible: true }).first().waitFor().catch(async (e) => { throw new Error(`${ruta}: no salió «${espera}» · ${(await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 2500)}`); }); return { html, ve: (await p.locator('body').innerText()).replace(/\s+/g, ' ') }; };
    const foto = async (p, n) => { if (!CAP) return; await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, `${n}.png`), fullPage: true }); };

    // Un evento con boletos a $15.00: tres órdenes (una entera, una devuelta en parte y una devuelta del todo). Montos que no se repiten en nada más.
    const nuevo = async (nombre, estado = 'live') => { const id = (await q1(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, addons_cfg, sales_until)
        values ('', 'hzl', $1, 'noche', $2::jsonb, (now() at time zone 'America/New_York')::date + 5, 1200, 1380, 'tickets', 'live', now(), now(), $3, 60, $3, 0, $4::jsonb, '[]'::jsonb, '[]'::jsonb, 'day_before') returning id::text`,
        [B, J({ es: nombre, en: `${nombre} EN` }), dueno, J([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 40, off: false }])])).id;
      await q1(`select evt_sincronizar_fechas($1::bigint) as x`, [id]); if (estado !== 'live') await db.query('update events set status = $2 where id = $1::bigint', [id, estado]);
      return { id, f: (await q1(`select id::text from event_dates where event_id = $1::bigint`, [id])).id, t: (await q1(`select id::text from ticket_types where event_id = $1::bigint`, [id])).id }; };
    const orden = async (E, monto, comision, devuelto, vivos) => {
      const o = await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, confirmed_at, sent_at, client_key, is_test)
        values ('B-' || nextval('ticket_order_seq'), 'tickets', 'hzl', $1, $2, 'confirmed', $3::jsonb, $4::int, $4::int, 'app', now(), now(), gen_random_uuid(), true) returning id::text, number`, [B, cli, J({ event_id: Number(E.id), event_date_id: Number(E.f), title: { es: 'x', en: 'x' } }), monto]);
      const pago = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, refunded_cents, status, card_brand, card_last4, captured_at, simulated, transfer_group)
        values ($1::bigint, $2, $3, 'hzl', 'full', 'card', 'pi_sim_evr_' || $1, $4::int, $5::int, $6::int, case when $6::int = 0 then 'captured' when $6::int < $4::int then 'partially_refunded' else 'refunded' end, 'visa', '7391', now(), true, 'evt-' || $1) returning id::text`, [o.id, cli, B, monto, comision, devuelto])).id;
      if (devuelto) await db.query(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, done_at) values ($1::bigint, $2::int, 'prueba', 'buyer', 'done', 'evr-' || $1, now())`, [pago, devuelto]);
      await db.query(`update ticket_stock set sold_n = sold_n + 1 where ticket_type_id = $1::bigint and event_date_id = $2::bigint`, [E.t, E.f]);
      await db.query(`insert into tickets (event_date_id, event_id, city_id, ticket_type_id, operation_id, holder_user_id, admits, kind, price_cents, fee_cents, discount_cents, status) values ($1::bigint, $2::bigint, 'hzl', $3::bigint, $4::bigint, $5, 1, 'paid', 1500, 0, 0, 'valid')`, [E.f, E.id, E.t, o.id, cli]);
      if (!vivos) await db.query(`update tickets set status = 'refunded' where operation_id = $1::bigint`, [o.id]);
      return o; };
    const E = await nuevo('Noche del recorte'), o1 = await orden(E, 4321, 789, 0, true), o2 = await orden(E, 5678, 0, 1234, true), o3 = await orden(E, 2469, 0, 2469, false);
    await db.query(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, items, wants, body, status) values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3, 'doble', '[]'::jsonb, 'devolver', 'x', 'escalated')`, [o1.id, B, cli]);
    const CX = await nuevo('Noche cancelada'); await db.query(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'business', cancel_reason = 'clima' where id = $1::bigint`, [CX.id]);
    await db.query(`insert into event_cancellations (event_id, business_id, city_id, scope, reason_key, by_kind, by_user, status, orders_n, refunded_cents) values ($1::bigint, $3, 'hzl', 'event', 'clima', 'business', $2, 'done', 3, 8642)`, [CX.id, dueno, B]);

    // Lo del dinero, en lo que viaja (los montos crudos) y en lo que se lee.
    const MONTOS = /:(4321|789|5678|1234|2469|8642|8765|7976)[,}]|\$(43\.21|7\.89|56\.78|12\.34|24\.69|86\.42|87\.65|79\.76)/, DINERO = /comisi[oó]n|\bfee\b|devuelt|devoluci|devolvi|devolvemos|devolver|refund|te llega|you get|bruto|\bgross\b|transfiere|transferred to you|a tu banco|your bank|cobro doble|charged twice|ir a cobros|go to payouts/i;
    const cerca = (t, re) => t.match(new RegExp(`.{0,60}(?:${re.source}).{0,40}`, re.flags))?.[0] ?? '';
    const SIN = [['teléfono, ES', await como(eventos, 'es'), 'tel'], ['computadora, ES', await como(eventos, 'es', 1366), 'esc'], ['teléfono, EN', await como(eventos, 'en'), 'en']], con = await como(ambos, 'es');
    { const d = await lee(con, `eventos?det=evt:${E.id}`, 'COMPRADORES · 3'); await foto(con, 'evt-con-cobros'); // la comisión 7.89 y lo devuelto 12.34: la prueba mira algo que de verdad está
      ok(/7\.89/.test(d.ve) && /12\.34/.test(d.ve) && /TE LLEGA/i.test(d.ve) && /DINERO DEL EVENTO/i.test(d.ve) && /DEVOLUCIONES · 2/i.test(d.ve), 'con Eventos y Cobros: ve la comisión, lo devuelto, lo que le llega y el pago de la fecha'); }
    for (const [que, p, x] of SIN) {
      const d = await lee(p, `eventos?det=evt:${E.id}`, x === 'en' ? 'BUYERS · 3' : 'COMPRADORES · 3'), v = d.ve.slice(d.ve.search(/Noche del recorte/)); await foto(p, `evt-sin-cobros-${x}`);
      ok(!MONTOS.test(d.html) && !/"(comision|neto|devuelto|bruto)":[1-9]|"liq":\{/.test(d.html), `solo Eventos (${que}): no le llega ningún monto del cobro ${cerca(d.html, MONTOS)}`);
      ok(!DINERO.test(v) && !MONTOS.test(v), `solo Eventos (${que}): no lee comisión, devoluciones, pagos ni lo que llega ${cerca(v, DINERO)}`);
      ok(/\$15(\.00)?/.test(v) && (x === 'en' ? /2 of 40/ : /2 de 40/).test(v) && [o1, o2, o3].every((o) => v.includes(o.number)), `solo Eventos (${que}): sí lee lo vendido, el precio, el aforo y quién compró ${v.slice(0, 300)}`);
      const c = await lee(p, `eventos?det=evt:${CX.id}`, x === 'en' ? /Cancelled ·/ : /Cancelado ·/); const w = c.ve.slice(c.ve.search(/Noche cancelada/));
      ok(!MONTOS.test(c.html) && !DINERO.test(w), `solo Eventos (${que}): un evento cancelado se lee sin cuánto se devolvió ${cerca(w, DINERO)}`);
    }
    { const p = SIN[0][1]; await lee(p, `eventos?det=evt:${E.id}`, 'COMPRADORES · 3'); await p.getByText('Cancelar evento', { exact: true }).filter({ visible: true }).first().click(); // cancelar devuelve dinero: se dice quién puede, sin un botón que falla
      ok(await p.getByText(/Un evento lo cancela el dueño/).first().isVisible() && !(await p.getByText('Sí, cancelar el evento').count()), 'solo Eventos: «Cancelar evento» dice a quién pedírselo'); }
    // Los boletos de una orden (precio y cómo van) solo se cargan para «Devolver», que pide Cobros.
    { const A = P.accion('app/panel/acciones-eventos'); await P.sesion(eventos); const r = await A.evtBoletosOrden(B, o2.number); await P.sesion(ambos); const r2 = await A.evtBoletosOrden(B, o2.number);
      ok(r.length === 0 && r2.length === 1, 'la lista de boletos para devolver solo le contesta a quien lleva Cobros'); }

    // ── Envíos: lo que costaron los independientes ──
    envio0 = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.envios'`); await db.query(`update feature_flags set enabled = true, scope = 'city', cities = '{hzl}' where key = 'reparto.envios'`);
    { const n = `E-${String(Date.now()).slice(-12)}`, op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, pay_mode, client_key, is_test) values ($1, 'shipment', 'hzl', $2, $3, 'done', 'app', gen_random_uuid(), true) returning id::text`, [n, B, dueno])).id, base = 9e11 + Math.floor(Math.random() * 9e10);
      await db.query(`begin; set local session_replication_role = replica;
        insert into delivery_drivers (id, city_id, user_id, display_name, phone, status, kind) overriding system value values (${base}, 'hzl', '${cli}', 'Indep', '+15705559999', 'removed', 'independent');
        insert into shipments (operation_id, city_id, business_id, service, requested_by, type, what, category, size, when_mode, payer, address_by, prohibited_list_id, prohibited_accepted_at) values (${op}, 'hzl', '${B}', 'envio', '${dueno}', 'deliver', 'Llaves', 'llaves', 'bag', 'asap', 'business', 'requester', (select max(id) from shipment_prohibited_lists), now());
        insert into delivery_quotes (id, city_id, rate_id, kind, route_source, route_meters, trip_meters, trip_seconds, miles, trip_miles, minutes, peak, rain, lines, driver_pay_cents, customer_fee_cents, service_cents, customer_price_cents, platform_cents, expires_at, purged_at) overriding system value values (${base}, 'hzl', 1, 'envio', 'osrm', 1, 1, 1, 1, 1, 1, false, false, '[]', 0, 0, 0, 6543, 0, now(), now());
        insert into shipment_parties (operation_id, city_id, role, name, phone_enc, phone_hash, phone_last2) values (${op}, 'hzl', 'counterpart', 'Luis Prueba', decode(repeat('00', 32), 'hex'), repeat('a', 64), '00');
        insert into delivery_legs (id, operation_id, seq, city_id, pickup_kind, dropoff_kind, dropoff_party_id, status, status_at, driver_id, quote_id) overriding system value select ${base}, ${op}, 1, 'hzl', 'business', 'party', id, 'delivered', now(), ${base}, ${base} from shipment_parties where operation_id = ${op}; commit;`);
      const c = await lee(await como(entregaCob, 'es'), 'envios/cobros', 'Repartidores independientes'); ok(/65\.43/.test(c.ve), 'con Entrega y Cobros: ve lo que costaron los independientes');
      { const x = await lee(await como(entregaCob, 'es'), `envios?det=env:${n}`, 'TRAMOS'); ok(/65\.43/.test(x.ve), 'con Entrega y Cobros: el detalle del envío dice lo que costó el viaje'); }
      for (const [que, w, lang] of [['teléfono, ES', 390, 'es'], ['computadora, EN', 1366, 'en']]) { const p = await como(entrega, lang, w);
        const l = await lee(p, 'envios', 'Luis Prueba'), x = await lee(p, 'envios/cobros', 'Luis Prueba'); await foto(p, `env-sin-cobros-${lang}`);
        ok([l, x].every((y) => !/65\.43|6543|"totalCents"/.test(y.html + y.ve) && !/costaron los independientes|independent drivers cost/i.test(y.ve)), `solo Entrega (${que}): ni la lista ni la dirección directa enseñan lo que costaron ${cerca(x.ve, /65\.43|independientes/)}`);
        { const y = await lee(p, `envios?det=env:${n}`, lang === 'es' ? 'TRAMOS' : 'LEGS'); await foto(p, `env-det-sin-cobros-${lang}`); // el detalle: los tramos sí, su precio no
          ok(/Main|Ida|Trip/.test(y.ve) && !/65\.43|6543|"precioCents":\d/.test(y.html + y.ve), `solo Entrega (${que}): el detalle del envío enseña sus tramos sin lo que costaron ${cerca(y.ve, /65\.43/)}`); }
        ok(/Luis Prueba/.test(l.ve) && /Luis Prueba/.test(x.ve), `solo Entrega (${que}): sigue viendo sus envíos`); } }

    await etiquetas(H, b);
  } catch (e) { H.cae(e); }
  finally { if (envio0) await db.query(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.envios'`, [envio0.enabled, envio0.scope, envio0.cities]).catch(() => undefined); await b.close(); await H.fin(); }
})();
