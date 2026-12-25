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
    const pedido = async (status, pago, codigo, l4) => {
      const num = `9${String(Date.now()).slice(-7)}${crypto.randomInt(10, 99)}`, id = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, pay_status, client_key, subtotal_cents, total_cents, is_test, respond_by, confirmed_at, promised_at)
        values ($1, 'order', 'hzl', $2, $3, $4::text, case when $4::text = 'confirmed' then 'accepted' end, 'pickup', 'app', $5, gen_random_uuid(), 4567, 4567, true, now() + interval '9 minutes', case when $4::text = 'confirmed' then now() end, now() + interval '30 minutes') returning id::text`, [num, B, cli, status, pago])).id;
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
  } catch (x) { H.cae(x); }
  await b.close();
  await H.fin();
})();
