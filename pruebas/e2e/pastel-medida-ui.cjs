// C-7c (LK; plan docs/diseno/plan/comida-parte-2.md) · Un pastel a la medida en el navegador: la sección de la ficha, pedir precio (una persona en teléfono y otra en computadora), ponerlo desde el panel, aprobar y pagar
// con dos toques, recoger con su código, «No puedo hacerlo», lo vencido, y cerrar uno desde el Super Admin. Escribe ✓ o ✗ por comprobación (_fogon.cjs). Crea sus datos; al terminar apaga sus pasteles y deja el
// interruptor como estaba. Uso: node pruebas/e2e/pastel-medida-ui.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const NN = require('../lib/negocio-nuevo.cjs');
const X = require('./_fogon.cjs')();
const { ok, db, q1, L } = X;
const OUT = ENT.S + '/cap/', B = ENT.B, FL = 'comida.pastel_medida', pausa = (n) => new Promise((r) => setTimeout(r, n));
const vis = async (l, s = 20) => { for (let i = 0; i < s * 4; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await pausa(250); } return null; };
const clic = async (l) => { for (let i = 0; i < 80; i++) { const x = await vis(l, 0.25); if (x && await x.isEnabled()) return x.click(); await pausa(200); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 700)); };
const ir = async (p, ruta) => { for (let i = 0; ; i++) { try { await p.goto(B + ruta, { timeout: 120000 }); return; } catch (e) { if (i > 3) throw e; await pausa(3000); } } };
const foto = async (p, n, full = true) => { await p.getByText('Elige el sabor.').waitFor({ state: 'hidden', timeout: 9000 }).catch(() => undefined); await p.waitForTimeout(900); const v = p.viewportSize(), alto = full ? await p.evaluate(() => document.documentElement.scrollHeight) : 0; if (alto > v.height) { await p.setViewportSize({ width: v.width, height: alto }); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300); }
  await p.screenshot({ path: `${OUT}c7-${n}.png` }); if (alto > v.height) await p.setViewportSize(v); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(w <= 0, `nada se sale de lado (${n}${w > 0 ? `: ${w}` : ''})`); };
const boton = (p, n) => p.getByRole('button', { name: n, exact: true });

X.correr(async () => {
  const antes = await q1(`select enabled, scope, cities from feature_flags where key = $1`, [FL]), T = NN.telLibre(), equipo = NN.telLibre();
  const N = await X.negocio({ nombre: `Dulce Prueba ${X.RUN}` }), O = await X.negocio({ nombre: `Horno Prueba ${X.RUN}` }), P = L('medida-panel'), M = L('medida'); let b;
  try {
    await db.query(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = $1`, [FL]);
    for (const x of [N, O]) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["09:00","18:00"]]' from generate_series(0, 6) d on conflict do nothing`, [x.id]);
    const base = { nombre: { es: 'Pastel de cumpleaños', en: 'Birthday cake' }, desde: 4500, clase: 'comida_preparada', sabores: ['Vainilla', 'Chocolate', 'Tres leches'], rellenos: ['Fresa', 'Dulce de leche'], min: 10, max: 60, lead: 3, cap: 2, fotos: [], activo: true };
    const pas = {}; for (const x of [N, O]) { const r = await P.guardarPastel(x.id, x.du, null, base); if (!r.ok) throw new Error(JSON.stringify(r)); pas[x.id] = r.id; }
    // Una foto de las portadas de To'Latino, solo para verla en la pantalla (subir y poner una de verdad: pastel-medida.cjs).
    const F = require('fs').readdirSync(require('path').join(__dirname, '../../apps/web/public/paginas')).find((x) => x.startsWith('food-dulces-decoracion-de-pasteles'));
    await db.query(`with f as (insert into media (owner_kind, owner_id, url) values ('item', 'pastel:' || $1::text, $2) returning id) insert into medida_pastel_fotos (pastel_id, media_id) select $1::bigint, id from f`, [pas[N.id], `/paginas/${F}`]);
    const telDu = (await q1(`select phone from users where id = $1::uuid`, [N.du])).phone.replace(/^\+1/, '');
    { const id = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Equipo', 'Pastel', 'hzl', 'es', true) returning id::text`, ['+1' + equipo])).id;
      await db.query(`insert into staff_members (user_id, role, status) values ($1::uuid, 'admin', 'active')`, [id]); await db.query(`insert into staff_mfa_pruebas (phone, note) values ($1, 'pastel-medida-ui') on conflict do nothing`, ['+1' + equipo]); }
    b = await chromium.launch(); const err = [], movil = { ...devices['iPhone 13'], defaultBrowserType: undefined }, dsk = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
    const mk = async (o, tel, n) => { const c = await b.newContext(o); await c.addInitScript((x) => localStorage.setItem('tl-modo-v1', JSON.stringify({ [x]: 'pickup' })), N.id); const p = await c.newPage(); for (let i = 0; ; i++) { try { await NN.entrarComo(p, tel, n ? { nombre: n } : {}); break; } catch (e) { if (i > 3) throw e; await pausa(3000); } } p.on('pageerror', (e) => err.push(`${n ?? tel}: ${e.message}`)); p.uid = (await q1(`select id::text from users where phone = $1`, [`+1${tel}`])).id; return p; };
    const t2 = NN.telLibre(), m = await mk(movil, T, 'Zoraida'), d = await mk(dsk, t2, 'Ramon'), du = await mk(dsk, telDu), dm = await mk(movil, telDu); for (const t of [T, t2]) NN.tarjeta(t);

    console.log('1 · La ficha y pedir precio');
    for (const [p, s] of [[m, 'm'], [d, 'd']]) { await ir(p, `/n/${N.id}`); if (s === 'm') await clic(p.getByRole('tab', { name: 'Menú' }).or(boton(p, 'Menú'))).catch(() => undefined); ok(await vis(p.getByText('Pasteles a la medida')), `la sección sale aunque el negocio no tenga platos (${s})`); await (await vis(p.getByText('Pasteles a la medida')))?.scrollIntoViewIfNeeded(); await foto(p, `ficha-${s}`, false); }
    const pide = async (p, s, idea, extra) => { await ir(p, `/pastel/${pas[N.id]}`); for (let i = 0; i < 3; i++) await clic(p.getByRole('button', { name: 'Más porciones' }));
      await clic(boton(p, 'Pedir precio')); ok(await vis(p.getByText('Elige el sabor.')), `sin sabor no se manda (${s})`); await clic(boton(p, 'Vainilla')); await clic(boton(p, 'Fresa')); await (await vis(p.getByRole('textbox', { name: 'Cuenta tu idea' }))).fill(idea); if (extra) await extra();
      const v = await p.locator('[data-screen-label]').count(); void v; const dia = p.getByRole('radio').or(p.getByRole('button')).filter({ hasText: /^(DOM|LUN|MAR|MIÉ|JUE|VIE|SÁB)/ }); const x = await vis(dia); await (await dia.nth(Math.min(4, (await dia.count()) - 1))).click().catch(() => x.click()); await clic(p.getByText(/^1?\d:\d\d (AM|PM)$/).first()); await foto(p, `pedir-${s}`);
      await clic(boton(p, 'Pedir precio')); await p.waitForURL(/\/pastel\/p\//, { timeout: 60000 }); return p.url().split('/').pop(); };
    const im = await pide(m, 'm', 'De Encanto, con mariposas amarillas', async () => { await clic(boton(m, 'Nueces')); });
    ok(await vis(m.getByText(/ya tiene tu idea/)), 'queda esperando el precio'); await foto(m, 'espera-m');
    const id2 = await pide(d, 'd', 'Dos pisos, azul y blanco'); ok(await vis(d.getByText(/ya tiene tu idea/)), 'en computadora también'); await foto(d, 'espera-d');
    ok((await q1(`select alergenos from medida_datos where medida_id = $1::uuid`, [im])).alergenos.join() === 'nueces', 'la alergia que marcó va en el pedido'); await ir(d, `/pastel/p/${im}`); ok(!(await d.content()).includes('Encanto'), 'otra persona con el enlace no ve nada');

    console.log('2 · El panel del negocio');
    for (const [p, s] of [[du, 'd'], [dm, 'm']]) { await ir(p, `/panel/${N.id}/hoy`); const h = await vis(p.getByText('Pasteles por cotizar')); ok(h && /esperan? tu precio/.test(await p.locator('main, body').first().innerText()), `lo que espera precio sale en Hoy (${s})`); await foto(p, `panel-hoy-pastel-${s}`); await h.click(); await p.waitForURL(/\/pasteles$/); await ir(p, `/panel/${N.id}/pasteles`); ok(await vis(p.getByText('Zoraida')), `los que esperan precio (${s})`); await foto(p, `panel-lista-${s}`); await ir(p, `/panel/${N.id}/pasteles/${im}`); ok(await vis(p.getByText(/De Encanto/)) && await vis(p.getByText(/Nueces|nueces/)), `la idea y la alergia (${s})`); await foto(p, `panel-uno-${s}`); }
    for (const [p, s] of [[du, 'd'], [dm, 'm']]) { await ir(p, `/panel/${N.id}/pasteles/ajustes`); ok(await vis(p.getByText('Pastel de cumpleaños')), `los ajustes (${s})`); await foto(p, `panel-ajustes-${s}`); await ir(p, `/panel/${N.id}/pasteles/ajustes/${pas[N.id]}`); ok(await vis(p.getByText('Porciones, mínimo')), `un pastel (${s})`); await foto(p, `panel-pastel-${s}`); }
    // Quien lleva solo el menú llega a los ajustes y no lee pedidos; quien lleva solo los pedidos, al revés.
    for (const parte of ['cat', 'ord']) { const u = await X.persona(parte === 'cat' ? 'Menu' : 'Pedidos'); await db.query(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) values ($1, $2::uuid, 'staff', 'active', $3, $4)`, [N.id, u, parte, [parte]]);
      const p = await mk(movil, (await q1(`select phone from users where id = $1::uuid`, [u])).phone.replace(/^\+1/, '')), S = async () => p.content();
      await ir(p, `/panel/${N.id}/pasteles/ajustes`);
      if (parte === 'cat') { ok(await vis(p.getByText('Pastel de cumpleaños')) && !/Zoraida|Encanto/.test(await S()), 'solo el menú: ve los ajustes y ningún pedido'); await ir(p, `/panel/${N.id}/vendes`); const f = await vis(p.getByText('Pasteles a la medida', { exact: true })); ok(f && !/Zoraida|esperan? tu precio/.test(await S()), 'y su entrada, sin cuántos esperan'); await clic(p.getByText('Pasteles a la medida', { exact: true })); ok(await p.waitForURL(/\/pasteles\/ajustes$/, { timeout: 30000 }).then(() => true, () => false), 'que lleva a los ajustes');
        await ir(p, `/panel/${N.id}/pasteles`); ok(!/Zoraida|Encanto/.test(await S()), 'los pedidos no los abre'); await ir(p, `/panel/${N.id}/pasteles/${im}`); ok(!/Zoraida|Encanto/.test(await S()), 'ni uno con su enlace'); }
      else { ok(await vis(p.getByText('Zoraida')) && /\/pasteles$/.test(p.url()), 'solo los pedidos: los ajustes lo llevan a su lista'); }
      await p.context().close(); }
    await ir(du, `/panel/${N.id}/pasteles/${im}`); const caja = await vis(du.getByRole('textbox', { name: /PRECIO/ }).or(du.locator('input[inputmode=decimal]'))); await caja.fill('85'); await (await vis(du.locator('textarea'))).fill('Dos pisos, relleno de fresa'); await foto(du, 'panel-precio-d');
    await clic(boton(du, 'Mandar precio')); for (let i = 0; i < 40 && (await q1(`select estado from medidas where id = $1::uuid`, [im])).estado !== 'precio'; i++) await pausa(250); ok((await q1(`select cents from medida_precio_vigente($1::uuid)`, [im]))?.cents === 8500, 'el precio sale del panel: $85');

    console.log('3 · Aprobar y pagar');
    await ir(m, `/pastel/p/${im}`); ok(await vis(m.getByText('$85', { exact: true })) && await vis(m.getByText(/Dos pisos/)), 'la persona ve el precio y qué incluye'); await foto(m, 'precio-m'); await clic(boton(m, 'Aprobar y pagar')); await m.waitForURL(/\/pagar$/, { timeout: 60000 });
    const pagar = m.getByRole('button', { name: /^(Pagar|Finalizar pedido)/ }); ok(await vis(pagar), 'la pantalla de pago'); await foto(m, 'pagar-m'); { const x = await vis(pagar); await Promise.all([x.click(), x.click().catch(() => undefined)]); } await m.waitForURL(/\/pedido\//, { timeout: 60000 }).catch(() => undefined);
    const op = await q1(`select o.id::text, o.number, o.total_cents, k.cliente from operations o join medidas x on x.operation_id = o.id left join delivery_codes k on k.operation_id = o.id where x.id = $1::uuid`, [im]); ok(op && m.url().includes(op.number), `dos toques, un pedido (${m.url()})`);
    ok((await q1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.user_id = $1::uuid`, [m.uid])).n === 1, 'y un cobro'); ok(await vis(m.getByText(op.cliente)), 'Tu pedido enseña su código para recoger'); await foto(m, 'pedido-m');
    await ir(m, '/cuenta/pedidos'); await foto(m, 'mis-pedidos-m');
    { const v = await P.ponerPrecio(N.id, N.du, id2, { version: 1, cents: 12000, incluye: 'Dos pisos en azul y blanco' }); ok(v.ok, 'el otro también tiene precio'); } await ir(d, `/pastel/p/${id2}`); ok(await vis(d.getByText('$120', { exact: true })), 'en computadora'); await foto(d, 'precio-d'); await ir(d, `/pastel/p/${id2}/pagar`); ok(await vis(d.getByRole('button', { name: /^(Pagar|Finalizar pedido)/ })), 'el pago en computadora'); await foto(d, 'pagar-d'); await ir(d, '/cuenta/pedidos'); ok(await vis(d.getByText('Pasteles a la medida')), 'en Mis pedidos salen los que siguen abiertos'); await foto(d, 'mis-pedidos-d');

    console.log('4 · Entregarlo, y lo que no se pudo');
    const quieta = async (q, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(q, v); await c.query('commit'); } finally { c.release(); } };
    await quieta(`update operation_encargos set fecha = (now() at time zone 'America/New_York')::date, prep_from = now() - interval '3 hours', cancel_until = now() - interval '4 hours' where operation_id = $1::bigint`, [op.id]); await quieta(`update operations set scheduled_at = now() + interval '1 hour', stage = 'ready' where id = $1::bigint`, [op.id]);
    await ir(du, `/panel/${N.id}/hoy?det=ped:${op.number}`); const cod = await vis(du.getByRole('textbox', { name: 'CÓDIGO DE RECOGIDA (4 CIFRAS)' })); ok(cod, 'al entregar, el panel pide el código'); ok(!(await du.content()).includes(`>${op.cliente}<`), 'y no lo enseña'); await foto(du, 'panel-entregar-d'); if (cod) { await cod.fill(op.cliente); await clic(boton(du, 'Entregado')); for (let i = 0; i < 40 && (await q1(`select status from operations where id = $1::bigint`, [op.id])).status !== 'done'; i++) await pausa(250); }
    ok((await q1(`select status from operations where id = $1::bigint`, [op.id])).status === 'done', 'con el código queda entregado');
    await P.noPuedo(N.id, id2, { version: 1, motivo: 'diseno', mensaje: 'No hago figuras de azúcar' }); await ir(d, `/pastel/p/${id2}`); ok(await vis(boton(d, 'Ver otras reposterías')) && !(await vis(boton(d, 'Escoger otra fecha'), 1)), 'si es el diseño, lo principal es ver otras; no otra fecha'); await foto(d, 'no-d'); await clic(boton(d, 'Ver otras reposterías')); ok(await vis(d.getByText(`Horno Prueba ${X.RUN}`)) && !(await vis(d.getByText(`Dulce Prueba ${X.RUN}`), 1)), 'salen las otras, no la misma'); await foto(d, 'otras-d');
    const h = (await M.hojaPastel(pas[N.id])).h, dd = h.dias.pickup.filter((x) => !x.lleno && x.horas.length)[6], nuevo = async () => { const r = await M.pedirPrecio(m.uid, { pastel: pas[N.id], clave: require('crypto').randomUUID(), porciones: 20, sabor: 0, relleno: 0, idea: 'Sencillo, con flores', fotos: [], modo: 'pickup', fecha: dd.fecha, hora: dd.horas[1] }); if (!r.ok) throw new Error(JSON.stringify(r)); return r.id; };
    const i3 = await nuevo(); await P.ponerPrecio(N.id, N.du, i3, { version: 1, cents: 6000 }); await quieta(`update medida_precios set vale_hasta = now() - interval '1 hour' where medida_id = $1::uuid`, [i3]); await ir(m, `/pastel/p/${i3}`); ok(await vis(m.getByText('Este precio ya no vale')), 'el precio vencido se dice'); await foto(m, 'vencido-m'); await clic(boton(m, 'Pedir precio otra vez')); ok(await vis(m.getByText(/ya tiene tu idea/)), 'y se pide otra vez con un toque');

    console.log('5 · El Super Admin');
    const ad = await mk(dsk, equipo), am = await mk(movil, equipo), url = `/admin/negocios/${N.id}?tab=vende`; await ir(ad, url); const lista = await vis(ad.getByText(/^PEDIDOS DE PRECIO · /)); ok(lista && !/Encanto|Zoraida|flores/.test(await ad.locator('main').innerText().catch(() => '')), 've los pedidos de precio; no quién ni la idea'); await lista?.scrollIntoViewIfNeeded(); await foto(ad, 'admin-d', false);
    await ir(am, url); await (await vis(am.getByText(/^PEDIDOS DE PRECIO · /)))?.scrollIntoViewIfNeeded(); await foto(am, 'admin-m', false);
    await clic(boton(ad, 'Cerrar')); await (await vis(ad.getByRole('textbox').last())).fill('Lo pidió la persona por Soporte'); await foto(ad, 'admin-cerrar-d', false); await clic(boton(ad, 'Cerrar el pedido de precio')); for (let i = 0; i < 40 && (await q1(`select estado from medidas where id = $1::uuid`, [i3])).estado !== 'cerrada'; i++) await pausa(250);
    ok((await q1(`select estado from medidas where id = $1::uuid`, [i3])).estado === 'cerrada', 'lo cierra con su motivo'); await ir(m, `/pastel/p/${i3}`); ok(await vis(m.getByText('Lo pidió la persona por Soporte')), 'la persona lee el motivo'); await foto(m, 'cerrado-m');
    ok(!err.length, `sin errores en las páginas (${err.join(' | ').slice(0, 300)})`);
  } finally {
    await b?.close(); await db.query(`update medida_pasteles set activo = false where business_id = any($1::text[]) and activo`, [[N.id, O.id]]); await db.query(`update businesses set status = 'suspended' where id = any($1::text[])`, [[N.id, O.id]]);
    await db.query(`update staff_members set status = 'removed' where user_id = (select id from users where phone = $1)`, ['+1' + equipo]).catch(() => undefined);
    await db.query(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [FL, antes.enabled, antes.scope, antes.cities]);
  }
});
