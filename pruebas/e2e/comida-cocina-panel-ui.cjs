// Panel nuevo (panel.limpio) · La cocina por estación, Menú › Cocina (estaciones y tope cada 15 minutos) y el ticket, con un restaurante de OTRO estado y otra zona horaria (Illinois,
// America/Chicago): las horas y «hoy» son las de su ciudad. Teléfono (ES) y computadora (EN). Uso: node pruebas/correr.mjs comida-cocina-panel-ui · Capturas en <salida>/cap/cocina-panel-*.png
const ENT = require('../lib/entorno.cjs'), path = require('path'), { chromium, devices } = require('playwright');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const U = ENT.B, CAP = path.join(ENT.S, 'cap', 'cocina-panel-'), CIUDAD = 'prueba-il', TZ = 'America/Chicago';
const FL = ['panel.limpio', 'comida.estaciones', 'comida.ticket', 'comida.tope_franja'];
const hora = (iso, tz) => new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const vis = (p, t) => p.getByText(t).locator('visible=true').first(), boton = (p, n) => p.getByRole('button', { name: n, exact: true }).locator('visible=true').first();
const hasta = async (f, m) => { for (let k = 0; k < 75; k++) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 200)); } throw new Error(m); };
(async () => {
  let br, K; const err = [];
  try {
    K = await require('../lib/comida-local.cjs')('ckpanel', 'Cocina de Chicago', FL);
    const { B, DU, q, q1, persona, flag, pide, mueve } = K, C = K.L('cocina-estaciones');
    for (const f of FL.slice(1)) await flag(f, ['hzl', CIUDAD]);
    await q(`update feature_flags set enabled = true, scope = 'all' where key = 'panel.limpio'`);
    await q(`insert into cities select (jsonb_populate_record(null::cities, to_jsonb(c) || jsonb_build_object('id', $1::text, 'name', 'Prueba IL', 'state', 'IL', 'status', 'on', 'timezone', $2::text, 'zips', '{}'::text[]))).* from cities c where c.id = 'hzl'
      on conflict (id) do update set status = 'on', timezone = excluded.timezone`, [CIUDAD, TZ]);
    const T = await K.plato('Taco', 'Taco', 500), J = await K.plato('Jugo', 'Juice', 300);
    const ana = await persona('Anaconda'); await q(`update users set last_name = 'Secreta' where id = $1`, [ana]);
    const p = await pide(ana, [{ item: T, ch: {}, q: 2 }, { item: J, ch: {}, q: 1 }], { nota: 'Toca el timbre' }); if (!p.ok) throw new Error(JSON.stringify(p));
    const op = (await q1(`select id::text from operations where number = $1`, [p.numero])).id;
    await mueve(op, `update operations set status = 'confirmed', stage = 'accepted', confirmed_at = now() where id = $1::bigint`);
    await mueve(op, `update operations set city_id = $2 where id = $1::bigint`, [CIUDAD]);
    await q(`update businesses set city_id = $2, address = '12 W Madison St, Chicago, IL 60602', geo = st_geogfromtext('POINT(-87.6298 41.8781)') where id = $1`, [B, CIUDAD]);
    const dueno = await q1(`select phone as tel from users where id = $1`, [DU]), tel = (await q1(`select phone from users where id = $1`, [ana])).phone;

    br = await chromium.launch();
    const abre = async (movil, lang) => { const c = await br.newContext(movil ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }); await c.addCookies([{ name: 'tl_lang', value: lang, url: U }]);
      const pg = await c.newPage(); pg.on('pageerror', (e) => err.push(e.message)); await pg.goto(`${U}/entrar`); await q('delete from otp_codes where phone = $1', [dueno.tel]);
      const t = dueno.tel.replace(/^\+1/, ''), a = await api(pg, '/api/cuenta/codigo', { telefono: t }); await api(pg, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); return pg; };
    const foto = async (pg, n) => { await pg.waitForTimeout(400); await pg.screenshot({ path: `${CAP}${n}.png` }); };
    const tel1 = await abre(true, 'es'), comp = await abre(false, 'en'), P = `${U}/panel/${B}`;

    console.log('Estaciones (Menú › Cocina)'); await tel1.goto(`${P}/vendes/menu`); await boton(tel1, 'Cocina').click(); await vis(tel1, 'Crea tu primera estación').waitFor(); await foto(tel1, 'estaciones-vacio-tel');
    await boton(tel1, 'Agregar').click(); await tel1.getByLabel('Nombre').fill('Fritura'); await boton(tel1, 'Guardar').click(); await vis(tel1, 'Toca los platos que salen de aquí.').waitFor();
    await boton(tel1, 'Taco').click(); await hasta(async () => (await q(`select 1 from item_estacion where item_id = $1::bigint`, [T])).length, 'no repartió'); ok(true, 'se crea la estación y se le da su plato');
    await boton(tel1, 'Agregar').click(); await tel1.getByLabel('Nombre').fill('fritura'); await boton(tel1, 'Guardar').click(); await vis(tel1, 'Ya tienes una estación con ese nombre.').waitFor(); ok(true, 'el nombre repetido se dice en la hoja'); await boton(tel1, 'Cerrar').click();

    console.log('Tope cada 15 minutos'); await boton(tel1, 'Poner tope').click(); await tel1.getByLabel('Pedidos').fill('0'); await boton(tel1, 'Guardar').click(); await vis(tel1, 'Los pedidos cada 15 minutos van de 1 a 200.').waitFor();
    await tel1.getByLabel('Pedidos').fill('8'); await boton(tel1, 'Guardar').click(); await hasta(async () => (await q(`select 1 from cocina_topes where business_id = $1 and pedidos = 8`, [B])).length, 'no guardó el tope'); await vis(tel1, '8 pedidos').waitFor(); ok(true, 'el tope: error y guardado'); await foto(tel1, 'estaciones-tel');
    await comp.goto(`${P}/vendes/menu`); await boton(comp, 'Kitchen').click(); await vis(comp, 'Limit every 15 minutes').waitFor(); await vis(comp, '8 orders').waitFor(); ok(true, 'computadora, en inglés'); await foto(comp, 'estaciones-comp');

    console.log('La cocina'); const listo = (await C.cocinaDe(B, DU)).pedidos[0].listoIso;
    await tel1.goto(`${P}/hoy/pedidos`); await boton(tel1, 'Cocina').click(); const card = tel1.locator(`[data-o="#${p.numero}"]`); await card.waitFor(); let t = (await card.innerText()).replace(/\s+/g, ' ');
    ok(t.includes(`Recoger, ${hora(listo, TZ)}`) && hora(listo, TZ) !== hora(listo, 'America/New_York'), 'la hora es la de la ciudad del negocio', { t, listo });
    ok(/Fritura: falta/i.test(t) && /General: falta/i.test(t) && t.includes('2 Taco') && t.includes('Toca el timbre') && !/Anaconda|Secreta|\$/.test(t) && !(await card.getByRole('button', { name: 'Está listo' }).count()), 'platos por estación y nota; sin nombre ni dinero; falta antes de «Está listo»', t); await foto(tel1, 'cocina-tel');
    await tel1.getByRole('button', { name: /^Fritura/ }).click(); await card.getByRole('button', { name: 'Hecho', exact: true }).click(); await card.getByRole('button', { name: 'Deshacer' }).waitFor(); ok(!(await card.innerText()).includes('Jugo'), 'la estación ve solo lo suyo y marca «Hecho»'); await foto(tel1, 'cocina-estacion-tel');
    await tel1.getByRole('button', { name: /^General/ }).click(); await card.getByRole('button', { name: 'Hecho', exact: true }).click(); await card.getByRole('button', { name: 'Deshacer' }).waitFor();
    await comp.goto(`${P}/hoy/pedidos`); await boton(comp, 'Kitchen').click(); await comp.locator(`[data-o="#${p.numero}"]`).waitFor(); ok((await comp.locator(`[data-o="#${p.numero}"]`).innerText()).includes(`Pickup, ${hora(listo, TZ)}`), 'computadora: la misma hora, en inglés'); await foto(comp, 'cocina-comp');

    console.log('El ticket'); await tel1.goto(`${P}/hoy/pedidos?det=ped:${p.numero}`); await boton(tel1, 'Ver el ticket').click(); const hoja = tel1.locator('.lm-tk'); await hoja.waitFor(); t = (await hoja.innerText()).replace(/\s+/g, ' ');
    const l = hora(listo, TZ); ok(t.includes(`#${p.numero}`) && t.includes(`Listo a las ${l}, hoy.`) && !/Anaconda|\$/.test(t), 'para la cocina: sin nombre ni precios, con la hora de su ciudad', t); await foto(tel1, 'ticket-cocina-tel');
    await boton(tel1, 'Para la bolsa').click(); t = (await hoja.innerText()).replace(/\s+/g, ' '); ok(t.includes('Anaconda') && t.includes('Pagado con tarjeta') && !t.includes('Secreta') && !t.includes(tel.slice(-7)), 'para la bolsa: nombre de pila y total, sin teléfono', t); await foto(tel1, 'ticket-bolsa-tel');
    await tel1.emulateMedia({ media: 'print' }); ok(await hoja.isVisible() && !(await tel1.getByRole('button', { name: 'Imprimir' }).isVisible()) && !(await tel1.locator('.lm-rueda').first().getByText('Cómo va el pedido').isVisible()), 'al imprimir sale solo la hoja'); await foto(tel1, 'ticket-impreso-tel'); await tel1.emulateMedia({ media: 'screen' }); await boton(tel1, 'Cerrar').click();

    console.log('Está listo'); await tel1.goto(`${P}/hoy/pedidos`); await boton(tel1, 'Cocina').click(); await card.getByRole('button', { name: 'Está listo' }).click();
    await hasta(async () => (await q1(`select stage from operations where id = $1::bigint`, [op])).stage === 'ready', 'no quedó listo'); await vis(tel1, 'No hay nada en la cocina').waitFor(); ok(true, 'listo desde la cocina; queda vacía'); await foto(tel1, 'cocina-vacia-tel');

    console.log('Computadora, con un pedido nuevo ya abierto'); await mueve(op, `update operations set status = 'pending', stage = null, confirmed_at = null, sent_at = now() where id = $1::bigint`); await comp.goto(`${P}/hoy/pedidos`); await comp.waitForURL(/det=ped/);
    await boton(comp, 'Kitchen').click(); await vis(comp, 'Nothing in the kitchen').waitFor(); ok(!comp.url().includes('det='), 'tocar «Cocina» la enseña, no se queda en el pedido');

    console.log('Apagado'); await q(`update feature_flags set enabled = false where key = 'panel.limpio'`); await tel1.goto(`${P}/hoy`); await tel1.waitForTimeout(800); ok(!(await tel1.getByRole('button', { name: 'Cocina', exact: true }).count()), 'con el panel de antes no cambia nada');
    ok(!err.length, 'sin errores de JavaScript', err);
  } catch (e) { fallas++; console.log(`  ✗ ${e.stack || e.message}`); }
  finally { if (br) await br.close(); if (K) await K.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} comida-cocina-panel-ui: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
