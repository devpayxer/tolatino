// Panel nuevo (panel.limpio) · Clientes (lista y ficha con su nota), Cobros › Cierre del día e Informes y «Ver el cierre de hoy», con un restaurante de OTRO estado y otra zona horaria (Illinois,
// America/Chicago). Con la dueña, quien lleva «Clientes» sin «Hoy y pedidos», quien no la lleva, y con el interruptor de la ciudad apagado. Teléfono (ES) y computadora (EN).
// Uso: node pruebas/correr.mjs comida-clientes-cierre-panel-ui · Capturas en <salida>/cap/clientes-*.png y cierre-panel-*.png
const ENT = require('../lib/entorno.cjs'), path = require('path'), { chromium, devices } = require('playwright');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const U = ENT.B, CAP = path.join(ENT.S, 'cap') + path.sep, CIUDAD = 'prueba-il', TZ = 'America/Chicago';
const FL = ['panel.limpio', 'comida.clientes', 'comida.cierre', 'comida.informes'];
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const vis = (p, t) => p.getByText(t).locator('visible=true').first(), boton = (p, n) => p.getByRole('button', { name: n, exact: true }).locator('visible=true').first();
const hasta = async (f, m) => { for (let k = 0; k < 75; k++) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 200)); } throw new Error(m); };
const texto = async (pg) => (await pg.locator('main').first().innerText()).replace(/\s+/g, ' ');
(async () => {
  let br, K; const err = [];
  try {
    K = await require('../lib/comida-local.cjs')('clpanel', 'Cocina de Chicago', FL);
    const { B, DU, q, q1, persona, flag, pide, mueve } = K;
    for (const f of FL.slice(1)) await flag(f, ['hzl', CIUDAD]);
    await q(`update feature_flags set enabled = true, scope = 'all' where key = 'panel.limpio'`);
    await q(`insert into cities select (jsonb_populate_record(null::cities, to_jsonb(c) || jsonb_build_object('id', $1::text, 'name', 'Prueba IL', 'state', 'IL', 'status', 'on', 'timezone', $2::text, 'zips', '{}'::text[]))).* from cities c where c.id = 'hzl'
      on conflict (id) do update set status = 'on', timezone = excluded.timezone`, [CIUDAD, TZ]);
    const T = await K.plato('Taco', 'Taco', 500);
    const ana = await persona('Anaconda'); await q(`update users set last_name = 'Secreta' where id = $1`, [ana]);
    const p = await pide(ana, [{ item: T, ch: {}, q: 3 }]); if (!p.ok) throw new Error(JSON.stringify(p));
    const op = (await q1(`select id::text from operations where number = $1`, [p.numero])).id;
    await mueve(op, `update operations set status = 'done', stage = 'picked_up', confirmed_at = now(), done_at = now() where id = $1::bigint`);
    await mueve(op, `update operations set city_id = $2 where id = $1::bigint`, [CIUDAD]);
    await q(`update businesses set city_id = $2, address = '12 W Madison St, Chicago, IL 60602', geo = st_geogfromtext('POINT(-87.6298 41.8781)') where id = $1`, [B, CIUDAD]);
    const miembro = async (n, partes) => { const u = await persona(n); await q(`insert into business_members (business_id, user_id, kind, status, display_name, phone, panel_access, show_on_page) select $1, id, 'staff', 'active', $3, phone, $4::text[], false from users where id = $2::uuid`, [B, u, n, partes]); return u; };
    const conCli = await miembro('Clara', ['cli']), sinCli = await miembro('Oscar', ['ord']);
    const telDe = async (u) => (await q1(`select phone from users where id = $1`, [u])).phone, telAna = await telDe(ana);

    br = await chromium.launch();
    const abre = async (u, movil, lang) => { const tel = await telDe(u), c = await br.newContext(movil ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }); await c.addCookies([{ name: 'tl_lang', value: lang, url: U }]);
      const pg = await c.newPage(); pg.on('pageerror', (e) => err.push(e.message)); await pg.goto(`${U}/entrar`); await q('delete from otp_codes where phone = $1', [tel]);
      const t = tel.replace(/^\+1/, ''), a = await api(pg, '/api/cuenta/codigo', { telefono: t }); await api(pg, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); return pg; };
    const foto = async (pg, n) => { await pg.waitForTimeout(400); await pg.screenshot({ path: `${CAP}${n}.png` }); };
    const tel1 = await abre(DU, true, 'es'), comp = await abre(DU, false, 'en'), P = `${U}/panel/${B}`;

    console.log('Clientes'); await tel1.goto(`${P}/clientes`); await vis(tel1, 'Anaconda S.').waitFor(); let t = await texto(tel1);
    ok(/1 pedido, \$[\d.,]+\. El último, hoy\./.test(t) && !t.includes('Secreta') && !t.includes(telAna.slice(-7)), 'la lista: nombre corto, cuánto y cuándo; sin apellido ni teléfono', t); await foto(tel1, 'clientes-lista-tel');
    await tel1.getByPlaceholder('Buscar por nombre').fill('Zoila'); await vis(tel1, 'Nadie con «Zoila»').waitFor(); ok(!tel1.url().includes('Zoila'), 'la búsqueda no va a la dirección'); await tel1.getByPlaceholder('Buscar por nombre').fill(''); await vis(tel1, 'Anaconda S.').waitFor();
    await vis(tel1, 'Anaconda S.').click(); await vis(tel1, 'Lo que más pide').waitFor(); await tel1.getByLabel('Nota para tu equipo').fill('x'.repeat(301)); await vis(tel1, 'La nota va hasta 300 letras.').waitFor(); ok(await boton(tel1, 'Guardar nota').isDisabled(), 'una nota de 301 letras no se guarda');
    await tel1.getByLabel('Nota para tu equipo').fill('Bien crujiente'); await boton(tel1, 'Guardar nota').click(); await hasta(async () => (await q(`select 1 from cliente_notas where business_id = $1 and nota = 'Bien crujiente'`, [B])).length, 'no guardó la nota'); ok(true, 'la nota se guarda'); await foto(tel1, 'clientes-ficha-tel'); await boton(tel1, 'Cerrar').click(); await vis(tel1, /Con nota\./).waitFor(); ok(true, 'la lista dice «Con nota.»');
    await comp.goto(`${P}/clientes`); await vis(comp, 'Anaconda S.').click(); await vis(comp, 'Latest orders').waitFor(); ok(true, 'computadora, en inglés'); await foto(comp, 'clientes-ficha-comp');
    await tel1.goto(`${P}/clientes?t=ped`); await vis(tel1, 'Todo lo que tus clientes te piden, en un solo lugar. Cada uno abre su detalle.').waitFor(); ok(await tel1.getByRole('tab', { name: 'Clientes' }).count() > 0, 'las solicitudes de siempre siguen, con la vuelta a las fichas');

    console.log('«Clientes» sin «Hoy y pedidos»'); const cl = await abre(conCli, true, 'es'); await cl.goto(`${P}`); await cl.waitForURL(/\/clientes$/); await vis(cl, 'Anaconda S.').waitFor(); ok(true, 'entra a sus fichas');
    ok(!(await cl.getByRole('tab', { name: /Pedidos/ }).count()) && !(await cl.getByRole('tab', { name: /Reservaciones/ }).count()), 'no ve las solicitudes');
    await cl.goto(`${P}/clientes?t=ped`); await cl.waitForTimeout(900); ok(!(await texto(cl)).includes(`#${p.numero}`), 'pidiendo la otra pestaña a mano tampoco'); await foto(cl, 'clientes-solo-cli-tel');
    await cl.goto(`${P}/cobros/cierre`); await cl.waitForTimeout(900); ok(!(await cl.getByText('A qué hora empieza tu día').count()), 'sin «Cobros» no abre el cierre');
    console.log('Sin «Clientes»'); const os = await abre(sinCli, true, 'es'); await os.goto(`${P}/clientes`); await os.waitForTimeout(900); ok(!(await os.getByPlaceholder('Buscar por nombre', { exact: true }).count()) && !(await os.getByRole('tab', { name: 'Clientes' }).count()), 'quien solo lleva pedidos ve sus solicitudes, no las fichas');
    await os.goto(`${P}/hoy`); await os.waitForTimeout(900); ok(!(await os.getByRole('button', { name: 'Ver el cierre de hoy' }).count()), 'ni «Ver el cierre de hoy»');

    console.log('Cierre del día'); await tel1.goto(`${P}/hoy`); await boton(tel1, 'Ver el cierre de hoy').click(); await tel1.waitForURL(/cobros\/cierre/); await vis(tel1, 'Tu día sigue abierto. Esto cambia con cada pedido.').waitFor(); t = await texto(tel1);
    const dia = new Intl.DateTimeFormat('es-US', { timeZone: TZ, day: 'numeric' }).format(new Date(Date.now() - 4 * 3600e3));
    ok(/1 pedido entregado\./.test(t) && new RegExp(` ${dia} de `).test(t) && t.includes('Con tarjeta') && !/\bPA\b|Pennsylvania/.test(t), 'lo vendido, con la fecha de la ciudad del negocio', t); await foto(tel1, 'cierre-panel-tel');
    await tel1.getByLabel('A qué hora empieza tu día').selectOption('5'); await hasta(async () => (await q(`select 1 from menu_settings where business_id = $1 and dia_empieza = 5`, [B])).length, 'no guardó la hora'); ok(true, 'se cambia la hora en que empieza el día');
    await boton(tel1, 'Otro día').click(); await tel1.getByLabel('Día', { exact: true }).fill('2026-01-05'); await boton(tel1, 'Ver el cierre').click(); await vis(tel1, /Ese día no vendiste\./).waitFor(); ok(true, 'otro día, sin ventas');

    console.log('Informes'); await comp.goto(`${P}/cobros/informes`); await vis(comp, 'When and how people order').waitFor(); await vis(comp, /1 order, .* each on average\./).waitFor(); ok(true, '7 días'); await foto(comp, 'cierre-panel-informes-comp');
    await boton(comp, '90 days').click(); await comp.waitForURL(/rango=90/); await boton(comp, 'Pickup or delivery').click(); ok(!(await comp.getByRole('button', { name: 'By day', exact: true }).count()), '90 días: sin «por día»');
    await q(`update business_stats_cache set plan = 'free' where business_id = $1`, [B]); await tel1.goto(`${P}/cobros/informes`); await vis(tel1, 'Esto viene con Pro').waitFor(); ok(true, 'sin Pro: la tarjeta de Pro'); await foto(tel1, 'cierre-panel-informes-free-tel');

    console.log('Apagado en la ciudad'); for (const f of FL.slice(1)) await flag(f, []); await q(`update feature_flags set enabled = false where key = any($1)`, [FL.slice(1)]);
    await tel1.goto(`${P}/cobros/cierre`); await tel1.waitForTimeout(900); ok(!(await tel1.getByText('A qué hora empieza tu día').count()) && !(await tel1.getByRole('tab', { name: 'Cierre del día' }).count()), 'sin interruptor no se dibuja el cierre');
    await tel1.goto(`${P}/clientes`); await tel1.waitForTimeout(900); ok(!(await tel1.getByPlaceholder('Buscar por nombre', { exact: true }).count()), 'ni las fichas');
    ok(!err.length, 'sin errores de JavaScript', err);
  } catch (e) { fallas++; console.log(`  ✗ ${e.stack || e.message}`); }
  finally { if (br) await br.close(); if (K) await K.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} comida-clientes-cierre-panel-ui: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
