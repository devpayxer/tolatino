// 11 dic (QA4b · «Tu gente» como los grandes) · La hoja de una persona de Tu gente (nombre, cómo le dices, teléfono y DIRECCIÓN con el mismo buscador de direcciones
// de la app), Editar y Quitar, y con eso «De una persona a otra» (filas «¿DE QUIÉN?») alcanzable de punta a punta. Contra el servidor servido, con el teléfono de
// Marta (quien pide) y la sesión de Nora (otra persona). Cada caso FALLA sin su arreglo:
//  1. La hoja trae dirección: agregar a Rosa y a Pepe con su dirección (buscador de la app) → el servidor la ubica y la guarda (calle, código postal, punto); sin
//     el arreglo la hoja no tenía dirección y «De una persona a otra» no tenía de quién (las filas salían sin dirección y apagadas).
//  2. De una persona a otra: de Rosa a Pepe, con sus direcciones guardadas, hasta pedir (la tarjeta es de mentira: el simulador), y el Mandao nace con los dos.
//  3. Editar: la hoja sale con lo guardado; cambia cómo le dices y la dirección, y el servidor lo guarda; el nombre y el teléfono no se cambian.
//  4. Quitar: pide confirmar; es un estado (nada se borra), ya no sale en la lista ni en «¿DE QUIÉN?», y el Mandao ya pedido no cambia.
//  5. Otra persona (Nora) no puede ver, editar ni quitar a la tuya llamando la acción directo; una dirección fuera de la ciudad o que no se ubica se rechaza.
//  6. Cobertura: el paso de pagar ya no promete «Cubrimos hasta $100» (Mandao no asegura lo que mandas).
// Lo preparado pasa por pruebas/lib/envios-prueba.cjs › prepararGuardado (cerrar() lo deshace). Capturas: CAPQA4 (por defecto <salida>/cap/qa4/).
// Uso: PRUEBAS_URL=http://localhost:3180 … node pruebas/e2e/qa4-gente.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), net = require('net'), { execSync, spawn } = require('child_process');
const { chromium, devices } = require('playwright');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const OUT = process.env.CAPQA4 || path.join(ENT.S, 'cap', 'qa4'); fs.mkdirSync(OUT, { recursive: true });
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const limpiarGeo = () => { sql(`delete from geo_streets where county = 'prueba' and source = 'qa4g'`); sql(`delete from geo_points where source = 'prueba' and hash like 'qa4g-%'`); };
(async () => {
  let X = null, br = null, osrm = null; const err = [];
  try {
    ENT.DB; ENT.DBURL;
    X = await prepararGuardado();
    const { pide, otroUsuario, uIndep, publicar, suelta, P } = X;
    const tel10 = (u) => sql(`select right(phone, 10) from users where id = '${u}'`);
    await suelta(`update delivery_drivers set online = false where kind = 'independent' and online and user_id <> $1`, [uIndep]);
    await suelta(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) values ($1, 'casa', '118 E Broad St', '', '18201', 'hzl', true, st_geogfromtext('POINT(-75.9746 40.9584)'), 'numero')`, [pide]);
    await suelta(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated) values ($1, 'pm_sim_visa_4242_9a11b0a1', 'visa', '4242', '12/30', true, 'active', true)`, [pide]);
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'repartidor.dinero'`);
    await suelta(`insert into platform_config (key, value) values ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_persona_dia', '50'::jsonb) on conflict (key) do update set value = excluded.value`);
    limpiarGeo();
    for (let i = 0; i < 4; i++) { const b = i * 100, la = 40.9585 + 0.0012 * i, e = la + 0.0012;
      sql(`insert into geo_streets (name, norm, l_from, l_to, r_from, r_to, zip_l, zip_r, county, geom, state, place, source) values ('N Wyoming St', dir_abrev('N Wyoming St'), ${b + 1}, ${b + 99}, ${b || 2}, ${b + 98}, '18201', '18201', 'prueba', st_geomfromtext('LINESTRING(-75.9747 ${la}, -75.9747 ${e})', 4326), 'PA', 'Hazleton', 'qa4g')`); }
    sql(`insert into geo_names (norm, name, zip, place, state, n, source, geom) values (dir_abrev('N Wyoming St'), 'N Wyoming St', '18201', 'Hazleton', 'PA', 4, 'prueba', st_setsrid(st_point(-75.9747, 40.9585), 4326)) on conflict (norm, zip) do nothing`);
    for (const [n, la] of [[113, 40.959844], [215, 40.962600], [117, 40.960300]]) sql(`insert into geo_points (num, num_i, street, norm, state, zip, place, source, hash, geom) values ('${n}', ${n}, 'N Wyoming St', dir_abrev('N Wyoming St'), 'PA', '18201', 'Hazleton', 'prueba', 'qa4g-${n}', st_setsrid(st_point(-75.97485, ${la}), 4326))`);
    await publicar();
    const K = await montarMandao(X); const M = K.M;
    osrm = spawn(process.execPath, [path.join(ENT.RAIZ, 'pruebas/lib/osrm-mentira.cjs'), String(ENT.P.osrm)], { stdio: 'ignore' });
    for (let i = 0; i < 40 && !(await new Promise((r) => { const c = net.connect(ENT.P.osrm, '127.0.0.1', () => { c.end(); r(true); }); c.on('error', () => r(false)); })); i++) await esp(100);
    br = await chromium.launch();
    const mk = async (ancho = 390) => { const c = await br.newContext({ ...(ancho < 700 ? devices['iPhone 13'] : {}), viewport: { width: ancho, height: ancho < 700 ? 844 : 900 }, deviceScaleFactor: 1, isMobile: ancho < 700, geolocation: { latitude: P.sur.lat, longitude: P.sur.lng }, permissions: ['geolocation'], locale: 'es-US' });
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const shot = async (p, n) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `${n}.png`) }); };
    const ve = async (p, t, n = 40) => { for (let i = 0; i < n; i++) { if (await p.getByText(t).first().isVisible().catch(() => false)) return true; await esp(250); } return false; };
    const cuerpo = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
    const tap = (p, t) => p.getByRole('button', { name: t }).first().click();
    const hoja = (p) => p.getByRole('dialog');
    const filas = (q) => sql(`select ${q}`);
    const dirEn = async (p, texto) => { const c = hoja(p).getByRole('combobox'); await c.click(); await p.keyboard.type(texto, { delay: 30 }); await esp(2500); await hoja(p).getByRole('option').first().click(); await esp(1200); };

    console.log('\n1. La hoja trae dirección: agregar a Rosa y a Pepe');
    const m = await mk(); await entrar(m, await tel10(pide)); await m.goto(B + '/mandao');
    ok(await ve(m, 'Mandar algo'), 'inicio');
    await tap(m, 'Agregar'); await esp(500);
    ok(await hoja(m).getByRole('combobox').count() === 1, 'la hoja de la persona trae el buscador de direcciones (el mismo de Mi cuenta)');
    await shot(m, 'gente-hoja-nueva-390-vacia');
    await m.getByPlaceholder('Nombre completo').fill('Rosa Gómez'); await m.getByPlaceholder(/Cómo le dices/).fill('Abuela'); await m.getByPlaceholder('Teléfono').fill('5705550142');
    await dirEn(m, '113 N Wyo');
    await hoja(m).getByLabel('Apartamento').fill('2B'); await hoja(m).getByLabel('Cómo llegar').fill('Timbre del fondo');
    await shot(m, 'gente-hoja-nueva-390');
    await hoja(m).getByRole('button', { name: 'Agregar' }).last().click(); await esp(2500);
    ok(await hoja(m).count() === 0, 'la hoja se cierra al agregar');
    const rosaId = filas(`id from mandao_contacts where user_id = '${pide}' and name = 'Rosa Gómez' and status = 'active'`);
    ok(/^\d+$/.test(rosaId), 'Rosa quedó en tu gente');
    ok(filas(`street || '|' || coalesce(apt,'') || '|' || zip || '|' || coalesce(instructions,'') || '|' || (geo is not null) from mandao_contacts where id = ${rosaId}`).startsWith('113 N Wyoming St|2B|18201|Timbre del fondo|true'), 'el servidor ubicó y guardó su dirección: ' + filas(`street from mandao_contacts where id = ${rosaId}`));
    ok(filas(`octet_length(phone_enc) > 20 and phone_last2 = '42' from mandao_contacts where id = ${rosaId}`) === 't', 'su teléfono quedó cifrado');
    await tap(m, 'Agregar'); await esp(400);
    await m.getByPlaceholder('Nombre completo').fill('Pepe Díaz'); await m.getByPlaceholder(/Cómo le dices/).fill('Tío Pepe'); await m.getByPlaceholder('Teléfono').fill('5705550177');
    await dirEn(m, '215 N Wyo'); await hoja(m).getByRole('button', { name: 'Agregar' }).last().click(); await esp(2500);
    const pepeId = filas(`id from mandao_contacts where user_id = '${pide}' and name = 'Pepe Díaz' and status = 'active'`);
    ok(/^\d+$/.test(pepeId), 'Pepe quedó en tu gente con su dirección');
    await tap(m, 'Agregar'); await esp(400);
    await m.getByPlaceholder('Nombre completo').fill('Sin Casa'); await m.getByPlaceholder('Teléfono').fill('5705550188'); await hoja(m).getByRole('button', { name: 'Agregar' }).last().click(); await esp(2000);
    const sinId = filas(`id from mandao_contacts where user_id = '${pide}' and name = 'Sin Casa' and status = 'active'`);
    ok(/^\d+$/.test(sinId) && filas(`street is null from mandao_contacts where id = ${sinId}`) === 't', 'la dirección sigue siendo opcional (Sin Casa, sin dirección)');
    await m.goto(B + '/mandao'); await shot(m, 'gente-inicio-390');

    console.log('\n2. De una persona a otra: de Rosa a Pepe hasta pedir');
    await tap(m, /De una persona a otra/); await esp(600);
    ok(await ve(m, '¿DE QUIÉN?'), 'las filas «¿DE QUIÉN?»');
    ok(await m.getByText('113 N Wyoming St, 2B').count() >= 1, 'Rosa sale con su dirección guardada (no «Sin dirección guardada» sola)');
    await shot(m, 'de-una-persona-a-otra-390');
    await m.getByText('Abuela').first().click(); await esp(300);
    await m.getByText('Tío Pepe').last().click(); await esp(2500);
    await shot(m, 'de-una-persona-a-otra-elegidos-390');
    await tap(m, 'Seguir'); await esp(400);
    await m.getByText('Comida casera').first().click();
    await m.getByRole('checkbox').first().click(); await tap(m, 'Seguir'); await esp(400);
    await tap(m, 'Seguir'); await esp(2500);
    ok(await ve(m, 'Revisa y paga'), 'paso 5 de «De una persona a otra»');
    const c5 = await cuerpo(m); await shot(m, 'de-una-persona-a-otra-paga-390');
    ok(!/Cubrimos|We cover|\$100 si algo/.test(c5), 'el paso de pagar no promete cobertura («Cubrimos hasta $100…»)');
    ok(/Mandao no asegura lo que mandas/.test(c5), 'dice claro que Mandao no asegura lo que mandas');
    await m.getByRole('button', { name: /^Pedir Mandao/ }).first().click(); await esp(4500);
    const numero = filas(`number from operations where user_id = '${pide}' and kind = 'mandao'`);
    ok(/^MD-/.test(numero), 'el Mandao «De una persona a otra» nació con la tarjeta de mentira: ' + numero);
    ok(filas(`count(*) from shipment_parties p join operations o on o.id = p.operation_id where o.number = '${numero}'`) === '2', 'con sus dos personas (la que entrega y la que recibe)');

    console.log('\n3. Editar');
    await m.goto(B + '/mandao'); await ve(m, 'Mandar algo');
    await tap(m, 'Editar'); await esp(300);
    await m.getByRole('button', { name: /Editar a Abuela/ }).first().click(); await esp(600);
    ok(await hoja(m).getByLabel('Cómo le dices').inputValue() === 'Abuela' && await hoja(m).getByRole('combobox').inputValue() === '113 N Wyoming St', 'la hoja sale con lo guardado (apodo y dirección)');
    ok(await hoja(m).getByLabel('Apartamento').inputValue() === '2B', 'y su apartamento');
    ok(/••42/.test(await hoja(m).innerText()) && !/5705550142/.test(await hoja(m).innerText()), 'el teléfono sale «••42», nunca el número');
    await shot(m, 'gente-hoja-editar-390');
    await hoja(m).getByLabel('Cómo le dices').fill('Mamá Rosa');
    await hoja(m).getByRole('combobox').fill(''); await dirEn(m, '117 N Wyo');
    await hoja(m).getByRole('button', { name: 'Guardar' }).click(); await esp(2500);
    ok(await hoja(m).count() === 0, 'la hoja se cierra al guardar');
    ok(filas(`nickname || '|' || street || '|' || name from mandao_contacts where id = ${rosaId}`) === 'Mamá Rosa|117 N Wyoming St|Rosa Gómez', 'el servidor guardó cómo le dices y la nueva dirección (el nombre no cambia): ' + filas(`nickname || '|' || street from mandao_contacts where id = ${rosaId}`));
    ok(filas(`count(*) from mandao_contacts where id = ${rosaId} and phone_last2 = '42' and status = 'active'`) === '1', 'el teléfono sigue siendo el mismo');
    ok(await ve(m, 'Mamá Rosa'), 'la lista dice «Mamá Rosa»');
    await tap(m, 'Editar'); await tap(m, 'Listo').catch(() => {});

    // Editar SOLO el apodo no vuelve a ubicar la dirección: conserva el punto guardado (aunque sea el pin que la persona puso a mano, lejos de lo que ubicaría la calle).
    await publicar();
    sql(`update mandao_contacts set geo = st_geogfromtext('POINT(-75.97470 40.96000)') where id = ${rosaId}`);
    const punto0 = filas(`st_astext(geo::geometry) from mandao_contacts where id = ${rosaId}`);
    await m.goto(B + '/mandao'); await ve(m, 'Mandar algo'); await tap(m, 'Editar'); await esp(300);
    await m.getByRole('button', { name: /Editar a Mamá Rosa/ }).first().click(); await esp(600);
    await hoja(m).getByLabel('Cómo le dices').fill('Mamita'); await hoja(m).getByRole('button', { name: 'Guardar' }).click(); await esp(2500);
    ok(filas(`nickname from mandao_contacts where id = ${rosaId}`) === 'Mamita', 'editar solo el apodo funciona');
    ok(filas(`st_astext(geo::geometry) from mandao_contacts where id = ${rosaId}`) === punto0, 'y conserva el punto guardado (no se vuelve a ubicar la dirección)');
    ok(filas(`street from mandao_contacts where id = ${rosaId}`) === '117 N Wyoming St', 'ni cambia la calle');
    await m.getByRole('button', { name: 'Listo' }).click().catch(() => {});

    console.log('\n4. Quitar');
    await m.goto(B + '/mandao'); await ve(m, 'Mandar algo'); await tap(m, 'Editar'); await esp(300);
    await m.getByRole('button', { name: /Editar a Tío Pepe/ }).first().click(); await esp(600);
    await hoja(m).getByRole('button', { name: 'Quitar de tu gente' }).click(); await esp(400);
    ok(/¿Quitar a Tío Pepe de tu gente\?/.test(await cuerpo(m)), 'pide confirmar'); await shot(m, 'gente-quitar-390');
    await m.getByRole('button', { name: 'No, dejarla' }).click(); await esp(300);
    ok(filas(`status from mandao_contacts where id = ${pepeId}`) === 'active', '«No, dejarla»: no se quitó nada');
    await hoja(m).getByRole('button', { name: 'Quitar de tu gente' }).click(); await esp(300);
    await m.getByRole('button', { name: 'Sí, quitar' }).click(); await esp(2500);
    ok(filas(`status || '|' || (removed_at is not null) from mandao_contacts where id = ${pepeId}`) === 'removed|true', 'quitar es un estado (la fila sigue, con su hora): nada se borra');
    ok(!(await ve(m, 'Tío Pepe', 6)), 'ya no sale en tu gente');
    await m.reload(); await ve(m, 'Mandar algo'); await tap(m, /De una persona a otra/); await esp(600);
    ok(await m.getByText('Tío Pepe').count() === 0, 'ni en las filas de «De una persona a otra»');
    ok(filas(`status from operations where number = '${numero}'`) !== '' && filas(`count(*) from shipment_parties p join operations o on o.id = p.operation_id where o.number = '${numero}'`) === '2', 'el Mandao que ya pediste no cambia');

    console.log('\n5. Otra persona no ve, edita ni quita lo tuyo; la dirección la valida el servidor');
    const nora = await M.tuGente(otroUsuario);
    ok(nora.length === 0, 'Nora no ve a tu gente');
    const e1 = await M.editarContacto(otroUsuario, rosaId, { comoLeDices: 'Hackeada', lugar: { calle: '113 N Wyoming St', zip: '18201' } });
    await publicar(); ok(!e1.ok && filas(`nickname from mandao_contacts where id = ${rosaId}`) === 'Mamita', 'Nora no puede editar a Rosa llamando directo');
    const q1 = await M.quitarContacto(otroUsuario, rosaId);
    await publicar(); ok(!q1.ok && filas(`status from mandao_contacts where id = ${rosaId}`) === 'active', 'Nora no puede quitarla');
    const q2 = await M.quitarContacto(pide, pepeId), e2 = await M.editarContacto(pide, pepeId, { comoLeDices: 'x' });
    ok(!q2.ok && !e2.ok, 'una persona ya quitada no se quita ni se edita otra vez');
    const e3 = await M.editarContacto(pide, rosaId, { comoLeDices: 'Mamá Rosa', lugar: { calle: '1 Calle Que No Existe', zip: '18201' } });
    await publicar(); ok(!e3.ok && filas(`street from mandao_contacts where id = ${rosaId}`) === '117 N Wyoming St', 'una dirección que no se ubica se rechaza y lo guardado no cambia');
    const e4 = await M.editarContacto(pide, rosaId, { comoLeDices: 'Mamá Rosa', lugar: { calle: '113 N Wyoming St', zip: '10001' } });
    await publicar(); ok(!e4.ok && filas(`zip from mandao_contacts where id = ${rosaId}`) === '18201', 'una dirección fuera de la ciudad se rechaza');
    const a5 = await M.agregarContacto(pide, { nombre: 'Fuera Ciudad', telefono: '5705550199', ciudad: 'hzl', lugar: { calle: '113 N Wyoming St', zip: '10001' } });
    ok(!a5.ok, 'agregar con una dirección fuera de la ciudad se rechaza');
    const e5 = await M.editarContacto(pide, rosaId, { comoLeDices: 'Mamá Rosa', lugar: null });
    await publicar(); ok(e5.ok && filas(`street is null and geo is null from mandao_contacts where id = ${rosaId}`) === 't', 'se puede quitar la dirección guardada');

    console.log('\n6. Escritorio (1280)');
    const d = await mk(1280); await entrar(d, await tel10(pide)); await d.goto(B + '/mandao'); await ve(d, 'Mandar algo');
    await tap(d, 'Agregar'); await esp(500); await shot(d, 'gente-hoja-nueva-1280');
    await d.getByPlaceholder('Nombre completo').fill('Lola Pérez'); await d.getByPlaceholder('Teléfono').fill('5705550166'); await dirEn(d, '113 N Wyo');
    await shot(d, 'gente-hoja-nueva-1280-llena');
    await hoja(d).getByRole('button', { name: 'Agregar' }).last().click(); await esp(2500);
    await tap(d, 'Editar'); await d.getByRole('button', { name: /Editar a Lola/ }).first().click(); await esp(600); await shot(d, 'gente-hoja-editar-1280');
    ok(await hoja(d).getByRole('combobox').inputValue() === '113 N Wyoming St', 'escritorio: la hoja de editar sale con la dirección');

    console.log(`\n✓ qa4-gente · ${Math.round((Date.now() - t0) / 1000)} s · errores de página: ${err.length}`);
    if (err.length) throw new Error(err.join(' | '));
  } finally { if (br) await br.close().catch(() => {}); if (osrm) osrm.kill(); try { limpiarGeo(); } catch {} if (X) await X.cerrar(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
