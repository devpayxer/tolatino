// 23 dic (ADM-10) · Lo que una persona escribe se lee igual en la pantalla y en el servidor: la coma o el punto con 1 o 2 cifras es decimal («6,75» es $6.75, nunca $675); lo que se lee de dos
// maneras («1.250») se pregunta y no se guarda; el tope se dice, no se recorta; un precio guardado que cambia diez veces o más se confirma.
//  1 · Super Admin › Configuración: el dinero se pide en DÓLARES; «1.250» pregunta y no guarda; «1,5» son $1.50 (150 centavos), con diez veces de cambio se confirma con un segundo «Guardar»;
//      un valor entero no toma «1,5» por 15.
//  2 · Panel › Menú: «12,50» y «12.75» se guardan bien; «1.250» no se guarda; de $12.75 a $127.50 pide confirmar.   3 · Una tienda: «15,50» y «15.50» son $15.50.
//  4 · Propina «Otro» al pagar: «2,50» y «2.50» suman $2.50 (sumaban $100); «250» dice el tope y no envía.   5 · Precio del boleto: en el panel y en «Publica tu evento», con coma y con punto.
// Deja la configuración, los precios y las direcciones como estaban (también si falla).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo, sql, telLibre, abiertoTodoElDia } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const vis = async (l) => { let x = null; if (!(await espera(async () => { for (let i = 0, n = await l.count(); i < n; i++) if (await l.nth(i).isVisible()) { x = l.nth(i); return true; } return false; }))) throw new Error('no visible: ' + l); return x; };
const contiene = (p, re, ms) => espera(async () => re.test((await p.innerText('body')).replace(/\s+/g, ' ')), ms);
const DIN = 'patrocinio_evt_semana_cents', ENTERO = 'com_editar_min', CLAVES = [DIN, ENTERO];
const valor = (k) => sql(`select coalesce((select value::text from platform_config where key = '${k}'), '-')`);
const etiqueta = (k) => sql(`select label->>'es' from config_keys where key = '${k}'`);
const auditorias = (k) => sql(`select count(*) from audit_entries where action = 'config.cambiar' and target_id = '${k}'`);

(async () => {
  const antes = Object.fromEntries(CLAVES.map((k) => [k, valor(k)]));
  const PLATO = sql("select id || '|' || price_cents || '|' || avail from items where business_id = 'sabor-dominicano' and name->>'es' = 'La bandera'").split('|');
  // La primera opción de cada grupo obligatorio del plato: sin eso, el pedido no sale.
  const OBLIGA = Object.fromEntries(sql(`select g.id from option_groups g join items i on g.id = any(i.group_ids) where i.id = ${PLATO[0]} and g.required and g.removed_at is null`).split('\n').filter(Boolean).map((g) => [g, [0]]));
  const TAG = `[numamb ${Date.now().toString(36)}]`, COMIDA = 'sabor-dominicano', NOCHE = 'la-terraza-night', VEC = telLibre();
  const TIENDA = 'boutique-yaritza';
  const ENTREGA = sql(`select row_to_json(d)::text from delivery_settings d where business_id = '${COMIDA}'`), volverHoras = abiertoTodoElDia(COMIDA);
  sql(`update delivery_settings set delivery = true, pickup = true, pay_card = false, pay_cash_delivery = true, ask_tip = true, zone_mi = 3, fee_cents = 300, free_over_cents = 0, min_order_cents = 0, travel_min = 15, last_delivery_min = 0, who = 'team', auto_accept = false where business_id = '${COMIDA}'`);
  sql(`update businesses set modules_off = modules_off - 'delivery' where id = '${COMIDA}'`); sql(`update menu_settings set pause_until = null where business_id = '${COMIDA}'`);
  sql(`update items set avail = 'siempre', sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null where id = ${PLATO[0]}`);
  sql(`update businesses set modules_on = array(select distinct x from unnest(modules_on || array['eventos']) x), modules_off = modules_off - 'eventos' where id = '${NOCHE}'`);
  const ADM = sql("select id from users where phone = '+15705550199'");
  const EV = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, rsvp_capacity, party_max)
    values ('', 'hzl', '${NOCHE}', 'noche', '{"es":"Noche ${TAG}","en":"Night ${TAG}"}', (now() at time zone 'America/New_York')::date + 6, 1320, 1560, 'tickets', 'live', now(), now(), '${ADM}', 60, '${ADM}', 0,
            '[{"id":"gen","n":{"es":"General","en":"General"},"s":{"es":"","en":""},"p":1500,"cap":10,"off":false}]'::jsonb, 0, 4) returning id`).split('\n')[0];
  sql(`select evt_sincronizar_fechas(${EV})`);
  sql(`insert into media (owner_kind, owner_id, url, w, h, status, sort, uploaded_by) select 'event', '${EV}', url, w, h, 'visible', 0, uploaded_by from media where owner_kind = 'business' and owner_id = '${NOCHE}' and status = 'visible' order by sort limit 1`);
  const b = await chromium.launch();
  try {
    for (const k of CLAVES) sql(`delete from platform_config where key = '${k}'`);
    console.log('1 · Super Admin › Configuración');
    const a = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); await entrarComo(a, '5705550199');
    const abrir = async (k) => { await a.goto(B + '/admin/sistema/configuracion'); await (await vis(a.getByText(etiqueta(k), { exact: true }))).click(); return vis(a.locator('input[aria-label^="VALOR NUEVO"]')); };
    const guardar = async (v) => { await (await vis(a.locator('input[aria-label^="VALOR NUEVO"]'))).fill(v); await (await vis(a.getByText('Ajuste con datos reales', { exact: true }))).click(); await (await vis(a.getByRole('button', { name: 'Guardar', exact: true }))).click(); };
    const f = await abrir(DIN), n0 = auditorias(DIN);
    ok((await f.getAttribute('aria-label')) === 'VALOR NUEVO (DÓLARES)' && (await f.inputValue()) === (Number(sql(`select def from config_keys where key = '${DIN}'`)) / 100).toFixed(2), 'el dinero se pide en dólares y sale el valor de ahora en dólares');
    await guardar('1.250');
    ok(await contiene(a, /¿1\.250 es 1\.25 o 1,250\? Escribe 1\.25 o 1250/), '«1.250»: pregunta cuál de los dos es');
    ok(valor(DIN) === '-' && auditorias(DIN) === n0, '«1.250» no guardó nada ni dejó auditoría');
    await a.screenshot({ path: OUT + 'numero-ambiguo-config-d.png', fullPage: true });
    await abrir(DIN); await guardar('1,5');
    ok(await contiene(a, /cambia diez veces o más \([^)]*\$15 → \$1\.50\)/) && valor(DIN) === '-', 'de $15 a $1.50 (diez veces): enseña el antes y el después y todavía no guarda');
    await (await vis(a.getByRole('button', { name: 'Guardar', exact: true }))).click();
    ok(await espera(() => valor(DIN) === '150'), '«1,5» guarda $1.50 (150 centavos; antes guardaba 15)');
    ok(/\$15\.00.*\$1\.50/.test(sql(`select before::text || ' → ' || after::text from audit_entries where action = 'config.cambiar' and target_id = '${DIN}' order by at desc limit 1`)), 'la auditoría dice $15.00 → $1.50');
    await abrir(ENTERO); await guardar('1,5');
    ok(await contiene(a, /Escribe un número entero: 15/) && valor(ENTERO) === '-', 'un valor entero: «1,5» se rechaza, no es 15');

    console.log('2 · Panel › Menú: el precio de un plato');
    const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); await entrarComo(m, '5705550133');
    await m.goto(B + `/panel/sabor-dominicano/vendes/menu?det=item:${PLATO[0]}`); await m.getByText('ASÍ SE VE EN TU MENÚ', { exact: true }).waitFor();
    const p = m.locator('input[inputmode="decimal"]').first(), precio = () => sql(`select price_cents from items where id = ${PLATO[0]}`);
    const guardaM = async () => (await vis(m.getByRole('button', { name: 'Guardar', exact: true }))).click();
    sql(`update items set price_cents = 1000 where id = ${PLATO[0]}`); await m.reload(); await m.getByText('ASÍ SE VE EN TU MENÚ', { exact: true }).waitFor();
    await p.fill('1.250'); ok(await contiene(m, /¿1\.250 es 1\.25 o 1,250\?/), '«1.250»: la caja pregunta cuál es');
    const g = m.getByRole('button', { name: 'Guardar', exact: true }).last(); if (await g.isEnabled().catch(() => false)) await g.click();
    await m.waitForTimeout(1500); ok(precio() === '1000', 'y no se guarda');
    await p.fill('12,50'); ok((await p.inputValue()) === '12,50' && await contiene(m, /Se lee \$12\.50/), '«12,50»: la caja deja lo escrito y dice «Se lee $12.50»');
    await m.screenshot({ path: OUT + 'numero-ambiguo-panel-m.png' });
    await guardaM(); ok(await espera(() => precio() === '1250'), '«12,50» guarda $12.50 (antes $1,250)');
    // Cada guardado cierra la hoja y la vuelve a leer: se abre de nuevo antes de escribir otro precio.
    const abreM = async () => { await m.goto(B + `/panel/sabor-dominicano/vendes/menu?det=item:${PLATO[0]}`); await m.getByText('ASÍ SE VE EN TU MENÚ', { exact: true }).waitFor(); await m.waitForTimeout(800); };
    await abreM(); await p.fill('12.75'); await guardaM(); ok(await espera(() => precio() === '1275'), '«12.75» guarda $12.75');
    await abreM(); await p.fill('127.50'); await guardaM();
    ok(await contiene(m, /\$12\.75 → \$127\.50/) && precio() === '1275', 'de $12.75 a $127.50 (diez veces): enseña el antes y el después y no guarda');
    ok(await m.getByRole('button', { name: 'Sí, guardar', exact: true }).first().evaluate((x) => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'la confirmación queda a la vista, sin buscarla');
    await m.screenshot({ path: OUT + 'numero-ambiguo-diez-m.png' });
    await (await vis(m.getByRole('button', { name: 'Sí, guardar', exact: true }))).click(); ok(await espera(() => precio() === '12750'), '«Sí, guardar» lo guarda');

    console.log('3 · Una tienda: el precio con centavos');
    const h = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); await entrarComo(h, '5705550299'); // la dueña: el equipo solo mira
    for (const [escrito, nombre] of [['15,50', `Falda coma ${TAG}`], ['15.50', `Falda punto ${TAG}`]]) {
      await h.goto(B + `/panel/${TIENDA}/vendes/productos`); await (await vis(h.getByRole('button', { name: 'Agregar producto' }))).click();
      const D = h.locator('aside[data-screen-label="Panel v2 · detalle"]'); await D.getByLabel('NOMBRE', { exact: true }).fill(nombre); await D.locator('input[inputmode="decimal"]').first().fill(escrito); await (await vis(D.getByText('Ropa', { exact: true }))).click();
      ok(await contiene(h, /Se lee \$15\.50/), `«${escrito}»: dice «Se lee $15.50»`);
      await (await vis(D.getByRole('button', { name: 'Agregar producto' }))).click();
      ok(await espera(() => sql(`select price_cents from items where business_id = '${TIENDA}' and name->>'es' = '${nombre}' and removed_at is null`) === '1550'), `«${escrito}» guarda $15.50`);
    }

    console.log('4 · Propina «Otro» al pagar un delivery');
    const v = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); await entrarComo(v, VEC);
    sql(`insert into user_addresses (user_id, label, street, apt, zip, geo, geo_quality, city_id, is_default) values ((select id from users where phone = '+1${VEC}'), 'casa', '420 N Wyoming St', 'Apt 2', '18201', st_setsrid(st_point(-75.9782, 40.9546), 4326)::geography, 'numero', 'hzl', true)`);
    await v.goto(B + `/n/${COMIDA}`);
    await v.evaluate(([n, l]) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ [n]: { at: Date.now(), lines: l } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ [n]: 'delivery' })); }, [COMIDA, [{ id: PLATO[0], ch: OBLIGA, q: 2, nt: '', k: {} }]]);
    await v.goto(B + `/n/${COMIDA}/pagar`); await v.getByText('PROPINA AL REPARTIDOR').waitFor();
    const total = async () => Number(((await (await vis(v.locator('[data-screen-label="Checkout · barra"]'))).innerText()).match(/\$([\d,]+\.\d\d)/) ?? [])[1]?.replace(/,/g, '') ?? NaN);
    await v.getByRole('button', { name: 'Otro', exact: true }).click(); const caja = v.locator('[data-propina-otra] input'); await caja.fill('0'); await v.waitForTimeout(400); const sin = await total();
    for (const x of ['2,50', '2.50']) { await caja.fill(x); ok(await espera(async () => Math.round(((await total()) - sin) * 100) === 250), `propina «${x}»: el total sube $2.50 (antes, $100)`); }
    await v.screenshot({ path: OUT + 'numero-ambiguo-propina-m.png', fullPage: true });
    await caja.fill('250'); ok(await contiene(v, /de \$0 a \$100/), '«250»: dice el tope, no lo recorta');
    await (await vis(v.locator('[data-screen-label="Checkout · barra"]').getByText(/Enviar pedido/))).click(); await v.waitForTimeout(1500); ok(/\/pagar$/.test(v.url()), 'y no envía el pedido');
    await caja.fill('2,50'); await (await vis(v.locator('[data-screen-label="Checkout · barra"]').getByText(/Enviar pedido/))).click(); await v.waitForURL(/\/pedido\/\d+$/);
    ok(sql(`select tip_cents from operations where number = '${v.url().split('/').pop()}'`) === '250', 'el servidor guarda 250 centavos de propina');

    console.log('5 · El precio del boleto');
    const e = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); await entrarComo(e, '5705550366');
    await e.goto(B + `/panel/${NOCHE}/eventos?det=evt:edit:${EV}`);
    const bol = e.getByLabel('PRECIO · CARGOS INCLUIDOS').first(); await bol.waitFor();
    const guardado = () => sql(`select coalesce(pending->'boletos'->0->>'p', tickets_cfg->0->>'p') from events where id = ${EV}`);
    for (const [x, c, d] of [['6,75', '675', '$6.75'], ['15.50', '1550', '$15.50']]) {
      await bol.fill(x); ok((await bol.inputValue()) === x && (await contiene(e, new RegExp(`Se lee ${d.replace(/[$.]/g, '\\$&')}`))), `«${x}»: la caja deja lo escrito y dice ${d} (antes $500)`);
      if (c === '675') await e.screenshot({ path: OUT + 'numero-ambiguo-boleto-m.png' });
      await (await vis(e.getByRole('button', { name: 'Guardar', exact: true }))).click(); ok(await espera(() => guardado() === c), `y guarda ${c} centavos`);
      await e.goto(B + `/panel/${NOCHE}/eventos?det=evt:edit:${EV}`); await bol.waitFor();
    }
    await bol.fill('9999'); ok(await contiene(e, /de \$0 a \$500/) && (await bol.inputValue()) === '9999', '«9999»: dice el tope; no lo cambia por $500');
    await e.goto(B + '/eventos/publicar'); await (await vis(e.getByRole('button', { name: /Boletos en la app/ }))).click();
    for (const x of ['6,75', '6.75']) { await e.getByLabel('PRECIO', { exact: true }).fill(x); ok(await contiene(e, /El vecino paga \$6\.75/), `Publica tu evento: «${x}» son $6.75`); }
    console.log('NUMERO-AMBIGUO OK');
  } catch (e) { console.error('✗', e.message); process.exitCode = 1; } finally {
    for (const k of CLAVES) { sql(`delete from platform_config where key = '${k}'`); if (antes[k] !== '-') sql(`insert into platform_config (key, value) values ('${k}', '${antes[k]}'::jsonb)`); }
    if (PLATO[0]) sql(`update items set price_cents = ${PLATO[1]}, avail = '${PLATO[2]}' where id = ${PLATO[0]}`);
    sql(`update items set removed_at = now() where business_id = '${TIENDA}' and name->>'es' like '%${TAG}' and removed_at is null`);
    sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where id = ${EV} and status <> 'cancelled'`);
    sql(`update operations set status = 'cancelled' where user_id = (select id from users where phone = '+1${VEC}') and status = 'pending'`);
    if (ENTREGA) { const d = JSON.parse(ENTREGA), q = (x) => (x == null ? 'null' : typeof x === 'string' ? `'${x.replace(/'/g, "''")}'` : String(x)); sql(`update delivery_settings set ${['delivery', 'pickup', 'pay_card', 'pay_cash_delivery', 'ask_tip', 'zone_mi', 'fee_cents', 'free_over_cents', 'min_order_cents', 'travel_min', 'last_delivery_min', 'who', 'auto_accept'].map((k) => `${k} = ${q(d[k])}`).join(', ')} where business_id = '${COMIDA}'`); }
    volverHoras();
    await b.close();
  }
})();
