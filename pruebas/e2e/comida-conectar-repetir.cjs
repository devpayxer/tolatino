// Conectar Comida, pieza 3 · «Volver a pedir» (comida.repetir + cliente.limpio), desde Pedidos y desde el pedido.
//   1 · Apagado (comida.repetir, y aparte cliente.limpio): lo de hoy (el menú; desde el pedido, además, el carrito, que conserva las libras).
//   2 · Sin cambios: a pagar en un toque. 3 · Con cambios. 4 · Hoy no queda nada. 5 · Cerrado. En 390 y 1440, ES y EN; se mira el carrito que queda en el teléfono y que nada se pide solo.
// Crea su negocio (pruebas/lib/comida-local.cjs) y su persona; al terminar lo cierra y los interruptores vuelven a como estaban. CAPTURAS=<carpeta> guarda las capturas.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const NN = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 600)}`); } };

(async () => {
  const K = await require('../lib/comida-local.cjs')('ccrep', 'Cocina que repite', ['comida.repetir', 'cliente.limpio']), { B, q, q1, flag, pide, mueve } = K, U0 = ENT.B;
  let br; const err = [];
  try {
    const limpio = (v) => q(`update feature_flags set enabled = $1 where key = 'cliente.limpio'`, [v]);
    const POLLO = await K.plato('Pollo guisado', 'Stewed chicken', 1200), SOPA = await K.plato('Sopa', 'Soup', 800), FLAN = await K.plato('Flan de leche', 'Milk flan', 500), TOST = await K.plato('Tostones', 'Plantains', 400);
    br = await chromium.launch();
    const tel = NN.telLibre(), c0 = await br.newContext(), p0 = await c0.newPage(); await NN.entrarComo(p0, tel, { nombre: 'Laura' });
    const U = (await q1(`select id::text from users where phone = $1`, [`+1${tel}`])).id, galletas = await c0.cookies(); await c0.close();
    const pagina = async (w, lang = 'es') => {
      const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: `${lang}-US`, ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
      await c.addCookies([...galletas.filter((x) => !['tl_lang', 'tl_ancho'].includes(x.name)), { name: 'tl_lang', value: lang, url: U0 }]);
      // El modo de partida es recoger: sin uno guardado, pagar toma el primero que haya a esa hora.
      await c.addInitScript((b) => { try { if (!localStorage.getItem('tl-modo-v1')) localStorage.setItem('tl-modo-v1', JSON.stringify({ [b]: 'pickup' })); } catch { /* sin almacenamiento */ } }, B);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`)); return p;
    };
    // Un pedido suyo ya recogido y el único recogido: así la lista tiene un solo «Volver a pedir».
    const pedido = async (lineas) => { await q(`update businesses set status = 'active' where id = $1`, [B]); NN.sinTopeDePedidos(tel);
      await q(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = $1::uuid and business_id = $2 and status <> 'cancelled'`, [U, B]).catch(() => undefined);
      for (const o of await q(`select id from operations where user_id = $1::uuid and business_id = $2`, [U, B])) await mueve(o.id, `update operations set status = 'cancelled', stage = null where id = $1`);
      const r = await pide(U, lineas, { pago: { tipo: 'local' } }); if (!r.ok) throw new Error('pide: ' + JSON.stringify(r));
      const id = (await q1(`select id from operations where number = $1`, [r.numero])).id; await mueve(id, `update operations set status = 'done', stage = 'picked_up' where id = $1`); return { num: r.numero, id }; };
    const carro = (p) => p.evaluate((b) => JSON.parse(localStorage.getItem('tl-carrito-v1') || '{}')[b]?.lines ?? [], B);
    const cuantos = async () => (await q1(`select count(*)::int as n from operations where user_id = $1::uuid`, [U])).n;
    const toca = async (p, nombre) => { const x = p.getByRole('button', { name: nombre }).locator('visible=true').first(); await hidratado(x); await x.click(); };
    const enLista = async (p, n = /^(Volver a pedir|Order again|Reorder)$/) => { await p.goto(`${U0}/cuenta/pedidos`); await toca(p, n); };
    const enPedido = async (p, num) => { await p.goto(`${U0}/pedido/${num}`); await toca(p, /^(Volver a pedir|Order again)$/); };
    const llega = (p, re) => p.waitForURL(re, { timeout: 20000 }).then(() => true, () => false);
    const MENU = new RegExp(`/n/${B}\\?tab=menu`), PAGAR = new RegExp(`/n/${B}/pagar`);
    const hoja = async (p) => { const h = p.locator('[data-repite]'); await h.waitFor({ timeout: 20000 }); return h; };
    const foto = async (p, n) => { if (process.env.CAPTURAS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.CAPTURAS}/${n}.png` }); } };

    console.log('1 · Apagado');
    const a = await pedido([{ item: POLLO, ch: {}, q: 2 }]);
    await mueve(a.id, `update operation_lines set lb = 1.5, qty = 1 where operation_id = $1`);
    await limpio(true); await flag('comida.repetir');
    let p = await pagina(390);
    await enLista(p); ok(await llega(p, MENU) && (await carro(p)).length === 0, 'comida.repetir apagado, desde Pedidos: el menú, como hoy', p.url());
    await enPedido(p, a.num); ok(await llega(p, MENU), 'apagado, desde el pedido: el menú', p.url());
    let c = await carro(p); ok(c.length === 1 && c[0].lb === 1.5, 'y el carrito conserva las libras', c); await p.context().close();
    await limpio(false); await flag('comida.repetir', ['hzl']); p = await pagina(390);
    await enLista(p); ok(await llega(p, MENU) && (await carro(p)).length === 0 && await p.locator('[data-repite]').count() === 0, 'sin cliente.limpio: lo de hoy desde Pedidos', p.url());
    await enPedido(p, a.num); ok(await llega(p, MENU) && (await carro(p))[0]?.lb === 1.5, 'sin cliente.limpio, desde el pedido: lo de hoy, con sus libras'); await p.context().close();
    await limpio(true);

    console.log('2 · Sin cambios');
    const s = await pedido([{ item: POLLO, ch: {}, q: 2, nota: 'sin sal' }]), n0 = await cuantos();
    for (const [w, como] of [[390, 'lista'], [1440, 'pedido']]) {
      p = await pagina(w); if (como === 'lista') await enLista(p); else await enPedido(p, s.num);
      ok(await llega(p, PAGAR), `${w} desde ${como}: un toque y está en pagar`, p.url());
      c = await carro(p); ok(c.length === 1 && c[0].q === 2 && c[0].nt === 'sin sal', 'con su cantidad y su nota', c);
      ok(await p.getByRole('status').filter({ hasText: 'El mismo pedido, con los precios de hoy' }).count() === 1, 'y lo dice'); await foto(p, `sin-cambios-${w}`); await p.context().close(); }
    ok(await cuantos() === n0, 'nada se pide solo');

    console.log('3 · Con cambios');
    const v = await pedido([{ item: POLLO, ch: {}, q: 1 }, { item: TOST, ch: {}, q: 4 }, { item: SOPA, ch: {}, q: 1 }, { item: FLAN, ch: {}, q: 1 }]);
    await q(`update items set price_cents = 1300 where id = $1::bigint`, [POLLO]); await q(`update items set stock_mode = 'qty', stock_left = 2 where id = $1::bigint`, [TOST]);
    await q(`update items set sold_out = true, sold_out_at = now(), sold_out_until = 'manual' where id = $1::bigint`, [SOPA]); await q(`update items set removed_at = now() where id = $1::bigint`, [FLAN]);
    for (const [w, lang, como] of [[390, 'es', 'lista'], [1440, 'es', 'lista'], [390, 'en', 'pedido'], [1440, 'es', 'pedido']]) {
      p = await pagina(w, lang); if (como === 'lista') await enLista(p); else await enPedido(p, v.num);
      const h = await hoja(p), t = await h.innerText(), en = lang === 'en';
      const pide_ = en ? ["menu changed since your last order. These are today's prices.", 'Changed', 'Now $13.00. Before, $12.00.', '2 left. You ordered 4 before.', 'Not in this order', 'Not available today.', 'They no longer sell it.', 'Nothing is charged until you review it and pay.', 'See the menu', 'Checkout', '$21.00']
        : ['cambió desde tu último pedido. Van los precios de hoy.', 'Cambió', 'Ahora cuesta $13.00. Antes, $12.00.', 'Quedan 2. Antes pediste 4.', 'No va en este pedido', 'Hoy no hay.', 'Ya no lo venden.', 'No se cobra nada hasta que lo revises y pagues.', 'Ver el menú', 'Ir a pagar', '$21.00'];
      ok(pide_.every((x) => t.includes(x)), `${w} ${lang} desde ${como}: la hoja dice qué cambió`, { falta: pide_.filter((x) => !t.includes(x)), t });
      ok((await carro(p)).length === 0, 'mirar no toca el carrito'); await foto(p, `cambios-${w}-${lang}-${como}`);
      if (como === 'lista') { await toca(p, /^(Ir a pagar|Checkout)/); ok(await llega(p, PAGAR), '«Ir a pagar» lleva a pagar'); } else { await toca(p, /^(Ver el menú|See the menu)$/); ok(await llega(p, MENU), '«Ver el menú» lleva al menú'); }
      c = await carro(p); ok(c.length === 2 && c.find((l) => l.id === TOST)?.q === 2, 'con lo que sí va', c); await p.context().close(); }

    console.log('4 · Hoy no queda nada');
    await q(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null where id = $1::bigint`, [SOPA]);
    const z = await pedido([{ item: SOPA, ch: {}, q: 2 }]); await q(`update items set sold_out = true, sold_out_at = now(), sold_out_until = 'manual' where id = $1::bigint`, [SOPA]);
    for (const w of [390, 1440]) { p = await pagina(w); await enLista(p); const t = await (await hoja(p)).innerText();
      ok(t.includes('De este pedido hoy no queda nada en Cocina que repite.') && t.includes('Hoy no hay.') && !t.includes('Ir a pagar') && !t.includes('No se cobra nada'), `${w}: lo dice y no deja pagar`, t); await foto(p, `nada-${w}`);
      await toca(p, 'Ver el menú de hoy'); ok(await llega(p, MENU) && (await carro(p)).length === 0, 'lleva al menú sin llenar el carrito'); await p.context().close(); }
    p = await pagina(390); await enPedido(p, z.num); ok((await (await hoja(p)).innerText()).includes('Ver el menú de hoy'), 'desde el pedido, la misma hoja'); await p.context().close();

    console.log('5 · El negocio está cerrado');
    await q(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null where id = $1::bigint`, [SOPA]);
    const k = await pedido([{ item: SOPA, ch: {}, q: 1 }]); await q(`update business_hours set open = false, ranges = '[]' where business_id = $1`, [B]);
    for (const [w, como] of [[390, 'lista'], [1440, 'pedido']]) { p = await pagina(w); if (como === 'lista') await enLista(p); else await enPedido(p, k.num); const t = await (await hoja(p)).innerText();
      ok(t.includes('Todo sigue igual que la última vez.') && t.includes('Ahora está cerrado. Escoges la hora al pagar.') && t.includes('Ir a pagar'), `${w} desde ${como}: dice que está cerrado`, t); await foto(p, `cerrado-${w}`);
      await toca(p, /^Ir a pagar/); ok(await llega(p, PAGAR) && (await carro(p)).length === 1, 'y deja seguir'); await p.context().close(); }
    ok(!err.length, 'sin errores en las páginas', err.slice(0, 3));
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { if (br) await br.close().catch(() => undefined); await K.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} comida-conectar-repetir: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
