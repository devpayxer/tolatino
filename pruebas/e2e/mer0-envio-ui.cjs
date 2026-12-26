// MER-0b · Lo que ven el mercado y su cliente, a 390 y a 1360, contra la app servida:
//  1 · Panel: «Pedidos en línea» con sus ajustes (la tarjeta se apaga y se enciende) y Entrega con DoorDash (se enciende y queda guardado).
//  2 · Al pedir: el cargo de DoorDash de este carrito y sus avisos; sin aceptarlos no se envía; lo cobrado de envío es lo que vio. Con muchas libras, «solo para recoger».
//  3 · Sin nada por peso el pedido dice «Preparado», nunca «pesado» (cliente y panel).
//  4 · El «OK por más»: hasta cuándo contestar y qué pasó al vencer.
//  6 · Un Gratis que llegó a su tope del mes: la ficha lo dice, no ofrece envío ni su precio, sus productos se siguen viendo y sus cajas al por mayor no dejan armar un pedido. 7 · Super Admin: pedidos sin cerrar (cuál de los dos es) y, en su 360°, la tarjeta y la balanza.
//  5 · Un mercado sin cuenta que cobre no ofrece envío ni tarjeta, y su dueño ve por qué. Una en inglés.
// Precondiciones propias (clienta con teléfono 555 libre); los ajustes del mercado y `reparto.drive` se devuelven al terminar. Capturas: en ENT.OUT o en la carpeta MER0B_CAP.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const crypto = require('crypto');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const { tarjeta, direccion, abiertoTodoElDia, medios, entrarComo } = require('../lib/negocio-nuevo.cjs');
const money = require('../lib/usd.cjs');
const OUT = process.env.MER0B_CAP ? process.env.MER0B_CAP.replace(/\/?$/, '/') : ENT.OUT, B = ENT.B, MERC = 'supermercado-la-cosecha', DUENO = '5705550288', FOTO = ENT.rec('fotos') + '/portada.jpg';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }), v = await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); if (!v.ok) throw new Error('no entró ' + tel); };
let n = 0; const ok = (c, m, x) => { if (!c) throw new Error('ASSERT ' + m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); n++; console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const texto = async (p) => (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
const verV = async (l, veces = 60) => { for (let i = 0; i < veces; i++) { const x = await vis(l); if (x) return x; await dormir(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await texto(l.page())).slice(0, 300) + ' … ' + (await l.page().locator('[role="alert"]').allInnerTexts()).join(' | ')); };
const clic = async (l) => (await verV(l)).click();
const espera = async (f, v, veces = 60) => { for (let i = 0; i < veces && f() !== v; i++) await dormir(250); return f(); };
const TEL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, DESK = { viewport: { width: 1360, height: 900 }, locale: 'es-US' };
const ID = crypto.randomBytes(3).toString('hex'), PIERNA = 'Pierna de cerdo', ARROZ = 'Arroz 10 lb';

(async () => {
  const CLI = telefonoLibre('5705558');
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${CLI}', now(), 'Celia', 'Mer0b${ID}', 'hzl', 'es', true) on conflict (phone) do nothing;`);
  tarjeta(CLI); direccion(CLI);
  const it = (n) => sql(`select id from items where business_id = '${MERC}' and name->>'es' = '${n}' and removed_at is null`), IA = it(ARROZ), IP = it(PIERNA), IH = it('Habichuelas rojas');
  const ds0 = sql(`select row_to_json(x) from (select pay_card, pay_cash_delivery, pay_cash_pickup, delivery, who, zone_mi, min_order_cents, free_over_cents, fee_cents from delivery_settings where business_id = '${MERC}') x`), cap0 = sql(`select slot_cap from retail_settings where business_id = '${MERC}'`);
  const f0 = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = 'reparto.drive'`).split('|'), sa0 = sql(`select charges_enabled from stripe_accounts where business_id = '${MERC}'`);
  const regla0 = sql(`select coalesce(max(id), 0) from business_drive_rules where business_id = '${MERC}'`);
  sql(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null where business_id = '${MERC}'; update retail_settings set slot_cap = 20 where business_id = '${MERC}';
       update delivery_settings set delivery = true, pay_cash_delivery = false, pay_cash_pickup = true, pay_card = true, who = 'team', zone_mi = 5 where business_id = '${MERC}'; update feature_flags set enabled = true, scope = 'city', cities = array['hzl'] where key = 'reparto.drive';`);
  const volverHorario = abiertoTodoElDia(MERC), b = await chromium.launch(), err = [], N = [];
  const mk = async (o, nombre, sesion) => { const cx = await b.newContext({ ...o, ...(sesion ? { storageState: await sesion.context().storageState() } : {}) }); await medios(cx); const p = await cx.newPage(); p.on('pageerror', (e) => err.push(`${nombre}: ${e.message}`)); return p; };
  const foto = async (p, que) => { await dormir(900); return p.screenshot({ path: `${OUT}mer0b-${que}.png`, fullPage: true }); };
  const ancho = async (p, que) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${que}: sin desborde`);
  const carrito = async (p, l) => { await p.goto(B + `/n/${MERC}`); await p.evaluate(([bz, l]) => localStorage.setItem('tl-mercado', JSON.stringify({ biz: bz, lines: l })), [MERC, l]); await p.goto(B + `/n/${MERC}/mercado`); await verV(p.getByText(/^1 · (Tu pedido|Your order)$/)); };
  const plan0 = sql(`select plan from business_stats_cache where business_id = '${MERC}'`), quitaLleno = () => sql(`update business_stats_cache set plan = '${plan0}' where business_id = '${MERC}'; delete from operations where business_id = '${MERC}' and number like 'M-4%' and user_id = (select id from users where phone = '+1${CLI}')`);
  const fm0 = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = 'mercados.mayoreo'`).split('|'), may0 = sql(`select enabled from mayoreo_settings where business_id = '${MERC}'`), im0 = sql(`select enabled from item_mayoreo where item_id = ${IH}`), sub0 = sql(`select subcategory_ids from businesses where id = '${MERC}'`);
  const quitaMay = () => sql(`update mayoreo_settings set enabled = ${may0 === 't'} where business_id = '${MERC}'; update item_mayoreo set enabled = ${im0 === 't'} where item_id = ${IH}; update businesses set subcategory_ids = '${sub0}' where id = '${MERC}'; update feature_flags set enabled = ${fm0[0] === 'true'}, scope = '${fm0[1]}', cities = '${fm0[2]}' where key = 'mercados.mayoreo'`);
  try {
    const c = await mk(TEL, 'cliente'), h = await mk(DESK, 'panel'); await entrar(c, CLI); await entrar(h, DUENO);
    const cd = await mk(DESK, 'cliente-1360', c), hm = await mk(TEL, 'panel-390', h), P = `/panel/${MERC}`;
    const dos = async (d, m, ruta, que) => { await d.goto(B + ruta); await d.waitForLoadState('networkidle').catch(() => {}); await foto(d, `${que}-1360`); await m.goto(B + ruta); await m.waitForLoadState('networkidle').catch(() => {}); await foto(m, `${que}-390`); await ancho(m, que); };

    console.log('1 · Panel');
    await dos(h, hm, `${P}/vendes/pedidos`, 'panel-pedidos'); let tx = await texto(h);
    ok(/CÓMO LO RECIBEN/i.test(tx) && /CÓMO TE PAGAN/i.test(tx) && /10 minutos con el mercado abierto/.test(tx) && !/efectivo al entregar/i.test(tx), '«Pedidos en línea»: cómo lo reciben, cómo te pagan y cuándo contestas, los de un mercado');
    const card = () => sql(`select pay_card from delivery_settings where business_id = '${MERC}'`), tog = () => h.getByRole('switch', { name: /Tarjeta en la app/ });
    await clic(tog()); ok(await espera(card, 'f') === 'f', 'apaga la tarjeta'); await dormir(800); await clic(tog()); ok(await espera(card, 't') === 't', 'y la enciende');
    await h.goto(B + `${P}/entrega`); await verV(h.getByText('DOORDASH DE RESPALDO')); await clic(h.getByRole('button', { name: 'Siempre', exact: true }).or(h.getByRole('radio', { name: 'Siempre', exact: true })).or(h.getByText('Siempre', { exact: true })));
    await verV(h.getByText('LO QUE PAGA EL CLIENTE CON DOORDASH')); await clic(h.getByRole('button', { name: 'Guardar', exact: true }));
    ok(await espera(() => sql(`select (drive_regla_negocio('${MERC}')).drive_mode`), 'always') === 'always', 'Entrega: DoorDash «Siempre» queda guardado');
    await dos(h, hm, `${P}/entrega`, 'panel-entrega');

    console.log('2 · Al pedir');
    const cargo = Number(sql(`select (drive_regla_negocio('${MERC}')).customer_fee_cents`).split('|')[0]);
    await carrito(c, [{ item: IA, q: 3, o: null }]); await clic(c.getByRole('radio', { name: /Envío/ })); const av = c.locator('[data-avisos-drive]'); await verV(av);
    await clic(c.getByRole('button', { name: 'Mañana', exact: true })); await clic(c.locator('[role="radiogroup"][aria-label="Hora"] [role="radio"]:not([disabled])').first());
    ok((await texto(c)).includes(money(cargo)), `sale el cargo de DoorDash de este carrito (${money(cargo)})`);
    const env = await verV(c.getByRole('button', { name: 'Enviar pedido' })); const pedidos = () => sql(`select count(*) from operations o join users u on u.id = o.user_id where u.phone = '+1${CLI}'`);
    ok(await env.getAttribute('aria-disabled') === 'true' && pedidos() === '0' && /avisos/i.test(await texto(c)), 'sin aceptar los avisos no se puede enviar'); await foto(c, 'pedir-doordash-390'); await ancho(c, 'pedir');
    await cd.goto(B + `/n/${MERC}`); await carrito(cd, [{ item: IA, q: 3, o: null }]); await clic(cd.getByRole('radio', { name: /Envío/ })); await verV(cd.locator('[data-avisos-drive]')); await foto(cd, 'pedir-doordash-1360');
    await clic(av.getByRole('checkbox').or(av.locator('label'))); await clic(c.getByRole('button', { name: 'Enviar pedido' })); await c.waitForURL(/\/mercado\/M-\d+/, { timeout: 30000 }); N.push(c.url().match(/M-\d+/)[0]);
    ok(Number(sql(`select delivery_cents from operations where number = '${N[0]}'`)) === cargo && sql(`select details ? 'avisosDrive' from operations where number = '${N[0]}'`) === 't', 'se cobra de envío lo que vio y queda que aceptó los avisos');
    await verV(c.getByText('PEDIDO ENVIADO')); ok(/hasta (las|mañana|el)|antes de/i.test(await texto(c)), 'el seguimiento dice hasta qué hora contesta el mercado');
    // Muchas libras: no lo lleva DoorDash.
    await carrito(cd, [{ item: IP, q: 10, o: 1 }, { item: it('Bistec de res'), q: 10, o: 0 }, { item: it('Pollo entero'), q: 10, o: 0 }, { item: it('Yuca'), q: 10, o: null }, { item: it('Yuca'), q: 10, o: null }, { item: IP, q: 5, o: 1 }]);
    await clic(cd.getByRole('radio', { name: /Envío/ })); const so = await verV(cd.locator('[data-solo-recoger]')); ok(/50 (lb|libras)/.test(await so.innerText()), 'más de 50 lb: dice que es por el peso y que se puede recoger'); await foto(cd, 'pedir-peso-1360');

    console.log('3 · Sin nada por peso');
    const det = (n) => sql(`select status_detail from operations where number = '${n}'`), Dt = h.locator('aside[data-screen-label="Panel v2 · detalle"]');
    await h.goto(B + `${P}/hoy?det=merc:${N[0]}`); await clic(Dt.getByRole('button', { name: 'Aceptar' })); ok(await espera(() => det(N[0]), 'preparando') === 'preparando', 'la base queda en «preparando»');
    await h.goto(B + `${P}/hoy?det=merc:${N[0]}`); await verV(Dt.getByRole('button', { name: 'Mandar al cliente' })); ok(!/pesa|peso real/i.test(await Dt.innerText()), 'el panel no habla de pesar'); await foto(h, 'panel-preparado-1360');
    await clic(Dt.getByRole('button', { name: 'Mandar al cliente' })); ok(await espera(() => det(N[0]), 'pesado') === 'pesado', 'la base queda en «pesado»'); await c.goto(B + `/mercado/${N[0]}`); await verV(c.getByText('Preparado', { exact: true }));
    tx = await texto(c); ok(!/lo pesaron|Pesado|se pesa/i.test(tx), 'el cliente lee «Preparado», nunca «pesado»'); await foto(c, 'preparado-390'); await cd.goto(B + `/mercado/${N[0]}`); await foto(cd, 'preparado-1360');

    console.log('4 · El OK por más');
    await carrito(c, [{ item: IP, q: 5, o: 1 }]); await clic(c.getByRole('radio', { name: /Recoger/ })); await clic(c.getByRole('button', { name: 'Mañana', exact: true })); await clic(c.locator('[role="radiogroup"][aria-label="Hora"] [role="radio"]:not([disabled])').first());
    await clic(c.getByRole('button', { name: 'Enviar pedido' })); await c.waitForURL((u) => /\/mercado\/M-\d+/.test(String(u)) && !String(u).includes(N[0]), { timeout: 30000 }); N.push(c.url().match(/M-\d+/)[0]);
    await h.goto(B + `${P}/hoy?det=merc:${N[1]}`); await clic(Dt.getByRole('button', { name: 'Aceptar' })); ok(await espera(() => det(N[1]), 'preparando') === 'preparando', 'la base queda en «preparando»');
    await h.goto(B + `${P}/hoy?det=merc:${N[1]}`); await (await verV(Dt.getByLabel(`PESO REAL · LB · ${PIERNA.toUpperCase()}`))).fill('9'); const [fc] = await Promise.all([h.waitForEvent('filechooser'), clic(Dt.getByText(`Foto de ${PIERNA}`, { exact: true }))]); await fc.setFiles(FOTO);
    const g = Dt.getByRole('button', { name: `Guardar peso de ${PIERNA}` }); for (let i = 0; i < 60 && !(await g.isEnabled().catch(() => false)); i++) await dormir(250); await clic(g); ok(await espera(() => sql(`select weight_final::float from operation_lines where operation_id = (select id from operations where number = '${N[1]}')`), '9') === '9', 'la base queda en «9»');
    await h.goto(B + `${P}/hoy?det=merc:${N[1]}`); await clic(Dt.getByRole('button', { name: /^Pedir OK por \$/ })); ok(await espera(() => sql(`select details ? 'ok_mas' from operations where number = '${N[1]}'`), 't') === 't', 'la base queda en «t»');
    await c.goto(B + `/mercado/${N[1]}`); const pl = await verV(c.locator('[data-plazo-ok]')); ok(/Contesta antes de las \d+:\d\d [AP]M\. Si no, no se cobra más/.test(await pl.innerText()), 'dice hasta cuándo contestar y que el silencio no cobra'); await foto(c, 'ok-por-mas-390'); await cd.goto(B + `/mercado/${N[1]}`); await foto(cd, 'ok-por-mas-1360');
    sql(`update operations set details = jsonb_set(details, '{weighed_at}', to_jsonb(now() - interval '11 minutes')) where number = '${N[1]}'`); await c.goto(B + `/mercado/${N[1]}`); await verV(c.getByText(/No contestaste a tiempo, así que no se cobra más/)); ok(!(await vis(c.locator('[data-plazo-ok]'))), 'al vencer lo dice y ya no pide el OK'); ok(!/Se cobra cuando digas que está bien/.test(await texto(c)), 'ni dice que lo cobre con su OK'); await foto(c, 'ok-vencido-390');
    ok(sql(`select count(*) from payments p join operations o on o.id = p.operation_id where o.number = '${N[1]}' and p.status = 'captured'`) === '0', 'y no se cobró nada');
    await h.goto(B + `${P}/hoy?det=merc:${N[1]}`); await verV(Dt.getByText(/no contestó/i)); await foto(h, 'panel-ok-vencido-1360'); await hm.goto(B + `${P}/hoy?det=merc:${N[1]}`); await foto(hm, 'panel-ok-vencido-390');

    console.log('5 · Sin cuenta que cobre');
    sql(`update stripe_accounts set charges_enabled = false where business_id = '${MERC}'`);
    await carrito(c, [{ item: IA, q: 3, o: null }]); await verV(c.locator('[data-sin-envio]')); ok(!(await vis(c.getByRole('radio', { name: /Envío/ }))) && !(await vis(c.getByRole('radio', { name: /^Tarjeta/ }))), 'al pedir: solo recoger, y dice que no hace envíos todavía'); await foto(c, 'sin-envio-390');
    await dos(h, hm, `${P}/entrega`, 'panel-sin-cobros'); ok(/no sale en tu página: se paga con tarjeta/.test(await texto(h)), 'y su dueño ve por qué');
    sql(`update stripe_accounts set charges_enabled = ${sa0 === 't'} where business_id = '${MERC}'`);

    console.log('7 · Super Admin');
    const ad = await mk(DESK, 'equipo'); await entrarComo(ad, '5705550199'); const am = await mk(TEL, 'equipo-390', ad), op = (x) => sql(`select id from operations where number = '${x}'`);
    sql(`update operations set stage = 'on_the_way', status_detail = 'camino' where number = '${N[0]}'; insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail, at) values
      ('entrega_stuck', 'entrega:${op(N[0])}', '${MERC}', 'hzl', 1500, '{"es":"El pedido ${N[0]} salió hace 3 horas y sigue en camino","en":"Order ${N[0]} left 3 hours ago and is still on its way"}', '2000-01-01'),
      ('entrega_stuck', 'abierto:${op(N[1])}', '${MERC}', 'hzl', 2500, '{"es":"El pedido ${N[1]} debía entregarse hace 3 horas y sigue abierto","en":"Order ${N[1]} was due 3 hours ago and is still open"}', '2000-01-02')`);
    await dos(ad, am, '/admin/transacciones', 'admin-sin-cerrar'); tx = await texto(ad); ok(/PEDIDOS SIN CERRAR/i.test(tx) && !/SALIERON Y NADIE/i.test(tx) && /EN CAMINO/.test(tx) && /EN EL LOCAL/.test(tx), 'Transacciones: «Pedidos sin cerrar», y cada fila dice cuál es');
    await dos(ad, am, '/admin/planes?tab=ing', 'admin-alertas'); tx = await texto(ad); ok(/Pedido sin cerrar · en camino/.test(tx) && /Pedido sin cerrar · en el local/.test(tx), 'Planes › Ingresos: lo mismo');
    const u360 = `/admin/negocios/${MERC}?tab=vende`; await dos(ad, am, u360, 'admin-360-pedidos'); tx = await texto(ad);
    ok(/Tarjeta en la app/.test(tx) && /Encendida, con su cuenta de cobro activa/.test(tx) && /la encendió: /.test(tx) && /Quién ve la balanza/.test(tx) && /pesan delante del cliente/.test(tx), 'su 360°: si cobra con tarjeta en la app, quién la cambió y cómo pesa');

    console.log('6 · Gratis con el mes lleno');
    sql(`update business_stats_cache set plan = 'free' where business_id = '${MERC}'; insert into operations (number, kind, city_id, business_id, user_id, status, mode, scheduled_at, subtotal_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, free_quota_month)
      select 'M-4' || lpad((${Date.now() % 1e8}::bigint * 100 + g)::text, 11, '0'), 'market_order', 'hzl', '${MERC}', (select id from users where phone = '+1${CLI}'), 'done', 'pickup', now(), 100, 100, 'local', gen_random_uuid(), true, now(), to_char(now() at time zone 'America/New_York', 'YYYY-MM') from generate_series(1, cfg_int('free_ops_cap')) g`);
    for (const [p, d] of [[c, '390'], [cd, '1360']]) { await p.goto(B + `/n/${MERC}`); await p.evaluate(() => localStorage.removeItem('tl-mercado')); await p.goto(B + `/n/${MERC}`); const l = await verV(p.locator('[data-merc-lleno]')); await foto(p, `ficha-lleno-${d}`);
      ok(/no toma más pedidos en línea este mes/.test(await l.innerText()) && !(await vis(p.getByRole('button', { name: 'Ordenar', exact: true }))), `${d}: la ficha dice que no toma más pedidos este mes, y no hay «Ordenar»`);
      tx = await texto(p); ok(!/env[ií]o hoy|\$4\.99/i.test(tx), `${d}: ni la tarjeta de Hoy ni la columna ofrecen envío o su precio`);
      if (d === '1360') ok(/ENVÍO No/i.test(tx), '1360: la columna dice que no hay envío');
      await p.goto(B + `/n/${MERC}?tab=svc`); await verV(p.getByText(PIERNA, { exact: true })); await verV(p.locator('[data-merc-lleno]')); ok(!(await vis(p.getByRole('button', { name: 'Agregar', exact: true }))), `${d}: sus productos se siguen viendo, sin «Agregar»`); await foto(p, `ficha-lleno-productos-${d}`); }
    await ancho(c, 'ficha llena');
    // El mismo mercado con un producto por caja: el catálogo al por mayor se ve, dice lo mismo que la ficha y no deja armar el pedido.
    sql(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'mercados.mayoreo'; update businesses set subcategory_ids = subcategory_ids || array['NEG-MERC-17'] where id = '${MERC}'; insert into mayoreo_settings (business_id, city_id, enabled) values ('${MERC}', 'hzl', true) on conflict (business_id) do update set enabled = true;
         insert into item_mayoreo (item_id, business_id, city_id, enabled, empaque, trae, unidad, min_cajas, escalones) values (${IH}, '${MERC}', 'hzl', true, 'caja', 24, '{"es":"latas","en":"cans"}', 1, '[]') on conflict (item_id) do update set enabled = true`);
    for (const [p, d] of [[c, '390'], [cd, '1360']]) { await p.evaluate(([bz, i]) => localStorage.setItem('tl-mayoreo', JSON.stringify({ biz: bz, lines: [{ item: i, q: 2 }] })), [MERC, IH]); await p.goto(B + `/n/${MERC}?tab=svc`);
      const caja = await verV(p.locator(`[data-caja="${IH}"]`)); await verV(p.locator('[data-merc-lleno]')); await foto(p, `mayoreo-lleno-${d}`);
      ok(!(await vis(p.getByRole('button', { name: /^Ordenar/ }))) && !(await caja.getByRole('button', { name: /Agregar|Más|Sumar|^\+$/ }).count()), `${d}: el mayorista lleno enseña sus cajas y no deja armar un pedido`);
      ok(!/con entrega/i.test(await texto(p)), `${d}: ni habla de una entrega`);
      await p.goto(B + `/n/${MERC}/mercado?may=1`); await verV(p.locator('[data-merc-lleno]')); ok(!/\/mercado/.test(new URL(p.url()).pathname), `${d}: ni entrando directo a pedir: vuelve a la ficha, que lo dice`); }
    quitaMay();
    await c.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await c.goto(B + `/n/${MERC}`); ok(/takes no more online orders this month/.test(await (await verV(c.locator('[data-merc-lleno]'))).innerText()), 'y en inglés'); quitaLleno();
 await c.goto(B + `/mercado/${N[1]}`); await dormir(500); await foto(c, 'en-ok-vencido-390'); await carrito(c, [{ item: IA, q: 3, o: null }]); await clic(c.getByRole('radio', { name: /Delivery/ })); await verV(c.locator('[data-avisos-drive]')); await foto(c, 'en-pedir-doordash-390');
    ok(/DOORDASH DELIVERY/.test(await texto(c)), 'en inglés, igual');
    ok(!err.length, 'sin errores en el navegador', err);
  } catch (e) { console.error('✗', e.message); process.exitCode = 1; } finally {
    const d = JSON.parse(ds0), L = N.map((x) => `'${x}'`).join(',') || `''`; quitaLleno(); quitaMay(); // las alertas no se borran (solo inserción): se cierran solas al cerrar sus pedidos
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${L}) and status = 'pending'; update operations set status = 'done', status_detail = 'done', stage = 'picked_up', done_at = now() where number in (${L}) and status = 'confirmed';
         update delivery_settings set pay_card = ${d.pay_card}, pay_cash_delivery = ${d.pay_cash_delivery}, pay_cash_pickup = ${d.pay_cash_pickup}, delivery = ${d.delivery}, who = '${d.who}', zone_mi = ${d.zone_mi} where business_id = '${MERC}'; update retail_settings set slot_cap = ${cap0 || 'null'} where business_id = '${MERC}';
         update stripe_accounts set charges_enabled = ${sa0 === 't'} where business_id = '${MERC}'; update feature_flags set enabled = ${f0[0] === 'true'}, scope = '${f0[1]}', cities = '${f0[2]}' where key = 'reparto.drive';`);
    if (sql(`select coalesce(max(id), 0) from business_drive_rules where business_id = '${MERC}'`) !== regla0) sql(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, over_cents, reduced_fee_cents, business_cap_cents, limits_rule_id, created_by)
      select business_id, city_id, 'off', customer_mode, customer_fee_cents, over_cents, reduced_fee_cents, business_cap_cents, limits_rule_id, created_by from business_drive_rules where business_id = '${MERC}' order by business_drive_rules.id desc limit 1`); // queda apagada
    volverHorario(); await b.close();
  }
  if (!process.exitCode) console.log(`OK mer0-envio-ui · ${n} ✓`);
})();
