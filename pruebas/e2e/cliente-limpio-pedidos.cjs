// 31 dic (LV, MG) · La app nueva del cliente (cliente.limpio), el dinero: pagar, el pedido en vivo, «se está tardando», cancelar, ayuda, recibo, una venta con fecha y la cita.
//   1 · Apagado: pagar y el pedido son los de siempre. 2 · Encendido, en 390 (ES y EN), 820 y 1440: cada pantalla es la nueva, no se sale de ancho, un título, ningún botón sin nombre.
//   3 · Tarjeta, cupón y propina de porcentaje: dos toques, un pedido y un cobro, y lo que dice la pantalla es lo de la base; otra propina. 4 · Efectivo. 5 · El estado cambia solo en la pantalla.
//   6 · Recibo. 7 · Ayuda. 8 · Cancelar suelta la retención, una vez. 9 · Tarde: cancelar devuelve todo. 10 · La venta con fecha: dos toques, un cobro. 11 · La cita: verla y cancelarla.
// Se localiza por data-*, papel o posición, no por la frase del botón (los textos se igualan al modelo). Todo se mira también en la base. Crea su negocio (abierto las 24 horas), su gente y sus ventas; al terminar cierra lo suyo y los interruptores vuelven a como estaban.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const NN = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const CI = require('../lib/citas-negocio-base.cjs');
const X = require('./_fogon.cjs')();
const { db, q1, ok } = X, B = ENT.B, CUPON = `CL${X.RUN.slice(0, 6).toUpperCase()}`;
const plata = (c) => `$${(c / 100).toFixed(2)}`, leeCents = (t) => Math.round(Number(/\$([\d,]+(?:\.\d+)?)/.exec(t)[1].replace(/,/g, '')) * 100);
const hasta = async (f, m, s = 30) => { const t = Date.now(); let x; while (Date.now() - t < s * 1000) { x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 200)); } throw new Error(`no pasó: ${m}`); };
const toca = async (l) => { const x = l.locator('visible=true').first(); await hidratado(x); await x.click(); };
// Dos toques antes de que la pantalla alcance a apagar el botón.
const dosToques = async (l) => { const x = l.locator('visible=true').first(); await hidratado(x); await hasta(() => x.isEnabled(), 'el botón encendido'); await x.evaluate((e) => { e.click(); e.click(); }); };

(async () => {
  const antes = await q1(`select enabled from feature_flags where key = 'cliente.limpio'`), fogon = await q1(`select enabled, scope, cities from feature_flags where key = 'comida.fogon'`);
  if (!antes || !fogon) throw new Error('precondición: faltan los interruptores cliente.limpio y comida.fogon');
  const pone = (v) => db.query(`update feature_flags set enabled = $1 where key = 'cliente.limpio'`, [v]);
  let br, biz, seccion = ''; const err = [];
  const parte = async (t, f) => { seccion = t; console.log(t); try { await f(); } catch (e) { ok(false, `${t} · se cortó: ${String(e.message).split('\n').slice(0, 3).join(' ')}`);
    const p = br.contexts().at(-1)?.pages()[0]; if (p) console.log(`    ${p.url()} dice: ${(await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 1200)}`); } };
  try {
    await db.query(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'comida.fogon'`);
    // ── Lo suyo: un negocio de comida con su dueña y su repartidor, y una persona con tarjeta y dirección ──
    const N = await X.negocio({ nombre: `Cocina Limpia ${X.RUN}` }); biz = N.id;
    await db.query(`update businesses set geo = st_geogfromtext('POINT(-75.9746 40.9584)'), address = '77 Calle de Prueba' where id = $1`, [biz]);
    await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","00:00"]]' from generate_series(0, 6) d on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [biz]);
    await db.query(`update delivery_settings set pickup = true, delivery = true, pay_card = true, pay_cash_pickup = true, ask_tip = true, auto_accept = false, fee_cents = 400, min_order_cents = 0, zone_mi = 5, who = 'team' where business_id = $1`, [biz]);
    const chofer = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) select $1, id, 'Reparte', phone, 'auto', 'active', true, now(), now() from users where id = $2::uuid returning id::text`, [biz, await X.persona('Reparte')])).id;
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Platos","en":"Items"}') returning id::text`, [biz])).id;
    const IT = (await q1(`insert into items (business_id, module, section_id, name, descr, price_cents, tax_pct, channels) values ($1, 'menu', $2::bigint, '{"es":"Pollo en salsa","en":"Chicken in sauce"}', '{"es":"","en":""}', 1875, 6, '{pick,dlv}') returning id::text`, [biz, sec])).id;
    await db.query(`insert into business_posts (business_id, city_id, kind, title, body, coupon_code, coupon_off_cents, coupon_min_cents, coupon_uses, ends_at, created_by) values ($1, 'hzl', 'cupon', 'Para quienes nos siguen', '$3 menos', $2, 300, 1000, 5, now() + interval '1 day', $3)`, [biz, CUPON, N.du]);
    br = await chromium.launch();
    const tel = NN.telLibre(), c0 = await br.newContext(), p0 = await c0.newPage(); await NN.entrarComo(p0, tel, { nombre: 'Clienta' }); NN.tarjeta(tel); NN.direccion(tel);
    const U = (await q1(`select id::text from users where phone = $1`, [`+1${tel}`])).id, galletas = await c0.cookies(); await c0.close();
    await db.query(`insert into follows (follower_user_id, target_kind, target_id) values ($1, 'business', $2) on conflict do nothing`, [U, biz]);
    const pagina = async (w, lang = 'es') => {
      const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: `${lang}-US`, ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
      await c.addCookies([...galletas.filter((x) => !['tl_lang', 'tl_ancho'].includes(x.name)), { name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`)); return p;
    };
    const carrito = async (p, q, modo) => { if (!p.url().startsWith(B)) await p.goto(`${B}/n/${biz}`); await p.evaluate(([b, id, q, modo]) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ [b]: { at: Date.now(), lines: [{ id, ch: {}, q, nt: '', k: {} }] } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ [b]: modo })); }, [biz, IT, q, modo]); };
    const alPago = async (p, q, modo) => { await carrito(p, q, modo); await p.goto(`${B}/n/${biz}/pagar`); await hidratado(p.locator('[data-lc][data-pantalla="APP-NEG-CHECKOUT"] .lc-gde').locator('visible=true').first()); };
    const paso = async (n, que) => { const r = await X.L('pedidos').cambiarPaso(biz, n, que, N.du); if (!r.ok) throw new Error(`${que}: ${r.msg.es}`); if (que === 'aceptar') await X.L('cobros').cobrarOperacion((await X.op(n)).id); };
    // Un pedido hecho por el servidor, para las pantallas que no prueban el pago.
    const RC = await X.L('margenes').reglaCargos(db, 'hzl'), tasa = (await q1(`select tasa_articulo($1::bigint, 'hzl')::float as t`, [IT])).t, pm = (await q1(`select stripe_pm_id as pm from payment_methods where user_id = $1 and status = 'active'`, [U])).pm;
    const pide = async (q) => { const sub = 1875 * q, k = X.L('margenes-calculo').cargosDe(RC, sub, true); NN.sinTopeDePedidos(tel);
      const r = await X.L('pedir').crearPedido(U, { negocio: biz, lineas: [{ item: IT, ch: {}, q }], cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'tarjeta', pm }, regla: RC.regla, visto: { envio: 0, propina: 0, total: sub + Math.round((sub * tasa) / 100) + k.servicio + k.pequeno } }, 'pruebas');
      if (!r.ok) throw new Error(`crearPedido: ${r.msg.es}`); return r.numero; };
    const total = (p) => p.locator('.lf-kv[data-total] b').last().innerText().then(leeCents);
    const abreCuenta = async (p) => { const f = p.locator('[data-tu-pedido]'); await toca(f); await hasta(async () => await f.getAttribute('aria-expanded') === 'true', '«Tu pedido» abierto'); }; // el total y cómo se paga van ahí
    const numeroDe = async (p) => { await p.waitForURL(/\/pedido\/\d+$/, { timeout: 60000 }); return p.url().split('/').pop(); };
    const cobros = (n) => q1(`select count(*)::int as n, min(p.status) as st, sum(p.amount_cents)::int as monto, sum(p.refunded_cents)::int as dev, min(s.status) as sim, sum(s.captured_cents)::int as cap from payments p join operations o on o.id = p.operation_id left join sim_intents s on s.id = p.stripe_payment_intent where o.number = $1`, [n]);
    const pedidos = async () => (await q1(`select count(*)::int as n from operations where user_id = $1 and business_id = $2`, [U, biz])).n, intentos = async () => (await q1(`select count(*)::int as n from sim_intents where card = $1`, [pm])).n;

    // La pantalla del pedido, ya cerrado: sin pasos ni nada que decidir, y la base dice lo mismo.
    const cancelado = async (p, n) => { await p.waitForURL(new RegExp(`/pedido/${n}$`)); await p.locator('.lf-raiz[data-pantalla="APP-NEG-PEDIDO"]').waitFor(); await p.waitForFunction(() => !document.querySelector('.lv-pasos, .lf-pas, [data-tarde], [data-cancelar-total]')); await hasta(async () => (await X.op(n)).status === 'cancelled', 'cancelado en la base'); };

    const vivo = await pide(3), hecho = await pide(4); await paso(hecho, 'aceptar'); await paso(hecho, 'listo'); await paso(hecho, 'entregado');
    const V = await X.venta(biz, { Flan: { hay: 9, cents: 900 } }), enlace = (await q1(`select enlace from fogones where id = $1::bigint`, [V.v])).enlace;
    const duena = { id: await X.persona('Dora') }, S = CI.negocio('NEG-BELL', 'limpio', duena), sv = CI.servicio(S.id, null, 8900); CI.hace(sv, S.dueno);
    const cita = CI.cita(S.id, { id: U }, '', { d: 5, h: 15 }, { svc: sv, dep: 2000 });

    await parte('1 · Apagado', async () => { await pone(false); const p = await pagina(390);
      await carrito(p, 2, 'pickup');
      for (const [r, s] of [[`/n/${biz}/pagar`, '[data-pantalla="APP-NEG-CHECKOUT"]'], [`/pedido/${vivo}`, '[data-pantalla="APP-NEG-PEDIDO"]']]) { await p.goto(B + r); await p.locator(s).first().waitFor(); ok(await p.locator('.lf-raiz, [data-lc]').count() === 0, `apagado: ${r.replace(biz, '…')} es la de siempre`); }
      await p.context().close(); });
    await pone(true);

    await parte('2 · Encendido, en cada ancho', async () => {
      const PAG = [[`/n/${biz}/pagar`, '[data-pantalla="APP-NEG-CHECKOUT"]'], [`/pedido/${vivo}`, '[data-pantalla="APP-NEG-PEDIDO"]'], [`/pedido/${vivo}/cancelar`, '[data-pantalla="APP-NEG-PEDIDO"]', '[data-cancelar-total]'], [`/pedido/${hecho}/ayuda?de=compa`, '[data-pantalla="APP-NEG-PEDIDO-AYUDA"]'], [`/pedido/${hecho}`, '[data-pantalla="APP-NEG-PEDIDO"]'], [`/venta/${enlace}`, '[data-pantalla="FOGON-VENTA"]'], [`/cita/${cita}`, ':has([data-screen-label^="APP-NEG-CITA"])']];
      await Promise.all([[390, 'es'], [390, 'en'], [820, 'es'], [1440, 'es']].map(async ([w, l]) => { const p = await pagina(w, l); await carrito(p, 2, 'delivery');
        for (const [r, s, hoja] of PAG) { await p.goto(B + r); await p.locator(`.lf-raiz${s}`).first().waitFor(); if (hoja) await p.locator(hoja).waitFor(); await hidratado(p.locator(`.lf-raiz${s} button`).locator('visible=true').first());
          const x = await p.evaluate(() => { const v = (e) => { const c = e.getBoundingClientRect(); return c.width > 0 && c.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, L = [...document.querySelectorAll('.lf-raiz button, .lf-raiz a')].filter(v);
            return { d: document.documentElement.scrollWidth - innerWidth, h1: [...document.querySelectorAll('h1')].filter(v).map((e) => e.textContent), mudos: L.filter((e) => !(e.getAttribute('aria-label') || e.textContent || '').trim()).map((e) => e.outerHTML.slice(0, 90)), ll: /\{\w+\}|undefined|NaN/.test(document.body.innerText) }; });
          ok(x.d <= 0 && x.h1.length === 1 && !x.mudos.length && !x.ll, `${w} ${l} ${r.replace(biz, '…').replace(enlace, '…')}: nueva, sin salirse de ancho, un título y todo con nombre (${JSON.stringify(x)})`); }
        await p.context().close(); })); });

    await paso(vivo, 'rechazar'); // ya se miró; con tres esperando respuesta no se puede pedir otro (K1b)
    const m = await pagina(390); let uno;
    await parte('3 · Tarjeta, cupón y propina', async () => { NN.sinTopeDePedidos(tel); await alPago(m, 2, 'delivery');
      const cup = m.locator('[data-cupon] button').first(); await hidratado(cup); await cup.click(); const h = m.getByRole('dialog').first(); await hidratado(h.locator('input').first()); await h.locator('input').first().fill(CUPON); await toca(h.locator('.lc-gde')); await h.waitFor({ state: 'detached' });
      ok((await m.locator('[data-cupon-linea] b').innerText()).includes('$3.00'), 'el cupón quita $3.00 y lo dice');
      ok(/Se cobra cuando el negocio (acepte|diga que sí)\./.test(await m.locator('.lf-lado .lf-leg').first().innerText()), 'bajo el total dice cuándo se cobra');
      const nada = m.locator('[data-propina] button').first(), antesT = await total(m), p18 = leeCents(await m.locator('[data-propina] button').filter({ hasText: '18%' }).locator('small').innerText()); ok(/^Nada/.test(await nada.innerText()), 'la primera propina es «Nada»'); await toca(nada); await hasta(async () => await total(m) === antesT - p18, 'sin propina el total baja lo de la propina');
      const veinte = m.locator('[data-propina] button').filter({ hasText: '20%' }); await toca(veinte); await hasta(async () => (await veinte.getAttribute('aria-pressed')) === 'true', '20 % elegido');
      const prop = leeCents(await veinte.locator('small').innerText()), t = await total(m), n0 = await pedidos(), i0 = await intentos();
      ok(prop === 750, `la propina del 20 % de $37.50 es ${plata(prop)}`);
      await dosToques(m.locator('.lf-barra .lc-gde')); uno = await numeroDe(m); await m.locator('.lf-raiz[data-pantalla="APP-NEG-PEDIDO"]').waitFor();
      const o = await X.op(uno), g = await cobros(uno);
      ok(await pedidos() === n0 + 1 && await intentos() === i0 + 1 && g.n === 1, `dos toques: un pedido y un cobro (${await pedidos() - n0} y ${await intentos() - i0})`);
      ok(o.total_cents === t && g.monto === t && g.st === 'held' && g.sim === 'requires_capture', `el total de la pantalla (${plata(t)}) es el de la base y el retenido`);
      ok(o.tip_cents === prop && o.discount_cents === 300 && o.delivery_cents === 400, `la propina que enseñó es la que queda (${plata(o.tip_cents)}), con su cupón y su envío`);
      await abreCuenta(m); ok(await total(m) === t, 'y el pedido en vivo dice el mismo total'); });

    let otra;
    await parte('3b · Otra propina', async () => { NN.sinTopeDePedidos(tel); const p = await pagina(390); await alPago(p, 3, 'delivery'); await toca(p.locator('[data-propina] button').last());
      const h = p.getByRole('dialog').first(), v = h.locator('[data-propina-otra] input'); await hidratado(v); await v.fill('3.50'); await toca(h.locator('.lc-gde')); await h.waitFor({ state: 'detached' });
      const t = await total(p); await toca(p.locator('.lf-barra .lc-gde')); otra = await numeroDe(p); const o = await X.op(otra); ok(o.tip_cents === 350 && o.total_cents === t, `otra propina: $3.50, y el total ${plata(t)} es el de la base`); await p.context().close(); });

    let efe;
    await parte('4 · Efectivo', async () => { NN.sinTopeDePedidos(tel); const p = await pagina(1440); await alPago(p, 1, 'pickup'); await toca(p.locator('[data-screen-label="Checkout · tarjeta"]')); const h = p.getByRole('dialog').first(); await hidratado(h.locator('[data-pago="cash"] input')); await h.locator('[data-pago="cash"]').click(); await toca(h.locator('.lc-gde')); await h.waitFor({ state: 'detached' });
      const t = await total(p), i0 = await intentos(), n0 = await pedidos(); await dosToques(p.locator('.lf-lado .lc-gde')); efe = await numeroDe(p); const o = await X.op(efe), g = await cobros(efe);
      ok(await pedidos() === n0 + 1 && o.pay_mode === 'local' && g.n === 0 && await intentos() === i0, 'efectivo: un pedido, se paga en el local y no hay ningún cobro');
      ok(o.total_cents === t && o.service_fee_cents === 0 && o.small_order_fee_cents === 0, `efectivo: ${plata(t)} en la pantalla y en la base, sin cargo de servicio`);
      await abreCuenta(p); const t0 = await p.locator('.lf-raiz').innerText(); ok(t0.includes('Pagas en el local al recoger.') && !/en efectivo/.test(t0), 'al recoger dice «en el local», nunca «en efectivo»'); await p.context().close(); });

    await parte('4b · Contestan después de la hora', async () => { const c = await db.connect(), pon = async (q) => { try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(q, [uno]); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } };
      try { const p = await pagina(390), dice = async () => { await p.goto(`${B}/pedido/${uno}`); await p.locator('.lf-raiz h2').first().waitFor(); await hasta(async () => await p.locator('.lf-raiz').count() === 1, 'una sola página'); return p.locator('.lf-raiz').innerText(); }, LL = /Llega (entre|a)/;
        await pon(`update operations set respond_by = ready_at - interval '1 minute' where number = $1`); ok(LL.test(await dice()), 'si contestan antes, dice cuándo llega');
        await pon(`update operations set respond_by = ready_at + interval '20 minutes' where number = $1`); const x = await dice(); ok(!LL.test(x) && x.includes('Esperando que acepten'), 'si pueden contestar después, no promete cuándo llega'); await p.context().close(); } finally { c.release(); } });

    await parte('4c · De qué negocio es cada aviso, y llamar desde el chat', async () => { const nom = `Cocina Limpia ${X.RUN}`, p = await pagina(390);
      await db.query(`insert into notifications (user_id, city_id, tpl, title, body, ref_kind, ref_id) values ($1, 'hzl', 'ord_ok', 'Mio', 'Cuerpo del mio', 'order', $2), ($1, 'hzl', 'ord_ok', 'Sin orden suya', 'Cuerpo sin orden', 'order', $3)`, [U, hecho, (await q1(`select number from operations where user_id <> $1 and kind = 'order' and business_id <> $2 limit 1`, [U, biz])).number]);
      await p.goto(`${B}/avisos`); const fila = (t) => p.locator('.lf-raiz .cl-r').filter({ hasText: t }).locator('visible=true').first(); await fila('Cuerpo del mio').waitFor();
      ok((await fila('Cuerpo del mio').innerText()).includes(nom), 'el aviso de su pedido dice el negocio'); ok((await fila('Cuerpo del mio').innerText()).includes('Mio. Cuerpo del mio'), 'y su título, que dice qué pasó, abre el texto'); ok((await fila('Cuerpo sin orden').innerText()).includes('Sin orden suya'), 'el de un pedido que no es suyo no dice de quién es');
      { const neutro = async (v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(v ? `update operations set details = coalesce(details, '{}'::jsonb) || '{"neutro": true}'::jsonb where number = $1` : `update operations set details = details - 'neutro' where number = $1`, [hecho]); await c.query('commit'); } finally { c.release(); } };
        try { await neutro(true); await p.goto(`${B}/avisos`); await fila('Cuerpo del mio').waitFor(); ok(!(await fila('Cuerpo del mio').innerText()).includes(nom), 'una orden reservada no enseña el negocio en su aviso'); } finally { await neutro(false); } }
      const tel1 = (await q1(`select phone from businesses where id = $1`, [biz])).phone, llama = p.locator('.lf-raiz a[href^="tel:"]');
      const chat = async (n) => { await db.query(`update businesses set phone = $2 where id = $1`, [biz, n]); await p.goto(`${B}/cuenta/mensajes/${biz}`); await p.getByRole('textbox', { name: /^Escribe a / }).waitFor(); return llama.count(); };
      try { ok(await chat('+15705550199') === 1, 'con teléfono publicado, el chat deja llamar'); ok(await chat(null) === 0, 'sin teléfono, no hay botón'); } finally { await db.query(`update businesses set phone = $2 where id = $1`, [biz, tel1]); }
      await p.goto(`${B}/cuenta/ajustes`); await toca(p.getByText('Recuperar mi negocio')); await p.waitForURL(/\/recuperar\/buscar/); ok(true, 'Ajustes lleva a recuperar un negocio');
      await p.context().close(); });

    await parte('5 · El estado cambia solo', async () => { const e = await pagina(390); await e.goto(`${B}/pedido/${efe}`); const dice = (p, n) => p.waitForFunction((n) => { const P = [...document.querySelectorAll('.lf-raiz .lv-pasos li')]; return P.length === 4 && P.filter((x) => x.matches('[data-ya],[data-aq]')).length === n && (n === 4 ? /^(Recogido|Entregado)$/.test(document.querySelector('.lf-raiz h2')?.textContent.trim() ?? '') && /Buen provecho\./.test(document.querySelector('.lf-raiz').textContent) : !/Buen provecho/.test(document.querySelector('.lf-raiz').textContent)); }, n, { timeout: 45000 }); // cuántos pasos lleva: enviado 1, cocina 2, listo o en camino 3; al terminar (4) los cuatro van hechos y lo dice el título
      await Promise.all([dice(m, 1), dice(e, 1)]); await hidratado(e.locator('.lf-raiz button').first());
      await paso(uno, 'aceptar'); await paso(efe, 'aceptar'); await paso(efe, 'listo');
      await Promise.all([dice(m, 2), dice(e, 3)]); ok(true, 'sin recargar: aceptado y listo salen en la pantalla');
      { const x = await pagina(390), can = async (n) => { await x.goto(`${B}/pedido/${n}/cancelar`); await x.getByRole('dialog').first().waitFor(); return x.getByRole('dialog').first().innerText(); }; const a = await can(uno); ok(/Ya lo están preparando/.test(a) && a.includes('te devolvemos todo'), 'con tarjeta: si dicen que sí, vuelve todo'); await x.context().close(); }
      const g = await cobros(uno); ok(g.n === 1 && g.st === 'captured' && g.cap === g.monto, 'al aceptar se cobra una vez, lo retenido');
      await db.query(`update operations set driver_id = $2::bigint where number = $1`, [uno, chofer]); await paso(uno, 'encamino'); await paso(efe, 'entregado');
      await Promise.all([dice(m, 3), dice(e, 4)]); await abreCuenta(e); { const x = await e.locator('.lf-raiz').innerText(); ok(x.includes('Pago en el local al recoger.') && !/en efectivo/.test(x), 'recogido sin tarjeta: «en el local», sin decir cómo pagó'); } ok(await m.locator('.lf-raiz').getByText('Reparte').count() > 0, 'sin recargar: en camino, con quién lo lleva, y recogido');
      await paso(uno, 'entregado'); await dice(m, 4); ok(true, 'sin recargar: entregado'); await e.context().close(); });

    await parte('6 · Recibo', async () => { const o = await X.op(uno); await m.goto(`${B}/pedido/${uno}`); await toca(m.locator('.lf-raiz').getByRole('button', { name: /recibo/i })); const h = m.getByRole('dialog').first(); await h.waitFor();
      const L = await h.locator('.lf-kv:not([data-linea]) > b').allInnerTexts(), van = L.map(leeCents), base = [o.subtotal_cents, o.delivery_cents, o.tax_cents, o.service_fee_cents, o.small_order_fee_cents, o.tip_cents, o.discount_cents, o.total_cents].filter((x) => x > 0), ord = (l) => [...l].sort((x, y) => x - y).join();
      ok(ord(van) === ord(base) && van[0] === o.subtotal_cents && leeCents(await h.locator('.lf-kv[data-total] b').innerText()) === o.total_cents, `el recibo lleva los mismos montos que la base: ni uno más ni uno menos (${L.join(', ')})`); });

    await parte('7 · Ayuda', async () => { NN.sinTopeDeAyuda(tel); const p = await pagina(390); await p.goto(`${B}/pedido/${hecho}`); await toca(p.locator('.lf-raiz').getByRole('button', { name: /^Ayuda/ })); await p.waitForURL(/\/ayuda$/);
      await p.goto(`${B}/pedido/${hecho}/ayuda?de=compa`); /* con El Compa encendido su hoja va antes; desde ella se llega así al formulario */ await toca(p.locator('.lf-raiz .ay-lista button')); ok(/responde en \d+ .+ To.Latino revisa/.test(await p.locator('[data-plazo-ayuda]').innerText()), 'antes de enviar dice en cuánto responde el negocio');
      const plato = p.getByRole('checkbox').first(); await hidratado(plato); ok(await p.locator('.lf-barra .lc-gde').isDisabled(), 'sin decir qué plato no se envía'); await plato.check(); ok(await p.locator('.lf-barra .lc-gde').isDisabled(), 'sin decir qué quiere no se envía'); ok(await p.getByRole('radio', { name: /devuelvan.*Si lo aprueban/s }).count() === 1, 'la devolución se dice «si lo aprueban»'); await p.getByRole('radio', { name: /devuelvan/ }).check(); await dosToques(p.locator('.lf-barra .lc-gde'));
      await p.waitForURL(new RegExp(`/pedido/${hecho}$`)); await p.locator('[data-ayuda="open"]').waitFor(); const r = (await db.query(`select h.reason, h.status from help_requests h join operations o on o.id = h.operation_id where o.number = $1`, [hecho])).rows;
      ok(r.length === 1 && r[0].reason === 'falta' && r[0].status === 'open', 'dos toques: una sola solicitud, y el pedido la enseña'); await p.context().close(); });

    await parte('8 · Cancelar', async () => { const p = await pagina(390), o = await X.op(otra); await p.goto(`${B}/pedido/${otra}`); await toca(p.locator('.lf-raiz').getByRole('button', { name: /^Cancelar/ })); await p.locator('[data-cancelar-total]').waitFor(); // en su página o en una hoja
      ok(leeCents(await p.locator('[data-cancelar-total]').innerText()) === 0 && leeCents(await p.locator('[data-que-devuelve]').innerText()) === o.total_cents, `dice que se cobra $0 y que se sueltan ${plata(o.total_cents)}`); await dosToques(p.getByRole('button', { name: /^Sí/ })); await cancelado(p, otra);
      const g = await hasta(async () => { const x = await cobros(otra); return x.st === 'released' && x; }, 'la retención suelta'), d = await X.op(otra);
      ok(d.status === 'cancelled' && g.n === 1 && !g.cap && /^cancel/.test(g.sim), `cancelado, y la retención se soltó en la base y en la pasarela (${g.st}, ${g.sim})`);
      ok((await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind ~ 'cancel'`, [d.id])).n === 1, 'dos toques: cancelado una sola vez'); await p.context().close(); });

    await parte('9 · Se está tardando', async () => { const n = await pide(5); await paso(n, 'aceptar'); const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`update operations set ready_at = now() - interval '35 minutes', promised_at = now() - interval '35 minutes' where number = $1`, [n]); await c.query('commit'); } finally { c.release(); }
      const p = await pagina(390); await p.goto(`${B}/pedido/${n}`); await p.locator('.lf-raiz [data-tarde="puede"]').waitFor(); await toca(p.locator('[data-tarde] button').last());
      const si = p.locator('.lf-raiz, [role=dialog]').getByRole('button', { name: /^Sí/ }).first(); await si.waitFor(); ok((await X.op(n)).status === 'confirmed', 'tarde: el primer toque pregunta, no cancela'); await dosToques(si); await cancelado(p, n);
      const g = await hasta(async () => { const x = await cobros(n); return x.dev === x.monto && x; }, 'la devolución entera'), r = await q1(`select count(*)::int as n, coalesce(sum(amount_cents), 0)::int as c from sim_refunds where payment_intent = (select p.stripe_payment_intent from payments p join operations o on o.id = p.operation_id where o.number = $1)`, [n]);
      ok((await X.op(n)).status === 'cancelled' && r.n === 1 && r.c === g.monto, `tarde: cancelado y vuelve todo, una sola vez (${plata(r.c)})`); await p.context().close(); });

    await parte('10 · La venta con fecha', async () => { const p = await pagina(390); await p.goto(`${B}/venta/${enlace}`); await toca(p.getByRole('button', { name: 'Agregar Flan' })); await toca(p.getByRole('button', { name: /^Ver (mi|tu) pedido/ })); await toca(p.getByRole('button', { name: /^Escoger hora y pagar/ })); await p.waitForURL(/\/pagar$/);
      const i0 = await intentos(), sin = p.getByRole('button', { name: /^Pagar/ }); await toca(sin); await p.waitForTimeout(600); ok(/\/pagar$/.test(new URL(p.url()).pathname) && await intentos() === i0, 'sin escoger la hora, «Pagar» no cobra nada');
      await toca(p.locator('.lf-raiz [data-hora]:enabled')); const b = p.getByRole('button', { name: /^Pagar\s*\$/, disabled: false }); await b.locator('visible=true').first().waitFor();
      const t = await total(p); ok(leeCents(await b.locator('visible=true').first().innerText()) === t, `el botón y la cuenta dicen lo mismo (${plata(t)})`); await dosToques(b); const n = await numeroDe(p); await p.locator('.lf-raiz [data-codigo-recoger]').waitFor();
      const o = await X.op(n), g = await cobros(n); ok(await intentos() === i0 + 1 && g.n === 1 && g.st === 'captured' && g.monto === t && o.total_cents === t, 'dos toques: un pedido y un cobro por ese total');
      ok((await X.cuentas(V.v)).p.Flan === '0/1', 'y la venta cuenta una pieza vendida'); await p.context().close(); });

    await parte('11 · La cita', async () => { const p = await pagina(390); await p.goto(`${B}/cita/${cita}`); await p.locator('.lf-raiz [data-screen-label="Cita · estado"]').waitFor(); ok((await p.locator('.ci-dinero').first().innerText()).includes('$20'), 'la cita enseña su depósito'); await toca(p.getByRole('button', { name: /^Cancelar la cita/ }));
      const h = p.locator('[data-screen-label="Cita · cancelar"]'); await h.waitFor(); ok(CI.op(cita, 'status') === 'confirmed', 'el primer toque pregunta, no cancela'); await dosToques(h.getByRole('button', { name: 'Sí, cancelar' })); await hasta(() => CI.op(cita, 'status') === 'cancelled', 'la cita cancelada');
      await hasta(() => CI.pago(cita) === 'refunded|2000', 'el depósito devuelto'); ok(CI.salio(cita) === '1|2000', 'cancelada, y el depósito vuelve entero una sola vez'); await p.context().close(); });

    ok(!err.length, `sin errores en las páginas (${err.slice(0, 3).join(' | ') || 'ninguno'})`);
  } catch (e) { ok(false, `se cayó (${seccion || 'preparar'}): ${e.stack}`); }
  finally {
    const cuida = async (que, f) => { try { await f(); } catch (e) { ok(false, `limpiar ${que}: ${e.message}`); } };
    await cuida('interruptores', async () => { await pone(antes.enabled); await db.query(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'comida.fogon'`, [fogon.enabled, fogon.scope, fogon.cities]); });
    if (br) await cuida('navegador', () => br.close());
    await cuida('citas', async () => CI.limpiar());
    if (biz) await cuida('negocio', async () => { await db.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where business_id = $1 and status in ('pending', 'confirmed')`, [biz]); await X.L('cobros').repararPagos(biz); await db.query(`update businesses set status = 'suspended' where id = $1`, [biz]); });
    await db.end(); await X.DA.db().end();
  }
  console.log(X.fallas ? `✗ ${X.fallas} de ${X.checks} comprobaciones` : `✓ ${X.checks} comprobaciones`); process.exit(X.fallas ? 1 : 0);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
