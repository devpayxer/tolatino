// F-3 (LG; plan docs/diseno/plan/fogon-f3.md) · El cliente en el navegador, con dos personas a la vez (teléfono 390 y computadora 1440): la pieza de la ficha, la venta, la última pieza pedida
// Escribe ✓ o ✗ por comprobación (_fogon.cjs).
// por los dos, el reloj (no lo mueve la hora del teléfono; F5 lo conserva), la última plaza de una hora, pagar (dos toques, un pago), el confirmado con su código y cambiar la hora.
// Crea sus datos; al terminar suspende el negocio y deja el interruptor como estaba. Uso: node pruebas/e2e/fogon-f3-ui.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const NN = require('../lib/negocio-nuevo.cjs');
const X = require('./_fogon.cjs')();
const { ok, db, q1 } = X;
const OUT = ENT.S + '/cap/', B = ENT.B;
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const espera = async (l, s = 30) => { for (let i = 0; i < s * 4; i++) { if (await vis(l)) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const clic = async (l) => { for (let i = 0; i < 80; i++) { const x = await vis(l); if (x && await x.isEnabled()) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 700)); };
const ir = async (p, ruta) => { for (let i = 0; ; i++) { try { await p.goto(B + ruta, { timeout: 120000 }); return; } catch (e) { if (i > 3) throw e; await new Promise((r) => setTimeout(r, 3000)); } } };
const foto = async (p, n, full = true) => { await p.waitForTimeout(900); await p.screenshot({ path: `${OUT}f3-${n}.png`, fullPage: full }); };
const f5 = async (p) => { try { await p.reload({ timeout: 120000 }); } catch { await ir(p, p.url().slice(B.length)); } };
const reloj = async (p) => { const t = await (await vis(p.getByRole('timer'))).innerText(); const m = /(\d+):(\d\d)/.exec(t); return Number(m[1]) * 60 + Number(m[2]); };

X.correr(async () => {
  const N = await X.negocio({ nombre: `Cocina de Prueba ${X.RUN}` }), biz = N.id;
  let b;
  try {
    await db.query(`update businesses set geo = st_geogfromtext('POINT(-75.9746 40.9584)'), geo_publico = st_geogfromtext('POINT(-75.9746 40.9584)'), address = '77 Calle de Prueba', works_from_home = true where id = $1`, [biz]);
    await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","00:00"]]' from generate_series(0, 6) d on conflict do nothing`, [biz]);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"De la casa","en":"House"}') returning id`, [biz])).id;
    await db.query(`insert into items (business_id, module, section_id, name, descr, price_cents, tax_pct, channels, stock_mode, stock_left) values ($1, 'menu', $2, '{"es":"Plato del menú","en":"Menu dish"}', '{"es":"","en":""}', 900, 6, '{pick}', 'none', 0)`, [biz, sec]);
    const V = await X.venta(biz, { Pan: { hay: 1, cents: 2400 }, Flan: { hay: 9, cents: 900 }, Rajas: { hay: 0, cents: 2400 } });
    const { enlace } = await q1(`select enlace from fogones where id = $1::bigint`, [V.v]), ruta = `/venta/${enlace}`;

    b = await chromium.launch(); const err = [];
    const mk = async (o, n) => { const tel = NN.telLibre(), c = await b.newContext(o), p = await c.newPage(); for (let i = 0; ; i++) { try { await NN.entrarComo(p, tel, { nombre: n }); break; } catch (e) { if (i > 3) throw e; await new Promise((r) => setTimeout(r, 3000)); } } NN.tarjeta(tel);
      p.on('pageerror', (e) => err.push(`${n}: ${e.message}`)); p.uid = (await q1(`select id::text from users where phone = $1`, [`+1${tel}`])).id; return p; };
    const m = await mk({ ...devices['iPhone 13'], defaultBrowserType: undefined }, 'Zoraida'), d = await mk({ viewport: { width: 1440, height: 900 } }, 'Ramon');
    const tile = (p, n) => p.locator('[data-producto]').filter({ hasText: n });

    console.log('1 · La ficha y la venta');
    for (const [p, s] of [[m, 'm'], [d, 'd']]) {
      await ir(p, `/n/${biz}?tab=menu`); ok(await espera(p.locator('[data-fogon-pieza]')), `la pieza está encima del menú (${s})`); await foto(p, `ficha-${s}`, false);
      for (let i = 0; i < 12 && !p.url().endsWith(ruta); i++) { await clic(p.locator('[data-fogon-pieza]').getByRole('button', { name: 'Ver y pedir' })).catch(() => undefined); await p.waitForURL(`**${ruta}`, { timeout: 10000 }).catch(() => undefined); }
      ok(p.url().endsWith(ruta), `«Ver y pedir» abre la venta (${s})`);
      ok(await espera(tile(p, 'Rajas').getByText('AGOTADO')) && await espera(tile(p, 'Flan').getByText('QUEDAN 9')), `la venta dice lo que queda (${s})`); await foto(p, `venta-${s}`);
    }
    await ir(m, ruta); ok(await espera(m.getByText(/la dirección exacta al confirmarse/)) && !(await m.content()).includes('77 Calle de Prueba'), 'cocina en casa: la venta solo dice la zona');

    console.log('2 · La última pieza, los dos a la vez');
    await Promise.all([m, d].map((p) => clic(tile(p, 'Pan').getByRole('button', { name: 'Agregar' }))));
    ok(await espera(m.getByText(/Ver tu pedido|se agotó|quedan/)) && await espera(d.locator('[data-carrito], [role=status]')), 'los dos reciben respuesta'); await m.waitForTimeout(2500);
    const gan = (await db.query(`select user_id::text as u from fogon_apartados where fogon_id = $1::bigint and status = 'held'`, [V.v])).rows;
    ok(gan.length === 1, 'uno solo se la queda');
    const G = gan[0]?.u === m.uid ? m : d, P = G === m ? d : m;
    ok(await espera(tile(P, 'Pan').getByText('AGOTADO')), 'al otro se le dice y la venta se pone al día');
    await clic(tile(P, 'Pan').getByRole('button', { name: 'Avísame' })); ok(await espera(tile(P, 'Pan').getByRole('button', { name: 'Te avisamos' })), 'Avísame');
    await clic(tile(P, 'Pan').getByRole('button', { name: 'Te avisamos' })); ok(await espera(tile(P, 'Pan').getByRole('button', { name: 'Avísame' })), 'y se quita');
    await clic(tile(P, 'Flan').getByRole('button', { name: 'Agregar' })); await P.waitForTimeout(1500);
    // Dos toques seguidos: ninguno se pierde ni se duplica.
    const mas = tile(P, 'Flan').getByRole('button', { name: 'Agregar' }); await clic(mas); await clic(mas); await P.waitForTimeout(3000);
    ok((await q1(`select (lineas->0->>'q')::int as q from fogon_apartados where fogon_id = $1::bigint and user_id = $2::uuid and status = 'held'`, [V.v, P.uid])).q === 3, 'tres toques, tres unidades');
    const abrir = async (p) => { if (p === m) { await clic(p.getByText(/Ver tu pedido/)); } ok(await espera(p.locator('[data-carrito] [role=timer]')), 'el carrito con su reloj'); };
    await abrir(m); await foto(m, 'carrito-m', false); await abrir(d); await foto(d, 'carrito-d', false);

    console.log('3 · El reloj');
    // El reloj de prueba se instala antes de cargar: así performance.now sigue corriendo solo y setSystemTime cambia nada más la hora del teléfono.
    await m.clock.install(); await f5(m); await abrir(m);
    const t0 = await reloj(m); await m.clock.setSystemTime(Date.now() + 3 * 3600e3); await m.waitForTimeout(2000); const t1 = await reloj(m);
    ok(t1 <= t0 && t0 - t1 < 10, `la hora del teléfono no lo mueve (${t0} → ${t1})`);
    await f5(m); await abrir(m); const t2 = await reloj(m); ok(t2 <= t1 && t1 - t2 < 30, `F5 conserva el carrito y su tiempo (${t2})`);

    console.log('4 · La última plaza de una hora');
    await db.query(`update fogon_horas set tope = 1, vendido = 1 where id = $1::bigint`, [V.h[0]]); await db.query(`update fogon_horas set tope = 1 + apartado + vendido where id = $1::bigint`, [V.h[2]]);
    for (const p of [m, d]) { await p.evaluate((x) => localStorage.setItem('tl-modo-v1', JSON.stringify({ [x]: 'pickup' })), biz); await ir(p, `${ruta}/pagar`); }
    const h = await q1(`select to_char(inicio at time zone 'America/New_York', 'FMHH12:MI AM') as t from fogon_horas where id = $1::bigint`, [V.h[2]]);
    for (const p of [m, d]) { await clic(p.getByRole('radio', { name: h.t, exact: true })); }
    await foto(m, 'pagar-hora-m'); await foto(d, 'pagar-hora-d', false);
    await Promise.all([m, d].map((p) => clic(p.getByRole('button', { name: 'Continuar al pago' })))); 
    const dicho = async (p) => { for (let i = 0; i < 80; i++) { if (p.url().includes('paso=2')) return 'paso2'; if (await vis(p.getByText(/se llenó/))) return 'lleno'; await p.waitForTimeout(150); } return null; };
    const D2 = await Promise.all([m, d].map(dicho)), paso2 = [m, d].filter((_, i) => D2[i] === 'paso2'); ok(paso2.length === 1, 'la última plaza es de uno solo');
    const W = paso2[0] ?? m, L = W === m ? d : m; ok(D2.includes('lleno') && await espera(L.getByRole('radio', { name: /Lleno/ })), 'al otro se le dice y la hora sale llena');

    console.log('5 · Pagar');
    const pagarBtn = (p) => p.getByRole('button', { name: /^Pagar \$/ });
    const comprar = async (p, s) => {
      ok(await espera(p.getByText('Se cobra ahora')), `paso 2 (${s})`); ok(await espera(pagarBtn(p)), 'el total a la vista'); await foto(p, `pagar-pago-${s}`, p === m);
      await (await vis(pagarBtn(p))).dblclick(); await p.waitForURL(/\/pedido\/\d+/, { timeout: 90000 });
      ok(await espera(p.getByText('TU CÓDIGO PARA RECOGER')) && await espera(p.getByText('77 Calle de Prueba')), `confirmado, con código y dirección (${s})`); await foto(p, `listo-${s}`);
    };
    await comprar(W, W === m ? 'm' : 'd');
    ok((await q1(`select count(*)::int as n from operations o join fogon_apartados a on a.operation_id = o.id where a.fogon_id = $1::bigint and a.user_id = $2::uuid`, [V.v, W.uid])).n === 1, 'dos toques, un solo pedido');
    await clic(L.getByRole('radio', { name: /^\d{1,2}:\d\d (AM|PM)$/ })); await clic(L.getByRole('button', { name: 'Continuar al pago' })); await L.waitForURL(/paso=2/, { timeout: 90000 });
    await comprar(L, L === m ? 'm' : 'd');
    ok(await espera(W.getByText(/el botón sale desde tu hora/)), 'dice dónde pedir ayuda si algo sale mal'); await foto(W, 'hablar'); await clic(W.getByRole('button', { name: 'Escribir al negocio' })); await W.waitForURL(/\/cuenta\/mensajes\/.*op=/, { timeout: 90000 }); ok(await espera(W.getByRole('textbox')), '«Escribir al negocio» abre el chat con su pedido'); await foto(W, 'chat', false); await W.goBack();
    await clic(W.getByRole('button', { name: 'Cambiar la hora' })); const otra = W.getByRole('dialog').getByRole('radio', { name: /^\d{1,2}:\d\d (AM|PM)$/ }); await otra.last().click();
    const antes = (await q1(`select hora_id::text as h from fogon_apartados where fogon_id = $1::bigint and user_id = $2::uuid and status = 'converted'`, [V.v, W.uid])).h;
    await clic(W.getByRole('button', { name: 'Guardar la hora' })); await W.waitForTimeout(4000);
    ok((await q1(`select hora_id::text as h from fogon_apartados where fogon_id = $1::bigint and user_id = $2::uuid and status = 'converted'`, [V.v, W.uid])).h !== antes, 'cambia la hora');
    console.log('6 · El día de recoger');
    const cx = await db.connect(); await cx.query('begin'); await cx.query('set local session_replication_role = replica');
    await cx.query(`update operation_encargos set fecha = (now() at time zone 'America/New_York')::date where operation_id = (select operation_id from fogon_apartados where fogon_id = $1::bigint and user_id = $2::uuid and status = 'converted')`, [V.v, W.uid]); await cx.query('commit'); cx.release();
    await f5(W); ok(await espera(W.getByText('HOY RECOGES')) && await espera(W.getByText('Dilo solo cuando te entreguen tu pedido.')), 'hoy recoges, con su código'); ok(await espera(W.getByRole('button', { name: 'Escribir al negocio' })), 'y también puede escribirle'); await foto(W, 'codigo');

    console.log('7 · Se acabó el tiempo');
    await ir(L, ruta); await clic(tile(L, 'Flan').getByRole('button', { name: 'Agregar' })); await L.waitForTimeout(2500);
    await db.query(`update fogon_apartados set expires_at = now() - interval '1 second' where fogon_id = $1::bigint and user_id = $2::uuid and status = 'held'`, [V.v, L.uid]);
    await ir(L, `${ruta}/pagar`); ok(await espera(L.getByText('Soltamos lo que tenías')) && await espera(L.getByText('TODAVÍA HAY')), 'dice qué tenía y que no se cobró'); await foto(L, `vencido-${L === m ? 'm' : 'd'}`);
    await clic(L.getByRole('button', { name: 'Volver a apartar lo que queda' })); ok(await espera(L.getByRole('button', { name: 'Continuar al pago' })), 'vuelve a apartar y elige hora');

    console.log('8 · Antes de abrir y ya cerrada');
    const V2 = await X.venta(biz, { Pan: { hay: 25 } }, { abre: 2 * 86400, cierra: 4 * 86400 });
    const V3 = await X.venta(biz, { Pan: { hay: 5 } }, { abre: -7200, cierra: -60 });
    const en = async (v) => `/venta/${(await q1(`select enlace from fogones where id = $1::bigint`, [v])).enlace}`;
    for (const [p, s] of [[m, 'm'], [d, 'd']]) {
      await ir(p, await en(V2.v)); ok(await espera(p.getByText(/^Abre el /)) && !(await vis(p.getByRole('button', { name: 'Agregar' }))), `antes de abrir no se agrega (${s})`); await foto(p, `programado-${s}`);
      await ir(p, await en(V3.v)); ok(await espera(p.getByText('YA CERRÓ')) && !(await vis(p.locator('[data-producto]'))), `cerrada: sin compra (${s})`); await foto(p, `cerrado-${s}`);
    }
    await clic(m.getByRole('button', { name: /^Seguir a / })); ok(await espera(m.getByRole('button', { name: /^Sigues a / })), 'seguir');
    ok((await q1(`select (select count(*) from favorites where user_id = $1::uuid and target_id = $2)::int as f, (select count(*) from fogon_avisame where user_id = $1::uuid and business_id = $2 and ended_at is null)::int as a`, [m.uid, biz])).a === 1, 'queda apuntado el aviso');
    await ir(d, await en(V2.v)); await clic(d.getByRole('button', { name: 'Avísame cuando abra' })); ok(await espera(d.getByRole('button', { name: 'Te avisamos cuando abra' })), 'avísame cuando abra');
    await clic(d.getByRole('button', { name: 'Te avisamos cuando abra' })); ok(await espera(d.getByRole('button', { name: 'Avísame cuando abra' })), 'y se quita');

    console.log('9 · El enlace de un pedido a mano');
    const E = X.L('fogon-enlace'), V4 = await X.venta(biz, { Pan: { hay: 5 } });
    const h4 = await E.crearPedidoAMano(biz, N.du, { venta: V4.v, hora: V4.h[1], lineas: [{ p: V4.p.Pan, q: 2 }], horas: 4 });
    await db.query(`update fogones set tope_persona = 1 where id = $1::bigint`, [V4.v]); // el tope no frena lo que armó el negocio
    ok(h4.ok, 'el negocio crea el enlace'); await ir(m, `/venta/p/${h4.enlace}`); ok(await espera(m.getByRole('button', { name: 'Pagar', exact: true })) && await espera(m.getByRole('timer')), 'se ve qué es y cuánto falta'); await foto(m, 'mano-m');
    await clic(m.getByRole('button', { name: 'Pagar', exact: true })); await m.waitForURL(/\/pagar/, { timeout: 90000 }); ok(await espera(m.getByRole('button', { name: 'Continuar al pago' })), 'lo toma y va al pago');
    await clic(m.getByRole('button', { name: 'Continuar al pago' })); await m.waitForURL(/paso=2/, { timeout: 90000 }); ok(await espera(pagarBtn(m)), 'y llega a pagar aunque pase del tope');
    console.log('10 · A domicilio, el paso 1 no enseña un total que después sube');
    await db.query(`update delivery_settings set delivery = true, fee_cents = 400, min_order_cents = 500, zone_mi = 3 where business_id = $1`, [biz]);
    await db.query(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) select $1, id, 'Luis', phone, 'auto', 'active', true, now(), now() from users where id = $2::uuid`, [biz, await X.persona('Luis')]);
    const V5 = await X.venta(biz, { Pan: { hay: 1, cents: 2400 }, Flan: { hay: 9, cents: 900 } }, { lleva: true }), r5 = await en(V5.v);
    for (const [p, s] of [[m, 'm'], [d, 'd']]) {
      await p.evaluate((x) => localStorage.setItem('tl-modo-v1', JSON.stringify({ [x]: 'pickup' })), biz); await ir(p, r5); if (s === 'm') ok(await espera(tile(p, 'Pan').getByText('QUEDA 1', { exact: true })), 'una sola: «QUEDA 1»');
      await clic(tile(p, 'Flan').getByRole('button', { name: 'Agregar' })); await p.waitForTimeout(2500); await ir(p, `${r5}/pagar`); await clic(p.getByRole('button', { name: 'Entrega', exact: true }).or(p.getByRole('radio', { name: 'Entrega', exact: true })).or(p.getByRole('tab', { name: 'Entrega', exact: true })));
      ok(await espera(p.getByText('La confirmas en el siguiente paso, con el envío y el total.')), `dice que el envío va en el siguiente paso (${s})`); await foto(p, `domicilio-paso1-${s}`, s === 'm');
      if (s === 'd') { ok(await espera(p.getByText('Envío, impuesto y cargos')) && !(await vis(p.getByText('Total', { exact: true }))), 'el resumen no pinta un total'); await clic(p.getByRole('button', { name: 'Recoger', exact: true }).or(p.getByRole('radio', { name: 'Recoger', exact: true })).or(p.getByRole('tab', { name: 'Recoger', exact: true }))); ok(await espera(p.getByText('Total', { exact: true })), 'al recoger, sí'); }
    }
    ok(!err.length, `sin errores en el navegador ${err.slice(0, 3).join(' | ')}`);
  } finally {
    if (b) await b.close();
    await db.query(`update businesses set status = 'suspended' where id = $1`, [biz]).catch(() => undefined);
  }
});
