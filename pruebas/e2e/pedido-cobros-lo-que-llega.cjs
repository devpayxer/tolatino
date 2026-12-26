// 25 dic · Seguridad · S-142 · Lo que LLEGA al navegador de quien solo tiene «Hoy y pedidos» al abrir un pedido con tarjeta: ni la tarjeta, ni lo retenido o devuelto, ni la comisión,
// ni cuánto se cobraría en persona (lo recorta el servidor: pedidos › sinLoDeCobros). El total del pedido sí. Quien lleva Cobros lo recibe todo.
// Se lee el HTML que manda el panel, no solo la pantalla. Uso: node pruebas/e2e/pedido-cobros-lo-que-llega.cjs (la app y la base de pruebas arriba). Cada comprobación escribe «✓ …» o «✗ …».
const crypto = require('crypto');
const { chromium } = require('playwright');
const ENT = require('../lib/entorno.cjs');
const { arnes } = require('../lib/sq2-comun.cjs');

(async () => {
  const H = arnes(), { P, q1, db, ok } = H, b = await chromium.launch();
  try {
    const dueno = await H.persona('Duena'), empleado = await H.persona('SinCobros'), cobra = await H.persona('ConCobros'), cli = await H.persona('Cliente'), B = (await H.negocio('NEG-FOOD', dueno, null, 'pro')).id;
    await db.query(`update businesses set modules_on = '{menu,pedidos}' where id = $1`, [B]);
    await P.equipoCon(B, empleado, ['ord'], 'Solo pedidos'); await P.equipoCon(B, cobra, ['ord', 'pay'], 'Con cobros');
    // Montos que no se repiten en nada más de la página: el cobro (4321) no es el total (4567), y la comisión es 789.
    const pedido = async (status, pago, codigo, l4, sub = 4567, K = { servicio: 0, pequeno: 0, regla: null }) => {
      const num = `9${String(Date.now()).slice(-7)}${crypto.randomInt(10, 99)}`, id = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, pay_status, client_key, subtotal_cents, total_cents, ${sub === 4567 ? '' : 'service_fee_cents, small_order_fee_cents, margin_rule_id, '}is_test, respond_by, confirmed_at, promised_at)
        values ($1, 'order', 'hzl', $2, $3, $4::text, case when $4::text = 'confirmed' then 'accepted' end, 'pickup', 'app', $5, gen_random_uuid(), $6::int, $6::int + $7::int + $8::int, ${sub === 4567 ? '' : '$7::int, $8::int, $9::bigint, '}true, now() + interval '9 minutes', case when $4::text = 'confirmed' then now() end, now() + interval '30 minutes') returning id::text`, [num, B, cli, status, pago, sub, K.servicio, K.pequeno, ...(sub === 4567 ? [] : [K.regla])])).id;
      // El intento, en el banco de prueba: la 0404 no contesta al cobrar; con otra, la app lo cobra sola al abrir el pedido y lo anota en el historial con su monto.
      await db.query(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ($1, 4321, 'acct_sim_llega', $2, $3, $4)`, [`pi_sim_llega_${id}`, codigo ? 'canceled' : pago === 'held' ? 'requires_capture' : 'succeeded', pago === 'held' ? 0 : 4321, `pm_sim_visa_${l4}_0a1b2c3d`]);
      await db.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, refunded_cents, status, failure_code, card_brand, card_last4, held_at, captured_at, simulated)
        values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 4321, 4321, 789, case when $5::text = 'partially_refunded' then 123 else 0 end, $5::text, $6, 'visa', '7391', now(), case when $5::text = 'partially_refunded' then now() end, true)`, [id, cli, B, `pi_sim_llega_${id}`, pago, codigo]);
      return num;
    };
    const como = async (u, lang) => { const c = await b.newContext({ viewport: { width: 390, height: 844 } }); await c.addCookies([{ name: 'tl_s', value: await P.sesion(u), url: ENT.B }, { name: 'tl_lang', value: lang, url: ENT.B }]); const p = await c.newPage(); p.setDefaultTimeout(12000); return p; };
    const sin = await como(empleado, 'es'), sinEn = await como(empleado, 'en'), con = await como(cobra, 'es');
    const lee = async (p, num) => { const url = `${ENT.B}/panel/${B}/hoy?det=ped:${num}`, html = (await (await p.request.get(url)).text()).replace(/\\/g, ''); await p.goto(url); await p.getByText(`#${num}`).filter({ visible: true }).first().waitFor();
      return { html, pago: html.match(/"pago":\{[^}]*\}/)?.[0] ?? '', sinCobro: html.match(/"sinCobro":\{[^}]*\}/)?.[0] ?? '', ve: (await p.locator('body').innerText()).replace(/\s+/g, ' ') }; };
    const CASOS = [
      ['sin contestar', 'pending', 'held', null, '4242', /Pagó con tarjeta\. Se cobra cuando aceptas/, /Paid by card\. Charged when you accept/],
      ['aceptado y el banco sin contestar', 'confirmed', 'held', null, '0404', /El pago todavía no está confirmado/, /The payment is not confirmed yet/],
      ['aceptado y cobrado', 'confirmed', 'held', null, '4242', /cobrado/i, /charged/i],
      ['la tarjeta ya no se deja cobrar', 'confirmed', 'held', 'canceled', '0404', /sin confirmar.*El pago no está confirmado/i, /not confirmed.*The payment is not confirmed/i],
      ['devuelto en parte', 'confirmed', 'partially_refunded', null, '4242', /devuelto en parte/i, /partly refunded/i],
    ];
    for (const [que, status, pago, codigo, l4, es, en] of CASOS) {
      const num = await pedido(status, pago, codigo, l4), d = await lee(con, num), a = await lee(sin, num), e = await lee(sinEn, num);
      // Primero, que lo buscado sí viaje para quien lleva Cobros: si no, un «no está» no diría nada.
      ok(/"ultimos4":"7391"/.test(d.pago) && /"monto":4321\b/.test(d.pago) && /"comision":789\b/.test(d.pago) && d.ve.includes('7391') && (codigo ? /"enPersona":[1-9]/.test(d.sinCobro) : true), `${que}: quien lleva Cobros recibe la tarjeta y los montos (${d.pago} ${d.sinCobro})`);
      for (const [quien, x] of [['en español', a], ['en inglés', e]]) ok(x.pago && !/7391|visa|4321|789\b|\b123\b/i.test(x.pago) && !/"(ultimos4|marca)":"/.test(x.pago) && !x.html.includes('7391') && !x.html.includes('43.21') && !/"enPersona":[1-9]/.test(x.html), `${que}, sin Cobros, ${quien}: no le llegan (${x.pago} ${x.sinCobro})`);
      ok(es.test(a.ve) && en.test(e.ve) && !/no se pudo cobrar|el banco no contestó/i.test(a.ve) && !/could not be charged|the bank did not answer/i.test(e.ve), `${que}, sin Cobros: lee qué pasa y qué hacer, sin lo que dijo el banco`);
      ok(a.ve.includes('$45.67') && e.ve.includes('$45.67'), `${que}, sin Cobros: el total del pedido sí lo ve`);
      if (que === 'aceptado y cobrado') { const d2 = await lee(con, num); ok(d2.ve.includes('$43.21') && !/\$43\.21|en la tarjeta|to the card/.test(a.ve + e.ve), `${que}: el renglón del historial con el monto, solo a quien lleva Cobros`); }
    }
    // 25 dic · El resto de la vida del pedido, uno por estado: en ninguno le llega, ni lee, lo del cobro. Se busca en TODO lo que manda la página, no en un campo.
    // Quien lleva Cobros sí lo lee (`con`): sin eso, un «no está» no diría nada. Montos propios: cobro $43.21, devuelto $12.34.
    { const DEV = { hecha: 'done', en_camino: 'pending', fallida: 'failed' }, CX = (m) => ({ status: 'cancelled', cancelled_by: 'business', cx: m }), SUYO = /4321\b|43\.21|\b1234\b|12\.34|30\.87|\b3087\b|7391|"devuelto":[1-9]|"comision":[1-9]/, DINERO = /devolvi|devuelv|devolución|su dinero|retenci|se le cobró|refund|money back|hold on their card|were charged/i;
      const VIDA = [ // qué · cambios de la operación · estado del cobro · devolución · lo que lee quien lleva Cobros · lo que lee quien no
        ['listo', { stage: 'ready' }, 'captured', null, /7391/, null], ['en camino', { mode: 'delivery', stage: 'on_the_way' }, 'captured', null, /7391/, null], ['entregado', { status: 'done' }, 'captured', null, /7391/, null], ['rechazado', { status: 'declined', cx: 'cocina' }, 'released', null, /7391/, null],
        ...['hecha', 'en_camino', 'fallida', 'liberada', 'retenida'].map((d) => [`cancelado por el negocio, ${d}`, CX('cocina'), d === 'liberada' ? 'released' : d === 'retenida' ? 'held' : d === 'hecha' ? 'refunded' : 'captured', DEV[d] ? [4321, DEV[d], 'pcx'] : null, DINERO, [/Cancelaste este pedido: .*El cliente recibió el aviso con el motivo/, /You cancelled this order: .*The client got the notice with the reason/]]),
        ...['enc_nadie', 'enc_no_llevado'].map((m) => [`no entregado, ${m}`, { mode: 'delivery', ...CX(m) }, 'partially_refunded', [1234, 'done', 'pcx'], /12\.34/, [/No se pudo entregar: .*El cliente recibió el aviso/, /Could not deliver: .*The client was notified/]]),
        ['cerrado solo por tarde', { status: 'cancelled', cancelled_by: 'system', cancel_reason: 'sin_listo' }, 'refunded', [4321, 'done', 'pcx'], /43\.21/, [/Este pedido se canceló solo\. Motivo: No estuvo listo a su hora/, /This order was cancelled automatically\. Reason: It was not ready on time/]],
        ['el cliente lo canceló por tarde', { status: 'cancelled', cancelled_by: 'user', cancel_reason: 'sin_salir' }, 'captured', [4321, 'pending', 'pcx'], /43\.21/, [/El cliente canceló este pedido\. Motivo: No salió a su hora/, /The client cancelled this order\. Reason: It did not leave on time/]],
        ['nadie lo recogió', { status: 'cancelled', cancelled_by: 'business', cancel_reason: 'no_recogido' }, 'captured', null, /43\.21/, [/Cerraste este pedido: nadie lo recogió/, /You closed this order: nobody picked it up/]],
      ];
      for (const [que, x, pago, dev, conLee, sinLee] of VIDA) {
        const num = await pedido('confirmed', 'captured', null, '4242'), { id } = await q1(`select id::text from operations where number = $1 and business_id = $2`, [num, B]), { cx, ...c } = x;
        await db.query(`update payments set status = $2::text, refunded_cents = case $2::text when 'refunded' then 4321 when 'partially_refunded' then 1234 else 0 end where operation_id = $1::bigint`, [id, pago]);
        await db.query(`update operations set status = coalesce($2::text, status), stage = coalesce($3::text, stage), mode = coalesce($4::text, mode), cancelled_by = $5::text, cancel_reason = coalesce($6::text, $7::text), cancelled_at = case when $2::text = 'cancelled' then now() end, details = coalesce(details, '{}') || case when $7::text is null then '{}'::jsonb else jsonb_build_object('cxNeg', jsonb_build_object('m', $7::text, 't', null)) end where id = $1::bigint`,
          [id, c.status ?? null, c.stage ?? null, c.mode ?? null, c.cancelled_by ?? null, c.cancel_reason ?? null, cx ?? null]);
        if (dev) await db.query(`insert into refunds (payment_id, amount_cents, initiated_by, status, idem_key) select id, $2::int, 'business', $3, $4 from payments where operation_id = $1::bigint`, [id, dev[0], dev[1], `${dev[2]}-${id}`]);
        const d = await lee(con, num), a = await lee(sin, num), e = await lee(sinEn, num), detalle = (v) => v.slice(v.lastIndexOf(`#${num}`)).replace(/(Tarjeta|Card) · [a-z ]*(devuelto|refunded)[a-z ]*/i, '') /* el estado del pago sí se ve */, sinVentas = (h) => h.replace(/"vendido":\d+/g, '') /* «Vendido hoy» suma el día del negocio, no es de este pedido */, hallado = (h) => (h.match(SUYO) ? h.slice(Math.max(0, h.search(SUYO) - 80), h.search(SUYO) + 40) : '');
        ok(conLee.test(d.ve) && SUYO.test(d.html), `${que}: quien lleva Cobros sí lo lee`);
        const llega = [sinVentas(a.html), sinVentas(e.html), detalle(a.ve), detalle(e.ve)];
        ok(!llega.some((h) => SUYO.test(h)), `${que}, sin Cobros: no le llega ni un monto del cobro ${llega.map(hallado).filter(Boolean)[0] ?? ''}`);
        ok(!/"noEntrega":\{/.test(a.html + e.html) && !/"cxNeg":\{[^}]*"dinero":"[^"]/.test(a.html + e.html) && (sinLee ? sinLee[0].test(a.ve) && sinLee[1].test(e.ve) && !DINERO.test(detalle(a.ve)) && !DINERO.test(detalle(e.ve)) : true), `${que}, sin Cobros: lee qué pasó, sin lo del dinero${sinLee ? '' : ' (nada que contar)'} · ${detalle(a.ve).match(/[^.]*(Cancelaste|No se pudo entregar|se canceló solo|El cliente canceló|Cerraste).{0,160}/)?.[0]?.slice(-190) ?? ''}`);
      } }
    // 25 dic · Uno que se pidió con tarjeta y pasó a pagarse en persona: el cliente lee lo mismo en «Mis pedidos», en su pedido y en la Ayuda, y el negocio en su panel. Paga sus platos ($44.56), sin los cargos de la app que se congelaron al pedir.
    { const M = P.accion('lib/margenes'), R = await M.reglaCargos(db, 'hzl'), K = { ...P.accion('lib/margenes-calculo').cargosDe(R, 4456, true), regla: R.regla } /* la regla que rige hoy: otra prueba pudo cambiarla */, viejo = `$${((4456 + K.servicio + K.pequeno) / 100).toFixed(2)}`, num = await pedido('confirmed', 'released', 'canceled', '0404', 4456, K); ok(K.servicio + K.pequeno > 0, `el pedido con tarjeta llevaba cargos de la app (${viejo})`); await db.query(`update operations set pay_mode = 'local' where number = $1 and business_id = $2`, [num, B]);
      const cl = { es: await como(cli, 'es'), en: await como(cli, 'en') }, abre = async (p, ruta, espera) => { await p.goto(ENT.B + ruta); await p.getByText(espera).filter({ visible: true }).first().waitFor(); return (await p.locator('body').innerText()).replace(/\s+/g, ' '); };
      for (const l of ['es', 'en']) for (const [donde, p, ruta, espera] of [['«Mis pedidos»', cl[l], '/cuenta/pedidos', '$44.56'], ['la página del pedido', cl[l], `/pedido/${num}`, '$44.56'], ['el panel', l === 'es' ? sin : sinEn, `/panel/${B}/hoy?det=ped:${num}`, '$44.56']]) {
        const x = await abre(p, ruta, espera).catch(async (e) => `${String(e.message).slice(0, 80)} · ${(await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 400)}`), suyo = donde === '«Mis pedidos»' ? x.slice(Math.max(0, x.indexOf(num) - 200), x.indexOf(num) + 200) : donde === 'el panel' ? x.slice(x.lastIndexOf(num)) : x;
        ok(suyo.includes('$44.56') && !suyo.includes(viejo), `pasó a pagarse en persona, ${donde} (${l}): dice $44.56${suyo.includes('$44.56') && !suyo.includes(viejo) ? '' : ` · ${suyo}`}`); }
      const ay = (await P.accion('lib/cuenta-suspendida').dineroEnCurso(cli)).find((o) => o.num === num); ok(ay?.total === 4456, `la cuenta suspendida, lo mismo (${JSON.stringify(ay)})`); }
  } catch (x) { H.cae(x); }
  await b.close();
  await H.fin();
})();
