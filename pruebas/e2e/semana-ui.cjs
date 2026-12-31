// C-10 (LM; plan docs/diseno/plan/comida-parte-2.md) · Comida por semana en el navegador: la ficha, apuntarse (una persona en teléfono y otra en computadora), el plan con todo lo que se puede hacer, el panel de la
// cocina con sus permisos, y el Super Admin. Escribe ✓ o ✗ por comprobación (_fogon.cjs). Crea sus datos; al terminar apaga su oferta y deja el interruptor como estaba. Uso: node pruebas/e2e/semana-ui.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const NN = require('../lib/negocio-nuevo.cjs');
const X = require('./_fogon.cjs')();
const { ok, db, q1, L } = X;
const OUT = ENT.S + '/cap/', B = ENT.B, FL = 'comida.semana', pausa = (n) => new Promise((r) => setTimeout(r, n));
const vis = async (l, s = 20) => { for (let i = 0; i < s * 4; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await pausa(250); } return null; };
const clic = async (l) => { for (let i = 0; i < 80; i++) { const x = await vis(l, 0.25); if (x && await x.isEnabled()) return x.click(); await pausa(200); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 700)); };
const ir = async (p, ruta) => { for (let i = 0; ; i++) { try { await p.goto(B + ruta, { timeout: 120000 }); return; } catch (e) { if (i > 3) throw e; await pausa(3000); } } };
const foto = async (p, n, full = true) => { await p.waitForTimeout(1200); const v = p.viewportSize(), alto = full ? await p.evaluate(() => document.documentElement.scrollHeight) : 0; if (alto > v.height) { await p.setViewportSize({ width: v.width, height: alto }); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300); }
  await p.screenshot({ path: `${OUT}c10-${n}.png` }); if (alto > v.height) await p.setViewportSize(v); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(w <= 0, `nada se sale de lado (${n}${w > 0 ? `: ${w}` : ''})`); };
const boton = (p, n) => p.getByRole('button', { name: n, exact: true });

X.correr(async () => {
  const antes = await q1(`select enabled, scope, cities from feature_flags where key = $1`, [FL]), T = NN.telLibre(), T2 = NN.telLibre(), equipo = NN.telLibre(), soloMenu = NN.telLibre(), soloPed = NN.telLibre(), nombre = `Sazón Prueba ${X.RUN}`;
  const N = await X.negocio({ nombre }), P = L('semana-panel'), S = L('semana'), C = L('semana-cobro'); let b;
  const quieta = async (q, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(q, v); await c.query('commit'); } finally { c.release(); } };
  const corte = async (s, en) => { await quieta(`update semanas set corte = now() + $2::interval, recoge_de = date_trunc('hour', now()) + interval '3 days', recoge_a = date_trunc('hour', now()) + interval '3 days 4 hours' where id = $1::bigint`, [s, en]); await quieta(`update semana_datos d set contesto_at = d.contesto_at - interval '1 day' where d.cliente_id in (select x.cliente_id from semana_cajas x where x.semana_id = $1::bigint)`, [s]); };
  try {
    await db.query(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = $1`, [FL]);
    await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["09:00","18:00"]]' from generate_series(0, 6) d on conflict do nothing`, [N.id]);
    const telDu = (await q1(`select phone from users where id = $1::uuid`, [N.du])).phone.replace(/^\+1/, '');
    for (const [t, n] of [[equipo, 'Equipo'], [soloMenu, 'Menu'], [soloPed, 'Pedidos']]) await db.query(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'Semana', 'hzl', 'es', true)`, ['+1' + t, n]);
    const uid = async (t) => (await q1(`select id::text from users where phone = $1`, ['+1' + t])).id;
    await db.query(`insert into staff_members (user_id, role, status) values ($1::uuid, 'admin', 'active')`, [await uid(equipo)]); await db.query(`insert into staff_mfa_pruebas (phone, note) values ($1, 'semana-ui') on conflict do nothing`, ['+1' + equipo]);
    await db.query(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2::uuid, 'staff', 'Menu', '{cat}', 'active'), ($1, $3::uuid, 'staff', 'Pedidos', '{ord}', 'active')`, [N.id, await uid(soloMenu), await uid(soloPed)]);
    b = await chromium.launch(); const err = [], movil = { ...devices['iPhone 13'], defaultBrowserType: undefined }, dsk = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
    const mk = async (o, tel, n) => { const c = await b.newContext(o), p = await c.newPage(); await c.addInitScript((x) => localStorage.setItem('tl-modo-v1', JSON.stringify({ [x]: 'pickup' })), N.id); for (let i = 0; ; i++) { try { await NN.entrarComo(p, tel, n ? { nombre: n } : {}); break; } catch (e) { if (i > 3) throw e; await pausa(3000); } } p.on('pageerror', (e) => err.push(`${n ?? tel}: ${e.message}`)); p.uid = await uid(tel); return p; };
    const m = await mk(movil, T, 'Zoraida'), d = await mk(dsk, T2, 'Ramon'), du = await mk(dsk, telDu), dm = await mk(movil, telDu); for (const t of [T, T2]) NN.tarjeta(t);

    console.log('1 · La cocina la arma en su panel');
    await ir(du, `/panel/${N.id}/vendes`); await clic(du.getByText('Comida por semana'));
    await du.waitForURL(/\/semana\/ajustes$/); for (const [k, v] of [['3', '39'], ['5', '60'], ['7', '77']]) await (await vis(du.getByRole('textbox', { name: `${k} PLATOS A LA SEMANA` }))).fill(v); await foto(du, 'ajustes-d'); await clic(boton(du, 'Guardar'));
    // El plan se guarda primero y sus semanas justo después, en otra orden: se espera a las dos cosas; que sean 4 se exige igual.
    let V; for (let i = 0; i < 40 && !((V = await P.semanaPanel(N.id))?.plan && V.semanas.length); i++) await pausa(250); ok(V?.plan?.dias5 === 6000 && V.semanas.length === 4, 'pone sus tres precios y quedan las 4 semanas'); const sem = V.semanas.map((s) => s.id);
    // El menú: el primer plato por la pantalla, los demás por el motor (la misma puerta que usa la pantalla).
    await ir(dm, `/panel/${N.id}/semana/${sem[0]}`); await clic(boton(dm, 'Agregar un plato')); await (await vis(dm.getByRole('textbox', { name: 'NOMBRE', exact: true }))).fill('Pollo guisado'); await foto(dm, 'plato-m'); await clic(boton(dm, 'Guardar'));
    let l1; for (let i = 0; i < 40 && !(l1 = (await P.unaSemana(N.id, sem[0], null)).lista).length; i++) await pausa(250); ok(l1.length === 1, 'agrega un plato desde el teléfono');
    const plato = (n, coc, al = []) => ({ id: null, nombre: { es: n, en: n }, descr: { es: 'Con arroz y habichuelas', en: 'With rice and beans' }, foto: null, alergenos: al, coc });
    const lista = [{ ...plato('Pollo guisado', 2), id: l1[0].id }, plato('Pernil con moro', 2, ['trigo']), plato('Bowl de camarones', 2, ['mariscos']), plato('Pastelón de plátano', 1, ['leche', 'huevo'])];
    { const g = await P.guardarMenu(N.id, N.du, sem[0], lista); if (!g.ok) throw new Error(JSON.stringify(g)); }
    await ir(du, `/panel/${N.id}/semana/${sem[0]}`); await foto(du, 'menu-d'); await clic(boton(du, 'Publicar el menú')); ok(await vis(du.getByText('El menú ya está publicado.')), 'lo publica'); await ir(dm, `/panel/${N.id}/semana/${sem[0]}`); await foto(dm, 'menu-m');
    await ir(du, `/panel/${N.id}/semana/${sem[1]}`); await clic(boton(du, 'Copiar la semana pasada')); ok(await vis(du.getByText('PLATOS · 4')), 'copia la semana pasada'); await clic(boton(du, 'Publicar el menú')); await vis(du.getByText('El menú ya está publicado.'));
    await ir(du, `/panel/${N.id}/semana`); await foto(du, 'vacio-d');

    console.log('2 · Apuntarse');
    for (const [p, s] of [[m, 'm'], [d, 'd']]) { await ir(p, `/n/${N.id}`); if (s === 'm') await clic(p.getByRole('tab', { name: 'Menú' }).or(boton(p, 'Menú'))).catch(() => undefined); const x = await vis(p.locator('[data-comida-semana]')); ok(x, `sale en la ficha aunque el negocio no tenga más menú (${s})`); await x?.scrollIntoViewIfNeeded(); await foto(p, `ficha-${s}`, false); }
    // Toca «+» en los dos primeros platos hasta completar: primero uno y después el otro (el primer toque en uno que ya tiene cantidad solo abre sus botones).
    const escoger = async (p, dias) => { for (const [n, plato] of (await p.getByText(`${dias - 1} DE ${dias}`).count()) ? [[dias, 1]] : [[dias - 2, 0], [dias, 1]]) for (let i = 0; i < 30 && !(await p.getByText(`${n} DE ${dias}`).count()); i++) { await clic(p.locator('[data-toque="agregar"]').nth(plato).locator('[role="button"]').last()); await pausa(200); } };
    const apunta = async (p, s, dias, alergia, escoge) => { await ir(p, `/semana/${N.id}`); await clic(p.getByRole('radio', { name: new RegExp(`^${dias}`) })); if (alergia) await clic(boton(p, alergia)); if (escoge) { await escoger(p, dias); ok(await vis(p.getByText(`${dias} DE ${dias}`)), `escoge ${dias} platos (${s})`); await clic(p.getByRole('button', { name: 'Uno menos' })); ok(await vis(p.getByText(`${dias - 1} DE ${dias}`)), `y quita uno (${s})`); await escoger(p, dias); }
      await foto(p, `escoger-${s}`); await clic(p.getByRole('button', { name: /^Seguir · / })); const cb = await vis(p.getByRole('checkbox')); ok(cb && await cb.getAttribute('aria-checked') === 'false', `la aceptación empieza sin marcar (${s})`); await clic(boton(p, 'Apuntarme')); ok(await vis(p.getByText('Marca que aceptas el cobro de cada semana.')), `y sin marcarla no se apunta (${s})`);
      await cb.click(); await p.getByText('Marca que aceptas el cobro de cada semana.').waitFor({ state: 'hidden', timeout: 9000 }).catch(() => undefined); await foto(p, `apuntarse-${s}`); await clic(boton(p, 'Apuntarme')); await p.waitForURL(/\/semana\/p\/\d+$/, { timeout: 60000 }); return p.url().split('/').pop(); };
    const km = await apunta(m, 'm', 5, null, true), kd = await apunta(d, 'd', 7, 'Leche', false);
    ok((await q1(`select count(*)::int as n from operations where user_id = any($1::uuid[])`, [[m.uid, d.uid]])).n === 0, 'hoy no se cobra nada'); ok(await vis(m.getByText('ESTA SEMANA')), 'llega a su plan'); await foto(m, 'plan-m'); ok(await vis(d.getByText('FALTAN TUS PLATOS')), 'con una alergia que choca, le pide escoger'); await foto(d, 'choca-d');
    await clic(boton(d, 'Escoger mis platos')); await d.waitForURL(/\/menu\/\d+$/); await escoger(d, 7); await foto(d, 'platos-d'); await clic(boton(d, 'Guardar mis platos')); await d.waitForURL(/\/semana\/p\/\d+$/); ok(await vis(d.getByText('ESTA SEMANA')), 'los guarda y vuelve a su plan'); await foto(d, 'plan-d');
    // La cocina contesta la alergia de Ramon: sale en Hoy, y en Comida por semana con sus dos botones.
    ok(await vis(d.getByText('Tu alergia espera la respuesta de la cocina')), 'su plan dice que falta la respuesta de la cocina');
    for (const [p, s] of [[du, 'd'], [dm, 'm']]) { await ir(p, `/panel/${N.id}/hoy`); const f = await vis(p.getByText('Alergias por contestar')); ok(f, `sale en Hoy (${s})`); await foto(p, `hoy-alergia-${s}`); await f.click(); await p.waitForURL(/\/semana$/); ok(await vis(p.getByText(/Alergia: Leche\./)) && await vis(boton(p, 'No puedo')), `la lee y puede contestar (${s})`); await foto(p, `alergia-panel-${s}`); }
    await clic(boton(du, 'Puedo prepararlo así')); await du.getByText(/^ALERGIAS POR CONTESTAR/).waitFor({ state: 'hidden', timeout: 20000 }); ok((await S.miPlan(d.uid, kd)).peticion === 'aceptada', 'dice que puede y deja de esperar'); await ir(d, `/semana/p/${kd}`); ok(await vis(d.getByText('La cocina puede prepararlo con tu alergia')), 'y Ramon lo lee en su plan');
    await ir(m, '/cuenta/pedidos'); ok(await vis(m.getByText(/5 platos a la semana/)), 'su plan sale en Mis pedidos'); await foto(m, 'pedidos-m');

    console.log('3 · Saltar, pausar y el día antes');
    await ir(m, `/semana/p/${km}`); await clic(boton(m, 'Saltar esta semana')); ok(await vis(m.getByText('La saltaste')), 'salta con un toque'); await foto(m, 'saltada-m'); await clic(boton(m, 'Volver a ponerla')); await m.getByText('La saltaste').waitFor({ state: 'hidden', timeout: 20000 }); ok(true, 'y la vuelve a poner');
    // Se acordó de su alergia después de apuntarse: la guarda sin tocar sus platos, y también la quita.
    { const al = async () => (await q1(`select coalesce(alergenos, '{}') as a from semana_datos where cliente_id = $1::bigint`, [km]))?.a.join() ?? '';
      await clic(boton(m, 'Cambiar mis platos')); await m.waitForURL(/\/menu\/\d+$/); await clic(boton(m, 'Leche')); await foto(m, 'alergia-m'); await clic(boton(m, 'Guardar mis platos')); await m.waitForURL(/\/semana\/p\/\d+$/); ok(await al() === 'leche' && (await S.miPlan(m.uid, km)).semanas[0].escogio, 'agrega su alergia después de apuntarse y conserva sus platos');
      await clic(boton(m, 'Cambiar mis platos')); await m.waitForURL(/\/menu\/\d+$/); await clic(boton(m, 'Leche')); await clic(boton(m, 'Guardar mis platos')); await m.waitForURL(/\/semana\/p\/\d+$/); ok(await al() === '', 'y la quita'); }
    await clic(boton(m, 'Pausar')); await foto(m, 'pausar-m'); await clic(boton(m, 'Pausar 3 semanas')); ok(await vis(m.getByText('Seguir ahora')), 'pausa'); await foto(m, 'pausa-m'); await clic(boton(m, 'Seguir ahora')); ok(await vis(m.getByText('ESTA SEMANA')), 'y sigue cuando quiere');
    const cm = (await q1(`select id::text from semana_cajas where cliente_id = $1::bigint and semana_id = $2::bigint`, [km, sem[0]])).id; { const l = await P.unaSemana(N.id, sem[0], null); const r = await S.escoger(m.uid, cm, { [l.lista[0].id]: 3, [l.lista[1].id]: 2 }); if (!r.ok) throw new Error(JSON.stringify(r)); }
    await corte(sem[0], '20 hours'); await C.barrerSemanas(); await ir(m, `/semana/p/${km}`); ok(await vis(m.getByText(/^(HOY|MAÑANA) SE COBRA$/)), 'un día antes se lo dice con el monto'); await foto(m, 'aviso-m');
    await ir(du, `/panel/${N.id}/semana`); ok(await vis(du.getByText('SE COBRAN')) && await vis(du.getByText(/^Zoraida/)), 'la cocina ve cuántos van y quién está apuntado'); await foto(du, 'panel-d'); await ir(dm, `/panel/${N.id}/semana`); await foto(dm, 'panel-m');
    await ir(dm, `/panel/${N.id}/semana/${sem[0]}/no`); await foto(dm, 'nococina-m');

    console.log('4 · El cobro');
    await L('semana').cambiarTarjeta(d.uid, kd, (await (async () => { const pm = `pm_sim_visa_0002_${X.RUN}`; await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated) values ($1::uuid, $2, 'visa', '0002', '12/30', false, 'active', true)`, [d.uid, pm]); return pm; })()));
    await corte(sem[0], '-1 minute'); await C.barrerSemanas(); await C.barrerSemanas(); await ir(m, `/semana/p/${km}`); ok(await vis(m.getByText('PAGADA')), 'pagada'); await foto(m, 'pagada-m'); await clic(boton(m, 'Ver el pedido')); await m.waitForURL(/\/pedido\//); ok(await vis(m.getByText(/c[oó]digo/i)), 'su pedido enseña el código para recoger'); await foto(m, 'pedido-m');
    await ir(d, `/semana/p/${kd}`); ok(await vis(d.getByText('Tu tarjeta no pasó')), 'a quien no le pasó, se lo dice y cuándo se prueba otra vez'); await foto(d, 'nopaso-d');
    await ir(du, `/panel/${N.id}/semana/${sem[0]}`); ok(await vis(du.getByText('Qué cocinar')) && await vis(du.getByText('5 PLATOS', { exact: true })) && await vis(du.getByText(/^Falta 1 pago/)), 'la cocina ve qué cocinar: solo lo pagado'); await foto(du, 'cocinar-d'); await ir(dm, `/panel/${N.id}/semana/${sem[0]}`); await foto(dm, 'cocinar-m');

    console.log('5 · Quien solo lleva el menú');
    const sm = await mk(dsk, soloMenu); await ir(sm, `/panel/${N.id}/semana/ajustes`); ok(await vis(sm.getByText('EL MENÚ DE CADA SEMANA')), 'entra a los ajustes y al menú de cada semana'); await foto(sm, 'solomenu-d'); ok(!(await sm.content()).includes('Zoraida'), 'sin nombres de nadie');
    await ir(sm, `/panel/${N.id}/semana/ajustes/${sem[1]}`); ok(await vis(sm.getByText('PLATOS · 4')) && !(await vis(boton(sm, 'Saltar esta semana'), 1)), 'edita los platos; no salta la semana'); await ir(sm, `/panel/${N.id}/semana/ajustes/${sem[0]}`); { const h = await sm.content(); ok(!h.includes('Zoraida') && !h.includes('Qué cocinar'), 'una ya cobrada, con sus nombres, no se le abre'); }
    await ir(sm, `/panel/${N.id}/semana/${sem[0]}`); ok(!(await sm.content()).includes('Zoraida'), 'ni por la otra dirección');
    const otro = await b.newContext(dsk), an = await otro.newPage(); await an.goto(`${B}/semana/p/${km}`); ok(/entrar/.test(an.url()), 'sin sesión, un plan no se abre'); await ir(d, `/semana/p/${km}`); ok(!(await d.content()).includes('ESTA SEMANA'), 'ni el de otra persona');

    const sp = await mk(movil, soloPed); await ir(sp, `/panel/${N.id}/semana/${sem[0]}`); { const h = await sp.locator('main').innerText(); ok(/Zoraida/.test(h) && !/Falta 1 pago/.test(h), 'quien lleva los pedidos ve a quién entregar, sin lo de los pagos'); }
    await ir(sp, `/panel/${N.id}/semana/${sem[0]}/no`); const dv = await vis(boton(sp, 'Devolver y avisar')); ok(dv && await dv.isDisabled() && await vis(sp.getByText(/Aquí hay dinero de por medio/)), 'pero no devuelve una semana cobrada: le dice quién puede'); await foto(sp, 'sincobros-m');

    console.log('6 · El Super Admin');
    const ad = await mk(dsk, equipo), am = await mk(movil, equipo), url = `/admin/negocios/${N.id}?tab=vende`; await ir(ad, url); const pl = await vis(ad.getByText(`Plan de 5 platos · #S-${km}`)); ok(pl && !/Zoraida|Ramon|leche/i.test(await ad.locator('main').innerText().catch(() => '')), 've las semanas y los planes, sin nombres ni alergias'); await pl?.scrollIntoViewIfNeeded(); await foto(ad, 'admin-d', false); await ir(am, url); await (await vis(am.getByText(`Plan de 5 platos · #S-${km}`)))?.scrollIntoViewIfNeeded(); await foto(am, 'admin-m', false);
    await pl.click(); ok(await vis(ad.getByText('ACEPTÓ EL COBRO')), 'abre un plan'); await foto(ad, 'admin-plan-d'); await clic(boton(ad, 'Devolver una semana')); await (await vis(ad.getByRole('textbox').last())).fill('Lo pidió la persona por Soporte'); await foto(ad, 'admin-devolver-d', false); await clic(boton(ad, 'Devolver'));
    const st = async () => (await q1(`select o.status as s from semana_cajas x join operations o on o.id = x.operation_id where x.id = $1::bigint`, [cm])).s; for (let i = 0; i < 60 && (await st()) !== 'cancelled'; i++) await pausa(250); ok(await st() === 'cancelled', 'devuelve la semana con su motivo'); await ir(m, `/semana/p/${km}`); ok(await vis(m.getByText(/^Te devolvimos/)) && !(await vis(m.getByText(/no puede cocinar/), 1)), 'y la persona lo ve en su plan'); await foto(m, 'devuelta-m');

    console.log('7 · Terminar');
    await ir(m, `/semana/p/${km}`); await clic(boton(m, 'Terminar')); await foto(m, 'terminar-m'); await clic(boton(m, 'Sí, terminar')); ok(await vis(m.getByText('Ya no se te cobra más')), 'termina con un toque y su confirmación'); await foto(m, 'terminado-m'); ok((await q1(`select estado from semana_clientes where id = $1::bigint`, [km])).estado === 'terminado', 'queda terminado');
    await d.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await ir(d, `/semana/p/${kd}`); await foto(d, 'plan-en-d');
    ok(!err.length, `sin errores en las páginas (${err.join(' | ').slice(0, 300)})`);
  } finally {
    await b?.close(); const plan = (await P.semanaPanel(N.id).catch(() => null))?.plan; if (plan) await P.dejarDeOfrecer(N.id, N.du).catch(() => undefined); await db.query(`update businesses set status = 'suspended' where id = $1`, [N.id]);
    await db.query(`update staff_members set status = 'removed' where user_id = (select id from users where phone = $1)`, ['+1' + equipo]).catch(() => undefined);
    await db.query(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [FL, antes.enabled, antes.scope, antes.cities]);
  }
});
