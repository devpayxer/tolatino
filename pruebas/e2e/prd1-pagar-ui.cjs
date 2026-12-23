// Productos P-1 (A2; plan docs/diseno/plan/productos-p1.md) · Pagar en línea lo que se recoge, en el navegador (teléfono 390 y escritorio): la tienda
// enciende el interruptor, la persona aparta pagando ahora y ve el desglose con impuesto, la tienda confirma, el código sale solo en la pantalla del cliente,
// un código malo no entrega y el bueno cobra; el envío con un artículo gravado muestra el impuesto antes de pagar; y el Super Admin lo ve sin el código.
// Datos propios: dos artículos suyos (uno exento, uno gravado) en boutique-yaritza; al terminar deja el interruptor y los artículos como estaban.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, T = 'boutique-yaritza';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 32; i++) { const x = await vis(l); if (x && await x.isEnabled()) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 600)); };
const espera = async (l) => { for (let i = 0; i < 40; i++) { if (await vis(l)) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const esperaSQL = async (f) => { for (let i = 0; i < 40; i++) { if (f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const O = (n, col) => sql(`select ${col} from operations o where o.number = '${n}'`);
const PAY = (n) => sql(`select p.status || '|' || p.held_cents || '|' || coalesce(p.amount_cents, 0) from payments p join operations o on o.id = p.operation_id where o.number = '${n}' and p.kind = 'full'`);
const foto = async (p, n) => { await p.waitForTimeout(1500); await p.screenshot({ path: `${OUT}p1-${n}.png`, fullPage: true }); };
const MARISOL = "(select id from users where phone = '+15705550122')";
(async () => {
  const antes = sql(`select coalesce((select pay_pickup::text from retail_settings where business_id = '${T}'), 'false')`);
  const flag = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = 'tiendas.pago_recoger'`).split('|');
  const limpiar = () => sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = ${MARISOL} and kind = 'hold' and status in ('pending', 'change_proposed', 'confirmed')`);
  let b;
  try {
    limpiar();
    sql(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'tiendas.pago_recoger'`);
    sql(`update retail_settings set pay_pickup = false where business_id = '${T}'`);
    sql(`insert into delivery_settings (business_id) values ('${T}') on conflict (business_id) do nothing`);
    sql(`update delivery_settings set ship = true, pay_card = true, ship_fee_cents = 699, ship_free_over_cents = 10000, ship_days = '3-5' where business_id = '${T}'`);
    sql(`update items set removed_at = now() where business_id = '${T}' and name->>'es' like 'Prueba P1%' and removed_at is null`);
    const art = (es, en, cents, tax) => sql(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, stock_left) values ('${T}', 'shop', '{"es":"${es}","en":"${en}"}', '{"es":"","en":""}', ${cents}, ${tax}, true, 'live', 'none', 0) returning id`).split('\n')[0];
    const EXENTO = art('Prueba P1 camisa', 'P1 test shirt', 2000, 0), GRAVADO = art('Prueba P1 cartera', 'P1 test bag', 3300, 6);
    require('../lib/negocio-nuevo.cjs').tarjeta('5705550122'); require('../lib/negocio-nuevo.cjs').direccion('5705550122');

    b = await chromium.launch(); const err = [];
    const nuevo = async (tel, movil) => {
      const c = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
      const p = await c.newPage(); await entrar(p, tel);
      p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push('console ' + x.text()); });
      return p;
    };
    const m = await nuevo('5705550122', true), md = await nuevo('5705550122', false), h = await nuevo('5705550299', false), hm = await nuevo('5705550299', true), ad = await nuevo('5705550199', false);
    const det = async (p, n) => { await p.goto(B + `/panel/${T}/hoy?det=apt:${n}`); await p.getByText(`#${n}`).first().waitFor(); };
    const carro = async (p, items) => { await p.goto(B + `/n/${T}`); await p.evaluate(([k, v]) => localStorage.setItem(k, v), [`tl-apartado-${T}`, JSON.stringify(items.map((item) => ({ item, qty: 1 })))]); await p.goto(B + `/n/${T}/apartar`); ok(await espera(p.getByText(new RegExp(`^${items.length} artículos? · `))), 'la pantalla ya cargó su apartado'); };

    // ── 1. La tienda enciende «Cobrar en línea lo que recogen» ──
    await h.goto(B + `/panel/${T}/vendes/herramienta`);
    ok(await espera(h.getByText('Cobrar en línea lo que recogen')), 'herramienta: el interruptor');
    await clic(h.getByRole('switch', { name: /Cobrar en línea/ }));
    ok(await espera(h.getByText('Pagado en línea se cobra al entregar')), 'encendido: las reglas lo dicen');
    ok(sql(`select pay_pickup from retail_settings where business_id = '${T}'`) === 't', 'guardado en la base');
    await foto(h, 'herramienta-d');
    await hm.goto(B + `/panel/${T}/vendes/herramienta`); await hm.getByText('Cobrar en línea lo que recogen').first().waitFor(); await foto(hm, 'herramienta-m');

    // ── 2. La persona aparta pagando ahora ──
    const elegir = async (p) => { await clic(p.getByRole('radio', { name: /^\d{1,2}(:\d\d)? (AM|PM)$/ })); await clic(p.getByRole('radio', { name: /Ahora, con tarjeta/ })); };
    await carro(md, [EXENTO, GRAVADO]); await md.getByText('¿CUÁNDO PAGAS?').first().waitFor();
    await elegir(md); ok(await espera(md.getByText('$54.98')), 'escritorio: total con impuesto $54.98');
    await foto(md, 'apartar-d');
    await carro(m, [EXENTO, GRAVADO]);
    const pg = m.locator('[data-screen-label="APP-NEG-TIENDA-APARTADO · móvil"]');
    await clic(pg.getByRole('button', { name: 'Continuar' })); await pg.getByText('¿CUÁNDO PAGAS?').waitFor();
    await elegir(pg); ok(await espera(pg.getByText('CON QUÉ PAGAS')), 'con qué tarjeta');
    await foto(m, 'apartar-cuando-m');
    await clic(pg.getByRole('button', { name: 'Continuar' })); await pg.getByText('BUENO SABER').waitFor();
    ok(await espera(pg.getByText('Impuesto', { exact: true })) && await espera(pg.getByText('$1.98')) && await espera(pg.getByText('$54.98')) && await espera(pg.getByText(/se suelta lo retenido y no se cobra nada/)), 'desglose antes de pagar y qué pasa si no pasas');
    await foto(m, 'apartar-revisa-m');
    await clic(pg.getByRole('button', { name: 'Apartar', exact: true })); await m.waitForURL(/\/apartado\/A-\d+/);
    const A = m.url().split('/apartado/')[1];
    ok(O(A, "o.pay_mode || '|' || o.tax_cents || '|' || o.total_cents") === 'app|198|5498' && PAY(A) === 'held|5498|5498', `${A}: retenido $54.98, sin cobrar`);
    ok(await espera(m.getByText('PAGO EN LÍNEA · ENVIADO')), 'cliente: enviado, pago en línea');

    // ── 3. La tienda confirma; el código ──
    await det(h, A); ok(await espera(h.getByText(/pago retenido/)), 'panel: pago retenido');
    await clic(h.getByRole('button', { name: 'Lo tengo · guárdalo' }));
    ok(await espera(h.getByText(/Intentos que quedan: 5/)), 'panel: pide el código, 5 intentos');
    const K = sql(`select dc.cliente from delivery_codes dc join operations o on o.id = dc.operation_id where o.number = '${A}'`);
    await m.goto(B + `/apartado/${A}`); const caja = m.locator('[data-screen-label="Apartado · código"]'); await caja.waitFor();
    ok((await caja.innerText()).includes(K), 'cliente: su código de 4 cifras');
    await foto(m, 'estado-codigo-m');
    await md.goto(B + `/apartado/${A}`); await md.locator('[data-screen-label="Apartado · código"]').waitFor(); await foto(md, 'estado-codigo-d');
    await m.goto(B + '/cuenta/pedidos'); ok(await espera(m.getByText('PAGO EN LÍNEA', { exact: true })), 'mis pedidos: pago en línea, sin decir «pagado»'); await foto(m, 'pedidos-m');
    sql(`update operations set scheduled_at = now() - interval '1 minute' where number = '${A}'`);
    await det(hm, A); await hm.getByText(/Intentos que quedan/).first().waitFor(); await foto(hm, 'panel-m');
    await det(h, A); ok(await espera(h.getByRole('button', { name: 'Revisé su identificación' })), 'desde la hora elegida: identificación'); await foto(h, 'panel-d');
    const campo = () => h.getByPlaceholder('0000');
    await campo().first().fill(String((Number(K) + 1) % 10000).padStart(4, '0'));
    await clic(h.getByRole('button', { name: 'Lo recogió' }));
    ok(await espera(h.getByText(/Ese no es su código/)) && await espera(h.getByText(/Intentos que quedan: 4/)), 'código malo: queda uno menos');
    ok(PAY(A) === 'held|5498|5498', 'nada cobrado');
    await campo().first().fill(K); await clic(h.getByRole('button', { name: 'Lo recogió' }));
    ok(await espera(h.getByText(/Cobrado \$54\.98/)), 'código bueno: entrégaselo, cobrado');
    ok(PAY(A) === 'captured|5498|5498', 'cobrado en la base');
    await m.goto(B + `/apartado/${A}`); ok(await espera(m.getByText('Pagaste $54.98 en línea.')) && !(await m.locator('[data-screen-label="Apartado · código"]').count()), 'cliente: pagado, sin código'); await foto(m, 'estado-cobrado-m');

    // ── 3b. La tarjeta no pasa al entregarlo · el código cerrado y la identificación · cancelado ──
    const otra = async () => {
      await carro(m, [EXENTO, GRAVADO]); await clic(pg.getByRole('button', { name: 'Continuar' })); await pg.getByText('¿CUÁNDO PAGAS?').waitFor(); await elegir(pg); await pg.getByText('CON QUÉ PAGAS').waitFor();
      await clic(pg.getByRole('button', { name: 'Continuar' })); await pg.getByText('BUENO SABER').waitFor(); await pg.getByText('$1.98').first().waitFor();
      await clic(pg.getByRole('button', { name: 'Apartar', exact: true })); await m.waitForURL(/\/apartado\/A-\d+/); return m.url().split('/apartado/')[1]; };
    const guarda = async (n) => { await det(h, n); await clic(h.getByRole('button', { name: 'Lo tengo · guárdalo' })); await h.getByText(/Intentos que quedan: 5/).first().waitFor(); };
    const cod = (n) => sql(`select dc.cliente from delivery_codes dc join operations o on o.id = dc.operation_id where o.number = '${n}'`);
    const N1 = await otra(); await guarda(N1);
    sql(`update sim_intents set status = 'canceled' where id = (select p.stripe_payment_intent from payments p join operations o on o.id = p.operation_id where o.number = '${N1}')`);
    await campo().first().fill(cod(N1)); await clic(h.getByRole('button', { name: 'Lo recogió' }));
    ok(await espera(h.getByText(/La tarjeta no pasó\. Cóbrale \$54\.98 en la caja/)), 'la tarjeta no pasa: el panel dice cuánto cobrar en la caja'); await foto(h, 'panel-a-la-caja-d');
    await m.goto(B + `/apartado/${N1}`); ok(await espera(m.getByText('PASÓ A PAGARSE EN LA CAJA')) && !(await m.locator('[data-screen-label="Apartado · código"]').count()), 'cliente: se paga en la caja, sin código'); await foto(m, 'estado-caja-m');
    await det(h, N1); await clic(h.getByRole('button', { name: 'Lo recogió' })); await esperaSQL(() => O(N1, 'o.status') === 'done'); ok(O(N1, "o.status || '|' || o.pay_mode") === 'done|local', 'pagado en la caja y entregado');

    const N2 = await otra(); await guarda(N2);
    await m.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await m.goto(B + `/apartado/${N2}`);
    ok(await espera(m.getByText('YOUR PICKUP CODE')) && await espera(m.getByText('ONLINE PAYMENT · HELD FOR YOU')), 'en inglés: su código'); await foto(m, 'estado-codigo-en-m');
    await m.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
    sql(`update delivery_codes set intentos = 5 where operation_id = (select id from operations where number = '${N2}')`); sql(`update operations set scheduled_at = now() - interval '1 minute' where number = '${N2}'`);
    await m.goto(B + `/apartado/${N2}`); ok(await espera(m.getByText(/Tu código ya no sirve/)) && !(await m.locator('[data-screen-label="Apartado · código"]').count()), 'cliente: con los intentos agotados no ve el código, sino que lleve su identificación');
    await det(h, N2); await clic(h.getByRole('button', { name: 'Revisé su identificación' }));
    ok(await espera(h.getByText(/Se cobran \$54\.98 en la tarjeta de/)) && PAY(N2) === 'held|5498|5498', 'identificación: primero confirma cuánto y a quién; todavía no cobra'); await foto(h, 'panel-identificacion-d');
    await clic(h.getByRole('button', { name: 'Sí, entregar y cobrar' })); await esperaSQL(() => PAY(N2).startsWith('captured')); ok(PAY(N2) === 'captured|5498|5498', 'confirmado: entregado y cobrado');

    const N3 = await otra(); sql(`update operations set status = 'cancelled' where number = '${N3}'`);
    await m.goto(B + `/apartado/${N3}`); ok(await espera(m.getByText('TOTAL · NO SE COBRÓ')), 'cancelado: el total dice que no se cobró');
    await det(h, N3); ok(await espera(h.getByText(/\$54\.98 no se cobró/)) && !(await h.getByText(/Pagado en línea|Pago retenido/).count()), 'panel: cancelado, no dice pagado ni retenido');

    // ── 4. Envío con un artículo gravado: el impuesto antes de pagar ──
    await carro(m, [GRAVADO]);
    await clic(pg.getByRole('radio', { name: /Envío a tu casa/ })); await clic(pg.getByRole('button', { name: 'Continuar' })); await pg.getByText('A DÓNDE', { exact: true }).waitFor();
    await clic(pg.getByRole('button', { name: 'Continuar' })); await pg.getByText('BUENO SABER').waitFor();
    ok(await espera(pg.getByText('Impuesto', { exact: true })) && await espera(pg.getByText('$1.98')) && await espera(pg.getByText('$41.97')), 'envío: artículos + impuesto + envío = $41.97');
    await foto(m, 'envio-revisa-m');
    await clic(pg.getByRole('button', { name: 'Apartar', exact: true })); await m.waitForURL(/\/apartado\/A-\d+/);
    const E = m.url().split('/apartado/')[1];
    ok(O(E, "o.mode || '|' || o.tax_cents || '|' || o.total_cents") === 'delivery|198|4197' && PAY(E) === 'held|4197|4197', `${E}: retenido $41.97`);
    ok(await espera(m.getByText('IMPUESTO', { exact: true })), 'estado del envío: el impuesto'); await foto(m, 'envio-estado-m');

    // ── 5. Super Admin ──
    await ad.goto(B + `/admin/transacciones?tab=apt&q=${A}`);
    ok(await espera(ad.getByText(/Pagado en línea · recoge/)) && await espera(ad.getByText(/impuesto \$1\.98/)), 'transacciones: pagado en línea · recoge, con impuesto');
    ok(!new RegExp(`(^|[^\\d.$#-])${K}([^\\d]|$)`).test((await ad.locator('body').innerText()).replace(/\d{1,2}:\d\d|20\d\d/g, '')), 'el equipo no ve el código');
    await foto(ad, 'transaccion-d');
    await ad.goto(B + '/admin/analitica?tab=mt'); ok(await espera(ad.getByText('PAGADOS EN LÍNEA')), 'analítica: en línea y en caja'); await foto(ad, 'analitica-d');
    await ad.goto(B + '/admin/sistema/flags'); ok(await espera(ad.getByText(/Pagar en línea lo que se recoge/)), 'flags: con su nombre'); await foto(ad, 'flags-d');
    ok(!err.length, 'sin errores en el navegador: ' + err.slice(0, 3).join(' | '));
    console.log('OK prd1-pagar-ui');
  } finally {
    if (b) await b.close();
    limpiar();
    sql(`update items set removed_at = now() where business_id = '${T}' and name->>'es' like 'Prueba P1%' and removed_at is null`);
    sql(`update retail_settings set pay_pickup = ${antes} where business_id = '${T}'`);
    sql(`update feature_flags set enabled = ${flag[0]}, scope = '${flag[1]}', cities = '${flag[2]}' where key = 'tiendas.pago_recoger'`);
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
