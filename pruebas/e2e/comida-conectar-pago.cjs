// 1 ene 2027 (docs/diseno/plan/comida-conectar-1.md, tabla A) · Pagar conectado: la propina al recoger, «Es para otra persona», Apple Pay / Google Pay / Cash App y las libras de un plato. Con servidor y base.
//   1 · Apagados sus interruptores, y con la vista de hoy: nada cambia. 2 · La propina al recoger. 3 · Otra persona: fila, hoja, con alcohol, con DoorDash y el pedido. 4 · Las carteras contra el simulador de
//   pagos, con cada teléfono. 5 · Las libras. En 390 y 1440, ES y EN; todo se mira también en la base. Los interruptores vuelven a como estaban. CAPS=<carpeta> guarda las capturas.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const NN = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
let n = 0, fallas = 0; const ok = (c, m, d) => { n++; if (!c) { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } else console.log(`  ✓ ${m}`); };
const CAPS = process.env.CAPS || '';
const hasta = async (f, m, s = 30) => { const t = Date.now(); while (Date.now() - t < s * 1000) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`no pasó: ${m}`); };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const MIOS = ['comida.propina_recoger', 'comida.otra_persona', 'pagos.apple_pay', 'pagos.google_pay', 'pagos.cash_app'];

(async () => {
  await NN.lejosDeMedianoche(5400);
  const K = await require('../lib/comida-local.cjs')('cconpg', 'Cocina Conecta', ['cliente.limpio', 'comida.cobro_completo', 'menu_completo', 'reparto.drive', 'comida.tramos_envio', 'comida.tope_franja', 'comida.proxima_apertura', ...MIOS]), { B: biz, q, q1, flag, plato } = K, B = ENT.B;
  const nuevo = (v) => q(`update feature_flags set enabled = $1, scope = 'all', cities = '{}' where key = 'cliente.limpio'`, [v]);
  let br; const err = [];
  try {
    for (const k of [...MIOS, 'reparto.drive', 'comida.tramos_envio', 'comida.tope_franja']) await flag(k, []);
    const IT = await plato('Bandera', 'Bandera', 1200), VINO = await plato('Sangría', 'Sangria', 900), LECHON = await plato('Lechón', 'Roast pork', 899);
    await q(`insert into apertura_settings (business_id, city_id, dias, cierre_min) values ($1, 'hzl', 7, 0)`, [biz]); await q(`update items set unit = 'lb', lb_step = 0.5 where id = $1`, [LECHON]);
    br = await chromium.launch();
    const tel = NN.telLibre(), c0 = await br.newContext(), p0 = await c0.newPage(); await NN.entrarComo(p0, tel, { nombre: 'Laura' }); NN.tarjeta(tel);
    const U = (await q1(`select id::text from users where phone = $1`, [`+1${tel}`])).id, galletas = await c0.cookies(); await c0.close(); await K.casa(U); await q(`update user_addresses set is_default = true where user_id = $1`, [U]);
    const pagina = async (w, { lang = 'es', ua } = {}) => {
      const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: `${lang}-US`, ...(ua ? { userAgent: ua } : {}), ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
      await c.addCookies([...galletas.filter((x) => !['tl_lang', 'tl_ancho'].includes(x.name)), { name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`)); await p.goto(`${B}/n/${biz}`); return p;
    };
    const alPago = async (p, modo, items = [[IT, 1]]) => {
      if (!p.url().startsWith(B)) await p.goto(`${B}/n/${biz}`);
      await p.evaluate(([b, it, modo]) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ [b]: { at: Date.now(), lines: it.map(([id, q, lb]) => ({ id, ch: {}, k: {}, q, nt: '', ...(lb ? { lb } : {}) })) } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ [b]: modo })); }, [biz, items, modo]);
      await p.goto(`${B}/n/${biz}/pagar`); await p.locator('[data-pantalla="APP-NEG-CHECKOUT"]').first().waitFor(); await hidratado(p.locator('[data-pantalla="APP-NEG-CHECKOUT"] button:visible').first()); await p.waitForTimeout(400);
    };
    /* Con alcohol: aquí se mira la pantalla, que lee la edad del plato; la regla del servidor, con su licencia y su pedido, es de c7-otra-base y c7-carteras-base. La página llega con el plato de 21+. */
    const alPagoAlcohol = async (p) => {
      const u = `${B}/n/${biz}/pagar`, f = async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replaceAll('\\"edad\\":0', '\\"edad\\":21') }); };
      await p.route(u, f, { times: 1 }); await alPago(p, 'pickup', [[VINO, 1]]);
    };
    const foto = async (p, nombre) => { if (CAPS) { await p.waitForTimeout(700); await p.screenshot({ path: `${CAPS}/${nombre}-${p.viewportSize().width}.png`, fullPage: !(await p.locator('.lc-hoja, [role=dialog]').count()) }); } };
    const texto = (p) => p.locator('[data-pantalla="APP-NEG-CHECKOUT"]').first().innerText(), plano = (x) => x.replace(/\s+/g, ' ');
    const boton = (p) => p.locator('.lc-gde.lf-reparte:visible').first(), hoja = (p) => p.getByRole('dialog').first();
    const cierra = async (p) => { await p.keyboard.press('Escape'); await p.waitForTimeout(300); };
    const cuantos = async () => (await q1(`select count(*)::int as n from operations where user_id = $1`, [U])).n;
    const ultimo = () => q1(`select o.id::text, o.number, o.tip_cents as tip, o.total_cents as total, p.cartera, p.status as pago, (select lb::float from operation_lines l where l.operation_id = o.id limit 1) as lb,
      (select to_jsonb(r) from operation_recibe r where r.operation_id = o.id) as recibe from operations o left join payments p on p.operation_id = o.id where o.user_id = $1 order by o.id desc limit 1`, [U]);
    const llega = async (p) => { await p.waitForURL(/\/pedido\/\d+/, { timeout: 60000 }); NN.sinTopeDePedidos(tel); const u = await ultimo(); await K.mueve(u.id, `update operations set respond_by = now() - interval '1 minute' where id = $1::bigint`); /* el tope de pedidos sin contestar no es lo que se mira */ await p.goto(`${B}/n/${biz}`); return u; };
    const conPago = async (p, k) => { await p.locator('[data-screen-label="Checkout · tarjeta"], [data-pago-cartera]').first().click(); await hoja(p).waitFor(); if (k) { const o = hoja(p).locator(`[data-cartera-op="${k}"]`); await o.waitFor(); await o.click(); await hoja(p).locator('.lc-gde').first().click(); await p.locator(`[data-pago-cartera="${k}"]`).waitFor(); } };

    console.log('1 · Apagados: nada cambia');
    await nuevo(true); const p = await pagina(390, { ua: ANDROID }), d = await pagina(1440, { ua: WIN });
    await alPago(p, 'pickup'); ok(!(await p.locator('[data-propina], [data-otra]').count()), 'al recoger: ni propina ni otra persona');
    await conPago(p); await p.waitForTimeout(1500); ok(!(await p.locator('[data-cartera-op]').count()), 'y «Cómo pagas» sin carteras'); await cierra(p);
    await alPago(p, 'delivery'); ok(await p.locator('[data-propina]').count() === 1 && /18/.test(await p.locator('[data-propina]').innerText()) && !(await p.locator('[data-otra]').count()), 'a domicilio, la propina de siempre');
    for (const k of MIOS) await flag(k, ['hzl']);
    await nuevo(false); await alPago(p, 'pickup'); ok(!(await p.locator('[data-lc], [data-propina], [data-otra], [data-pago-cartera]').count()) && !/otra persona|Apple Pay|Google Pay|Cash App/.test(await texto(p)), 'la vista de hoy es la de siempre'); await nuevo(true);

    console.log('2 · Propina al recoger');
    for (const s of [p, d]) {
      await alPago(s, 'pickup'); const S = s.locator('[data-propina]'), t0 = await s.locator('.lf-kv[data-total] b').last().innerText();
      ok(/Propina\s*si quieres/.test(plano(await S.innerText())) && /Es para Cocina Conecta, entera\./.test(await S.innerText()) && !(await S.locator('[aria-checked=true], [aria-pressed=true], input:checked').count()), 'es si quieres, del negocio, y nada viene marcado', [t0, await S.innerText()]);
      await S.getByText('15%').first().click(); await hasta(async () => (await s.locator('.lf-kv[data-total] b').last().innerText()) !== t0, 'el total con propina'); await foto(s, 'propina-recoger');
      await boton(s).click(); const u = await llega(s); ok(u.tip === 180 && u.pago === 'held', 'entra en el pedido: 15 % de $12.00', u);
      await alPago(s, 'pickup'); await boton(s).click(); ok((await llega(s)).tip === 0, 'sin tocarla, sin propina');
    }
    { const e = await pagina(390, { lang: 'en', ua: ANDROID }); await alPago(e, 'pickup'); ok(/Tip\s*optional/.test(plano(await e.locator('[data-propina]').innerText())) && /All of it goes to Cocina Conecta\./.test(await e.locator('[data-propina]').innerText()) && /It's for someone else/.test(await e.locator('[data-otra]').innerText()), 'en inglés', await e.locator('[data-propina]').innerText()); await e.context().close(); }

    console.log('3 · Es para otra persona');
    for (const s of [p, d]) {
      await alPago(s, 'delivery'); await s.locator('[data-otra] button').first().click(); const H = hoja(s); await H.waitFor();
      ok(/Sus datos los ven el negocio y quien lo lleva\. No le escribimos: avísale tú\./.test(await H.innerText()), 'la hoja dice quién ve los datos'); await foto(s, 'otra-llenar');
      await H.locator('.lc-gde').click(); ok(/Escribe el nombre de quien lo recibe/.test(await H.innerText()) && /Escribe el teléfono de quien lo recibe/.test(await H.innerText()), 'a domicilio pide nombre y teléfono');
      await H.getByLabel(/^Nombre/).fill('Rosa Martínez'); await H.getByLabel(/^Teléfono/).fill('5705550147'); await H.getByLabel(/^Nota/).fill('Feliz cumpleaños, mami'); await H.locator('.lc-gde').click(); await s.locator('[data-otra=si]').waitFor();
      const f = plano(await s.locator('[data-otra]').innerText()); ok(/Lo recibe Rosa Martínez \(570\) 555-0147\. «Feliz cumpleaños, mami»/.test(f) && /Es para quien lo lleva: el negocio se la paga\./.test(await texto(s)), 'la fila dice quién lo recibe', f); await foto(s, 'otra-pagar');
      ok(!(await s.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).includes('Rosa'), 'lo escrito no se guarda en el teléfono');
      await boton(s).click(); const u = await llega(s); ok(u.recibe?.nombre === 'Rosa Martínez' && u.recibe.nota === 'Feliz cumpleaños, mami' && /5705550147$/.test(u.recibe.telefono), 'y va en el pedido', u);
      await alPagoAlcohol(s); await s.locator('[data-otra] button').first().click(); ok(/Un pedido con alcohol se entrega a quien lo pidió, con su identificación/.test(await hoja(s).innerText()), 'con alcohol no se puede, y se dice'); await foto(s, 'otra-alcohol'); await hoja(s).locator('.lc-gde').click();
    }
    { const r = await K.L('drive-dinero').guardarReglaDrive(biz, K.DU, { modo: 'fallback', cliente: 'fixed', cargo: 550, desde: 0, rebajado: 0, tope: 800 }, null).catch((e) => ({ ok: false, e: e.message })); await flag('reparto.drive', ['hzl']);
      for (const s of [p, d]) { await alPago(s, 'delivery'); const hay = r.ok && await hasta(async () => /DoorDash/.test(await texto(s)), 'DoorDash', 15).catch(() => false); if (!hay) { ok(false, 'con DoorDash: la pantalla lo ofrece', r); continue; }
        await s.locator('[data-otra] button').first().click(); ok(/Este pedido lo entrega DoorDash a tu nombre/.test(await hoja(s).innerText()), 'con DoorDash no se puede, y se dice'); await foto(s, 'otra-doordash'); await hoja(s).locator('.lc-gde').click(); }
      await flag('reparto.drive', []); }

    console.log('4 · Apple Pay, Google Pay y Cash App');
    const iph = await pagina(390, { ua: IPHONE }), mac = await pagina(1440, { ua: MAC });
    for (const [s, k, nom, no, caso] of [[p, 'google', 'Google Pay', 'apple', 'android'], [d, 'google', 'Google Pay', 'apple', 'android'], [iph, 'apple', 'Apple Pay', 'google', 'apple'], [mac, 'apple', 'Apple Pay', 'google', 'apple']]) {
      const n0 = await cuantos(); await alPago(s, 'pickup'); await conPago(s); await s.locator(`[data-cartera-op="${k}"]`).waitFor(); ok(!(await s.locator(`[data-cartera-op="${no}"]`).count()) && await s.locator('[data-cartera-op=cashapp]').count() === 1 && /Solo para este pago/.test(await hoja(s).innerText()), `${nom}: solo lo que tiene este teléfono`);
      await foto(s, `cartera-escoger-${k}`); await cierra(s); await conPago(s, k); ok(new RegExp(`^Pagar con ${nom} · \\$`).test(plano(await boton(s).innerText())) && new RegExp(`quedan apartados en ${nom}`).test(await texto(s)), 'el botón y el texto lo dicen', await boton(s).innerText());
      await boton(s).click(); await s.locator(`[data-cartera="${k}"], [role=dialog]`).first().waitFor(); ok(new RegExp(`Aquí sale la pantalla de ${nom} de tu teléfono`).test(await hoja(s).innerText()), 'sale su hoja, con el monto'); await foto(s, `cartera-${caso}`);
      await hoja(s).getByRole('button', { name: 'Cerrar sin pagar' }).click(); await s.locator('[data-pago-err]').waitFor(); ok((await s.locator('[data-pago-err]').innerText()) === `Cerraste ${nom}. No hay pedido y no se cobró nada.` && (await cuantos()) === n0, 'al cerrarla no hay pedido ni cobro');
      await boton(s).click(); await hoja(s).getByRole('button', { name: 'Confirmar' }).click(); const u = await llega(s); ok(u.cartera === k && u.pago === 'held' && (await cuantos()) === n0 + 1, 'al confirmar, el pedido queda con esa cartera', u);
    }
    for (const s of [p, d]) {
      const n0 = await cuantos(); await alPago(s, 'pickup'); await conPago(s, 'cashapp'); await boton(s).click(); await hoja(s).getByText('Aprueba el pago en Cash App y seguimos; no se cobró nada todavía.').waitFor(); await foto(s, 'cartera-cash');
      await hoja(s).getByRole('button', { name: 'Cerrar sin pagar' }).click(); await s.locator('[data-pago-err]').waitFor(); ok(/^No lo aprobaste en Cash App\. No hay pedido/.test(await s.locator('[data-pago-err]').innerText()) && (await cuantos()) === n0, 'sin aprobarlo: ni pedido ni cobro');
      await s.waitForTimeout(800); await boton(s).click(); await hoja(s).getByRole('button', { name: 'Ya lo aprobé' }).click(); const u = await llega(s); ok(u.cartera === 'cashapp' && u.pago === 'held' && (await cuantos()) === n0 + 1, 'aprobado en su app: un solo pedido', u);
      // Con alcohol, Cash App no se ofrece; y si ya estaba elegida, se dice junto a «Cómo pagas».
      await alPagoAlcohol(s); await conPago(s); await s.locator('[data-cartera-op=google]').waitFor(); ok(!(await s.locator('[data-cartera-op=cashapp]').count()), 'con alcohol no se ofrece Cash App'); await cierra(s);
    }
    // Para otro día: elegida Cash App y cambiado el día, se dice al pagar. (menu_settings: pedir para otro día.)
    await flag('comida.proxima_apertura', ['hzl']);
    for (const s of [p, d]) {
      await alPago(s, 'pickup'); await conPago(s, 'cashapp'); await s.locator('[data-hora-fila]').click(); await hoja(s).locator('input[name=cua]').nth(1).check();
      await hasta(async () => (await hoja(s).locator('[data-dia]:not([disabled])').count()) > 1, 'los demás días'); await hoja(s).locator('[data-dia]:not([disabled])').last().click(); await s.waitForTimeout(2500); const h = hoja(s).locator('[data-hora]:not([disabled])').first(); await h.waitFor(); await h.click(); await s.locator('[role=dialog] .lc-gde:visible').first().click(); await s.waitForTimeout(500);
      const n0 = await cuantos(); await boton(s).click(); await s.locator('[data-pago-err]').waitFor({ timeout: 8000 }).catch(() => undefined); ok(await s.locator('[data-pago-err]').count() === 1 && (await s.locator('[data-pago-err]').innerText()) === 'Cash App no está disponible para este pedido. Elige otra forma de pago.' && (await cuantos()) === n0, 'para otro día, Cash App no: se dice sin enviar', await texto(s)); await foto(s, 'cartera-otro-dia');
    }

    console.log('5 · Las libras llegan');
    await flag('comida.cobro_completo', ['hzl']); await q(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'menu_completo'`);
    for (const s of [p, d]) {
      await alPago(s, 'pickup', [[LECHON, 1, 1.5]]); const L = plano(await s.locator(`[data-linea="${LECHON}"]`).innerText()); ok(/\$13\.49/.test(L) && /1½ lb/.test(L), 'la línea dice libra y media y su precio', L);
      await s.locator(`[data-linea="${LECHON}"]`).getByRole('button', { name: /Agregar uno/ }).click(); await hasta(async () => /2 lb/.test(await s.locator(`[data-linea="${LECHON}"]`).innerText()), 'dos libras'); ok(/\$17\.98/.test(await s.locator(`[data-linea="${LECHON}"]`).innerText()), 'más, de a media libra');
      await s.locator(`[data-linea="${LECHON}"]`).getByRole('button', { name: /Quitar uno/ }).click(); await hasta(async () => /1½ lb/.test(await s.locator(`[data-linea="${LECHON}"]`).innerText()), 'libra y media'); await foto(s, 'libras');
      const t = await s.locator('.lf-kv[data-total] b').last().innerText(); await boton(s).click(); const u = await llega(s); ok(u.lb === 1.5 && `$${(u.total / 100).toFixed(2)}` === t, 'el pedido entra con sus libras y el total que se vio, al primer toque', [t, u]);
    }
    await flag('comida.cobro_completo', []); await alPago(p, 'pickup', [[LECHON, 1, 1.5]]); ok(/\$8\.99/.test(await p.locator(`[data-linea="${LECHON}"]`).innerText()) && !/½/.test(await p.locator(`[data-linea="${LECHON}"]`).innerText()), 'donde no se cobran libras: por unidades, como el servidor');

    console.log('5b · La respuesta se perdió y se cambia algo con el mismo total');
    { // El envío llega al servidor y su respuesta no vuelve al teléfono: el pedido queda hecho y la pantalla no lo sabe.
      const manda = (s) => s.getByRole('button', { name: /^(Enviar pedido|Hacer pedido|Pagar con [A-Za-z ]+)[\s·]*\$/ }).filter({ visible: true }).first(), dice = (s) => s.getByRole('dialog', { name: 'Ya lo pediste' });
      const pierde = async (s, toca = () => manda(s).click()) => {
        const n0 = await cuantos(); let cortadas = 0;
        const corta = async (r) => { const q0 = r.request(); if (q0.method() !== 'POST' || !(q0.postData() ?? '').startsWith('[{"negocio"')) return r.fallback(); await r.fetch().catch(() => null); cortadas++; await r.abort('connectionreset').catch(() => null); };
        await s.route('**/*', corta); await toca(); await hasta(() => cortadas > 0, 'el envío cortado'); await s.getByText('No se pudo enviar. Revisa tu conexión y prueba de nuevo.').first().waitFor(); await s.unroute('**/*', corta);
        const n1 = await cuantos(); ok(n1 === n0 + 1 && /\/pagar/.test(s.url()), 'el pedido nació y la pantalla no lo supo', { n0, n1, cortadas, url: s.url() }); return ultimo();
      };
      const carrito = (s) => s.evaluate((b) => (JSON.parse(localStorage.getItem('tl-carrito-v1') || '{}')[b]?.lines ?? []).length, biz), total = (s) => manda(s).innerText().then((x) => /\$[\d.,]+/.exec(x)[0]);
      const avisa = async (s, m, u, cambia, sigue) => { // cambia algo, reintenta: se dice, y nada nace ni se vacía
        const n0 = await cuantos(), t0 = await total(s); await cambia(); ok((await total(s)) === t0, `${m}: el total es el mismo`, [t0, await total(s)]); await manda(s).click(); await sigue?.();
        const sale = await Promise.race([dice(s).waitFor({ timeout: 20000 }).then(() => true, () => false), s.waitForURL(/\/pedido\/\d+/, { timeout: 20000 }).then(() => false, () => false)]);
        ok(sale && (await dice(s).innerText()).includes(`Tu último envío sí quedó hecho: ${u.number}`) && /\/pagar/.test(s.url()) && (await carrito(s)) === 1 && (await cuantos()) === n0, `${m}: dice «Ya lo pediste», con el carrito como estaba y sin otro pedido`, s.url()); return sale;
      };
      const otro = async (s, m, mira) => { const n0 = await cuantos(); await dice(s).getByRole('button', { name: 'Hacer otro' }).click(); await dice(s).waitFor({ state: 'detached' }); ok((await cuantos()) === n0, `${m}: «Hacer otro» todavía no manda nada`); await manda(s).click(); const u = await llega(s); ok((await cuantos()) === n0 + 1 && mira(u), `${m}: el otro sale con lo de ahora`, u); };
      const ponRosa = async (s) => { await s.locator('[data-otra] button').first().click(); await hoja(s).getByLabel(/^Nombre/).fill('Rosa Martínez'); await hoja(s).locator('.lc-gde').click(); await s.locator('[data-otra=si]').waitFor(); };
      const quitaRosa = async (s) => { await s.locator('[data-otra] button').first().click(); await hoja(s).getByRole('button', { name: 'Lo recibo yo' }).click(); await s.locator('[data-otra=no]').waitFor(); };
      const suelta = async (s, u) => { NN.sinTopeDePedidos(tel); await K.mueve(u.id, `update operations set respond_by = now() - interval '1 minute' where id = $1::bigint`); await s.goto(`${B}/n/${biz}`); await s.evaluate(() => sessionStorage.clear()); };
      for (const s of [p, d]) {
        await alPago(s, 'pickup'); let u = await pierde(s); if (await avisa(s, 'para otra persona', u, () => ponRosa(s))) await otro(s, 'para otra persona', (x) => x.recibe?.nombre === 'Rosa Martínez'); await suelta(s, u);
        await alPago(s, 'pickup'); await ponRosa(s); u = await pierde(s); if (await avisa(s, 'ya no es para otra persona', u, () => quitaRosa(s))) { await dice(s).getByRole('button', { name: 'Ver lo que pediste' }).click(); await s.waitForURL(new RegExp(`/pedido/${u.number}`)); await hasta(async () => (await carrito(s)) === 0, 'al ir a verlo se vacía el carrito'); } await suelta(s, u);
        await alPago(s, 'pickup'); u = await pierde(s); if (await avisa(s, 'con una cartera', u, () => conPago(s, 'google'), () => hoja(s).getByRole('button', { name: 'Confirmar' }).click())) await cierra(s); await suelta(s, u);
      }
      // Sin cambiar nada, el reintento sigue a su pedido: con tarjeta y tras aprobar en Cash App (misma llave y método).
      for (const s of [p, d]) {
        await alPago(s, 'pickup'); let u = await pierde(s), n0 = await cuantos(); await manda(s).click(); await s.waitForURL(new RegExp(`/pedido/${u.number}`)); ok((await cuantos()) === n0 && !(await dice(s).count()), 'el mismo envío otra vez lleva a su pedido, sin otro', s.url()); await suelta(s, u);
        await alPago(s, 'pickup'); await conPago(s, 'cashapp'); await manda(s).click(); const ya = hoja(s).getByRole('button', { name: 'Ya lo aprobé' }); await ya.waitFor(); u = await pierde(s, () => ya.click()); n0 = await cuantos(); await manda(s).click(); await s.waitForURL(new RegExp(`/pedido/${u.number}`)); ok((await cuantos()) === n0 && u.cartera === 'cashapp', 'aprobado en Cash App y sin respuesta: el reintento lleva a ese pedido', u); await suelta(s, u);
      }
      // Dos pestañas con la misma llave: la que no lo mandó dice que ya está.
      await alPago(p, 'pickup'); await alPago(d, 'pickup'); { const u = await pierde(p); await avisa(d, 'en otra pestaña', u, async () => undefined); await suelta(p, u); await suelta(d, u); }
      // La vista de antes: la nota para el repartidor.
      await nuevo(false); for (const s of [p, d]) { await alPago(s, 'delivery'); const u = await pierde(s); if (await avisa(s, 'vista anterior, la nota', u, () => s.getByLabel('Instrucciones para el repartidor').filter({ visible: true }).fill(s === p ? 'El timbre no sirve' : 'Es la puerta de atrás'))) await otro(s, 'vista anterior, la nota', (x) => x.id !== u.id); await suelta(s, u); } await nuevo(true);
    }

    console.log('6 · En otro estado y otra zona horaria');
    const CIU = `z${K.crypto.randomBytes(3).toString('hex')}`, TODOS = ['comida.propina_recoger', 'comida.otra_persona', 'pagos.apple_pay', 'pagos.google_pay'], abre = async (s) => { await alPago(s, 'pickup'); return plano(await texto(s)); };
    // Al final del día de Phoenix ya no queda ninguna hora para hoy: entonces la otra zona es Honolulu (la comprobación es la misma, contra la hora de allá).
    const TZ = (await q1(`select extract(hour from now() at time zone 'America/Phoenix')::int as h`)).h >= 21 ? 'Pacific/Honolulu' : 'America/Phoenix';
    await q(`insert into cities (id, name, state, status, timezone, center, tax_rate) select $1, 'Zona Pago', 'AZ', 'off', $2, center, 0 from cities where id = 'hzl'`, [CIU, TZ]); await q(`update businesses set city_id = $2 where id = $1`, [biz, CIU]); await q(`update apertura_settings set city_id = $2 where business_id = $1`, [biz, CIU]);
    { const m = await K.PEDIR.menuPublico(biz, 'es', null), r = await K.pide(U, [{ item: IT, ch: {}, q: 1 }]); ok(m.items[IT].tax === null && m.items[IT].nosell && !r.ok, 'estado sin su regla de impuesto: el plato no se vende (no toma la de otro estado)', [m.items[IT].tax, r]); }
    await q(`insert into tax_class_rules (city_id, tax_class, rate_pct, reason, created_by) values ($1, 'comida_preparada', 8.6, 'Prueba: la regla de esta ciudad', $2::uuid)`, [CIU, K.DU]);
    for (const s of [p, d]) { const t = await abre(s); ok(/Impuesto \$1\.03/.test(t) && !(await s.locator('[data-propina], [data-otra]').count()), 'con su regla, su impuesto; y lo encendido en otra ciudad aquí no está', t.slice(-400)); await conPago(s); await s.waitForTimeout(1200); ok(!(await s.locator('[data-cartera-op]').count()), 'ni las carteras'); await cierra(s); }
    { const r = await K.PEDIR.crearPedido(U, { negocio: biz, lineas: [{ item: IT, ch: {}, q: 1 }], cuando: 'asap', clave: K.crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'tarjeta', pm: 'pm_sim_google_visa_4242' }, visto: { envio: 0, propina: 0, total: 1 } }, 'pruebas'); ok(!r.ok && !r.numero, 'y el servidor tampoco las toma', r); }
    for (const k of TODOS) await flag(k, [CIU]);
    for (const s of [p, d]) {
      await abre(s); await s.locator('[data-hora-fila]').click(); await hoja(s).locator('input[name=cua]').nth(1).check(); const h = hoja(s).locator('[data-hora]:not([disabled])').first(); await h.waitFor();
      const alla = (await q1(`select (extract(hour from now() at time zone $1) * 60 + extract(minute from now() at time zone $1))::int as m`, [TZ])).m, t = (/(\d+):(\d+) (AM|PM)/.exec((await h.innerText()).replace(/\s+/g, ' ')) ?? []), v = (Number(t[1]) % 12 + (t[3] === 'PM' ? 12 : 0)) * 60 + Number(t[2]);
      const desde = (v - alla + 1440) % 1440; ok(desde >= 59 && desde <= 91, 'las horas son las de la ciudad del negocio', [t[0], alla]); /* la primera hora del día: de 60 min en adelante, a la media hora que sigue */ await cierra(s);
      await s.locator('[data-propina]').getByText('15%').first().click(); await s.locator('[data-otra] button').first().click(); await hoja(s).getByLabel(/^Nombre/).fill('Rosa Martínez'); await hoja(s).locator('.lc-gde').click(); await s.locator('[data-otra=si]').waitFor();
      await conPago(s, 'google'); await foto(s, 'otro-estado'); await boton(s).click(); await hoja(s).getByRole('button', { name: 'Confirmar' }).click(); const u = await llega(s); ok(u.tip === 180 && u.cartera === 'google' && u.recibe?.nombre === 'Rosa Martínez' && !u.recibe.telefono, 'y el pedido entra igual: propina, quién recibe y cartera', u);
      const o = await q1(`select city_id, tax_cents from operations where id = $1::bigint`, [u.id]); ok(o.city_id === CIU && o.tax_cents === 103, 'con la ciudad y el impuesto del negocio', o);
    }
    ok(!err.length, 'sin errores en la página', err);
  } catch (e) { fallas++; for (const c of br?.contexts() ?? []) for (const x of c.pages()) if (/pagar$/.test(x.url())) console.log('  ·', x.viewportSize().width, (await x.locator('[role=alert]:visible, .lf-err:visible, [role=dialog]:visible').allInnerTexts().catch(() => [])).join(' | ').slice(0, 400)); console.log('  ✗ excepción:', String(e && e.stack || e).split('\n').slice(0, 6).join('\n')); }
  finally { await br?.close(); await K.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} comida-conectar-pago: ${n - fallas}/${n}`); process.exit(fallas ? 1 : 0);
})();
