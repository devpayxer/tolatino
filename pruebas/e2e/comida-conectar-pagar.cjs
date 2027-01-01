// 1 ene 2027 (docs/diseno/plan/comida-conectar-1.md, tabla A) · Pagar conectado: el envío según la distancia, las horas con la cocina llena y el pedido pequeño. Con servidor y base.
//   1 · Apagados comida.tramos_envio y comida.tope_franja (y la vista de hoy con tramos puestos): nada cambia. 2 · El envío por distancia en 390 y 1440, ES y EN: fila, hoja de precios,
//   mínimo, fuera, direcciones y cambio de precio. 3 · La cocina llena: se corre, horas «Lleno», se llenó, hoy ya no queda sitio y la hora que dice el servidor se manda al confirmar.
// Todo se mira también en la base. Los interruptores vuelven a como estaban. CAPS=<carpeta> guarda las capturas.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const NN = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
let n = 0, fallas = 0; const ok = (c, m, d) => { n++; if (!c) { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } else console.log(`  ✓ ${m}`); };
const CAPS = process.env.CAPS || '';
const hasta = async (f, m, s = 30) => { const t = Date.now(); while (Date.now() - t < s * 1000) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`no pasó: ${m}`); };

(async () => {
  await NN.lejosDeMedianoche(5400);
  const K = await require('../lib/comida-local.cjs')('cconp', 'Cocina Conecta', ['cliente.limpio', 'comida.tramos_envio', 'comida.tope_franja']), { B: biz, q, q1, flag, plato, persona, pide } = K, B = ENT.B;
  const nuevo = (v) => q(`update feature_flags set enabled = $1, scope = 'all', cities = '{}' where key = 'cliente.limpio'`, [v]);
  const TR = [{ mi: 1, fee: 199, min: 1000 }, { mi: 3, fee: 399, min: 1500 }, { mi: 5, fee: 699, min: 3000 }];
  const tramos = (t) => q(`update delivery_settings set tramos = $2::jsonb, free_over_cents = 6000 where business_id = $1`, [biz, JSON.stringify(t)]);
  let br; const err = [];
  try {
    await flag('comida.tramos_envio', []); await flag('comida.tope_franja', []); await tramos(TR);
    const IT = await plato('Bandera', 'Bandera', 1200), CHICO = await plato('Tostones', 'Tostones', 400);
    br = await chromium.launch();
    const tel = NN.telLibre(), c0 = await br.newContext(), p0 = await c0.newPage(); await NN.entrarComo(p0, tel, { nombre: 'Laura' }); NN.tarjeta(tel);
    const U = (await q1(`select id::text from users where phone = $1`, [`+1${tel}`])).id, galletas = await c0.cookies(); await c0.close();
    const DIR = {};
    for (const [k, label, calle, mi] of [['cerca', 'casa', '701 N Wyoming St', 0.3], ['media', 'otra', '220 E Diamond Ave', 1.4], ['lejos', 'trabajo', '1201 N Church St', 3.8], ['fuera', 'otra', '35 Butler Dr', 6.2]]) DIR[k] = (await q1(`insert into user_addresses (user_id, label, street, zip, city_id, geo, is_default) values ($1::uuid, $2, $3, '18201', 'hzl', st_setsrid(st_makepoint(-75.9746, $4), 4326)::geography, $5) returning id::text`, [U, label, calle, 40.9584 + (mi * 1609.344) / 111045, k === 'cerca'])).id;
    const pon = async (k) => { await q(`update user_addresses set is_default = false where user_id = $1`, [U]); await q(`update user_addresses set is_default = true where id = $1`, [DIR[k]]); };
    const pagina = async (w, lang = 'es') => {
      const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: `${lang}-US`, ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
      await c.addCookies([...galletas.filter((x) => !['tl_lang', 'tl_ancho'].includes(x.name)), { name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`)); await p.goto(`${B}/n/${biz}`); return p;
    };
    const alPago = async (p, modo, items = [[IT, 1]]) => {
      await p.evaluate(([b, it, modo]) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ [b]: { at: Date.now(), lines: it.map(([id, q]) => ({ id, ch: {}, k: {}, q, nt: '' })) } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ [b]: modo })); }, [biz, items, modo]);
      await p.goto(`${B}/n/${biz}/pagar`); await p.locator('[data-pantalla="APP-NEG-CHECKOUT"]').first().waitFor(); await hidratado(p.locator('[data-pantalla="APP-NEG-CHECKOUT"] button:visible').first()); await p.waitForTimeout(400);
    };
    const foto = async (p, nombre) => { if (CAPS) await p.waitForTimeout(700); if (CAPS) await p.screenshot({ path: `${CAPS}/${nombre}-${p.viewportSize().width}.png`, fullPage: !(await p.locator('.lc-hoja, [role=dialog]').count()) }); };
    const texto = (p) => p.locator('[data-pantalla="APP-NEG-CHECKOUT"]').first().innerText();
    const boton = (p) => p.locator('.lc-gde.lf-reparte:visible').first();
    const total = async (p) => p.locator('.lf-kv[data-total] b').last().innerText();
    const cierra = async (p) => { await p.keyboard.press('Escape'); await p.waitForTimeout(300); };

    console.log('1 · Apagados: nada cambia');
    await nuevo(true); const p = await pagina(390), d = await pagina(1440);
    await alPago(p, 'delivery'); ok(!(await p.locator('[data-envio-fila], [data-envio-fuera]').count()), 'sin tramos_envio: no hay fila de envío');
    await p.locator('[data-lc] .lf-gru button.lf-fila').first().click(); ok(!/ mi,| mi\. /.test(await p.locator('.pg-dirs').innerText()), 'y las direcciones no dicen millas'); await cierra(p);
    await p.locator('[data-hora-fila]').click(); ok(!(await p.locator('[data-hora][disabled]').count()) && !/Lleno|cocina/.test(await p.locator('body').innerText()), 'sin tope_franja: ninguna hora llena'); await cierra(p);
    await flag('comida.tramos_envio', ['hzl']); await nuevo(false); await alPago(p, 'delivery');
    ok(!(await p.locator('[data-lc], [data-envio-fila]').count()) && /Envío|Finalizar pedido/.test(await texto(p)), 'con cliente.limpio apagado la vista de hoy es la de siempre'); await nuevo(true);

    console.log('2 · El envío según la distancia');
    for (const s of [p, d]) {
      await pon('cerca'); await alPago(s, 'delivery'); const f = await s.locator('[data-envio-fila]').innerText(); ok(/Envío \$1\.99/.test(f) && /Estás a 0\.3 mi\. Pedido mínimo \$10\.00/.test(f), 'cerca: envío, distancia y mínimo', f); await foto(s, 'envio-cerca');
      await s.locator('[data-envio-fila]').click(); const h = await s.locator('.pg-tramos').innerText(); ok(/Hasta 1 mi Aquí estás tú/.test(h.replace(/\n/g, ' ')) && /\$6\.99/.test(h), 'la hoja de precios marca dónde estás', h); await foto(s, 'envio-precios'); await cierra(s);
      await s.locator('[data-lc] .lf-gru button.lf-fila').first().click(); const L = await s.locator('.pg-dirs').innerText(); ok(/A 0\.3 mi, envío \$1\.99, mínimo \$10\.00/.test(L) && /A 3\.8 mi, envío \$6\.99, mínimo \$30\.00/.test(L) && /A 6\.2 mi\. Hasta aquí no llegan/.test(L), 'cada dirección con su envío', L); await foto(s, 'envio-direcciones'); await cierra(s);
      await pon('lejos'); await alPago(s, 'delivery'); ok(/Delivery desde \$30\.00: te faltan \$18\.00\./.test(await s.locator('[data-envio-fila]').innerText()) && (await boton(s).innerText()) === 'Te faltan $18.00' && await boton(s).isDisabled(), 'más lejos: dice cuánto falta y el botón no envía', await boton(s).innerText()); await foto(s, 'envio-minimo');
      await pon('fuera'); await alPago(s, 'delivery'); const x = await s.locator('[data-envio-fuera]').innerText(); ok(/Tu dirección queda a 6\.2 mi y Cocina Conecta lleva hasta 5 mi\. Pide para recoger\./.test(x) && /No llegan a esa dirección/.test(await boton(s).innerText()) && await boton(s).isDisabled() && !(await s.locator('[data-envio-linea]').count()), 'fuera: se dice, sin envío en la cuenta', x); await foto(s, 'envio-fuera');
      await s.locator('[data-envio-fuera] button').click(); await hasta(async () => !(await s.locator('[data-envio-fuera]').count()), 'pasó a recoger'); ok(await boton(s).isEnabled(), 'y «Cambiar a recoger» deja pedir');
    }
    await pon('cerca'); { const e = await pagina(390, 'en'); await alPago(e, 'delivery'); ok(/Delivery \$1\.99[\s\S]*You are 0\.3 mi away\. Minimum order \$10\.00/.test(await e.locator('[data-envio-fila]').innerText()), 'en inglés'); await e.context().close(); }
    for (const s of [p, d]) {
      await tramos(TR); await pon('cerca'); await alPago(s, 'delivery'); const antes = await total(s), pedidos = async () => (await q1(`select count(*)::int as n from operations where user_id = $1`, [U])).n, n0 = await pedidos();
      await tramos([{ mi: 1, fee: 299, min: 1000 }, ...TR.slice(1)]); await boton(s).click();
      await s.locator('[data-precio-cambio]:visible').first().waitFor(); const m = await s.locator('[data-precio-cambio]:visible').first().innerText();
      await hasta(async () => (await total(s)) !== antes, 'el total nuevo'); ok(/El precio cambió: ahora son \$[\d.]+\. Revisa el total antes de enviar\./.test(m) && (await pedidos()) === n0 && !(await s.locator('[data-screen-label="Checkout · no se pudo enviar"]').count()), `el precio cambió: se dice junto al botón, sin pedido (${antes} → ${await total(s)})`, m); await foto(s, 'envio-cambio');
      await boton(s).click(); await s.waitForURL(/\/pedido\/\d+/, { timeout: 60000 }); ok((await pedidos()) === n0 + 1, 'el segundo toque pide con el precio nuevo'); NN.sinTopeDePedidos(tel); await s.goto(`${B}/n/${biz}`);
    }
    await flag('comida.tramos_envio', []);

    console.log('3 · La cocina llena');
    await flag('comida.tope_franja', ['hzl']); await q(`insert into cocina_topes (business_id, city_id, pedidos) values ($1, 'hzl', 1) on conflict (business_id) do update set pedidos = 1, platos = null`, [biz]);
    const llena = async (o = {}) => { const u = await persona('Llena'), L = [{ item: IT, ch: {}, q: 1 }]; let r = await pide(u, L, o); if (!r.ok && r.listo != null) r = await pide(u, L, { ...o, listo: r.listo }); return r; };
    const menu = () => K.PEDIR.menuPublico(biz, 'es', null), ultimo = () => q1(`select o.number, extract(epoch from f.franja)::bigint as fr from operations o join operation_franjas f on f.operation_id = o.id where o.user_id = $1 order by o.id desc limit 1`, [U]);
    // La hora que dice el servidor (la pantalla se cargó sin saber que la cocina se había llenado) se enseña y viaja al confirmar.
    await alPago(p, 'pickup'); ok(!/cocina/.test(await p.locator('[data-hora-fila]').innerText()), 'con sitio: «lo antes posible» como siempre');
    ok((await llena()).ok, 'otra persona toma la franja de ahora'); await boton(p).click();
    await hasta(async () => /La cocina está llena: estaría listo a las/.test(await p.locator('[data-hora-fila]').innerText()), 'la hora nueva junto a la hora'); ok(true, 'el servidor dice a qué hora estaría'); await foto(p, 'hora-confirmar');
    await boton(p).click(); await p.waitForURL(/\/pedido\/\d+/, { timeout: 60000 }); ok(!!(await ultimo()), 'y al confirmar, el pedido entra con esa hora'); NN.sinTopeDePedidos(tel);
    ok((await llena({ cuando: (await menu()).estado.slots[2].v })).ok, 'y otra la de más tarde');
    for (const s of [p, d]) {
      await s.goto(`${B}/n/${biz}`); await alPago(s, 'pickup'); const f = await s.locator('[data-hora-fila]').innerText(); ok(/En \d+ min\. La cocina está llena ahora/.test(f), 'la fila dice que se corre', f); await foto(s, 'hora-pagar');
      await s.locator('[data-hora-fila]').click(); ok(/La cocina está llena ahora/.test(await s.locator('.lc-hoja, [role=dialog]').first().innerText()), 'la hoja también');
      await s.locator('[role=dialog] input[name=cua]').nth(1).check(); await s.locator('[data-hora][disabled]').first().waitFor(); ok(/Lleno/.test(await s.locator('[data-hora][disabled]').first().innerText()), 'las horas llenas salen apagadas con «Lleno»'); await foto(s, 'hora-llenas'); await cierra(s);
    }
    // Se llenó mientras pagaba (el tope de pedidos sin contestar de esta persona no es lo que se mira).
    for (const o of await q(`select id::text from operations where user_id = $1 and status = 'pending'`, [U])) await K.mueve(o.id, `update operations set respond_by = now() - interval '1 minute' where id = $1::bigint`);
    await p.goto(`${B}/n/${biz}`); await alPago(p, 'pickup'); await p.locator('[data-hora-fila]').click(); await p.locator('[role=dialog] input[name=cua]').nth(1).check();
    const libre = p.locator('[data-hora]:not([disabled])').nth(3), v = await libre.getAttribute('data-hora'); await libre.click(); await p.locator('[role=dialog] .lc-gde').click(); await p.waitForTimeout(300);
    ok((await llena({ cuando: v })).ok, `otra persona toma las ${v}`); const n1 = (await q1(`select count(*)::int as n from operations where user_id = $1`, [U])).n; await boton(p).click();
    await hasta(async () => /Esa hora se llenó\. Elige otra\./.test(await p.locator('[data-hora-fila]').innerText()), 'se llenó'); ok((await q1(`select count(*)::int as n from operations where user_id = $1`, [U])).n === n1, 'se llenó: se dice junto a la hora y no hay pedido'); await foto(p, 'hora-se-lleno');
    await p.locator('[data-hora-fila]').click(); await hasta(async () => p.locator(`[data-hora="${v}"]`).isDisabled(), 'apagada'); ok(true, 'y esa hora ya sale apagada'); await cierra(p);
    // Hoy ya no queda sitio.
    for (let i = 0; i < 30 && (await menu()).estado.demora !== null; i++) await llena();
    ok((await menu()).estado.demora === null, 'la cocina sin sitio para «lo antes posible»');
    for (const s of [p, d]) {
      await s.goto(`${B}/n/${biz}`); await alPago(s, 'pickup'); const f = await s.locator('[data-hora-fila]').innerText(); ok(/Hoy ya no queda sitio/.test(f), 'la fila lo dice', f);
      await boton(s).click(); await hasta(async () => /La cocina no tiene sitio para más pedidos ahora/.test(await s.locator('[data-hora-fila]').innerText()), 'no hay sitio'); ok(true, 'al pedir, se dice junto a la hora');
      await s.locator('[data-hora-fila]').click(); await s.waitForTimeout(1500); ok(await s.locator('[role=dialog] input[name=cua]').first().isDisabled(), '«Lo antes posible» apagado'); await foto(s, 'hora-hoy-no'); await cierra(s);
    }

    console.log('4 · Pedido pequeño');
    await flag('comida.tope_franja', []);
    for (const s of [p, d]) { await s.goto(`${B}/n/${biz}`); await alPago(s, 'pickup', [[CHICO, 1]]); ok(await s.locator('[data-pedido-pequeno]').count() === 1, 'el pedido pequeño sale en la cuenta'); await foto(s, 'recibo-chico'); }
    ok(!err.length, 'sin errores en la página', err);
  } catch (e) { fallas++; console.log('  ✗ excepción:', String(e && e.stack || e).split('\n').slice(0, 5).join('\n')); }
  finally { await br?.close(); await K.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} comida-conectar-pagar: ${n - fallas}/${n}`); process.exit(fallas ? 1 : 0);
})();
