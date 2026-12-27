// TIE-1b (docs/diseno/plan/tiendas-completa.md, decisión FL) · Una tienda que atiende con hora recibe citas con el motor de Belleza:
//   1. el dueño enciende «Servicios con cita» y pasa a cita un servicio que ya tenía en sus productos (nunca una mercancía ni algo de 21+, nunca el de otra tienda);
//   2. la ficha lleva Servicios y Productos, cada uno en su pestaña, y lo de siempre se sigue apartando; teléfono y computadora, ES y EN;
//   3. un cliente reserva (en estética canina no se pregunta «para quién» y se dice que el carnet se revisa en la tienda), la tienda confirma y se cierra;
//   4. la tarjeta de la lista dice «Reservar» solo si hay algo que reservar; 5. Buscar lo encuentra; 6. apagadas las citas, la página no reserva.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const crypto = require('crypto'); const { cargarApp } = require('../lib/ts-servidor.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, RUN = crypto.randomBytes(3).toString('hex'), DUE = '5705550299', CLI = '5705550122', N = `tie1b-${RUN}`, X = `tie1x-${RUN}`, NOM = `Estética Canina ${RUN}`;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q }).toString().trim().split('\n')[0];
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const espera = async (l) => { for (let i = 0; i < 48; i++) { const x = await vis(l); if (x && await x.isEnabled()) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · ' + l.page().url() + ' · ' + (await l.page().locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 700)); };
const hasta = async (f, q) => { for (let i = 0; i < 40; i++) { if (f()) return true; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no llegó: ' + q); };
const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, D = { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 };
(async () => {
  const antes = sql(`select catalog_on from categories where id = 'NEG-TIENDA'`); let b;
  try {
    sql(`update categories set catalog_on = true where id = 'NEG-TIENDA'`);
    const DUENO = sql(`select id from users where phone = '+1${DUE}'`);
    for (const [id, nom] of [[N, NOM], [X, `Otra Tienda ${RUN}`]]) {
      sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, address, phone, subcategory_ids) values ('${id}', 'hzl', 'NEG-TIENDA', '${nom}', 'active', '{shop,pedidos}', '12 W Broad St', '+15705550999', '{NEG-TIENDA-46}')`);
      sql(`insert into business_stats_cache (business_id, plan) values ('${id}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
      for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${id}', '', ${d}, true, '[["09:00","18:00"]]')`);
    }
    sql(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) values ('${N}', '${DUENO}', 'owner', 'active', 'Dueña Prueba', '{all}')`);
    const item = (id, es, en, c, k, mas = ['', '']) => sql(`insert into items (business_id, module, section_id, name, descr, price_cents, tax_pct, sell, status, shop_kind, channels${mas[0]}) values ('${id}', 'shop', (select id from item_sections where business_id = '${id}' and module = 'shop' limit 1), '{"es":"${es}","en":"${en}"}', '{"es":"","en":""}', ${c}, 6, true, 'live', '${k}', '{pick}'${mas[1]}) returning id`);
    for (const id of [N, X]) sql(`insert into item_sections (business_id, module, name, sort) values ('${id}', 'shop', '{"es":"Todo","en":"All"}', 1)`);
    const BANO = item(N, `Baño y corte ${RUN}`, `Bath and haircut ${RUN}`, 6500, 'serv', [', in_store_only', ', true']), COLLAR = item(N, 'Collar de cuero', 'Leather collar', 1800, 'unid'), AJENO = item(X, 'Baño ajeno', 'Other bath', 100, 'serv', [', in_store_only', ', true']);
    b = await chromium.launch(); const err = [];
    const abre = async (o, tel, lang = 'es') => { const c = await b.newContext(o); await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); if (tel) await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const cabe = async (p, q) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin desborde (${q})`);

    console.log('1 · El panel');
    const du = await abre(M, DUE);
    await du.goto(`${B}/panel/${N}/vendes`); let t = await (await espera(du.getByText('Servicios con cita', { exact: true }))).innerText();
    t = await du.locator('body').innerText(); ok(/Productos/.test(t) && /APAGADO/.test(t), 'la tienda ve «Servicios con cita», apagado, y sus Productos'); await du.screenshot({ path: `${OUT}tie1b-vendes-off-m.png` });
    await (await espera(du.getByText('Servicios con cita', { exact: true }))).click();
    await hasta(() => sql(`select modules_on @> '{svc,citas,shop,pedidos}' from businesses where id = '${N}'`) === 't', 'los módulos'); ok(true, 'encenderlo prende Servicios y Citas, y Productos sigue');
    ok(!!(await espera(du.getByText(/PÁSALOS A CITA/))), 'le ofrece lo que ya tenía'); t = await du.locator('body').innerText();
    ok(t.includes(`Baño y corte ${RUN}`) && !/Collar de cuero|Rentan silla|CÓMO TRABAJA|arber/.test(t), 'solo los servicios, sin mercancía ni palabras de barbería'); await cabe(du, 'panel'); await du.screenshot({ path: `${OUT}tie1b-servicios-m.png` });
    const OFE = sql(`insert into business_posts (business_id, city_id, kind, title, link_kind, item_id, price_was_cents, price_now_cents) values ('${N}', 'hzl', 'oferta', 'Baño en oferta', 'item', ${BANO}, 6500, 5000) returning id`);
    await (await espera(du.getByText(`Baño y corte ${RUN}`, { exact: true }))).click(); ok(!!(await espera(du.getByText(/Tiene una oferta en tus novedades/))) && sql(`select module from items where id = ${BANO}`) === 'shop', 'con una oferta viva no se pasa: la cita cobraría otro precio');
    sql(`update business_posts set status = 'stopped', stopped_at = now() where id = ${OFE}`);
    await (await espera(du.getByText(`Baño y corte ${RUN}`, { exact: true }))).click();
    await hasta(() => sql(`select module from items where id = ${BANO}`) === 'svc', 'el servicio pasa a cita');
    ok(sql(`select concat_ws('|', module, coalesce(shop_kind, '-'), price_cents, duration_min, sell, section_id is not null) from items where id = ${BANO}`) === 'svc|-|6500|30|t|t', 'la misma fila, con su precio, 30 min y su sección');
    ok(!!(await espera(du.getByText('NOMBRE', { exact: true }))), 'la pantalla abre'); ok(/svc(:|%3A)/.test(du.url()), 'y se abre su editor'); await du.waitForTimeout(500); await du.screenshot({ path: `${OUT}tie1b-editor-m.png` });
    ok(sql(`select module from items where id = ${COLLAR}`) === 'shop' && sql(`select module from items where id = ${AJENO}`) === 'shop', 'lo demás no se mueve');
    ok(sql(`select count(*) from audit_entries where target_id = '${N}' and action = 'servicio.con_cita'`) === '1', 'queda en la auditoría');
    await du.goto(`${B}/panel/${N}/vendes`); ok(!!(await espera(du.getByText('Citas', { exact: true }))), 'la pantalla abre'); t = await du.locator('body').innerText();
    ok(/Productos/.test(t) && /Servicios/.test(t) && /1 servicios · 1 en tu página/.test(t), 'Lo que vendes: Productos, Servicios y Citas juntos'); await du.screenshot({ path: `${OUT}tie1b-vendes-m.png`, fullPage: true });
    const dd = await abre(D, DUE); await dd.goto(`${B}/panel/${N}/vendes/servicios`); ok(!!(await espera(dd.getByText(`Baño y corte ${RUN}`, { exact: true }))), 'la pantalla abre'); await cabe(dd, 'panel, computadora'); await dd.waitForTimeout(400); await dd.screenshot({ path: `${OUT}tie1b-servicios-d.png` });

    console.log('2 · La ficha');
    for (const [cual, o] of [['m', M], ['d', D]]) {
      const p = await abre(o); await p.goto(`${B}/n/${N}?tab=svc`); const S = await espera(p.locator(`[data-screen-label="Ficha · servicios${cual === 'd' ? ' · desktop' : ''}"]`));
      t = await S.innerText(); ok(t.includes(`Baño y corte ${RUN}`) && /\$65/.test(t) && !/Collar/.test(t), `sus servicios, con precio (${cual})`);
      t = await p.locator('body').innerText(); ok(/Reservar/.test(t) && !/Estilista|Barbero|Ver la tienda/.test(t), `el botón es «Reservar» (${cual})`); await cabe(p, `ficha ${cual}`); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}tie1b-ficha-${cual}.png` });
      await p.goto(`${B}/n/${N}?tab=shop`); ok(!!(await espera(p.locator('[data-menu="c"]').getByText('Collar de cuero'))), `Productos: lo que se aparta sigue ahí (${cual})`);
      ok(!(await vis(p.locator('[data-screen-label="Tienda · servicios"]'))), `el servicio ya no sale repetido en Productos (${cual})`); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}tie1b-productos-${cual}.png` }); await p.context().close();
    }
    const en = await abre(M, null, 'en'); await en.goto(`${B}/n/${N}?tab=svc`); ok(!!(await espera(en.getByText(`Bath and haircut ${RUN}`))), 'la pantalla abre'); t = await en.locator('body').innerText(); ok(/Services/.test(t) && /Products/.test(t) && /Book/.test(t), 'en inglés, lo mismo');

    console.log('3 · Reservar');
    const m = await abre(M, CLI); await m.goto(`${B}/n/${N}/cita?s=${BANO}`); const bk = m.locator('[data-screen-label="APP-NEG-BOOKING · móvil"]'); await bk.getByText('DÍA', { exact: true }).waitFor();
    await bk.getByRole('radio', { name: /^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM) / }).nth(1).click(); await m.waitForTimeout(300); await m.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
    await (await espera(bk.getByRole('radio', { name: '11:00 AM', exact: true }))).click(); const barra = m.locator('[data-screen-label="Booking · barra"]'); await (await espera(barra.getByRole('button', { name: 'Continuar' }))).click();
    ok(!!(await espera(bk.locator('[data-screen-label="Booking · carnet"]').getByText(/la tienda lo revisa al llegar/))) && !(await vis(bk.getByText('¿PARA QUIÉN ES?'))), 'estética canina: el carnet se revisa en la tienda, y no se pregunta para quién'); await m.waitForTimeout(300); await m.screenshot({ path: `${OUT}tie1b-detalles-m.png`, fullPage: true });
    await (await espera(barra.getByRole('button', { name: 'Continuar' }))).click(); await (await espera(barra.getByRole('button', { name: 'Enviar solicitud' }))).click(); await m.waitForURL(/\/cita\/C-\d+$/);
    const num = m.url().split('/').pop(); ok(sql(`select concat_ws('|', status, kind, total_cents, deposit_cents, pay_mode, duration_min) from operations where number = '${num}'`) === 'pending|appointment|6500|0|local|30', `${num}: pendiente, $65, sin depósito, se paga en la tienda`);
    ok(!!(await espera(m.getByText('Solicitud enviada'))), 'la pantalla abre'); await m.waitForTimeout(400); await m.screenshot({ path: `${OUT}tie1b-enviada-m.png` });
    ok(sql(`select count(*) from notifications where user_id = '${DUENO}' and tpl = 'biz_cita' and ref_id = '${num}'`) === '1', 'a la tienda le llega el aviso');
    await du.goto(`${B}/panel/${N}/hoy`); await (await espera(du.getByRole('button', { name: 'Confirmar', exact: true }))).click(); await hasta(() => sql(`select status from operations where number = '${num}'`) === 'confirmed', 'confirmada'); ok(true, 'la tienda la confirma desde Hoy');
    await m.goto(`${B}/n/${N}/cita?cambiar=${num}`); ok(!!(await espera(bk.getByText('DÍA', { exact: true }))), 'el cliente puede cambiarla de hora');
    sql(`update operations set scheduled_at = now() - interval '3 hours', status = 'done', done_at = now() where number = '${num}'`);
    sql(`insert into reviews (city_id, business_id, user_id, operation_id, src, stars, body, lang) select 'hzl', business_id, user_id, id, 'cita', 5, 'Quedó muy bien, gracias', 'es' from operations where number = '${num}'`);
    await m.goto(`${B}/n/${N}/resena`); await m.waitForTimeout(800); t = await m.locator('body').innerText(); ok(/Quedó muy bien/.test(t + (await m.locator('textarea').first().inputValue().catch(() => ''))) && !/talla|producto/i.test(t), 'editar su reseña pregunta por la cita, no por una compra');
    await m.goto(`${B}/cita/${num}/ayuda`); await m.waitForTimeout(800); t = await m.locator('body').innerText(); ok(!/apartado|Talla o artículo/i.test(t), 'su Ayuda habla de una cita, no de una compra');

    console.log('4 · La lista');
    for (const id of [N, X]) sql(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id) values ('${id}', 'NEG-TIENDA', 'hzl', now() - interval '1 hour', now() + interval '7 days', 'week', 'activo', 1000, '${DUENO}')`);
    const l = await abre(D); await l.goto(`${B}/c/tiendas`); const tj = async (nom) => (await espera(l.locator('[data-patrocinada]').filter({ hasText: nom }))).innerText();
    ok(/Reservar/.test(await tj(NOM)), 'la que recibe citas dice «Reservar»'); ok(!/Reservar/.test(await tj(`Otra Tienda ${RUN}`)), 'la que no, no');

    sql(`update businesses set modules_off = '{"svc":{"es":"prueba","en":"test"}}' where id = '${N}'`); await l.goto(`${B}/c/tiendas`); ok(!/Reservar/.test(await tj(NOM)), 'con Servicios pausado por To\'Latino, tampoco'); sql(`update businesses set modules_off = '{}' where id = '${N}'`);

    console.log('5 · Buscar');
    await l.goto(`${B}/buscar?q=${encodeURIComponent(`Baño y corte ${RUN}`)}`); ok(!!(await espera(l.getByText(NOM))), 'el servicio se encuentra por su nombre');

    console.log('6 · Apagadas');
    sql(`update businesses set modules_on = array_remove(modules_on, 'citas') where id = '${N}'`);
    await m.goto(`${B}/n/${N}/cita?s=${BANO}`); ok(new RegExp(`/n/${N}\\?tab=svc`).test(m.url()), 'sin citas encendidas no se llega a reservar');
    ok(!err.length, 'sin errores en la página' + (err.length ? ': ' + err[0] : ''));
    console.log('\nTODO BIEN');
  } catch (e) { console.log('  ✗ ' + (e.stack || e)); process.exitCode = 1; }
  finally { if (b) await b.close(); try { await cargarApp('apps/web/lib/db.ts').db().end(); } catch { /* cerrada */ } try { sql(`update categories set catalog_on = ${antes === 't'} where id = 'NEG-TIENDA'; update sponsorships set status = 'terminado', end_kind = 'vencio', ended_at = now() where business_id in ('${N}', '${X}') and status = 'activo'; update businesses set status = 'suspended' where id in ('${N}', '${X}')`); } catch { /* ya no estaban */ } }
})();
