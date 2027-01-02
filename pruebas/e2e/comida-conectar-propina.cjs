// Conectar Comida, pieza 5 · La propina después de entregar o recoger, con cliente.limpio: la regla en la base (1521), el motor (+$1, +$2, +$5 y otra), la pantalla, el recibo y el correo.
// Crea su negocio y su gente (pruebas/lib/comida-local.cjs); al terminar lo cierra y los interruptores vuelven a como estaban. CAPTURAS=<carpeta> guarda 390 y 1440. SOLO_BASE=1: sin navegador.
const ENT = require('../lib/entorno.cjs');
const NN = require('../lib/negocio-nuevo.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 900)}`); } };
const FL = ['comida.propina_despues', 'cliente.limpio', 'pagos.apple_pay'];

(async () => {
  const K = await require('../lib/comida-local.cjs')('ccprop', 'Cocina de la propina', FL), { B, DU, q, q1, flag, pide, mueve, casa, persona, crypto, VISA } = K, U0 = ENT.B;
  const PD = K.L('propina-despues'), PED = K.L('pedidos'), COB = K.L('cobros'), PEDIR = K.PEDIR;
  const antesM = await q1(`select enabled from feature_flags where key = 'menu_completo'`); let br; const err = [];
  const limpio = (v) => q(`update feature_flags set enabled = $1, scope = 'all', cities = '{}' where key = 'cliente.limpio'`, [v]), propina = (c) => flag('comida.propina_despues', c);
  try {
    ok(K.antes.every((f) => f.key === 'cliente.limpio' || !f.enabled), 'la propina de después nace apagada', K.antes);
    await q(`delete from stripe_accounts where business_id = $1`, [B]);
    await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [B, DU]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const POLLO = await K.plato('Pollo guisado', 'Stewed chicken', 2000), REP = await persona('Juan'), OTRA = await persona('Otra');
    const DR = (await q1(`insert into delivery_drivers (business_id, city_id, user_id, kind, display_name, phone, vehicle, status, online, online_at, accepted_at) values ($1, 'hzl', $2, 'fixed', 'Juan Pérez', $3, 'moto', 'active', true, now(), now()) returning id::text`, [B, REP, `+1${NN.telLibre()}`])).id;
    const op = (num) => q1(`select id::text, user_id::text as u, status, tip_cents as tip, total_cents as total from operations where number = $1`, [num]);
    const tips = (id) => q(`select id::text, status as st, amount_cents as n, fee_cents as fee, refunded_cents as dev, stripe_payment_intent as pi, card_last4 as l4 from payments where operation_id = $1::bigint and kind = 'tip' order by payments.id`, [id]);
    /* Un pedido ya hecho: recogido, o entregado por su repartidor (rep), por otro (sinRep) o por DoorDash (dd). hace: desde cuándo. */
    const hecho = async (U, { rep, dd, domicilio, efectivo, vivo, hace = '5 minutes', extra = {} } = {}) => {
      const casaD = rep || dd || domicilio, r = await pide(U, [{ item: POLLO, ch: {}, q: 1 }], { ...(casaD ? { modo: 'delivery', direccion: await casa(U, -75.9700, 40.9620), entrega: { drop: 'puerta', note: '' } } : {}), ...(efectivo ? { pago: { tipo: 'efectivo' } } : {}), ...extra });
      if (!r.ok) throw new Error('pide: ' + JSON.stringify(r)); const id = (await op(r.numero)).id, a = await PED.cambiarPaso(B, r.numero, 'aceptar', DU); if (!a.ok) throw new Error(a.msg.es);
      if (!efectivo) await COB.cobrarOperacion(id);
      if (rep) await mueve(id, `update operations set driver_id = $2::bigint where id = $1::bigint`, [DR]);
      if (dd) await mueve(id, `insert into drive_deliveries (city_id, business_id, operation_id, attempt, external_delivery_id, status, fee_cents, tax_cents, tip_cents, accepted_at, picked_up_at, dasher_at, dasher_name, dasher_vehicle) values ('hzl', $2, $1::bigint, 1, $3, 'delivered', 500, 0, 0, now(), now(), now(), 'Kelly', 'Toyota gris')`, [B, `tl-ccprop-${id}`]);
      if (!vivo) { await mueve(id, `update operations set status = 'done', stage = $2, done_at = now() - $3::interval where id = $1::bigint`, [casaD ? 'delivered' : 'picked_up', hace]); await q(`insert into operation_events (operation_id, kind, actor, at) values ($1::bigint, $2, 'business', now() - $3::interval)`, [id, casaD ? 'delivered' : 'picked_up', hace]); }
      return { num: r.numero, id, u: U };
    };

    console.log('La base');
    await propina(['hzl']);
    { const C = await persona('Base'), pago = (o) => q1(`select id::text, amount_cents as n from payments where operation_id = $1::bigint and kind = 'full'`, [o.id]);
      // Se intenta escribir una propina directo en la base, sin pasar por la app, y se deshace: devuelve la regla que la paró (null: entró).
      const mete = async (o) => { const c = await K.db.connect(); try { await c.query('begin'); await c.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, fee_cents, status) values ($1::bigint, $2::uuid, $3, 'hzl', 'tip', 9, 'card', $4, 200, 0, 'captured')`, [o.id, o.u, B, `pi_sim_${crypto.randomUUID()}`]); return null; } catch (e) { return e.hint ?? e.message; } finally { await c.query('rollback'); c.release(); } };
      const disputa = async (o, estado, suelta) => { const p = await pago(o); await q(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', $5, 'general', $6, true)`, [`dp_ccprop_${crypto.randomUUID()}`, suelta ? null : p.id, o.id, B, p.n, estado]); };
      const sano = await hecho(C), abierta = await hecho(C), revisa = await hecho(C), suelta = await hecho(C), ganada = await hecho(C);
      await disputa(abierta, 'needs_response'); await disputa(revisa, 'under_review'); await disputa(suelta, 'needs_response', true); await disputa(ganada, 'won');
      ok((await mete(sano)) === null, 'un pedido pagado y sin nada pendiente: entra');
      for (const [o, m] of [[abierta, 'por contestar'], [revisa, 'en revisión'], [suelta, 'anotada en el pedido, sin su cobro']]) { const r = await mete(o); ok(r === 'propina_en_disputa', `el cobro del pedido está en disputa (${m}): no entra`, r); }
      ok((await mete(ganada)) === null, 'la disputa se cerró a favor del negocio: entra');
      const NU = await persona('Nueva'), DBL = K.L('db'), NC = K.L('negocio-cambios');
      await DBL.tx((c) => NC.ponerDueno(c, B, NU, 'transfer', null));
      { const r = await mete(sano); ok(r === 'propina_otro_banco', 'el pedido se cobró con la cuenta de banco de antes: no entra', r); }
      await DBL.tx((c) => NC.ponerDueno(c, B, DU, 'transfer', null)); ok((await mete(sano)) === null, 'vuelve esa cuenta: entra');
      if (!(await q1(`select 1 from stripe_accounts where business_id = $1 and charges_enabled`, [B]))) throw new Error('el negocio se quedó sin cuenta de cobro'); }
    console.log('El motor, desde la base');
    { const C = await persona('Motor'), o = await hecho(C), clave = crypto.randomUUID();
      const deja = (x = {}) => PD.dejarPropina(x.u ?? C, { numero: (x.o ?? o).num, propina: x.p ?? { k: 's200' }, pm: x.pm ?? VISA, clave: x.clave ?? crypto.randomUUID(), visto: x.visto ?? 200 });
      const v = await PD.propinaDespuesDe(C, o.num); ok(v.puede && v.opciones.map((z) => z.centavos).join() === '100,200,500' && v.repartidor === null && v.recien, 'se ofrece $1, $2 y $5', v);
      ok((await PD.propinaDespuesDe(OTRA, o.num)) === null && !(await deja({ u: OTRA })).ok && !(await tips(o.id)).length, 'otra persona ni la ve ni la deja');
      let r = await deja({ pm: 'pm_sim_visa_0002' }); ok(!r.ok && r.tarjeta && r.msg.es === 'Tu banco no dejó cobrar la propina. No se cobró nada: prueba con otra tarjeta.' && !(await tips(o.id)).length, 'el banco dice que no: se dice y no queda nada', r);
      r = await deja({ pm: 'pm_sim_visa_3184', clave }); ok(!r.ok && !!r.verificar && !(await tips(o.id)).length, 'el banco pide confirmar: todavía nada cobrado', r);
      const seis = await Promise.all([1, 2, 3, 4, 5, 6].map((n) => deja(n < 4 ? { clave: crypto.randomUUID() } : { p: { k: 's500' }, visto: 500 }))), t = await tips(o.id);
      ok(t.length === 1 && t[0].st === 'captured' && t[0].fee === 0 && seis.filter((z) => z.ok).every((z) => z.centavos === t[0].n), 'seis toques de dos pestañas, con montos distintos: una sola propina', { seis, t });
      ok((await q1(`select count(*)::int as n from sim_intents where status = 'requires_capture' and destination = $1 and amount_cents in (200, 500)`, [`acct_sim_${B}`])).n === 0 && (await q1(`select count(*)::int as n from sim_intents where status = 'succeeded' and destination = $1 and amount_cents in (200, 500)`, [`acct_sim_${B}`])).n === 1, 'y nada quedó apartado de los otros toques');
      const disp = await hecho(C), pd = await q1(`select id::text, amount_cents as n from payments where operation_id = $1::bigint and kind = 'full'`, [disp.id]); await q(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', $5, 'general', 'needs_response', true)`, [`dp_ccprop_${crypto.randomUUID()}`, pd.id, disp.id, B, pd.n]);
      ok(!(await PD.propinaDespuesDe(C, disp.num)).puede && !(await deja({ o: disp })).ok && !(await tips(disp.id)).length, 'con su cobro en disputa ni se ofrece ni se cobra'); }
    if (process.env.SOLO_BASE) return;

    console.log('La pantalla');
    await limpio(true); await q(`update feature_flags set enabled = true where key = 'menu_completo'`);
    br = await require('playwright').chromium.launch();
    const tel = NN.telLibre(), c0 = await br.newContext(), p0 = await c0.newPage(); await NN.entrarComo(p0, tel, { nombre: 'Laura' });
    const U = (await q1(`select id::text from users where phone = $1`, [`+1${tel}`])).id, galletas = await c0.cookies(); await c0.close();
    await q(`update users set email = $2, email_verified = true where id = $1::uuid`, [U, `ccprop-${crypto.randomUUID().slice(0, 8)}@example.test`]);
    const tarjeta = async (l4, def) => { const pm = `pm_sim_visa_${l4}_${crypto.randomBytes(4).toString('hex')}`; await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1::uuid, $2, 'visa', $3, '12/30', $4, true, 'active')`, [U, pm, l4, def]); return pm; };
    const P42 = await tarjeta('4242', true), P02 = await tarjeta('0002', false), P3D = await tarjeta('3184', false);
    const abre = async (num, { w = 390, lang = 'es' } = {}) => { const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: `${lang}-US`, ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
      await c.addCookies([...galletas.filter((x) => !['tl_lang', 'tl_ancho'].includes(x.name)), { name: 'tl_lang', value: lang, url: U0 }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`));
      await p.goto(`${U0}/pedido/${num}`); await p.locator('.lf-raiz:visible').first().waitFor(); await p.waitForFunction(() => document.querySelectorAll('.lf-raiz').length === 1); await p.waitForTimeout(900); return p; };
    const foto = async (p, k, w) => { await p.waitForTimeout(350); const t = (await p.locator('body').innerText()); ok(!/15 %|18 %|20 %|15%|18%|20%/.test(t), `${k} ${w}: sin porcentajes`); if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/${k}-${w}.png` }); };
    const sec = (p) => p.locator('[data-propina-pedido]'), sube = (p) => sec(p).evaluate((e) => e.scrollIntoView({ block: 'center' })), cierra = (p) => p.context().close();
    const dice = async (l, frases, no, m) => { const t = (await l.innerText()).replace(/\s+/g, ' '), falta = frases.filter((x) => !t.includes(x)), sobra = no.filter((x) => t.includes(x)); ok(!falta.length && !sobra.length, m, { falta, sobra, t }); };
    const hasta = async (f, m) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((z) => setTimeout(z, 200)); } ok(false, `no pasó: ${m}`); };
    const plazo = async (id) => q1(`select to_char(d, 'FMHH12:MI AM') as h, extract(day from d)::int as dia from (select (o.done_at + interval '7 days') at time zone c.timezone as d from operations o join cities c on c.id = o.city_id where o.id = $1::bigint) z`, [id]);

    // Recogido: la sección en la página, para el negocio.
    let o = await hecho(U, { extra: {} }), pz = await plazo(o.id);
    for (const w of [390, 1440]) for (const lang of ['es', 'en']) { const p = await abre(o.num, { w, lang }); await sube(p);
      await dice(sec(p), lang === 'es' ? ['¿Quieres dejar propina?', 'Es para Cocina de la propina, entera.', '+$1', '+$2', '+$5', 'Otra', 'Una por pedido, hasta el ', ` ${pz.dia}, ${pz.h}.`] : ['Want to leave a tip?', 'All of it goes to Cocina de la propina.', '+$1', '+$2', '+$5', 'Other', 'One per order, until ', ` ${pz.dia}, ${pz.h}.`], ['Ya dejaste', 'You already', 'Visa'], `recogido ${w} ${lang}`);
      await foto(p, `propina-recogido-${lang}`, w); await cierra(p); }
    { const p = await abre(o.num); const b = (t) => sec(p).getByRole('button', { name: t, exact: true }); await sube(p);
      await b('+$2').click(); await dice(sec(p), ['Visa 4242', 'Se cobra ahora, aparte del pedido', 'Cambiar', 'Dejar $2.00'], [], 'con un monto: la tarjeta y el botón'); await foto(p, 'propina-monto-es', 390);
      await b('+$2').click(); ok(await sec(p).getByText('Visa 4242').count() === 0, 'tocarlo otra vez lo quita');
      await sec(p).getByRole('button', { name: /^Otra/ }).click(); const h = p.getByRole('dialog', { name: 'Otra propina' }); await h.waitFor(); const caja = h.locator('input');
      ok(await h.getByRole('button', { name: 'Escribe cuánto' }).isDisabled(), 'sin escribir, no se puede poner'); await caja.fill('0.50'); await dice(h, ['La propina va de $1 a $100.'], [], 'menos de $1: se dice'); await caja.fill('120'); await dice(h, ['La propina va de $1 a $100.'], [], 'más de $100: se dice'); await foto(p, 'propina-otra-mal-es', 390);
      await caja.fill('3.5'); await h.getByRole('button', { name: 'Poner $3.50' }).click(); await dice(sec(p), ['Otra', '$3.50', 'Dejar $3.50'], [], 'otra cantidad: $3.50');
      // El banco dice que no; con otra tarjeta, dos toques.
      await sec(p).locator('[data-tarjeta-propina]').click(); const T = p.getByRole('dialog', { name: 'Cómo pagas' }); await T.waitFor(); await T.locator(`[data-tarjeta="${P02}"]`).click(); await T.getByRole('button', { name: 'Listo' }).click();
      await sec(p).getByRole('button', { name: 'Dejar $3.50' }).click(); await sec(p).getByRole('alert').waitFor(); await dice(sec(p), ['Visa 0002', 'Tu banco no dejó cobrar la propina. No se cobró nada: prueba con otra tarjeta.'], ['Se cobra ahora'], 'propina-banco: se dice en la fila');
      ok(await sec(p).getByRole('button', { name: 'Dejar $3.50' }).isDisabled() && !(await tips(o.id)).length, 'y no deja insistir con la misma'); await sube(p); await foto(p, 'propina-banco-es', 390);
      await sec(p).locator('[data-tarjeta-propina]').click(); const T2 = p.getByRole('dialog', { name: 'Tu banco no la aprobó' }); await T2.waitFor(); await T2.locator(`[data-tarjeta="${P42}"]`).click(); await T2.getByRole('button', { name: 'Listo' }).click();
      const correo = () => q(`select subject, text_body as t, idem_key as i from email_outbox where user_id = $1::uuid and idem_key like 'rcpt-prop-%' order by created_at`, [U]), c1 = (await correo()).length;
      await sec(p).getByRole('button', { name: 'Dejar $3.50' }).evaluate((e) => { e.click(); e.click(); }); await p.getByText('Propina de $3.50 enviada').waitFor(); await foto(p, 'propina-enviada-es', 390);
      await hasta(async () => (await tips(o.id))[0]?.st === 'captured', 'cobrada'); const t = await tips(o.id); ok(t.length === 1 && t[0].n === 350 && t[0].fee === 0 && t[0].l4 === '4242', 'dos toques: un cobro de $3.50, entero', t);
      { const k = await q(`select subject as s, status as st, amount_cents as n, ref from action_keys where user_id = $1::uuid and kind = 'propina_despues' order by opened_at`, [U]), d = k.filter((z) => z.st === 'done'); ok(d.length === 1 && d[0].s === `${o.num}-350` && d[0].n === 350 && d[0].ref === `payments:${t[0].id}` && k.filter((z) => z.st === 'no').length === 1, 'la llave la dio el servidor: la del rechazo se dejó y la otra queda cerrada con su cobro', k); }
      await hasta(async () => (await correo()).length === c1 + 1, 'el correo'); const m = (await correo()).at(-1); ok(/Propina después \(Visa 4242, cobro aparte\)/.test(m.t) && m.t.includes('$3.50'), 'el recibo llega otra vez al correo, con la propina', m.t.slice(0, 600)); await cierra(p); }
    for (const [w, lang] of [[390, 'es'], [1440, 'es'], [390, 'en'], [1440, 'en']]) { const p = await abre(o.num, { w, lang }); await sube(p);
      await dice(sec(p), lang === 'es' ? ['Gracias por la propina', 'Para Cocina de la propina, entera.', 'Visa 4242', '$3.50'] : ['Thanks for the tip', 'All of it goes to Cocina de la propina.', 'Visa 4242', '$3.50'], ['+$1'], `ya la dejó ${w} ${lang}`); await foto(p, `propina-dejada-${lang}`, w);
      await p.locator('[data-tu-pedido]').click(); const f = p.locator('[data-propina-despues]').first(); await dice(f, lang === 'es' ? ['Propina después', 'Visa 4242, cobro aparte', '$3.50'] : ['Tip afterwards', 'Visa 4242, separate charge', '$3.50'], [], `«Tu pedido» la lleva después del total ${w} ${lang}`);
      await p.getByRole('button', { name: lang === 'es' ? /recibo/i : /receipt/i }).first().click(); const h = p.getByRole('dialog').first(); await h.waitFor(); await dice(h.locator('[data-propina-despues]'), ['Visa 4242', '$3.50'], [], `el recibo también ${w} ${lang}`); await h.locator('[data-propina-despues]').scrollIntoViewIfNeeded(); await foto(p, `propina-recibo-${lang}`, w); await cierra(p); }

    // Devuelto el pedido entero: la propina vuelve con él.
    { const f = await q1(`select id::text, amount_cents as n from payments where operation_id = $1::bigint and kind = 'full'`, [o.id]); await COB.devolverPago({ paymentId: f.id, centavos: f.n, por: 'business', actorId: DU, motivo: 'prueba', idem: `t-${crypto.randomUUID()}` }); await PD.barrerPropinas(); await PD.barrerPropinas();
      const t = await tips(o.id); ok(t[0].st === 'refunded' && t[0].dev === 350 && (await q1(`select count(*)::int as n from refunds where payment_id = $1::bigint`, [t[0].id])).n === 1, 'devuelto el pedido: la propina vuelve, una vez', t);
      for (const w of [390, 1440]) { const p = await abre(o.num, { w }); await sube(p); await dice(sec(p), ['Te devolvimos la propina', 'Volvió con el pedido, a la misma tarjeta.', 'Visa 4242', '$3.50'], ['+$1', 'Gracias'], `propina-devuelta ${w}`); await foto(p, 'propina-devuelta-es', w); await cierra(p); } }

    // Entregado por su repartidor hace un momento: el botón junto a él y «Tu entrega». El banco pide confirmar.
    o = await hecho(U, { rep: true, extra: { propina: { k: 'p18' } } }); ok((await op(o.num)).tip === 360, 'al pedir dejó $3.60', await op(o.num));
    for (const [w, lang] of [[1440, 'en'], [1440, 'es'], [390, 'en'], [390, 'es']]) { const p = await abre(o.num, { w, lang }), b = p.locator('button[data-propina-pedido]'); ok((await b.innerText()).trim() === (lang === 'es' ? 'Propina' : 'Tip'), `entregado: el botón junto a quien lo llevó ${w} ${lang}`); await foto(p, `entregado-${lang}`, w);
      await b.click(); const h = p.getByRole('dialog').first(); await h.waitFor(); await dice(h, lang === 'es' ? ['Tu entrega', '¿Algo más para Juan?', 'Ya dejaste $3.60. Toda es para Juan: el negocio se la paga.', '+$1', '+$2', '+$5', 'Otra', 'Ahora no', 'Enviar'] : ['Your delivery', 'Anything extra for Juan?', 'You already left $3.60. It all goes to Juan: the business pays it out.', '+$1', 'Other', 'Not now', 'Send'], ['Visa'], `tu entrega ${w} ${lang}`);
      await foto(p, `tu-entrega-${lang}`, w); await h.getByRole('button', { name: '+$2', exact: true }).click(); await dice(h, lang === 'es' ? ['Visa 4242', 'Enviar, con $2.00'] : ['Visa 4242', 'Send, with $2.00'], [], `con $2 ${w} ${lang}`); await foto(p, `tu-entrega-monto-${lang}`, w);
      if (w === 390 && lang === 'es') { // rechazo, luego la que pide confirmar
        await h.locator('[data-tarjeta-propina]').click(); let T = p.getByRole('dialog', { name: 'Cómo pagas' }); await T.waitFor(); await T.locator(`[data-tarjeta="${P02}"]`).click(); await T.getByRole('button', { name: 'Listo' }).click(); await h.getByRole('button', { name: 'Enviar, con $2.00' }).click(); await h.getByRole('alert').waitFor(); await dice(h, ['Tu banco no dejó cobrar la propina.'], [], 'calificar-banco: se dice en la fila'); await foto(p, 'calificar-banco-es', 390);
        await h.locator('[data-tarjeta-propina]').click(); T = p.getByRole('dialog', { name: 'Tu banco no la aprobó' }); await T.waitFor(); await T.locator(`[data-tarjeta="${P3D}"]`).click(); await T.getByRole('button', { name: 'Listo' }).click(); await h.getByRole('button', { name: 'Enviar, con $2.00' }).click();
        const V = p.locator('[data-pantalla="PAGO-3DS"]'); await V.waitFor(); ok(!(await tips(o.id)).length, 'mientras el banco pregunta, nada cobrado'); await V.getByRole('button', { name: 'Confirmar con mi banco' }).click(); await p.getByText('$2.00 de propina').waitFor(); await foto(p, 'tu-entrega-enviada-es', 390);
        const t = await tips(o.id); ok(t.length === 1 && t[0].st === 'captured' && t[0].n === 200 && t[0].l4 === '3184', 'confirmado: un cobro de $2.00', t); ok((await p.getByRole('dialog').first().innerText()).includes('Cocina de la propina'), 'y sigue calificar el negocio');
        ok((await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = 'drv_propina' and ref_id = $2`, [REP, o.num])).n === 1, 'quien lo llevó se entera, una vez'); }
      await cierra(p); }
    for (const [w, lang, d] of [[390, 'es', 'Sumaste $2'], [1440, 'en', 'Added $2']]) { const p = await abre(o.num, { w, lang }), b = p.locator('button[data-propina-pedido]'); ok((await b.innerText()).trim() === d && await b.isDisabled(), `ya la dejó: «${d}» ${w}`); await foto(p, `entregado-sumada-${lang}`, w); await cierra(p); }
    // Recién entregado y devuelto entero: la propina volvió, y nada dice que se sumó.
    { const f = await q1(`select id::text, amount_cents as n from payments where operation_id = $1::bigint and kind = 'full'`, [o.id]); await COB.devolverPago({ paymentId: f.id, centavos: f.n, por: 'business', actorId: DU, motivo: 'prueba', idem: `t-${crypto.randomUUID()}` }); await PD.barrerPropinas(); await PD.barrerPropinas(); ok((await tips(o.id))[0].st === 'refunded' && (await PD.propinaDespuesDe(U, o.num)).recien, 'recién entregado: la propina vuelve con el pedido');
      for (const [w, lang] of [[390, 'es'], [1440, 'en']]) { const p = await abre(o.num, { w, lang }); await dice(p.locator('.lf-raiz').first(), [lang === 'es' ? 'Te devolvimos la propina' : 'We refunded the tip'], ['Sumaste', 'Added $'], `recién entregado, devuelta: se dice ${w} ${lang}`); ok(await sec(p).count() === 1, 'una sola vez'); await cierra(p); } }
    // Días después va en la página, con el nombre de quien lo llevó; y para otra persona, «lo llevó».
    o = await hecho(U, { rep: true, hace: '2 days', extra: { propina: { k: 'p18' } } });
    for (const [w, lang] of [[390, 'es'], [1440, 'es'], [390, 'en'], [1440, 'en']]) { const p = await abre(o.num, { w, lang }); await sube(p); await dice(sec(p), lang === 'es' ? ['¿Una propina para Juan?', 'Es para Juan, que te lo llevó: el negocio se la paga. Ya dejaste $3.60 al pedir.'] : ['A tip for Juan?', 'It goes to Juan, who delivered it: the business pays it out. You already left $3.60 when ordering.'], [], `propina-despues ${w} ${lang}`); await foto(p, `propina-despues-${lang}`, w); await cierra(p); }
    // Dos pestañas: la segunda no cobra otra vez.
    { const a = await abre(o.num), b = await abre(o.num, { w: 1440 }); for (const [p, t] of [[a, '+$1'], [b, '+$5']]) await sec(p).getByRole('button', { name: t, exact: true }).click();
      await a.getByRole('button', { name: 'Dejar $1.00' }).click(); await a.getByText('Propina de $1.00 enviada').waitFor(); await b.getByRole('button', { name: 'Dejar $5.00' }).click(); await b.getByText('Gracias por la propina').waitFor(); const t = await tips(o.id); ok(t.length === 1 && t[0].n === 100, 'dos pestañas: queda la primera, y la otra lo dice', t); await cierra(a); await cierra(b); }

    console.log('Donde no va');
    for (const [k, x] of [['doordash', { dd: true }], ['efectivo', { efectivo: true }], ['pasado el plazo', { hace: '7 days 1 minute' }]]) { const z = await hecho(U, x), p = await abre(z.num); ok(await sec(p).count() === 0, `${k}: no sale nada de propina`); await cierra(p); }
    { const z = await hecho(U); await mueve(z.id, `update payments set cartera = 'apple' where operation_id = $1::bigint and kind = 'full'`); const p = await abre(z.num); await p.locator('[data-tu-pedido]').click(); ok((await p.locator('[data-dinero]').first().innerText()).includes('Apple Pay, Visa 4242'), 'el pedido dice con qué cartera se pagó', await p.locator('[data-dinero]').first().innerText());
      await p.getByRole('button', { name: /recibo/i }).first().click(); const h = p.getByRole('dialog').first(); await h.waitFor(); ok((await h.innerText()).includes('Apple Pay, Visa 4242'), 'y el recibo también', await h.innerText()); await foto(p, 'recibo-cartera-es', 390); await cierra(p); }

    console.log('Otro estado y otra zona horaria');
    await q(`insert into cities (id, name, state, status, center, radius_options, default_radius, timezone, tax_rate, zips, open_rule, sort, towns) select 'ccprop-hi', 'Hilo', 'HI', status, center, radius_options, default_radius, 'Pacific/Honolulu', 0.045, '{96720}', open_rule, 99, '[]' from cities where id = 'hzl' on conflict (id) do update set status = excluded.status`);
    o = await hecho(U); await mueve(o.id, `update operations set city_id = 'ccprop-hi' where id = $1::bigint`); await q(`update businesses set city_id = 'ccprop-hi' where id = $1`, [B]); await mueve(o.id, `update payments set city_id = 'ccprop-hi' where operation_id = $1::bigint`);
    { let p = await abre(o.num); ok(await sec(p).count() === 0, 'encendido en otra ciudad: no sale'); await cierra(p); await propina(['hzl', 'ccprop-hi']); pz = await plazo(o.id); p = await abre(o.num); await sube(p); await dice(sec(p), [` ${pz.dia}, ${pz.h}.`, '¿Quieres dejar propina?'], [], `el plazo va en la hora de Hilo, HI (${pz.h})`); await foto(p, 'propina-otra-zona-es', 390);
      await sec(p).getByRole('button', { name: '+$5', exact: true }).click(); 
      // La respuesta se pierde cuando el servidor ya cobró: el mismo toque otra vez no cobra de nuevo.
      let corta = true; await p.route('**/pedido/*', async (r) => { const x = r.request(); if (corta && x.method() === 'POST' && (x.postData() ?? '').includes('"visto":500')) { corta = false; await r.fetch(); return r.abort(); } return r.continue(); });
      await p.getByRole('button', { name: 'Dejar $5.00' }).click(); await sec(p).getByRole('alert').waitFor(); ok(!corta && (await sec(p).getByRole('alert').innerText()).includes('no se repite'), 'se perdió la respuesta: se puede tocar otra vez', await sec(p).innerText());
      await p.getByRole('button', { name: 'Dejar $5.00' }).click(); await p.getByText('Propina de $5.00 enviada').waitFor(); { const t = await tips(o.id); ok(t.length === 1 && t[0].n === 500 && t[0].st === 'captured', 'y hay un solo cobro', t); } await cierra(p); }
    await q(`update businesses set city_id = 'hzl' where id = $1`, [B]);

    console.log('Apagado');
    NN.sinTopeDePedidos(tel); o = await hecho(U); await propina([]); { const p = await abre(o.num); ok(await sec(p).count() === 0, 'sin la propina de después: no sale nada'); await cierra(p); }
    await propina(['hzl']); await limpio(false); { const c = await br.newContext({ viewport: { width: 390, height: 844 } }); await c.addCookies(galletas.filter((x) => x.name !== 'tl_ancho')); const p = await c.newPage(); await p.goto(`${U0}/pedido/${o.num}`); await p.locator('[data-pantalla="APP-NEG-PEDIDO"]').waitFor(); ok(await p.locator('[data-lc], [data-propina-pedido]').count() === 0, 'sin cliente.limpio: la pantalla de siempre, sin propina'); await c.close(); }
    ok(!err.length, 'sin errores en la página', err.slice(0, 5));
  } catch (e) { fallas++; console.log('✗ ' + (e.stack || e.message)); }
  finally { if (br) await br.close(); await q(`update feature_flags set enabled = $1 where key = 'menu_completo'`, [antesM.enabled]).catch(() => undefined); await q(`update businesses set city_id = 'hzl' where id = $1`, [B]).catch(() => undefined); await q(`update cities set status = 'off' where id = 'ccprop-hi'`).catch(() => undefined); await K.fin(); console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0); }
})();
