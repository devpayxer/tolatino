// COM-16, 17, 21 y 23 · En pantalla, antes de que el negocio acepte: la cuenta de «Cancelar pedido» suma lo que dice el total y la pregunta se ve al abrir; quien cocina en su casa no enseña
// «Recoges en La dirección…» ni un punto aproximado como si fuera la puerta; «recoger» en español. Y rechazar dice el motivo, el dinero y cuándo se ve. Teléfono y computadora, ES y EN.
// Uso: node pruebas/correr.mjs pedido-salida-ui · Capturas en <salida>/cap/salida-*.png
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const path = require('path'), crypto = require('crypto');
const { chromium, devices } = require('playwright');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const U = ENT.B, CAP = path.join(ENT.S, 'cap', 'salida-'), RUN = crypto.randomBytes(3).toString('hex'), B = `salidaui-${RUN}`;
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D }), 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const vis = (p, t) => p.getByText(t).locator('visible=true').first(), boton = (p, n) => p.getByRole('button', { name: n }).locator('visible=true').first();
const persona = async (n) => { const tel = await require('../lib/telefono-libre.cjs').telNuevo(q1); return { tel, id: (await q1(`insert into users (phone, first_name, last_name, home_city_id) values ($1, $2, 'Salida', 'hzl') returning id::text`, [tel, n])).id }; };
const est = (n) => q1(`select o.id::text, o.status, o.cancel_reason as motivo, (select p.amount_cents - p.refunded_cents from payments p where p.operation_id = o.id order by p.id desc limit 1) as queda from operations o where o.number = $1`, [n]);
const hasta = async (n, f, m) => { let x; for (let k = 0; k < 60; k++) { x = await est(n); if (f(x)) return x; await new Promise((r) => setTimeout(r, 200)); } throw new Error(`${m} · ${JSON.stringify(x)}`); };
const mueve = async (n, sql, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(sql, [n, ...v]); await c.query('commit'); } finally { c.release(); } };
const era = (n, min) => mueve(n, `update operations set ready_at = now() - make_interval(mins => $2::int), promised_at = now() - make_interval(mins => $2::int) where number = $1`, [min]);
(async () => {
  let br; const err = [];
  try {
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201')`, [B, `Cocina ${RUN}`]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]')`, [B, d]);
    await q(`insert into delivery_settings (business_id, pickup, pay_card) values ($1, true, true) on conflict (business_id) do update set pickup = true, pay_card = true`, [B]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const cli = await persona('Pide'), dueno = await persona('Duena');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, dueno.id]);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Platos","en":"Items"}') returning id::text`, [B])).id;
    const it = (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels) values ($1, 'menu', $2::bigint, '{"es":"Pollo en salsa","en":"Chicken in sauce"}', 2000, 6, '{pick,dlv}') returning id::text`, [B, sec])).id;
    const RC = await L('margenes').reglaCargos(db, 'hzl'), k = L('margenes-calculo').cargosDe(RC, 2000, true), tax = Math.round(2000 * (await q1(`select tasa_articulo($1::bigint, 'hzl')::float as t`, [it])).t / 100);
    const pide = async () => { const r = await L('pedir').crearPedido(cli.id, { negocio: B, lineas: [{ item: it, ch: {}, q: 1 }], cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' }, regla: RC.regla, visto: { envio: 0, propina: 0, total: 2000 + tax + k.servicio + k.pequeno } }, 'pruebas');
      if (!r.ok) throw new Error(r.msg.es); return r.numero; };
    br = await chromium.launch();
    const abre = async (u, movil, lang = 'es') => { const c = await br.newContext(movil ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }); await c.addCookies([{ name: 'tl_lang', value: lang, url: U }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await p.goto(`${U}/entrar`); await q('delete from otp_codes where phone = $1', [u.tel]); const t = u.tel.replace(/^\+1/, ''), a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); return p; };
    const foto = async (p, n, l) => { if (l) await l.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await p.screenshot({ path: `${CAP}${n}.png` }); };
    const ct = await abre(cli, true), cc = await abre(cli, false, 'en'), nt = await abre(dueno, true), nc = await abre(dueno, false, 'en'), P = `${U}/panel/${B}/hoy`;

    const centavos = (t) => Math.round(Number(t.replace(/[^\d.]/g, '')) * 100) * (/[−-]/.test(t) ? -1 : 1);
    const cuenta = async (p) => { const c = p.locator('[data-cancelar-total]').locator('xpath=../..'); const L1 = await c.locator('.font-mono.flex-none').allInnerTexts(); return { suma: L1.reduce((x, y) => x + centavos(y), 0), total: centavos(await c.locator('[data-cancelar-total]').innerText()), lineas: L1 }; };
    let n = await pide(); const fila = (p) => p.locator('[role=listitem]', { hasText: `#${n}` }).locator('visible=true').first();
    // Con envío, propina y cupón, como un delivery: la retención es por ese total.
    await q(`update delivery_settings set delivery = true where business_id = $1`, [B]).catch(() => undefined);
    const T = (await q1(`select total_cents as t from operations where number = $1`, [n])).t + 499 + 300 - 200;
    await mueve(n, `update operations set delivery_cents = 499, tip_cents = 300, discount_cents = 200, total_cents = $2::int, mode = 'delivery' where number = $1`, [T]); await mueve(n, `update payments set amount_cents = $2::int, held_cents = $2::int where operation_id = (select id from operations where number = $1)`, [T]);
    for (const [p, nom] of [[ct, 'tel'], [cc, 'comp']]) {
      await p.goto(`${U}/pedido/${n}`); await p.evaluate(() => window.scrollTo(0, 9999)); await p.goto(`${U}/pedido/${n}/cancelar`); await p.locator('[data-cancelar-total]').waitFor(); await p.waitForTimeout(500);
      const c = await cuenta(p); ok(c.suma === c.total && c.total === T && c.lineas.length >= 5, `cancelar (${nom}): la cuenta suma el total`, { ...c, T });
      ok(await p.evaluate(() => window.scrollY) === 0, `cancelar (${nom}): se abre arriba`); await foto(p, `1-cancelar-${nom}`);
    }
    // Desde el botón de su pedido, con la página abajo.
    await ct.goto(`${U}/pedido/${n}`); const bc = ct.getByText('Cancelar pedido', { exact: true }).first(); await bc.scrollIntoViewIfNeeded(); await ct.waitForTimeout(800); await bc.click(); await ct.waitForURL(/cancelar$/); await vis(ct, '¿Cancelar el pedido?').waitFor(); await ct.waitForTimeout(500);
    ok(await ct.evaluate(() => window.scrollY) === 0, 'y al llegar con la página abajo también se abre arriba');

    for (const [p, nom, lang] of [[nt, 'tel', 'es'], [nc, 'comp', 'en']]) {
      await p.goto(`${P}?det=ped:${n}`); await p.waitForTimeout(800); await boton(p, lang === 'es' ? 'Rechazar' : 'Decline').click(); const si = boton(p, lang === 'es' ? 'Rechazar pedido' : 'Decline order'); await si.waitFor();
      ok(await si.isDisabled() && await vis(p, lang === 'es' ? /su banco puede tardar unos días/ : /their bank may take a few days/).isVisible(), `rechazar (${nom}): pide el motivo y dice cuándo se ve el dinero`); await foto(p, `2-rechazar-${nom}`, si);
    }
    // Desde Hoy, en el teléfono: el pedido se abre con la pregunta a la vista, no arriba del todo.
    await nt.goto(P); await fila(nt).getByRole('button', { name: 'Rechazar', exact: true }).click(); await vis(nt, /POR QUÉ NO PUEDES/).waitFor(); await nt.waitForTimeout(1500);
    /* En un teléfono, en la mitad de arriba. En una pantalla más alta (iPad) la página puede acabarse antes de subir tanto: entonces, la pregunta con todos sus motivos dentro de la pantalla. */
    const m = await vis(nt, /POR QUÉ NO PUEDES/).evaluate((e) => { const a = e.closest('[data-ancla]').getBoundingClientRect(); return { y: e.getBoundingClientRect().y, abajo: a.bottom, alto: innerHeight, fin: innerHeight + scrollY >= document.documentElement.scrollHeight - 2 }; });
    ok(m.y >= 60 && (m.y < 420 || (m.alto > 1000 && m.fin && m.abajo <= m.alto)), 'rechazar desde Hoy (tel): la pregunta queda a la vista', m); await foto(nt, '2b-rechazar-desde-hoy-tel');
    await boton(nt, 'Cierre imprevisto').click(); await boton(nt, 'Rechazar pedido').click(); await hasta(n, (z) => z.status === 'declined', 'no se rechazó');
    await ct.goto(`${U}/pedido/${n}`); await vis(ct, /Cierre imprevisto|cierre imprevisto/).waitFor(); await foto(ct, '3-rechazado-tel'); ok(true, 'el cliente lee el motivo');
    ok(await vis(ct, 'ERA PARA ENTREGAR EN').isVisible() && !await ct.getByText('ENTREGA', { exact: true }).locator('visible=true').count(), 'delivery rechazado: la dirección se lee en pasado');
    // Un pedido para recoger que no se dio no manda a nadie al local: ni la dirección ni la nota de la caja.
    await q(`update delivery_settings set pickup_note = 'Pide en la caja' where business_id = $1`, [B]).catch(() => undefined);
    { const x = await pide(), lee = async (p, num = x) => { await p.goto(`${U}/pedido/${num}`); await vis(p, `#${num}`).waitFor(); await p.waitForTimeout(500); return p.locator('main').innerText().catch(() => p.locator('body').innerText()); };
      ok(/RECOGES EN[\s\S]*1 W Broad St/.test(await lee(ct)), 'mientras sigue, dice dónde se recoge');
      for (const e of ['declined', 'expired', 'cancelled']) { await mueve(x, `update operations set status = $2 where number = $1`, [e]);
        for (const [p, nom] of [[ct, 'tel'], [cc, 'comp']]) { const t = await lee(p); ok(!/RECOGES EN|PICK UP AT|1 W Broad St|Pide en la caja/.test(t), `recoger ${e} (${nom}): no manda al local`, t.slice(0, 400)); await foto(p, `3b-${e}-${nom}`); } }
      // En efectivo y ya entregado: no sigue diciendo que pague.
      const y = await pide(); await mueve(y, `delete from payments where operation_id = (select id from operations where number = $1) and $2::int = 1`, [1]);
      await mueve(y, `update operations set status = 'done', stage = 'picked_up', pay_mode = $2 where number = $1`, ['local']); const t = await lee(ct, y); ok(/EN EL LOCAL · \$/.test(t) && !/PAGAS \$/.test(t), 'entregado y en efectivo: ya no dice «PAGAS»', t.slice(0, 400)); }
    // El foco de un campo del panel: un solo marco, alrededor de la caja (el «$» y el número).
    for (const [p, nom, lang] of [[nt, 'tel', 'es'], [nc, 'comp', 'en']]) { await p.goto(`${U}/panel/${B}/vendes/menu?det=item:${it}`); const c = p.getByLabel(lang === 'es' ? /^PRECIO/ : /^PRICE/).locator('visible=true').first(); await c.waitFor(); await p.waitForTimeout(800); await c.focus(); await p.keyboard.press('End');
      const m = await c.evaluate((e) => { const g = (x) => getComputedStyle(x), y = e.closest('[data-foco-marco]'); return { dentro: g(e).outlineStyle, caja: y && `${g(y).outlineStyle} ${g(y).outlineWidth}` }; });
      ok(m.dentro === 'none' && m.caja === 'solid 2px', `precio con foco (${nom}): un solo marco, en la caja`, m); await foto(p, `7-precio-foco-${nom}`, c); }

    await q(`update businesses set works_from_home = true where id = $1`, [B]);
    // Donde se pide el permiso de comida casera (Comida encendida), sin él su página no invita a pedir ni a pasar por su casa.
    if ((await q('select 1 from cocina_de_casa_control()')).length) for (const [p, nom, lang] of [[ct, 'tel', 'es'], [cc, 'comp', 'en']]) { await p.goto(`${U}/n/${B}`); await vis(p, lang === 'es' ? 'Todavía no recibe pedidos.' : 'Not taking orders yet.').waitFor(); const t = await p.locator('body').innerText();
      ok(!/pide en el local|order in store|pide llamando|call to order|en el local\.|in store\./i.test(t), `sin permiso (${nom}): no invita a pedir ni a ir a su casa`); await foto(p, `3c-casa-sin-permiso-${nom}`); }
    // Con su permiso comprobado por el equipo, vende en cualquier base.
    await q(`insert into licenses (business_id, city_id, kind, title, number, status, issued_by) values ($1, 'hzl', 'comida_casera', '{"es":"Permiso","en":"Permit"}', 'A-1', 'review', 'Oficina de prueba')`, [B]);
    await q(`update licenses set status = 'valid', checked_at = now() + interval '1 second', expires_on = fecha_en_ciudad('hzl', now()) + 200 where business_id = $1 and kind = 'comida_casera'`, [B]);
    for (const [p, nom, lang] of [[ct, 'tel', 'es'], [cc, 'comp', 'en']]) {
      await p.goto(`${U}/n/${B}`); await p.evaluate(([b, id]) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ [b]: { at: Date.now(), lines: [{ id, ch: {}, q: 1, nt: '', k: {} }] } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ [b]: 'pickup' })); }, [B, String(it)]);
      await p.goto(`${U}/n/${B}/pagar`); const frase = vis(p, lang === 'es' ? 'La dirección se ve al confirmar' : 'The address shows once confirmed'); await frase.waitFor(); const t = await p.locator('body').innerText();
      ok(!/Recoges en La|Pick up at The/.test(t) && !/Cómo llegar|Directions/.test(t), `pagar (${nom}): una frase sola y sin mapa aproximado`); await foto(p, `4-pagar-casa-${nom}`, frase);
    }
    // COM-25 · El efectivo que el negocio tiene apagado no sale al pagar, en ninguna de las dos formas de entrega.
    const formas = async (p, modo) => { await p.evaluate(([b, m]) => localStorage.setItem('tl-modo-v1', JSON.stringify({ [b]: m })), [B, modo]); await p.goto(`${U}/n/${B}/pagar`); await p.locator('[data-pago=card]').locator('visible=true').first().waitFor(); await p.waitForTimeout(500);
      return p.locator('[data-pago]').evaluateAll((l) => l.filter((x) => x.offsetParent).map((x) => `${x.dataset.pago}:${x.getAttribute('aria-selected')}`).join()); };
    for (const [p, nom] of [[ct, 'tel'], [cc, 'comp']]) for (const [cp, cd, rec, ent] of [[false, false, 'card:true', 'card:true'], [true, false, 'card:true,cash:false', 'card:true'], [false, true, 'card:true', 'card:true,cash:false']]) {
      await q(`update delivery_settings set pay_cash_pickup = $2, pay_cash_delivery = $3 where business_id = $1`, [B, cp, cd]); const r = await formas(p, 'pickup'); if (!cp && !cd) await foto(p, `4b-solo-tarjeta-${nom}`, p.locator('[data-pago=card]').locator('visible=true').first()); const e = await formas(p, 'delivery');
      ok(r === rec && e === ent, `pagar (${nom}): efectivo al recoger ${cp ? 'sí' : 'no'}, al entregar ${cd ? 'sí' : 'no'}: sale solo lo que acepta`, [r, e]); }
    await q(`update delivery_settings set pay_cash_pickup = true, pay_cash_delivery = false where business_id = $1`, [B]);
    n = await pide(); await ct.goto(`${U}/pedido/${n}`); await ct.waitForTimeout(1200); ok(!/Pasa por La dirección/.test(await ct.locator('body').innerText()), 'su pedido tampoco dice «Pasa por La dirección…»'); await foto(ct, '5-pedido-casa-tel');
    await q(`update businesses set works_from_home = false where id = $1`, [B]);
    await q(`update delivery_settings set dine_in = true where business_id = $1`, [B]).catch(() => undefined);
    await ct.goto(`${U}/n/${B}`); await ct.waitForTimeout(1200); ok(!/\bPickup o\b|\bPickup\. /.test(await ct.locator('body').innerText()), 'la tarjeta de Hoy dice «Recoger» en español'); await foto(ct, '6-hoy-tel');
    ok(!err.length, 'sin errores de JavaScript', err);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e?.stack ?? e); }
  finally { await q(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); if (br) await br.close(); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} pedido-salida-ui: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
