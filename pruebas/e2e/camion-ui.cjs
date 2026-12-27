// C-9 (LM; plan docs/diseno/plan/comida-parte-2.md) · Los camiones en el navegador: el panel (publicar, «Estoy aquí», cambiar de lugar, cancelar), la página del camión, pagar para una parada, el pedido en cada caso,
// «Camiones hoy» y el Super Admin, en teléfono y computadora. Escribe ✓ o ✗ por comprobación (_fogon.cjs). Crea sus datos; al terminar suspende sus negocios y deja el interruptor como estaba. Uso: node pruebas/e2e/camion-ui.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const NN = require('../lib/negocio-nuevo.cjs');
const X = require('./_fogon.cjs')();
const { ok, db, q1, L } = X, crypto = require('crypto');
const OUT = ENT.S + '/cap/', B = ENT.B, FL = 'comida.camion', pausa = (n) => new Promise((r) => setTimeout(r, n));
const vis = async (l, s = 20) => { for (let i = 0; i < s * 4; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await pausa(250); } return null; };
const clic = async (l) => { for (let i = 0; i < 80; i++) { const x = await vis(l, 0.25); if (x && await x.isEnabled()) return x.click(); await pausa(200); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 700)); };
const ir = async (p, ruta) => { for (let i = 0; ; i++) { try { await p.goto(B + ruta, { timeout: 120000 }); return; } catch (e) { if (i > 3) throw e; await pausa(3000); } } };
const foto = async (p, n, full = true) => { await p.waitForTimeout(1200); const v = p.viewportSize(), alto = full ? await p.evaluate(() => document.documentElement.scrollHeight) : 0; if (alto > v.height) { await p.setViewportSize({ width: v.width, height: alto }); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300); }
  await p.screenshot({ path: `${OUT}c9-${n}.png` }); if (alto > v.height) await p.setViewportSize(v); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(w <= 0, `nada se sale de lado (${n}${w > 0 ? `: ${w}` : ''})`); };
const boton = (p, n) => p.getByRole('button', { name: n, exact: true });

X.correr(async () => {
  const antes = await q1(`select enabled, scope, cities from feature_flags where key = $1`, [FL]), T = NN.telLibre(), T2 = NN.telLibre(), equipo = NN.telLibre(), P = L('camion-panel'), C = L('camion'), PI = L('pedir');
  const N = await X.negocio({ nombre: `Camión Prueba ${X.RUN}` }), V = await X.negocio({ nombre: `Raspados Prueba ${X.RUN}` }); let b;
  const quieta = async (q, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(q, v); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
  const dia = async (n) => (await q1(`select ((now() at time zone 'America/New_York')::date + $1::int)::text as d`, [n])).d;
  const LUG = { lugar: 'Estacionamiento del parque', lat: 40.9584, lng: -75.9746 }, OTRO = { lugar: 'Frente a la biblioteca', lat: 40.9568, lng: -75.9801 };
  const publica = async (k, n, o = {}) => { const r = await P.publicarParada(k.id, k.du, { ...LUG, dia: await dia(n), desde: '17:00', hasta: '20:00', cupo: 2, repite: false, ...o }); if (!r.ok) throw new Error(JSON.stringify(r)); return (await q1(`select max(id)::text as id from camion_paradas where business_id = $1`, [k.id])).id; };
  // El reloj: la parada (y sus pedidos) se ponen donde hace falta, como dueña de la base; en la app no se puede.
  const poner = async (id, desde, hasta) => { await quieta(`update camion_paradas set desde = now() + $2::interval, hasta = now() + $3::interval, dia = (now() at time zone 'America/New_York')::date where id = $1::bigint`, [id, desde, hasta]);
    await quieta(`update camion_pedidos set hora = now() + interval '40 minutes' where parada_id = $1::bigint`, [id]); await quieta(`update operations o set scheduled_at = q.hora from camion_pedidos q where q.operation_id = o.id and q.parada_id = $1::bigint`, [id]);
    await quieta(`update operation_encargos e set fecha = (now() at time zone 'America/New_York')::date, prep_from = now() + interval '20 minutes', cancel_until = now() + interval '20 minutes' from camion_pedidos q where q.operation_id = e.operation_id and q.parada_id = $1::bigint`, [id]); };
  const limpio = async (k) => { for (const x of (await db.query(`select id::text from camion_paradas where business_id = $1 and estado in ('publicada', 'aqui')`, [k.id])).rows) await P.cancelarParada(k.id, x.id, 'Fin de la prueba', true).catch(() => undefined); };
  try {
    await db.query(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = $1`, [FL]);
    for (const [k, sub] of [[N, 'NEG-FOOD-06'], [V, 'NEG-FOOD-07']]) {
      await db.query(`update businesses set subcategory_ids = $2, logo_url = $3 where id = $1`, [k.id, [sub], '/paginas/food-platos-pollo-asado.25f34c61.webp']);
      await db.query(`insert into licenses (business_id, kind, title, city_id, status, checked_at, expires_on) values ($1, $2, '{"es":"Permiso de comida móvil","en":"Mobile food permit"}', 'hzl', 'valid', now(), (now() at time zone 'America/New_York')::date + 200)`, [k.id, sub === 'NEG-FOOD-06' ? 'comida_movil' : 'comida_ambulante']);
      const s = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Tacos","en":"Tacos"}') returning id::text`, [k.id])).id;
      k.it = (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode) values ($1, 'menu', $2::bigint, '{"es":"Tacos al pastor","en":"Tacos al pastor"}', 1200, 0, '{pick}', 'none') returning id::text`, [k.id, s])).id; }
    const telDu = (await q1(`select phone from users where id = $1::uuid`, [N.du])).phone.replace(/^\+1/, '');
    await db.query(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Equipo', 'Camion', 'hzl', 'es', true)`, ['+1' + equipo]);
    await db.query(`insert into staff_members (user_id, role, status) select id, 'admin', 'active' from users where phone = $1`, ['+1' + equipo]); await db.query(`insert into staff_mfa_pruebas (phone, note) values ($1, 'camion-ui') on conflict do nothing`, ['+1' + equipo]);
    b = await chromium.launch(); const err = [], movil = { ...devices['iPhone 13'], defaultBrowserType: undefined }, dsk = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
    const mk = async (o, tel, n) => { const c = await b.newContext(o), p = await c.newPage(); await c.addInitScript((x) => localStorage.setItem('tl-modo-v1', JSON.stringify({ [x]: 'pickup' })), N.id); for (let i = 0; ; i++) { try { await NN.entrarComo(p, tel, n ? { nombre: n } : {}); break; } catch (e) { if (i > 3) throw e; await pausa(3000); } } p.on('pageerror', (e) => err.push(`${n ?? tel}: ${e.message}`)); return p; };
    const m = await mk(movil, T, 'Zoraida'), d = await mk(dsk, T2, 'Ramon'), du = await mk(dsk, telDu), dm = await mk(movil, telDu); for (const t of [T, T2]) NN.tarjeta(t);
    const uid = async (t) => (await q1(`select id::text from users where phone = $1`, ['+1' + t])).id, u1 = await uid(T), u2 = await uid(T2), url = `/panel/${N.id}/paradas`;

    console.log('1 · Publicar desde el panel');
    await ir(du, `/panel/${N.id}/vendes`); await clic(du.getByText('Tus paradas')); await du.waitForURL(/\/paradas$/); await foto(du, 'panel-vacio-d'); await clic(boton(du, 'Agregar parada')); await du.waitForURL(/\/nueva$/);
    await clic(boton(du, 'Publicar parada')); ok(await vis(du.getByText('Escribe el lugar como lo conoce la gente.')), 'sin lugar no se publica');
    await (await vis(du.getByRole('textbox', { name: 'LUGAR', exact: true }))).fill(LUG.lugar); const mapa = await vis(du.getByRole('application')); await mapa.focus(); for (let i = 0; i < 3; i++) await du.keyboard.press('ArrowRight');
    await du.locator('button, [role=button]').filter({ hasText: /^(Lun|Mar|Mié|Jue|Vie|Sáb|Dom) \d+$/ }).first().click(); await foto(du, 'panel-nueva-d'); await clic(boton(du, 'Publicar parada'));
    await vis(du.getByText('Todavía sin pedidos')); let p1; for (let i = 0; i < 40 && !p1; i++) { p1 = (await P.panelCamion(N.id)).paradas[0]; await pausa(250); } ok(p1?.lugar === LUG.lugar && p1.desde === '17:00' && p1.hasta === '20:00' && p1.cupo === 4 && !p1.hoy, `publica la de mañana (${p1?.lugar})`);
    await ir(dm, url + '/nueva'); await foto(dm, 'panel-nueva-m'); await db.query(`update camion_paradas set cupo = 1 where id = $1::bigint`, [p1.id]); await publica(N, 3, { lugar: 'Feria del barrio', desde: '12:00', hasta: '16:00', repite: true });

    console.log('2 · La página del camión y pagar');
    await ir(m, `/n/${N.id}`); const pieza = await vis(m.locator('[data-camion]')); ok(pieza && /Estacionamiento del parque/.test(await pieza.innerText()) && /Feria del barrio/.test(await pieza.innerText()), 'su página dice dónde va a estar'); ok(await vis(m.getByText(/^Llega el .* a las 5:00 PM/).first()), 'y arriba, cuándo llega'); await clic(pieza.getByRole('button', { name: 'Seguir', exact: true })); ok(await vis(pieza.getByText('Lo sigues')) && (await q1(`select count(*)::int as n from follows where follower_user_id = $1 and target_id = $2 and ended_at is null`, [u1, N.id])).n === 1, 'lo sigue desde ahí'); await foto(m, 'ficha-luego-m'); await ir(d, `/n/${N.id}`); await vis(d.locator('[data-camion]')); await foto(d, 'ficha-luego-d');
    const armar = async (p) => { await ir(p, `/n/${N.id}?tab=menu`); await clic(p.getByText('Tacos al pastor')); await clic(p.getByRole('dialog', { name: 'Tacos al pastor' }).getByRole('button', { name: /^Agregar · / })); await p.waitForTimeout(600); await foto(p, `menu-${p === m ? 'm' : 'd'}`, false); await ir(p, `/n/${N.id}/pagar`); return vis(p.locator('[data-para-cuando]').getByRole('radio').first()); };
    const hora = (p, h) => p.locator('[data-para-cuando]').getByRole('radio', { name: h, exact: true });
    ok(await armar(m), 'al pagar salen las horas de la parada'); await foto(m, 'pagar-m'); await clic(boton(m, 'Elige la hora')); ok(await vis(m.getByText('Elige la hora en que recoges.')), 'sin hora no se paga');
    await clic(hora(m, '5:30 PM')); await foto(m, 'pagar-listo-m'); await clic(m.getByRole('button', { name: /^Pagar · \$/ })); await m.waitForURL(/\/pedido\/\d+/, { timeout: 60000 }); const n1 = m.url().match(/pedido\/(\d+)/)[1];
    ok(await vis(m.getByText(/^Recoges .* a las 5:30 PM/)) && await vis(m.locator('[data-codigo-recoger]')), 'paga y ve su hora y su código'); await foto(m, 'pedido-m'); ok((await X.op(n1)).clase === 'parada', 'queda pagado para esa parada');
    ok(await armar(d), 'en computadora también'); const llena = await vis(d.locator('[data-para-cuando]').getByText('5:30 · Lleno')); ok(llena, 'la hora llena sale dicha'); await clic(hora(d, '6:00 PM')); await foto(d, 'pagar-d');
    await clic(boton(d, 'Cambiar')); ok(await vis(d.locator('[data-para-cuando]').getByText('Feria del barrio')), 'puede cambiar de parada'); await clic(boton(d, 'Cambiar'));
    await clic(d.getByRole('button', { name: /^Pagar · \$/ })); await d.waitForURL(/\/pedido\/\d+/, { timeout: 60000 }); const n2 = d.url().match(/pedido\/(\d+)/)[1]; await vis(d.locator('[data-codigo-recoger]')); await foto(d, 'pedido-d');
    // Se cerró mientras armaba: se dice y se ofrece la próxima; no se cobra.
    const px = await publica(N, 5, { lugar: 'Main St y Broad St', desde: '11:00', hasta: '14:00' }); await ir(m, `/n/${N.id}`); await clic(m.locator('[data-camion]').getByRole('button', { name: 'Pedir para Main St y Broad St' })); await foto(m, 'ficha-elegida-m', false);
    ok(await armar(m) && await vis(m.locator('[data-para-cuando]').getByText('Main St y Broad St')), 'la parada que eligió en la página llega al pago'); await clic(hora(m, '11:30 AM')); const cobros = async () => (await q1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.business_id = $1`, [N.id])).n, c0 = await cobros();
    await P.cancelarParada(N.id, px, 'No hay parqueo', true); await clic(m.getByRole('button', { name: /^Pagar · \$/ })); ok(await vis(m.getByText('Esta parada ya no recibe pedidos.')) || await vis(m.locator('[data-parada-cerrada]')), 'la parada se canceló: se dice'); await foto(m, 'cerrada-m'); ok(await cobros() === c0, 'y no se cobra');

    console.log('3 · No llega, cambia de lugar, llega');
    await poner(p1.id, '-35 minutes', '160 minutes'); await quieta(`update camion_paradas set pregunta_at = now() where id = $1::bigint`, [p1.id]); await ir(du, url); ok(await vis(du.getByText(/^¿Ya llegaste\? Tenías que estar/)), 'el panel le pregunta si llegó'); await foto(du, 'panel-pregunta-d'); await ir(dm, url); await foto(dm, 'panel-pregunta-m');
    await clic(boton(du, 'Voy tarde')); await vis(du.getByText('VAS TARDE')); await ir(m, `/pedido/${n1}`); ok(await vis(m.getByText('El camión va tarde')) && await vis(boton(m, 'Cancelar gratis')), 'quien pidió lo sabe y puede cancelar gratis'); await foto(m, 'tarde-m');
    await ir(dm, `${url}/${p1.id}/mover`); await foto(dm, 'panel-mover-m'); { const r = await P.moverParada(N.id, p1.id, OTRO); ok(r.ok && r.preguntados === 2, 'cambia de lugar y se les pregunta'); }
    await ir(m, `/pedido/${n1}`); ok(await vis(m.getByText('¿Te sirve el lugar nuevo?')) && await vis(m.getByText('ANTES')), 've el lugar de antes y el nuevo'); await foto(m, 'cambio-m'); await ir(d, `/pedido/${n2}`); await vis(d.getByText('¿Te sirve el lugar nuevo?')); await foto(d, 'cambio-d');
    await clic(boton(m, 'Sí, recojo ahí')); ok(await vis(m.getByText('El camión va tarde')) && (await C.camionDelPedido(u1, n1)).cambio === null, 'dice que sí');
    await ir(du, url); await foto(du, 'panel-hoy-d'); await clic(boton(du, 'Estoy aquí')); ok(await vis(du.getByText(/^ESTÁS AQUÍ/)), 'el camión marca que llegó'); await foto(du, 'panel-aqui-d'); await ir(dm, url); await foto(dm, 'panel-aqui-m'); ok(!(await vis(boton(dm, 'Me voy'), 1)), 'con pedidos por recoger, el panel no ofrece irse');
    await ir(m, `/pedido/${n1}`); ok(await vis(m.getByText('El camión está aquí')), 'quien pidió ve que llegó'); await foto(m, 'llego-m');
    await ir(m, `/n/${N.id}`); ok(await vis(m.getByText(`Está aquí: ${OTRO.lugar}`)) && await vis(m.getByText(/^Aquí ahora · hasta las/).first()), 'su página también'); await foto(m, 'ficha-aqui-m'); await ir(d, `/n/${N.id}`); await vis(d.locator('[data-camion]')); await foto(d, 'ficha-aqui-d');

    console.log('4 · Camiones hoy');
    const pv = await publica(V, 1, { ...LUG, lugar: 'Main St y Broad St' }); await poner(pv, '60 minutes', '240 minutes'); await ir(m, '/camiones'); const L1 = m.locator(`[data-camion="${N.id}"]`), L2 = m.locator(`[data-camion="${V.id}"]`);
    ok(/AHORA/.test(await (await vis(L1)).innerText()) && /LUEGO/.test(await (await vis(L2)).innerText()), 'el mapa del día: quién está y quién llega'); await foto(m, 'hoy-m'); await ir(d, '/camiones'); await vis(d.locator(`[data-camion="${N.id}"]`)); await foto(d, 'hoy-d');
    await ir(m, '/c/comida'); const fila = await vis(m.locator('[data-camiones-hoy]')); ok(fila && /están? ahora/.test(await fila.innerText()), 'se entra desde Comida'); await foto(m, 'comida-m', false); await ir(d, '/c/comida'); await vis(d.locator('[data-camiones-hoy]')); await foto(d, 'comida-d', false);

    console.log('5 · Super Admin, y cancelar');
    const ad = await mk(dsk, equipo), am = await mk(movil, equipo), ua = `/admin/negocios/${N.id}?tab=vende`; await ir(ad, ua); const fp = await vis(ad.getByText(OTRO.lugar)); ok(fp && !/Zoraida|Ramon/.test(await ad.locator('body').innerText()), 've sus paradas, sin nombres de nadie'); await foto(ad, 'admin-d'); await ir(am, ua); await vis(am.getByText(OTRO.lugar)); await foto(am, 'admin-m');
    await fp.click(); ok(await vis(ad.getByText('QUÉ HA PASADO')) && await vis(ad.getByText('Llegó a la parada')), 'abre una y ve qué ha pasado'); await foto(ad, 'admin-parada-d');
    await ir(dm, `${url}/${p1.id}/cancelar`); await foto(dm, 'panel-cancelar-m'); await clic(boton(ad, 'Cancelar y devolver')); await (await vis(ad.getByRole('textbox').last())).fill('Lo pidió el negocio por Soporte'); await foto(ad, 'admin-cancelar-d', false); await clic(boton(ad, 'Cancelar y devolver').last());
    for (let i = 0; i < 80 && (await X.op(n1)).status !== 'cancelled'; i++) await pausa(250); const o1 = await X.op(n1); ok(o1.status === 'cancelled' && o1.devuelto === o1.cobrado, 'el equipo la cancela y vuelve todo'); await ir(m, `/pedido/${n1}`); ok(await vis(m.getByText(/^Te devolvimos \$/)), 'y quien pidió lo ve'); await foto(m, 'cancelada-m'); await ir(d, `/pedido/${n2}`); await vis(d.getByText(/^Te devolvimos \$/)); await foto(d, 'cancelada-d');
    await limpio(N); await ir(m, `/n/${N.id}`); ok(await vis(m.getByText('Todavía no hay paradas esta semana')), 'sin paradas, su página lo dice'); await foto(m, 'ficha-nada-m');
    await d.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await ir(d, `/pedido/${n2}`); ok(await vis(d.getByText(/^We refunded \$/)), 'en inglés también'); await foto(d, 'cancelada-en-d');
    ok(!err.length, `sin errores en las páginas (${err.join(' | ').slice(0, 300)})`);
  } finally {
    await b?.close(); for (const k of [N, V]) { await limpio(k).catch(() => undefined); await db.query(`update businesses set status = 'suspended' where id = $1`, [k.id]); }
    await db.query(`update staff_members set status = 'removed' where user_id = (select id from users where phone = $1)`, ['+1' + equipo]).catch(() => undefined);
    await db.query(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [FL, antes.enabled, antes.scope, antes.cities]);
  }
});
