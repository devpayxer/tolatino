// B3b (19 dic) · La reserva por servicio de Auto, las PANTALLAS del cliente (Visita «Tu carro», Pre-estimado, hoja «Tu vehículo», botón «Reservar»).
// El servidor lo prueba vi-auto-ask.cjs; aquí se prueba lo que ve y toca el cliente, en teléfono (390) y escritorio (1440):
//   1. Un servicio de una especialidad con preguntas las muestra; sin «¿Qué le pasa?» (el perfil no lo pide); con «¿Va por seguro?» y su línea sobria.
//   2. La hoja del vehículo pide «Placa» y «VIN (17 caracteres)» (el perfil los ofrece); un VIN de 16 caracteres muestra el error junto al campo; uno válido guarda.
//   3. El cliente contesta, envía; la respuesta sale en «Revisa y envía», en su cita (Mi cuenta) y en el detalle de la cita del panel del negocio.
//   4. Con fotos obligatorias (el perfil se prepara aquí y se restaura) no deja seguir sin foto y dice qué falta; el pre-estimado igual.
//   5. Un servicio sin especialidad reserva igual que antes (sin preguntas ni seguro) y la fila de la ficha dice «Reservar».
// Precondiciones propias (corre dos veces seguidas): su cliente (teléfono 555 libre); el servicio «Revisión de ruidos y suspensión» del taller se cuelga de NEG-AUTO-17
// y su perfil se ajusta solo durante la prueba; todo vuelve a como estaba y las citas de la corrida quedan canceladas (nada se borra).
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/vi-auto-pantalla.cjs [carpeta de capturas]
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const crypto = require('crypto'); const fs = require('fs'); const { execSync } = require('child_process');
const B = ENT.B, T = 'taller-hermanos-pena', DUENO = '5705550211', SUB = 'NEG-AUTO-17', OUT = (process.argv[2] || ENT.S + '/cap') + '/';
fs.mkdirSync(OUT, { recursive: true });
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
let n = 0, fallas = 0; const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const telPropio = () => { for (let i = 0; i < 300; i++) { const t = '570555' + String(crypto.randomInt(10000)).padStart(4, '0'); if (!require('../lib/telefonos-fijos.cjs').esFijo(t) && sql(`select count(*) from users where phone = '+1${t}'`) === '0') return t; } throw new Error('no hay un teléfono 555 libre'); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar', { waitUntil: 'domcontentloaded', timeout: 180000 }); let a = null; for (let i = 0; i < 8; i++) { a = await api(p, '/api/cuenta/codigo', { telefono: tel }); if (a && a.codigoPrueba) break; await p.waitForTimeout(8000); } // ESPERA-FIJA: el freno de pedir código va por reloj de verdad (no hay estado del servidor que mirar); se reintenta
  if (!a || !a.codigoPrueba) throw new Error('no hubo código de prueba para ' + tel + ': ' + JSON.stringify(a));
  await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 120; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 500)); } throw new Error('no visible: ' + l); };
const sinOcupado = async (p) => { await p.waitForTimeout(400); await p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 120000 }); };
const err = [];
// Solo se descarta lo que falla en OTRO origen (fotos externas) o el favicon, mirando la dirección del mensaje; un aviso de la propia página (hidratación incluida) cuenta.
const ajeno = (x) => { try { const u = new URL(x.location().url); return u.origin !== new URL(B).origin || /\/favicon/.test(u.pathname); } catch { return false; } };
// (el único 429 propio que se tolera: el freno de pedir código, que entrar() reintenta a propósito)
const vigila = (p, nombre) => { p.on('pageerror', (e) => err.push(nombre + ' ' + e.message)); p.on('console', (x) => { if (x.type() === 'error' && !ajeno(x) && !(/\b429\b/.test(x.text()) && x.location().url.endsWith('/api/cuenta/codigo'))) err.push(nombre + ' console ' + x.text() + ' ' + x.location().url); }); };
const GO = { waitUntil: 'domcontentloaded', timeout: 240000 };

(async () => {
  const item = sql(`select id from items where business_id = '${T}' and name->>'es' = 'Revisión de ruidos y suspensión' and removed_at is null limit 1`);
  // El pre-estimado es de los servicios «desde» o «se cotiza»: «Afinación» (desde) se cuelga igual de la subcategoría durante la prueba.
  const pre = sql(`select id from items where business_id = '${T}' and name->>'es' = 'Afinación' and svc_kind = 'desde' and removed_at is null limit 1`);
  const antesPre = sql(`select coalesce(subcategory_id, '') || '|' || coalesce(template_id::text, '') from items where id = ${pre}`);
  const antes = sql(`select coalesce(subcategory_id, '') || '|' || coalesce(template_id::text, '') from items where id = ${item}`);
  const askAntes = sql(`select ask::text from subcategory_profiles where subcategory_id = '${SUB}'`);
  const tpl = sql(`select id from service_templates where subcategory_id = '${SUB}' and jsonb_array_length(questions) = 2 order by id limit 1`);
  const preg = JSON.parse(sql(`select questions::text from service_templates where id = ${tpl}`));
  const tel = telPropio();
  const yo = sql(`insert into users (phone, first_name, last_name) values ('+1${tel}', 'Prueba', 'AutoPantalla') returning id`).split('\n')[0];
  // La base como estaba (también si el proceso se corta).
  let restaurado = false;
  const restaurar = () => {
    if (restaurado) return; restaurado = true;
    const [sub, tp] = antes.split('|'), [sub2, tp2] = antesPre.split('|');
    sql(`update items set subcategory_id = ${sub ? `'${sub}'` : 'null'}, template_id = ${tp || 'null'} where id = ${item}`);
    sql(`update items set subcategory_id = ${sub2 ? `'${sub2}'` : 'null'}, template_id = ${tp2 || 'null'} where id = ${pre}`);
    sql(`update subcategory_profiles set ask = '${askAntes}'::jsonb where subcategory_id = '${SUB}'`);
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${yo}' and status in ('pending', 'confirmed')`);
    sql(`update user_vehicles set removed_at = now() where user_id = '${yo}' and removed_at is null`);
    sql(`update media set status = 'removed' where uploaded_by = '${yo}' and status <> 'removed'`);
  };
  process.on('exit', restaurar);
for (const sg of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sg, () => process.exit(130));
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const m = await ctx.newPage(); vigila(m, 'móvil');
  const perfil = (o) => sql(`update subcategory_profiles set ask = '${JSON.stringify({ veh: 'req', vin: 'opt', ubic: 'no', fotos: 'opt', seguro: true, sintomas: false, ...o })}'::jsonb where subcategory_id = '${SUB}'`);
  try {
    sql(`update items set subcategory_id = '${SUB}', template_id = ${tpl} where id in (${item}, ${pre})`); perfil({});
    await entrar(m, tel);
    const bk = m.locator('[data-screen-label="APP-NEG-AUTO-BOOKING · móvil"]'), barra = m.locator('[data-screen-label="Booking · barra"]');
    console.log('Auto · «Tu carro» con lo que pide el servicio');
    await m.goto(B + `/n/${T}/visita?s=${item}`, GO); await bk.getByText('TU VEHÍCULO', { exact: true }).waitFor({ timeout: 240000 });
    ok(!!(await vis(bk.getByText(preg[0].es))) && !!(await vis(bk.getByText(preg[1].es))), `las dos preguntas del servicio salen (${preg[0].es} · ${preg[1].es})`);
    ok(!!(await vis(bk.getByText('¿VA POR SEGURO? · OPCIONAL'))) && !!(await vis(bk.getByText('El negocio confirma con tu aseguradora; aquí no se promete cobertura.'))), '«¿Va por seguro?» con su línea sobria');
    ok(!(await vis(bk.getByText(/¿QUÉ LE PASA\?/))) && !(await vis(bk.getByText('¿QUÉ LUCES ESTÁN ENCENDIDAS? · OPCIONAL'))), 'sin «¿Qué le pasa?» ni luces: el perfil no pide síntomas');
    ok(await barra.getByRole('button', { name: 'Continuar' }).isDisabled() && !!(await vis(barra.getByText('AGREGA TU VEHÍCULO'))), 'sin vehículo no deja seguir y dice qué falta');

    console.log('Auto · la hoja «Tu vehículo» con placa y VIN');
    // En desarrollo la página tarda en hidratar: un toque antes de tiempo se pierde, se repite hasta que la hoja abre.
    for (let i = 0; i < 20 && !(await vis(m.getByText('Los talleres lo usan para el precio'))); i++) { await bk.getByRole('button', { name: /Agrega tu vehículo/ }).click().catch(() => undefined); await m.waitForTimeout(1500); }
    const hoja = m.locator('[role="dialog"]').last();
    await clic(m.getByText('Honda', { exact: true })); await clic(m.getByText('Civic', { exact: true })); await clic(m.getByText('2003', { exact: true }));
    await m.getByLabel(/^PLACA/).fill('abc-1234'); await m.getByLabel(/^VIN/).fill('1HGCM82633A00435');
    ok((await m.getByLabel(/^VIN/).inputValue()).length === 16, 'el campo VIN acepta 16 para probar el error');
    await clic(m.getByRole('button', { name: 'Guardar vehículo' }));
    const eV = m.locator('#veh-vin-e'); await eV.waitFor({ timeout: 60000 });
    ok(/VIN/.test(await eV.textContent()) && (await m.getByLabel(/^VIN/).evaluate((e) => e.nextElementSibling === document.getElementById('veh-vin-e') || e.parentElement.contains(document.getElementById('veh-vin-e')))), 'un VIN de 16 caracteres muestra el error junto al campo: ' + (await eV.textContent()));
    await m.screenshot({ path: OUT + 'b3b-hoja-vehiculo-error-m.png' });
    await m.getByLabel(/^VIN/).fill('1HGCM82633A004352'); await m.screenshot({ path: OUT + 'b3b-hoja-vehiculo-m.png' });
    await clic(m.getByRole('button', { name: 'Guardar vehículo' }));
    await bk.getByText(/Trabajan con tu Civic/).waitFor({ timeout: 90000 });
    ok(sql(`select plate || '|' || vin from user_vehicles where user_id = '${yo}' and removed_at is null`) === 'ABC1234|1HGCM82633A004352', 'el vehículo guarda placa y VIN (en mayúsculas)');
    ok(!!(await vis(bk.getByText(/PLACA ABC1234/))), 'el vehículo muestra su placa y su VIN en el paso');

    console.log('Auto · contesta, elige hora, revisa y envía');
    const r1 = `Rechina al girar ${crypto.randomBytes(3).toString('hex')}`, r2 = 'Sí, la delantera';
    await bk.getByLabel(preg[0].es).fill(r1); await bk.getByLabel(preg[1].es).fill(r2);
    await clic(bk.getByRole('button', { name: 'Sí, va por seguro' }));
    await m.screenshot({ path: OUT + 'b3b-tu-carro-m.png', fullPage: true });
    await clic(barra.getByRole('button', { name: 'Continuar' })); await bk.getByText('DÍA', { exact: true }).waitFor(); await sinOcupado(m);
    await bk.getByRole('radio', { name: /^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM) /, disabled: false }).nth(1).click(); await sinOcupado(m);
    await bk.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /\d:\d\d [AP]M/ }).first().click();
    await clic(barra.getByRole('button', { name: 'Continuar' })); await bk.getByText('CÓMO SE COBRA').waitFor();
    ok(!!(await vis(bk.getByText(r1))) && !!(await vis(bk.getByText(r2))) && !!(await vis(bk.getByText(preg[0].es))), '«Revisa y envía» muestra lo que contestó');
    ok(!!(await vis(bk.getByText('Sí, va por seguro'))), '«Revisa y envía» muestra el seguro');
    await m.screenshot({ path: OUT + 'b3b-revisa-m.png', fullPage: true });
    await clic(barra.getByRole('button', { name: /Enviar solicitud|Confirmar cita/ })); await m.waitForURL(/\/cita\/C-\d+/, { timeout: 120000 });
    const C = m.url().split('/').pop();
    ok(sql(`select (customer_answers->0->>'a') || '|' || (customer_answers->1->>'a') || '|' || (details->>'seguro') from operations where number = '${C}'`) === `${r1}|${r2}|true`, `${C}: las respuestas y el seguro quedan en la cita`);
    await m.getByText(r1).first().waitFor({ timeout: 90000 }).catch(() => undefined);
    ok(!!(await vis(m.getByText(r1))) && !!(await vis(m.getByText(preg[0].es))), 'en su cita (Mi cuenta) se ve la pregunta con su respuesta');
    await m.screenshot({ path: OUT + 'b3b-cita-cuenta-m.png', fullPage: true });

    console.log('Panel del negocio · el detalle de la cita (escritorio 1440)');
    const cd = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const d = await cd.newPage(); vigila(d, 'panel');
    await entrar(d, DUENO); await d.goto(B + `/panel/${T}/hoy?det=cita:${C}`, GO);
    await d.getByText(r1).first().waitFor({ timeout: 240000 }).catch(() => undefined);
    ok(!!(await vis(d.getByText(r1))) && !!(await vis(d.getByText(preg[1].es))), 'el panel muestra las preguntas con las respuestas del cliente');
    await d.screenshot({ path: OUT + 'b3b-panel-detalle-d.png' }); await cd.close();

    console.log('Escritorio (1440) · «Tu carro» y la hoja');
    const cx = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const x = await cx.newPage(); vigila(x, 'escritorio');
    await entrar(x, tel); await x.goto(B + `/n/${T}/visita?s=${item}`, GO);
    const bd = x.locator('[data-screen-label="APP-NEG-AUTO-BOOKING · desktop"]'); await bd.getByText('TU VEHÍCULO', { exact: true }).waitFor({ timeout: 240000 });
    ok(!!(await vis(bd.getByText(preg[0].es))) && !!(await vis(bd.getByText('¿VA POR SEGURO? · OPCIONAL'))), 'escritorio: preguntas y seguro');
    await x.screenshot({ path: OUT + 'b3b-tu-carro-d.png', fullPage: true });
    for (let i = 0; i < 20 && !(await vis(x.getByRole('button', { name: 'Agregar otro vehículo' }))); i++) { await bd.getByRole('button', { name: /Civic/ }).click().catch(() => undefined); await x.waitForTimeout(1500); }
    await clic(x.getByRole('button', { name: 'Agregar otro vehículo' }));
    await x.getByLabel(/^VIN/).waitFor(); await x.screenshot({ path: OUT + 'b3b-hoja-vehiculo-d.png' });
    await cx.close();

    console.log('Fotos obligatorias (el perfil se prepara y se restaura)');
    perfil({ fotos: 'req' });
    await m.goto(B + `/n/${T}/visita?s=${item}`, GO); await bk.getByText('TU VEHÍCULO', { exact: true }).waitFor({ timeout: 240000 });
    ok(!!(await vis(bk.getByText('FOTOS · AL MENOS UNA'))), 'las fotos se piden como obligatorias');
    ok(await barra.getByRole('button', { name: 'Continuar' }).isDisabled() && !!(await vis(barra.getByText('AGREGA AL MENOS UNA FOTO'))), 'sin foto no deja seguir y dice qué falta');
    await m.screenshot({ path: OUT + 'b3b-foto-obligatoria-m.png', fullPage: true });
    await m.goto(B + `/n/${T}/preestimado?s=${pre}`, GO); const pe = m.locator('[data-screen-label="APP-NEG-AUTO-PREEST"]'); await pe.getByText('Pre-estimado con fotos').waitFor({ timeout: 240000 });
    ok(!!(await vis(pe.getByText(preg[0].es))) && !!(await vis(pe.getByText(/Agrega al menos una foto/))), 'pre-estimado: las preguntas salen y pide la foto');
    ok(await m.getByRole('button', { name: 'Enviar para pre-estimado' }).last().isDisabled(), 'pre-estimado: sin foto no se envía');
    await m.screenshot({ path: OUT + 'b3b-preestimado-m.png', fullPage: true });
    perfil({ fotos: 'no' });
    await m.goto(B + `/n/${T}/visita?s=${item}`, GO); await bk.getByText('TU VEHÍCULO', { exact: true }).waitFor({ timeout: 240000 });
    ok(!(await vis(bk.getByText(/^FOTOS/))), 'con fotos «no» no salen');

    console.log('Un servicio sin especialidad reserva como antes');
    await m.goto(B + `/n/${T}?tab=svc`, GO); await m.getByText('Cambio de aceite', { exact: true }).first().waitFor({ timeout: 240000 });
    ok(!!(await vis(m.getByRole('button', { name: 'Reservar', exact: true }))) && !(await vis(m.getByRole('button', { name: 'Booking', exact: true }))), 'la fila de un servicio sin especialidad dice «Reservar»');
    const hs = m.locator('[data-screen-label="Servicio · opciones"]');
    for (let i = 0; i < 20 && !(await vis(hs)); i++) { await m.getByText('Cambio de aceite', { exact: true }).first().click().catch(() => undefined); await m.waitForTimeout(1500); } // el toque antes de hidratar se pierde
    await hs.waitFor();
    await clic(hs.getByText('Mezcla sintética', { exact: false })); await clic(hs.getByRole('button', { name: 'Elegir día y hora' })); await m.waitForURL(/\/visita\?/);
    await bk.getByText('TU VEHÍCULO', { exact: true }).waitFor({ timeout: 240000 });
    ok(!(await vis(bk.getByText('¿VA POR SEGURO? · OPCIONAL'))) && !(await vis(bk.getByText(preg[0].es))) && !!(await vis(bk.getByText(/¿QUÉ LE PASA\?/))), 'sin perfil: ni seguro ni preguntas, y «¿Qué le pasa?» como siempre');
    await clic(barra.getByRole('button', { name: 'Continuar' })); await bk.getByText('DÍA', { exact: true }).waitFor(); await sinOcupado(m);
    await bk.getByRole('radio', { name: /^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM) /, disabled: false }).nth(2).click(); await sinOcupado(m);
    await bk.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /\d:\d\d [AP]M/ }).first().click();
    await clic(barra.getByRole('button', { name: 'Continuar' })); await bk.getByText('CÓMO SE COBRA').waitFor();
    await clic(barra.getByRole('button', { name: /Enviar solicitud|Confirmar cita/ })); await m.waitForURL(/\/cita\/C-\d+/, { timeout: 120000 });
    const C2 = m.url().split('/').pop();
    ok(sql(`select (customer_answers is null and not details ? 'seguro')::text from operations where number = '${C2}'`) === 'true', `${C2}: sin perfil no guarda respuestas ni seguro`);
    ok(err.length === 0, 'sin errores de consola: ' + err.join(' | '));
  } catch (e) { fallas++; console.log('  ✗ excepción:', (e && e.stack) || e); try { await m.screenshot({ path: OUT + 'fallo-m.png', fullPage: true }); } catch {} }
  restaurar();
  await br.close();
  console.log(`\n${fallas ? '✗' : '✓'} vi-auto-pantalla: ${n - fallas}/${n}`);
  process.exit(fallas ? 1 : 0);
})();
