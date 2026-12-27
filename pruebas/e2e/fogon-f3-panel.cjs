// F-3 (plan docs/diseno/plan/fogon-f3.md) · El Fogón en el panel del negocio, en el navegador (teléfono 390 y escritorio): prender uno entero y que quede publicado con sus días, cantidades y topes; seguir un
// Escribe ✓ o ✗ por comprobación (_fogon.cjs).
// borrador; repetir uno; qué cocinar con dos personas marcando a la vez; quién recoge con código malo, código bueno e identificación; quien no lleva «Hoy y pedidos» no entra.
// Los pedidos se hacen con el motor real (_fogon.cjs). Datos propios; al terminar suspende el negocio y deja el interruptor como estaba. Uso: node pruebas/e2e/fogon-f3-panel.cjs
const X = require('./_fogon.cjs')();
const { ok, db, q1, L } = X;
const ENT = require('../lib/entorno.cjs'), NN = require('../lib/negocio-nuevo.cjs'), path = require('path');
const { chromium } = require('playwright');
const B = ENT.B, OUT = process.env.CAPTURAS || ENT.S + '/cap/', RUN = X.RUN;
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const dice = async (p) => (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 160; i++) { const x = await vis(l); if (x && await x.isEnabled()) return x.click(); await revive(l.page(), i); await pausa(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await dice(l.page())).slice(0, 900)); };
// El servidor de desarrollo se reinicia solo cuando le falta memoria: una pantalla en blanco o caída se vuelve a pedir.
const revive = async (p, i) => { if (i % 40 !== 39) return; const t = await dice(p); if (!t.trim() || /no cargó/.test(t)) await p.reload().catch(() => {}); };
const espera = async (l) => { for (let i = 0; i < 360; i++) { if (await vis(l)) return true; await revive(l.page(), i); await pausa(250); } console.log('    la página dice: ' + (await dice(l.page())).slice(0, 900)); return false; };
const hasta = async (f) => { for (let i = 0; i < 60; i++) { if (await f()) return true; await pausa(250); } return false; };
const ir = async (p, u) => { for (let i = 0; i < 4; i++) { try { await p.goto(B + u); return; } catch (e) { if (i === 3) throw e; await pausa(5000); } } };
const boton = (p, n) => p.getByRole('button', { name: n, exact: true });

X.correr(async () => {
  let br; const neg = await X.negocio({ nombre: `Cocina F3 ${RUN}` }), N = neg.id;
  try {
    const tel = async (id) => { const t = NN.telLibre(); await db.query(`update users set phone = $2, phone_verified_at = now(), is_test = true where id = $1::uuid`, [id, `+1${t}`]); return t; };
    const persona = async (nombre, acceso) => { const u = await X.persona(nombre); if (acceso) await db.query(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) values ($1, $2::uuid, 'staff', 'active', $3, $4)`, [N, u, nombre, acceso]); return { u, t: await tel(u) }; };
    const DUE = { u: neg.du, t: await tel(neg.du) }, DOS = await persona('Segunda', '{ord}'), SIN = await persona('Sinhoy', '{cat}');
    await db.query(`update businesses set geo = st_geogfromtext('POINT(-75.9746 40.9584)'), geo_publico = st_geogfromtext('POINT(-75.9746 40.9584)'), address = '1 Prueba St', phone = '+15705550999' where id = $1`, [N]);
    for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["09:00","20:00"]]')`, [N, d]);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"De la casa","en":"House"}') returning id::text`, [N])).id;
    for (const [es, c] of [['Tamal de pollo', 2400], ['Tamal de rajas', 2000]]) await db.query(`insert into items (business_id, module, section_id, name, descr, price_cents, tax_pct, channels, stock_mode, status) values ($1, 'menu', $2::bigint, $3::jsonb, '{"es":"","en":""}', $4, 6, '{pick}', 'none', 'live')`, [N, sec, JSON.stringify({ es, en: es }), c]);

    br = await chromium.launch(); const err = [];
    const TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, DESK = { viewport: { width: 1440, height: 900 } };
    const mk = async (o, t, n) => { const c = await br.newContext(o), p = await c.newPage(); p.setDefaultNavigationTimeout(120000);
      for (let i = 0; ; i++) { try { await NN.entrarComo(p, t); break; } catch (e) { if (i === 3) throw e; await pausa(5000); } }
      p.on('pageerror', (e) => err.push(`${n}: ${e.message}`)); return p; };
    const m = await mk(TEL, DUE.t, 'tel'), d = await mk(DESK, DUE.t, 'escritorio');
    const foto = async (nombre) => { for (const [s, p] of [['m', m], ['d', d]]) { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}${nombre}-${s}.png`, fullPage: true }); } };
    const base = `/panel/${N}`, venta = async (e) => q1(`select id::text, estado, tope_persona as tope, recoge, lleva, titulo->>'es' as t, (select count(*)::int from fogon_dias d where d.fogon_id = f.id) as dias, (select jsonb_agg(cap_hora order by fecha) from fogon_dias d where d.fogon_id = f.id) as cap,
      (select jsonb_agg(hay order by sort) from fogon_productos p where p.fogon_id = f.id) as hay, foto_media is not null as foto from fogones f where business_id = $1 and titulo->>'es' = $2 order by f.id desc limit 1`, [N, e]);

    // SOLO=cocina salta lo de prender (para repetir solo una parte).
    if (process.env.SOLO !== 'cocina') {
    console.log('1 · La entrada y la lista vacía');
    await ir(m, `${base}/vendes`); ok(await espera(m.getByText('Vende por adelantado y cocina solo')), '«Lo que vendes» trae la fila Fogón');
    await clic(m.getByRole('button', { name: /^Fogón/ })); ok(await espera(m.getByText('Sin Fogones todavía')), 'lista vacía con su pieza');

    console.log('1b · Si no se puede prender, dice qué falta y dónde se arregla');
    { const P = L('fogon-panel-lee'), va = async (ruta) => hasta(() => new URL(m.url()).pathname === base + ruta), pon = (s, v = []) => db.query(s, [N, ...v]);
      await pon(`update delivery_settings set delivery = false, pay_cash_delivery = false, pay_cash_pickup = true, pay_card = false where business_id = $1`); await ir(m, `${base}/fogon`); await ir(d, `${base}/fogon`);
      ok(await espera(m.getByText(/Enciende «Tarjeta en la app»/)) && !(await boton(m, 'Prender un Fogón').first().isEnabled()), 'sin tarjeta: lo dice y no deja empezar'); await foto('falta');
      await clic(boton(m, 'Encenderla')); ok(await va('/vendes/pedidos') && await espera(m.getByRole('switch', { name: 'Tarjeta en la app' })), 'el enlace lleva al interruptor'); await pon(`update delivery_settings set pay_card = true where business_id = $1`);
      const dice1 = async () => (await P.faltaFogon(N, { es: 'otro', en: 'other' }));
      ok((await dice1()).falta.es === 'otro', 'con todo en regla, no inventa un motivo');
      for (const [que, mal, bien, re, a] of [['cuenta de cobro', `update stripe_accounts set charges_enabled = false where business_id = $1`, `update stripe_accounts set charges_enabled = true where business_id = $1`, /cuenta de cobro no está lista/, '/cobros'],
        ['menú apagado', `update businesses set modules_on = '{pedidos}' where id = $1`, `update businesses set modules_on = '{menu,pedidos}' where id = $1`, /menú está apagado/, '/vendes'],
        ['pedidos apagados', `update businesses set modules_on = '{menu}' where id = $1`, `update businesses set modules_on = '{menu,pedidos}' where id = $1`, /pedidos en línea están apagados/, '/vendes'],
        ['página sin publicar', `update businesses set status = 'suspended' where id = $1`, `update businesses set status = 'active' where id = $1`, /no está publicada/, '']]) {
        await pon(mal); const r = await dice1(), sinPoder = await L('fogon').puedeVender(db, N).catch(() => null); await pon(bien); ok(re.test(r.falta.es) && r.falta.en && r.arreglar?.a === a && sinPoder?.ok !== true, `${que}: ${r.falta.es}`); }
      await ir(m, `${base}/fogon`); }

    console.log('2 · Prender uno entero en el teléfono');
    const llena = async (p, titulo) => {
      await p.getByRole('textbox', { name: 'TÍTULO' }).fill(titulo);
      await clic(p.getByRole('button', { name: /^Cierran los pedidos/ }));
      const cierra = (await q1(`select ((now() at time zone 'America/New_York')::date + 2)::text as d`)).d;
      const { diaLargo } = L('encargos-comun'); if (cierra.slice(0, 7) !== (await q1(`select (now() at time zone 'America/New_York')::date::text as d`)).d.slice(0, 7)) await clic(boton(p, '›').or(p.getByRole('button', { name: /siguiente|next/i })));
      await clic(boton(p, diaLargo(cierra).es)); await clic(p.getByRole('button', { name: /^Cierran los pedidos/ }));
      const chips = p.getByRole('button', { name: /^(Lun|Mar|Mié|Jue|Vie|Sáb|Dom) \d+$/ }); await chips.nth(3).click(); await chips.nth(4).click();
    };
    await clic(boton(m, 'Prender un Fogón').first()); ok(await espera(m.getByText('Cuándo y dónde')), 'paso 1');
    await llena(m, `Tamales ${RUN}`);
    const elige = m.waitForEvent('filechooser'); await clic(m.getByRole('button', { name: 'Agregar foto' })); await (await elige).setFiles(path.join(ENT.RAIZ, 'apps/web/public/paginas/food-platos-tamales.a82b80f7.webp'));
    ok(await espera(m.getByText('1/1')), 'la foto queda puesta');
    await m.getByRole('textbox', { name: 'TEXTO CORTO' }).fill('Hechos en casa.');
    await clic(boton(m, 'Seguir')); ok(await espera(m.getByText('Qué vendes')), 'paso 2');
    await clic(m.getByRole('button', { name: /^Tamal de pollo/ })); await clic(m.getByRole('button', { name: /^Tamal de rajas/ }));
    const fila = (p, t) => p.getByRole('listitem').filter({ hasText: t });
    await clic(fila(m, 'Tamal de pollo').getByRole('button', { name: 'Uno más' })); // +1
    await fila(m, 'Tamal de rajas').getByText('Tamal de rajas').click(); await m.getByRole('textbox', { name: /CUÁNTAS HAY · TAMAL DE RAJAS/ }).fill('25');
    for (let i = 0; i < 4; i++) await clic(boton(m, 'Por persona +'));
    for (let i = 0; i < 3; i++) await clic(boton(m, 'Pedidos cada media hora +'));
    ok(/A LA VENTA 27/.test(await dice(m)) && /\$548/.test(await dice(m)), 'a la venta y «si vendes todo» calculados');
    await clic(boton(m, 'Seguir')); ok(await espera(m.getByText('Revisa y prende')), 'paso 3: se guardó el borrador');
    ok(await hasta(() => /\?venta=\d+/.test(m.url())), 'la dirección pasa a ?venta=');
    let v = await venta(`Tamales ${RUN}`);
    ok(v.estado === 'borrador' && v.foto && v.dias === 2, `borrador con foto y sus 2 días (${JSON.stringify(v)})`);
    await clic(m.locator('[aria-label="Atrás"], [aria-label="Volver"]').first()); ok(await espera(m.getByText('Qué vendes')) && /A LA VENTA 27/.test(await dice(m)), '«Atrás» no pierde nada');
    await clic(boton(m, 'Seguir')); ok(await espera(m.getByText('Revisa y prende')), 'y vuelve al 3');
    await m.screenshot({ path: `${OUT}p3-m.png`, fullPage: true });
    await clic(boton(m, 'Prender Fogón')); ok(await espera(m.getByText('PRENDIDO AHORA')), 'prendido: vuelve a la lista');
    v = await venta(`Tamales ${RUN}`);
    ok(v.estado === 'programada' && v.tope === 4 && v.recoge && !v.lleva && JSON.stringify(v.cap) === '[3,3]' && JSON.stringify(v.hay) === '[2,25]', `publicado con días, cantidades y topes (${JSON.stringify(v)})`);
    ok((await q1(`select count(*)::int as n from fogones where business_id = $1`, [N])).n === 1, 'una sola venta, no dos');

    console.log('3 · Seguir un borrador (escritorio)');
    await ir(d, `${base}/fogon`); await clic(boton(d, 'Prender un Fogón')); ok(await espera(d.getByText('Cuándo y dónde')), 'paso 1 limpio');
    ok((await d.getByRole('textbox', { name: 'TÍTULO' }).inputValue()) === '', 'no arrastra lo del anterior');
    await llena(d, `Pan ${RUN}`); await d.screenshot({ path: `${OUT}p1-d.png`, fullPage: true }); await clic(boton(d, 'Seguir')); await clic(d.getByRole('button', { name: /^Tamal de pollo/ })); await d.screenshot({ path: `${OUT}p2-d.png`, fullPage: true });
    await clic(boton(d, 'Seguir')); ok(await espera(d.getByText('Revisa y prende')), 'guardado sin prender'); await d.screenshot({ path: `${OUT}p3-d.png`, fullPage: true });
    await ir(d, `${base}/fogon`); ok(await espera(d.getByText('SIN TERMINAR')), 'sale en «Sin terminar»');
    await clic(d.getByRole('button', { name: new RegExp(`^Pan ${RUN}`) })); ok(await espera(d.getByText('Cuándo y dónde')) && (await hasta(async () => (await d.getByRole('textbox', { name: 'TÍTULO' }).inputValue()) === `Pan ${RUN}`)), 'tocar lo sigue con lo guardado');
    await clic(boton(d, 'Seguir')); await clic(fila(d, 'Tamal de pollo').getByRole('button', { name: 'Uno más' })); await clic(boton(d, 'Seguir')); ok(await espera(d.getByText('Revisa y prende')), 'se vuelve a guardar');
    const pan = await venta(`Pan ${RUN}`); ok(pan.estado === 'borrador' && JSON.stringify(pan.hay) === '[2]' && pan.dias === 2 && (await q1(`select count(*)::int as n from fogones where business_id = $1`, [N])).n === 2, 'la misma venta, cambiada');

    console.log('4 · Hacer otro igual');
    await db.query(`update fogones set estado = 'cerrada', cerrada_at = now() - interval '1 hour', abre_at = now() - interval '1 day', cierra_at = now() - interval '1 hour' where id = $1::bigint`, [v.id]);
    await ir(d, `${base}/fogon`); ok(await espera(d.getByText('ANTERIORES')), 'la cerrada sin pedidos va a «Anteriores»');
    await clic(boton(d, 'Hacer otro igual')); ok(await espera(d.getByText('Cuándo y dónde')) && await hasta(async () => (await d.getByRole('textbox', { name: 'TÍTULO' }).inputValue()) === `Tamales ${RUN}`), 'trae lo guardado');
    ok(/Elige el día y la hora/.test(await dice(d)), 'sin fechas');
    await llena(d, `Otra ${RUN}`); await clic(boton(d, 'Seguir')); await clic(boton(d, 'Seguir')); ok(await espera(d.getByText('Revisa y prende')), 'guardado');
    const otra = await venta(`Otra ${RUN}`); ok(otra && otra.id !== v.id && JSON.stringify(otra.hay) === '[2,25]' && otra.tope === 4 && JSON.stringify(otra.cap) === '[3,3]', `venta nueva con los mismos productos y topes (${JSON.stringify(otra)})`);

    }
    console.log('5 · Qué cocinar, dos personas a la vez');
    const F = L('fogon'), V = await X.venta(N, { Docena: { hay: 30, cents: 2000 } }), ped = [];
    for (const [n, q, i] of [['Ana', 3, 0], ['Beto', 2, 1], ['Caro', 1, 2]]) { const u = await X.persona(n); let r = await F.apartarFogon(u, { venta: V.v, hora: V.h[i], lineas: [{ p: V.p.Docena, q, nota: i ? undefined : 'Sin picante' }] }); if (!r.ok) throw new Error(JSON.stringify(r)); r = await X.pagar(F, u, r.apartado); if (!r.ok) throw new Error(JSON.stringify(r)); ped.push(r.numero); }
    const s = await mk(TEL, DOS.t, 'segunda'), cocina = `${base}/fogon/${V.v}/cocinar`;
    await ir(m, cocina); await ir(s, cocina); ok(await espera(m.getByText('0 de 6')) && await espera(s.getByText('0 de 6')), 'las dos ven lo pedido');
    ok(await espera(m.getByText('Sin picante')), 'con la nota de quien pidió');
    const fila = (p, t) => p.getByRole('listitem').filter({ hasText: t }).first();
    const mas = (p) => fila(p, 'Docena').getByRole('button', { name: 'Uno más' });
    await Promise.all([(async () => { for (let i = 0; i < 2; i++) await mas(m).click(); })(), (async () => { for (let i = 0; i < 2; i++) await mas(s).click(); })()]);
    const hechas = async () => (await q1(`select coalesce(sum(hechas), 0)::int as n from fogon_hechas where producto_id = $1::bigint`, [V.p.Docena])).n;
    ok(await hasta(async () => (await hechas()) === 4), `suman, no se pisan (${await hechas()})`);
    await fila(m, 'Docena').getByText('Docena', { exact: true }).click(); await m.getByRole('textbox', { name: /^HECHAS · DOCENA/ }).fill('5'); await clic(boton(m, 'Guardar')); ok(await hasta(async () => (await hechas()) >= 5), 'escribir la cantidad manda la diferencia');
    await ir(m, cocina); await ir(d, cocina); ok(await espera(m.getByText(/de 6/)), 'vuelve a leer'); await foto('cocinar');
    await clic(m.getByText('Ver por hora')); ok(await espera(m.getByText('3 Docena')), 'por hora');

    console.log('5b · Hoy los enseña como del Fogón');
    { const h = await L('pedidos').pedidosHoy(N, {}); ok(h.nFogFuturos === 3 && h.nEncFuturos === 0, `cuentan como del Fogón, no como encargos (${h.nFogFuturos}, ${h.nEncFuturos})`);
      await ir(m, `${base}/hoy`); await ir(d, `${base}/hoy`); ok(await espera(m.getByText('Pedidos de tu Fogón')) && await espera(m.getByText('3 pagados para otros días')) && await espera(d.getByText('Pedidos de tu Fogón')), 'la fila en Hoy'); await foto('hoy-fila');
      await clic(m.getByRole('button', { name: /^Pedidos de tu Fogón/ })); ok(await hasta(() => m.url().endsWith(`${base}/fogon`)) && await espera(m.getByText('PRENDIDO AHORA')), 'y abre su Fogón, no una lista vacía'); }

    console.log('5c · La programada también se comparte');
    { const Vp = await X.venta(N, { Pan: { hay: 5 } }, { abre: 2 * 86400, cierra: 4 * 86400 }); await db.query(`update fogones set titulo = '{"es":"Venta de mañana","en":"Next sale"}' where id = $1::bigint`, [Vp.v]);
      await ir(m, `${base}/fogon`); ok(await espera(m.getByText('Venta de mañana')), 'sale en la lista'); const T2 = m.getByText('Venta de mañana').locator('xpath=following::*[(self::button or @role="button") and normalize-space()="Compartir"][1]');
      await m.evaluate(() => { window.__comparte = null; navigator.share = async (x) => { window.__comparte = x; }; }); await clic(T2); const en = (await q1(`select enlace from fogones where id = $1::bigint`, [Vp.v])).enlace;
      ok(await hasta(async () => (await m.evaluate(() => JSON.stringify(window.__comparte) || '')).includes(en)), 'comparte el enlace de ESA venta'); await foto('programada-compartir'); await L('fogon-panel').cancelarVenta(N, DUE.u, Vp.v, { motivo: 'cierre' }); }

    console.log('6 · Quién recoge');
    const cx = await db.connect(); await cx.query('begin'); await cx.query('set local session_replication_role = replica');
    await cx.query(`update operations set scheduled_at = now() - interval '1 minute' where number = any($1)`, [[ped[1], ped[2]]]);
    await cx.query(`update operation_encargos set fecha = (now() at time zone 'America/New_York')::date, prep_from = now() - interval '1 hour', cancel_until = now() - interval '2 hours' where operation_id in (select id from operations where number = any($1))`, [ped]); await cx.query('commit'); cx.release();
    const recoge = `${base}/fogon/${V.v}/recoge`, est = async (n) => q1(`select status, details->>'recogido_con' as con from operations where number = $1`, [n]);
    const codigo = (await q1(`select c.cliente from delivery_codes c join operations o on o.id = c.operation_id where o.number = $1`, [ped[0]])).cliente, malo = codigo === '1111' ? '2222' : '1111';
    await ir(m, recoge); await ir(d, recoge); ok(await espera(m.getByText(`#${ped[0]}`)), 'por hora, con su pedido'); await foto('recoge');
    const toca = (n) => clic(fila(m, `#${n}`).getByRole('button', { name: 'Entregado' }));
    await toca(ped[0]); ok(await espera(m.getByRole('dialog', { name: 'Entregar' })) && (await est(ped[0])).status === 'confirmed', '«Entregado» no entrega de un toque: abre la hoja del código');
    await m.screenshot({ path: `${OUT}hoja-m.png` });
    await m.keyboard.press('Escape'); ok(await hasta(async () => (await m.getByRole('dialog').count()) === 0), 'Escape la cierra'); await toca(ped[0]); await m.getByRole('button', { name: 'Cerrar' }).click(); ok(await hasta(async () => (await m.getByRole('dialog').count()) === 0), 'y la X'); await toca(ped[0]);
    ok(/Sin el código, con su identificación desde/.test(await dice(m)), 'antes de su hora no hay identificación');
    const quedanAntes = L('config'); ok(new RegExp(`Intentos que quedan: ${(await quedanAntes.valores('entrega_codigo_intentos')).entrega_codigo_intentos}`).test(await dice(m)), 'dice cuántos intentos quedan');
    const campo = m.getByRole('textbox', { name: 'CÓDIGO DE RECOGIDA (4 CIFRAS)' });
    await campo.fill(malo); await clic(boton(m, 'Entregar')); ok(await espera(m.getByText(/Ese no es su código/)) && (await est(ped[0])).status === 'confirmed', 'código malo: lo dice y deja repetir'); await m.screenshot({ path: `${OUT}codigo-m.png`, fullPage: true });
    await campo.fill(codigo); await clic(boton(m, 'Entregar')); ok(await espera(fila(m, `#${ped[0]}`).getByText('ENTREGADO', { exact: true })) && (await est(ped[0])).con === 'codigo', 'con el suyo, entregado');
    await toca(ped[1]); await clic(boton(m, 'Revisé su identificación')); await clic(boton(m, 'Sí, entregar')); ok(await espera(fila(m, `#${ped[1]}`).getByText('ENTREGADO', { exact: true })) && (await est(ped[1])).status === 'done', `con identificación, entregado (${(await est(ped[1])).con})`);

    await ir(m, `${base}/cobros`); await ir(d, `${base}/cobros`); ok(await espera(m.getByText('PAGOS DEL FOGÓN · POR DÍA')) && await espera(d.getByText(/Por recibir · \d+ pedido/)), 'Cobros dice lo que va a recibir'); await foto('cobros');
    await ir(s, `${base}/cobros`); await s.waitForTimeout(2000); ok(!/PAGOS DEL FOGÓN/.test(await dice(s)), 'sin «Cobros» no se ve');

    console.log('7 · Pedido a mano, avisar y cancelar');
    await ir(m, `${base}/fogon`); ok(await espera(m.getByText('PRENDIDO AHORA')), 'la venta prendida trae sus entradas');
    await m.screenshot({ path: `${OUT}lista2-m.png`, fullPage: true });
    await clic(m.getByRole('button', { name: /Pedido a mano/ })); ok(await espera(m.getByText('QUÉ LLEVA')), 'pedido a mano');
    await clic(fila(m, 'Docena').getByRole('button', { name: 'Uno más' }));
    await clic(m.getByRole('radio', { name: /^\d{1,2}:\d{2} (AM|PM)$/ }).first()); await m.getByRole('textbox', { name: 'NOMBRE PARA RECONOCERLO' }).fill('Doña Carmen'); await clic(boton(m, 'Crear enlace'));
    ok(await espera(m.getByText('ENLACE LISTO · PARA DOÑA CARMEN')) && await espera(m.getByText(/\/venta\/p\/.{6}…/)), 'el enlace se ve una vez, recortado');
    ok((await q1(`select count(*)::int as n from fogon_enlaces where fogon_id = $1::bigint and para = 'Doña Carmen'`, [V.v])).n === 1, 'y queda en la base');
    await m.screenshot({ path: `${OUT}mano-m.png`, fullPage: true }); await ir(d, `${base}/fogon/${V.v}/mano`); ok(await espera(d.getByText('ENLACES POR PAGAR')), 'y sale por pagar'); await d.screenshot({ path: `${OUT}mano-d.png`, fullPage: true });
    await clic(boton(d, 'Quitar')); ok(await hasta(async () => (await q1(`select count(*)::int as n from fogon_enlaces l join fogon_apartados a on a.id = fogon_actual(l.apartado_id) where l.fogon_id = $1::bigint and a.status = 'held'`, [V.v])).n === 0), '«Quitar» suelta lo apartado');

    await ir(m, `${base}/fogon/${V.v}/avisar`); ok(await espera(m.getByText('TU AVISO')), 'avisar');
    await m.getByRole('textbox', { name: 'TU AVISO' }).fill('Toca el timbre de la puerta de atrás.'); await m.screenshot({ path: `${OUT}avisar-m.png`, fullPage: true }); await ir(d, `${base}/fogon/${V.v}/avisar`); ok(await espera(d.getByText('TU AVISO')), 'avisar en computadora'); await d.screenshot({ path: `${OUT}avisar-d.png`, fullPage: true });
    await clic(boton(m, 'Enviar a 1 persona')); // los dos ya entregados no cuentan
    ok(await hasta(async () => (await q1(`select count(*)::int as n from fogon_avisos where fogon_id = $1::bigint and enviado_at is not null`, [V.v])).n === 1), 'sale a quien sigue esperando');

    console.log('8 · Cambiar la venta con pedidos dentro');
    const W = L('fogon-espera'), cambiar = `${base}/fogon/${V.v}/cambiar`, prod = async () => q1(`select hay, vendido, apartado, off from fogon_productos where id = $1::bigint`, [V.p.Docena]), est2 = async () => (await q1(`select estado from fogones where id = $1::bigint`, [V.v])).estado;
    await ir(m, `${base}/fogon`); await clic(boton(m, 'Cambiar la venta')); ok(await espera(m.getByText('PRODUCTOS · CUÁNTAS HAY EN TOTAL')) && /6 vendidas/.test(await dice(m)), 'dice cuántas hay y cuántas van'); await ir(d, cambiar); ok(await espera(d.getByText('PRODUCTOS · CUÁNTAS HAY EN TOTAL')), 'en computadora'); await foto('cambiar');
    const cuantas = m.getByRole('textbox', { name: /^CUÁNTAS HAY EN TOTAL/ }); await fila(m, 'Docena').getByText('Docena', { exact: true }).click(); await cuantas.fill('3'); await clic(boton(m, 'Guardar cantidades'));
    ok(await espera(m.getByText(/No se puede poner menos/)) && (await prod()).hay === 30, 'menos de lo pedido: no deja y lo dice'); await cuantas.fill('6'); await clic(boton(m, 'Guardar cantidades')); ok(await hasta(async () => (await prod()).hay === 6), 'justo lo pedido, sí');
    const esp = await X.persona('Espera'); await W.anotarseEnEspera(esp, { venta: V.v, linea: { p: V.p.Docena, q: 2 } });
    await ir(m, cambiar); ok(await espera(m.getByText(/1 en espera/)) && /se le ofrece primero/.test(await dice(m)), 'dice quién espera'); await m.screenshot({ path: `${OUT}cambiar-espera-m.png`, fullPage: true });
    for (let i = 0; i < 2; i++) await clic(fila(m, 'Docena').getByRole('button', { name: 'Uno más' })); await clic(boton(m, 'Guardar cantidades')); ok(await hasta(async () => (await prod()).hay === 8) && (await prod()).apartado === 2 && (await W.misEsperas(esp, V.v))[0]?.estado === 'offered', 'al subir, primero a quien esperaba');
    await clic(boton(m, 'Marcar agotado')); ok(await espera(m.getByText('AGOTADO', { exact: true })) && (await prod()).off && (await prod()).hay === 8, 'agotado de un toque, sin tocar la cantidad'); await m.screenshot({ path: `${OUT}cambiar-agotado-m.png`, fullPage: true });
    await clic(boton(m, 'Volver a vender')); ok(await hasta(async () => !(await prod()).off), 'y se vuelve a vender');
    await clic(boton(m, 'Cerrar los pedidos ya')); ok(await espera(m.getByText(/Nadie más podrá pedir/)) && await est2() === 'programada', 'cerrar pide confirmar'); await m.screenshot({ path: `${OUT}cambiar-cerrar-m.png`, fullPage: true });
    await clic(boton(m, 'Sí, cerrar los pedidos')); ok(await espera(boton(m, 'Volver a abrir los pedidos')) && await est2() === 'cerrada', 'cerrada antes de tiempo'); await ir(m, `${base}/fogon`); ok(await espera(boton(m, 'Cambiar la venta')), 'sigue en la lista para volver a abrirla'); await m.screenshot({ path: `${OUT}cambiar-cerrada-m.png`, fullPage: true });
    await clic(boton(m, 'Cambiar la venta')); await clic(boton(m, 'Volver a abrir los pedidos')); ok(await espera(boton(m, 'Cerrar los pedidos ya')) && await est2() === 'programada', 'y se vuelve a abrir');

    await ir(m, `${base}/fogon/${V.v}/cancelar`); ok(await espera(m.getByText('SE DEVUELVE COMPLETO')), 'cancelar dice cuánto vuelve');
    await m.getByText('Otro motivo').click(); ok(await boton(m, 'Cancelar la venta y devolver').isDisabled(), 'con «otro» el texto es obligatorio');
    await m.getByText('Cierre imprevisto').click(); await m.screenshot({ path: `${OUT}cancelar-m.png`, fullPage: true }); await ir(d, `${base}/fogon/${V.v}/cancelar`); ok(await espera(d.getByText('SE DEVUELVE COMPLETO')), 'cancelar en computadora'); await d.screenshot({ path: `${OUT}cancelar-d.png`, fullPage: true });
    await clic(boton(m, 'Cancelar la venta y devolver'));
    ok(await hasta(async () => (await q1(`select estado from fogones where id = $1::bigint`, [V.v])).estado === 'cancelada'), 'cancelada');

    // Sin «Cobros»: la segunda persona (solo «Hoy y pedidos») no ve «Cancelar» y su enlace directo no cancela.
    const V2 = await X.venta(N, { Pan: { hay: 9, cents: 900 } });
    await ir(s, `${base}/fogon`); ok(await espera(s.getByText('PRENDIDO AHORA')) && (await s.getByRole('button', { name: /^Cancelar$/ }).count()) === 0 && await espera(s.getByRole('button', { name: /Pedido a mano/ })), 'sin «Cobros» no sale «Cancelar»');
    await ir(s, `${base}/fogon/${V2.v}/cancelar`); ok(await espera(s.getByText(/lo hace el dueño o quien tiene «Cobros»/)) && (await boton(s, 'Cancelar la venta y devolver').count()) === 0, 'y la dirección directa lo dice, sin botón');
    await ir(m, `${base}/fogon`); ok(await espera(m.getByRole('button', { name: /^Cancelar$/ })), 'el dueño sí lo ve');

    console.log('9 · Pasó su día sin marcar: qué pasó, y cancelar una venta de varios días');
    { const rep = async (...qs) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); for (const [t, v] of qs) await c.query(t, v); await c.query('commit'); } finally { c.release(); } };
      const Z = await X.venta(N, { Docena: { hay: 30, cents: 2000 } }, { dias: 3 }); await rep([`insert into fogon_dias (fogon_id, fecha, desde_min, hasta_min, cada_min, antes_min, city_id) select fogon_id, fecha + 1, desde_min, hasta_min, cada_min, antes_min, city_id from fogon_dias where id = $1::bigint`, [Z.d]]);
      const d2 = (await q1(`select id::text from fogon_dias where fogon_id = $1::bigint and id <> $2::bigint`, [Z.v, Z.d])).id; await db.query(`select fogon_poner_horas($1::bigint)`, [d2]); const h2 = (await q1(`select id::text from fogon_horas where dia_id = $1::bigint order by inicio limit 1`, [d2])).id, zs = [];
      for (const [n, h] of [['Elena', Z.h[0]], ['Fidel', Z.h[1]], ['Gloria', Z.h[1]], ['Hugo', Z.h[2]], ['Ines', h2]]) { const u = await X.persona(n); let r = await F.apartarFogon(u, { venta: Z.v, hora: h, lineas: [{ p: Z.p.Docena, q: 1 }] }); if (!r.ok) throw new Error(JSON.stringify(r)); r = await X.pagar(F, u, r.apartado); if (!r.ok) throw new Error(JSON.stringify(r)); zs.push(r.numero); }
      const viejos = zs.slice(0, 4); await rep([`update operations set scheduled_at = scheduled_at - interval '4 days' where number = any($1)`, [viejos]], [`update operation_encargos set fecha = fecha - 4, prep_from = prep_from - interval '4 days', cancel_until = now() - interval '2 days' where operation_id in (select id from operations where number = any($1))`, [viejos]],
        [`update fogon_dias set fecha = fecha - 4 where id = $1::bigint`, [Z.d]], [`update fogon_horas set inicio = inicio - interval '4 days' where dia_id = $1::bigint`, [Z.d]]);
      const ver = async (n) => q1(`select o.status, o.cancel_reason as r, o.details->>'recogido_con' as con, p.refunded_cents as dev, p.amount_cents as total from operations o join payments p on p.operation_id = o.id where o.number = $1`, [n]), quien = `${base}/fogon/${Z.v}/recoge?dia=${Z.d}`, can = `${base}/fogon/${Z.v}/cancelar`, hoja = m.getByRole('dialog', { name: 'Qué pasó' });
      await ir(s, quien); await clic(fila(s, `#${zs[0]}`).getByRole('button', { name: 'Qué pasó' })); ok(await espera(s.getByText(/Cerrarlo decide qué pasa con el dinero/)) && (await boton(s, 'Se lo entregué').count()) === 0, 'sin «Cobros» se lee, y no se cierra');
      await ir(m, quien); await ir(d, quien); ok(await espera(m.getByText(`#${zs[0]}`)) && (await fila(m, `#${zs[0]}`).getByRole('button', { name: 'Entregado' }).count()) === 0, 'de un día que ya pasó no se pide el código'); await foto('despues-recoge');
      await clic(fila(m, `#${zs[0]}`).getByRole('button', { name: 'Qué pasó' })); ok(await espera(hoja.getByText(/Su día ya pasó y nadie lo marcó/)), 'la hoja pregunta qué pasó'); await m.waitForTimeout(500); await m.screenshot({ path: `${OUT}despues-hoja-m.png` });
      await clic(boton(m, 'Se lo entregué')); ok(await espera(m.getByText(/tiene 7 días para pedir ayuda/)) && (await ver(zs[0])).status === 'confirmed', 'dice qué pasa antes de confirmar'); await m.screenshot({ path: `${OUT}despues-entregue-m.png` }); await clic(boton(m, 'Sí, se lo entregué')); ok(await hasta(async () => (await ver(zs[0])).con === 'negocio') && (await ver(zs[0])).dev === 0, 'entregado, sin devolver');
      await ir(d, `${base}/hoy?det=ped:${zs[1]}`); ok(await espera(boton(d, 'No lo recogió')), 'el pedido que abre el aviso trae las mismas opciones'); await d.waitForTimeout(500); await d.screenshot({ path: `${OUT}despues-hoy-d.png` }); await clic(boton(d, 'No lo recogió')); await clic(boton(d, 'Sí, no lo recogió')); ok(await hasta(async () => (await ver(zs[1])).r === 'no_recogido') && (await ver(zs[1])).dev === 0, 'no recogido, sin devolver');
      await ir(m, can); await ir(d, can); ok(await espera(m.getByText(/2 pedidos de días que ya pasaron siguen sin marcar/)) && await espera(d.getByText('SIN MARCAR', { exact: true })) && (await boton(m, 'Cancelar la venta y devolver').count()) === 0, 'cancelar: primero, qué pasó con lo de días pasados'); await foto('despues-cancelar');
      await clic(m.getByText(new RegExp(`#${zs[2]}`))); await clic(m.getByRole('dialog').getByRole('button', { name: /^Devolver \$/ })); await clic(m.getByRole('dialog').getByText('Cierre imprevisto')); await m.waitForTimeout(400); await m.screenshot({ path: `${OUT}despues-devolver-m.png` }); await clic(m.getByRole('dialog').getByRole('button', { name: /^Devolver \$/ })); ok(await hasta(async () => { const x = await ver(zs[2]); return x.status === 'cancelled' && x.dev === x.total; }), 'devolver uno: vuelve completo');
      await ir(m, can); await clic(m.getByText(new RegExp(`#${zs[3]}`))); await clic(m.getByRole('dialog').getByRole('button', { name: 'Se lo entregué' })); await clic(m.getByRole('dialog').getByRole('button', { name: 'Sí, se lo entregué' })); ok(await espera(boton(m, 'Cancelar la venta y devolver')) && /DE QUÉ DÍAS/.test(await dice(m)) && /1 pedido/i.test(await dice(m)), 'dichos todos, ya se puede cancelar, y dice de qué día vuelve'); await m.screenshot({ path: `${OUT}despues-listo-m.png`, fullPage: true });
      await clic(m.getByText('Cierre imprevisto')); await clic(boton(m, 'Cancelar la venta y devolver')); ok(await hasta(async () => { const x = await ver(zs[4]); return x.status === 'cancelled' && x.dev === x.total; }) && (await ver(zs[3])).dev === 0 && (await ver(zs[0])).dev === 0, 'se devuelve solo el día que faltaba'); }

    console.log('10 · Quien no lleva «Hoy y pedidos», no entra');
    const x = await mk(TEL, SIN.t, 'sin');
    for (const u of [`${base}/fogon`, `${base}/fogon/nuevo`, cocina, recoge]) { await ir(x, u); await x.waitForTimeout(1200); const t = await dice(x); if (/Fogón|QUÉ COCINAR|QUIÉN RECOGE|Ana/.test(t) && !/acceso/i.test(t)) { ok(false, `entró a ${u}: ${t.slice(0, 200)}`); break; } }
    ok(true, 'sin acceso a ninguna de las cuatro');
    await ir(x, `${base}/vendes`); await x.waitForTimeout(2500); ok(!/Vende por adelantado/.test(await dice(x)), 'ni ve la fila en «Lo que vendes»');
    ok(!err.length, `sin errores en el navegador ${err.slice(0, 3).join(' | ')}`);
  } finally {
    if (br) await br.close();
    await db.query(`update businesses set status = 'suspended' where id = $1`, [N]);
  }
});
