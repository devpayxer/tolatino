// 22 dic (CA-7a, porción P; plan docs/diseno/plan/ca7a.md, P3, P5 y P6; decisiones DG y DH) · Las licencias que se ven y se gestionan, en la PANTALLA, teléfono y computadora:
//   1. panel del dueño: un servicio que no sale por un permiso lo dice en su fila y lleva a «Tus licencias»; la manda a verificar; un sugerido que la pide no se ofrece como listo;
//   2. Super Admin: la cola la verifica con su fecha o la rechaza con un motivo; el panel lo refleja y el servicio vuelve a la ficha;
//   3. Super Admin: las reglas por estado (apagar y encender) y el control de una subcategoría entera, con su plazo;
//   4. el mismo negocio fuera de PA, sin regla en su estado: se dice con franqueza;
//   5. el alta: el sugerido que pide permiso lo dice, sale sin marcar y se puede marcar.
// La base queda como estaba. Las reglas, una a una y sin pantalla: permisos-gestion-base.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/permisos-gestion.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const B = ENT.B, NEG = 'plomeria-rodriguez', DUENO = '5705550222', ADM = '5705550199', KIND = 'pa_prueba_seg', CLASE = 'licencia_instalador_sistemas_seguridad', SUB = 'NEG-HOGAR-53', NOMBRE = 'Licencia de prueba de cámaras';
const CAP = process.env.PRUEBAS_CAPTURAS || path.join(ENT.S, 'cap'); fs.mkdirSync(CAP, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\u00ad/g, '').replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const v = (l) => l.filter({ visible: true }).first();
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 };
const foto = async (p, nombre, ancla) => { if (ancla) await v(p.getByText(ancla)).evaluate((x) => { x.scrollIntoView({ block: 'start' }); window.scrollBy(0, -130); }); else await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(450); await p.screenshot({ path: path.join(CAP, `permisos-${nombre}.png`) }); };
const cabe = async (p, d) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${d}: nada se sale del ancho`);
const TPL = sql(`select id || '|' || (name->>'es') from service_templates where subcategory_id = '${SUB}' and key = 'timbre_con_video'`).split('|'), TPL2 = sql(`select name->>'es' from service_templates where subcategory_id = '${SUB}' and key = 'instalacion_de_camaras_de_seguridad'`);
const antes = { on: sql(`select catalog_on from categories where id = 'NEG-HOGAR'`) === 't', subs: sql(`select subcategory_ids from businesses where id = '${NEG}'`), ciudad: sql(`select city_id from businesses where id = '${NEG}'`), fv: sql(`select filter_values from businesses where id = '${NEG}'`) };
const NPRUEBA = 'Timbre con video de prueba';
// C-0a · Una subcategoría de abogado y sin experiencia propia; al terminar queda con el motivo que tenía.
const AB = 'NEG-BELL-22', motivoAb = sql(`select reason from subcategory_controls where subcategory_id = '${AB}'`);
const dejaAb = () => sql(`insert into subcategory_controls (subcategory_id, control, reason) values ('${AB}', 'abogado', $j$${motivoAb}$j$::jsonb) on conflict (subcategory_id) do update set control = 'abogado', license_need = null, reason = excluded.reason, control_grace_until = null`);
const quita = () => sql(`delete from queue_items where queue = 'lic' and subject_id in (select id::text from licenses where kind = '${KIND}');
  delete from licenses where kind = '${KIND}'; delete from license_rules where license_class = '${CLASE}'; delete from license_kind_categories where kind = '${KIND}'; delete from license_kinds where key = '${KIND}';
  delete from items where business_id = '${NEG}' and name->>'es' = '${NPRUEBA}'; update service_templates set status = 'off' where license_need = '${CLASE}';
  delete from subcategory_controls where subcategory_id = '${SUB}';
  update businesses set city_id = '${antes.ciudad}', subcategory_ids = '${antes.subs}', filter_values = '${antes.fv}' where id = '${NEG}'; delete from cities where id = 'nj-prueba'; update categories set catalog_on = ${antes.on} where id = 'NEG-HOGAR'`);

async function hastaD1(p, tel, sub, nombre) { // como hogar-catalogo.cjs
  const seguir = () => p.getByText('Seguir', { exact: true }).last().click();
  await p.goto(B + '/publica'); await p.getByText('Publica tu negocio en 5 minutos').waitFor();
  await p.getByPlaceholder('(570) 555-0134').fill(tel); await p.getByText('Enviarme el código').click();
  await p.getByPlaceholder('······').fill((await p.locator('[data-modo-pruebas] b').textContent({ timeout: 8000 })).trim()); await p.getByText('Verificar').click();
  await p.getByText('¿Cómo te llamas?').waitFor(); await p.getByPlaceholder('Rafael').fill('Lucía'); await p.getByPlaceholder('Núñez').fill('Prueba'); await seguir();
  await p.getByText('¿Qué tipo de negocio tienes?').waitFor({ timeout: 10000 });
  await p.getByText('Hogar', { exact: true }).first().click(); await p.locator('text=/¿QUÉ HACES/').waitFor({ timeout: 8000 });
  // La subcategoría no está entre las primeras: «Otra» y se busca.
  await v(p.getByText('Otra', { exact: true })).click(); await v(p.getByPlaceholder('Busca lo que haces')).fill(sub.slice(0, 6)); await v(p.getByText(sub, { exact: true })).click(); await p.waitForTimeout(200);
  await p.getByPlaceholder(/^Ej\.: /).first().fill(nombre); await p.waitForTimeout(700); await seguir();
  await p.locator('[data-screen-label^="ONB-NEG-C1"], [data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(300);
  for (let i = 0; i < 6 && await p.locator('text=RESPONDE LO QUE FALTA').count(); i++) {
    const g = p.locator('[data-screen-label^="ONB-NEG-C1"]').first().locator(':scope > div');
    for (let k = 0, n = await g.count(); k < n; k++) { const o = g.nth(k).locator('div[role=button], span[style*="border-radius: 999px"], div[style*="cursor: pointer"]').first(); if (await o.count()) await o.click().catch(() => {}); await p.waitForTimeout(80); }
  }
  if (await p.locator('[data-screen-label^="ONB-NEG-C1"]').count()) await seguir();
  await p.locator('[data-screen-label^="ONB-NEG-D1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(600);
}

(async () => {
  quita();
  const br = await chromium.launch(), err = [], DISP = [['tel', TEL], ['esc', ESC]], P = {};
  const nueva = async (o, lang) => { const c = await br.newContext(o); if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  try {
    sql(`update categories set catalog_on = true where id = 'NEG-HOGAR'; update businesses set subcategory_ids = subcategory_ids || '{${SUB}}' where id = '${NEG}';
      insert into license_kinds select (jsonb_populate_record(k, '{"key":"${KIND}","category_id":"NEG-HOGAR","title":{"es":"${NOMBRE}","en":"Test camera license"}}')).* from license_kinds k where not k.alcohol order by k.key limit 1;
      insert into license_rules (license_class, scope, kind) values ('${CLASE}', 'PA', '${KIND}'); update service_templates set status = 'on' where license_need = '${CLASE}';
      insert into items (business_id, module, name, price_cents, sell, status, svc_kind, template_id, subcategory_id, section_id) select id, 'svc', '{"es":"${NPRUEBA}","en":"Test video doorbell"}', 12000, true, 'live', 'fijo', ${TPL[0]}, '${SUB}', (select section_id from items where business_id = '${NEG}' and section_id is not null and removed_at is null order by id limit 1) from businesses where id = '${NEG}'`);
    for (const [d, o] of DISP) { P[d] = await nueva(o); await entrar(P[d], DUENO); P[d + 'A'] = await nueva(o); await entrar(P[d + 'A'], ADM); }
    const cli = await nueva(TEL), enFicha = async () => { await cli.goto(`${B}/n/${NEG}?tab=svc`); await cli.locator('[data-screen-label="Ficha · servicios"]').waitFor(); return (await texto(cli)).includes(NPRUEBA); };

    console.log('1 · El panel del dueño, sin la licencia');
    ok(!(await enFicha()), 'la ficha no enseña el servicio');
    for (const [d] of DISP) { const p = P[d];
      await p.goto(`${B}/panel/${NEG}/vendes/servicios`);
      ok(await contiene(p, 'FALTA TU PERMISO · NO SALE EN TU PÁGINA') && await contiene(p, '1 de lo que vendes no sale en tu página: falta un permiso.'), `${d}: la fila del servicio y la nota lo dicen`); await cabe(p, d); await foto(p, `${d}-1-servicio-oculto`, 'FALTA TU PERMISO');
      await p.goto(`${B}/panel/${NEG}/vendes/servicios`); await contiene(p, 'SUGERIDOS PARA TU NEGOCIO'); await v(p.getByText(/^Cámaras y alarmas · \d+$/)).click();
      ok(await contiene(p, 'PIDE PERMISO') && await contiene(p, TPL2), `${d}: el sugerido dice «pide permiso», no «Agregar»`); await foto(p, `${d}-2-sugerido`, 'SUGERIDOS PARA TU NEGOCIO');
      await v(p.getByRole('button', { name: 'Tus licencias' })).click(); await p.waitForURL(/\/pagina\/lic/);
      ok(await contiene(p, 'PERMISOS QUE PIDE LO QUE VENDES') && await contiene(p, 'Lo pide tu estado (Pensilvania)') && await contiene(p, `PARA: ${NPRUEBA}`), `${d}: la nota lleva a Tus licencias, con qué falta y para qué`); await cabe(p, d); await foto(p, `${d}-3-falta`); }
    const p = P.tel; await v(p.getByPlaceholder('Como sale en tu licencia')).fill('PRUEBA-77'); await v(p.getByRole('button', { name: 'Mandar a verificar' })).click();
    ok(await contiene(p, 'EN REVISIÓN') && await espera(() => sql(`select number || status from licenses where business_id = '${NEG}' and kind = '${KIND}'`) === 'PRUEBA-77review'), 'mandada: en revisión'); await foto(p, 'tel-4-en-revision');
    ok(!(await enFicha()), 'en revisión todavía no vende');

    console.log('2 · La cola del Super Admin');
    const caso = () => sql(`select q.id from queue_items q join licenses l on l.id::text = q.subject_id where q.queue = 'lic' and q.status = 'open' and l.kind = '${KIND}'`);
    for (const [d] of DISP) { const a = P[d + 'A']; await a.goto(`${B}/admin/colas?cola=lic&caso=${caso()}`); ok(await contiene(a, 'Verificada con vencimiento') && await contiene(a, 'PRUEBA-77'), `${d}: el caso con su número`); await cabe(a, d); await foto(a, `sa-${d}-1-caso`); }
    let a = P.escA; await v(a.getByRole('button', { name: 'No aparece' })).click(); ok(await contiene(a, 'LO QUE VE EL NEGOCIO'), 'rechazar pide qué ve el negocio'); await foto(a, 'sa-esc-2-rechazar');
    await v(a.getByText(/^El número/)).click(); await v(a.locator('textarea')).fill('Nota interna de la prueba'); await v(a.getByRole('button', { name: 'Confirmar', exact: true }).last()).click();
    ok(await espera(() => sql(`select status || biz_reason from licenses where kind = '${KIND}'`) === 'not_foundnumero'), 'rechazada con su motivo');
    for (const [d] of DISP) { await P[d].goto(`${B}/panel/${NEG}/pagina/lic`); ok(await contiene(P[d], 'NO VERIFICADA') && !(await texto(P[d])).includes('Nota interna'), `${d}: el negocio ve el motivo, no la nota`); await cabe(P[d], d); await foto(P[d], `${d}-5-rechazada`); }
    sql(`update licenses set status = 'review' where kind = '${KIND}'; insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) select 'lic', 'license', id::text, business_id, city_id from licenses where kind = '${KIND}'`);
    a = P.telA; await a.goto(`${B}/admin/colas?cola=lic&caso=${caso()}`); await contiene(a, 'Verificada con vencimiento'); await v(a.getByRole('button', { name: 'Verificada con vencimiento' })).click(); ok(await contiene(a, '¿Hasta cuándo vale?'), 'verificar con fecha la pide');
    const f = sql(`select to_char(now() + interval '300 days', 'MMDDYYYY')`); await v(a.getByPlaceholder('MM/DD/AAAA')).pressSequentially(f); await foto(a, 'sa-tel-3-verificar'); await v(a.getByRole('button', { name: 'Verificar', exact: true }).last()).click();
    ok(await espera(() => sql(`select status from licenses where kind = '${KIND}' and expires_on is not null`) === 'valid'), 'verificada con su vencimiento');
    for (const [d] of DISP) { await P[d].goto(`${B}/panel/${NEG}/pagina/lic`); ok(await contiene(P[d], 'Verificada · vence el'), `${d}: el panel dice hasta cuándo`); await foto(P[d], `${d}-6-verificada`); await P[d].goto(`${B}/panel/${NEG}/vendes/servicios`); await contiene(P[d], 'SUGERIDOS PARA TU NEGOCIO'); ok(!(await texto(P[d])).includes('FALTA TU PERMISO'), `${d}: y la fila deja de avisar`); }
    ok(await enFicha(), 'y el servicio sale en la ficha');

    console.log('3 · Las reglas por estado y el control de una subcategoría');
    for (const [d] of DISP) { a = P[d + 'A']; await a.goto(`${B}/admin/catalogo?tab=perm`); ok(await contiene(a, 'LICENCIA DE INSTALADOR DE SISTEMAS DE SEGURIDAD') && await contiene(a, 'ESTADOS CON REGLA') && await contiene(a, NOMBRE), `${d}: cada clase con sus estados`); await cabe(a, d); await foto(a, `sa-${d}-4-reglas`); await foto(a, `sa-${d}-5-regla`, NOMBRE); }
    const cambia = async (t, cta) => { await v(a.getByText(NOMBRE)).locator('xpath=ancestor::*[.//*[@role="switch"]][1]').getByRole('switch').first().click(); await contiene(a, t); await v(a.locator('textarea')).fill('Motivo de la prueba'); await v(a.getByRole('button', { name: cta, exact: true }).last()).click(); };
    await cambia('¿Apagar la regla de Pensilvania?', 'Apagar'); ok(await espera(() => sql(`select status from license_rules where kind = '${KIND}'`) === 'off') && !(await enFicha()), 'apagada la regla, el servicio deja de salir');
    await a.goto(`${B}/admin/catalogo?tab=perm`); await contiene(a, NOMBRE); await cambia('¿Por qué se enciende la regla de Pensilvania?', 'Encender'); ok(await espera(() => sql(`select status from license_rules where kind = '${KIND}'`) === 'on') && await enFicha(), 'encendida, vuelve');
    ok(Number(sql(`select count(*) from audit_entries where action like 'catalogo.permiso.regla_%' and reason = 'Motivo de la prueba'`)) >= 2, 'las dos con motivo en la auditoría');
    // GN · Los sugeridos que piden un permiso, juntos: el teléfono los enciende y la computadora los apaga.
    const est = (s) => Number(sql(`select count(*) from service_templates t join subcategories s on s.id = t.subcategory_id where s.category_id = 'NEG-HOGAR' and t.control = 'permiso' and t.license_need = '${CLASE}' and t.status = '${s}'`)); sql(`update service_templates set status = 'off' where license_need = '${CLASE}'`); const nG = est('off');
    for (const [d] of DISP) { a = P[d + 'A']; const tel = d === 'tel', cta = tel ? 'Encender' : 'Apagar'; await a.goto(`${B}/admin/catalogo?tab=perm`); ok(await contiene(a, 'SUGERIDOS QUE LO PIDEN, POR CATEGORÍA') && await contiene(a, tel ? `0 encendidos · ${nG} apagados` : `${nG} encendidos · 0 apagados`), `${d}: cuántos hay encendidos y apagados en Hogar`);
      const fila = v(a.getByText(/LICENCIA DE INSTALADOR DE SISTEMAS DE SEGURIDAD/i)).locator('xpath=following::*[@role="switch" and @aria-label="Servicios del Hogar"][1]'); await fila.scrollIntoViewIfNeeded(); await cabe(a, `grupo ${d}`); await fila.evaluate((x) => { x.scrollIntoView({ block: 'center' }); }); await a.waitForTimeout(400); await a.screenshot({ path: path.join(CAP, `permisos-sa-${d}-16-grupo.png`) });
      await fila.click(); ok(await contiene(a, `¿${cta} ${nG} sugerido`), `${d}: antes de confirmar dice cuántos son`); await a.waitForTimeout(400); await a.screenshot({ path: path.join(CAP, `permisos-sa-${d}-17-grupo-hoja.png`) });
      await v(a.locator('textarea')).fill('Motivo de la prueba'); await v(a.getByRole('button', { name: cta, exact: true }).last()).click(); ok(await espera(() => est(tel ? 'on' : 'off') === nG), `${d}: ${tel ? 'encendidos' : 'apagados'} los ${nG} de una vez`); }
    await v(a.getByRole('button', { name: 'Agregar regla' })).click(); ok(await contiene(a, 'AGREGAR UNA REGLA'), 'agregar una regla'); await foto(a, 'sa-esc-6-agregar-regla');
    for (const [d] of DISP) { a = P[d + 'A']; await a.goto(`${B}/admin/catalogo?c=NEG-HOGAR&s=${SUB}`); ok(await contiene(a, 'CONTROL DE LA SUBCATEGORÍA'), `${d}: el control de la subcategoría entera`); await cabe(a, d); await foto(a, `sa-${d}-7-subcategoria`, 'CONTROL DE LA SUBCATEGORÍA'); }
    await v(a.getByRole('button', { name: 'Poner un control a toda la subcategoría' })).click(); await v(a.getByText('Pide permiso', { exact: true })).click(); await v(a.getByText('Licencia de instalador de sistemas de seguridad', { exact: true })).click();
    await v(a.getByPlaceholder('MM/DD/AAAA')).pressSequentially(f); await cabe(a, 'control'); await foto(a, 'sa-esc-8-control'); await v(a.getByRole('button', { name: 'Cambiar el control' })).click(); await v(a.locator('textarea')).fill('Motivo de la prueba'); await v(a.getByRole('button', { name: 'Cambiar', exact: true }).last()).click();
    ok(await espera(() => sql(`select control || license_need || (control_grace_until > now() + interval '299 days') from subcategory_controls where subcategory_id = '${SUB}'`) === `permiso${CLASE}true`), 'la subcategoría entera pide el permiso, con su plazo'); ok(await contiene(a, 'Lo publicado antes sigue saliendo hasta el'), 'y la ficha lo dice'); await foto(a, 'sa-esc-9-con-plazo', 'CONTROL DE LA SUBCATEGORÍA');
    // Con la categoría apagada: qué subcategorías lo pedirán al encenderla, si algún estado lo comprueba y el aviso antes de encender.
    sql(`update categories set catalog_on = false where id = 'NEG-HOGAR'; update license_rules set status = 'off' where kind = '${KIND}'`);
    for (const [d] of DISP) {
      a = P[d + 'A']; if (d === 'esc') sql(`update license_rules set status = 'on' where kind = '${KIND}'`);
      await a.goto(`${B}/admin/catalogo?c=NEG-HOGAR`); ok(await contiene(a, 'SUBCATEGORÍAS CON CONTROL') && await contiene(a, 'hoy no se pide a nadie'), `${d}: apagada, dice cuáles pedirán permiso al encenderla`);
      ok(await contiene(a, d === 'tel' ? 'Ningún estado tiene regla todavía' : 'Se comprueba en: Pensilvania'), `${d}: y si algún estado lo puede comprobar`); await cabe(a, d); await foto(a, `sa-${d}-10-piden`, 'SUBCATEGORÍAS CON CONTROL');
      await v(a.getByText('Experiencia por subcategoría', { exact: true })).locator('xpath=ancestor::*[.//*[@role="switch"]][1]').getByRole('switch').first().click();
      ok(await contiene(a, 'a pedir permiso para lo que se cree desde ahora') && (await texto(a)).includes('1 no tiene regla en ningún estado y nadie podrá vender') === (d === 'tel'), `${d}: antes de encender avisa, también de las que quedan sin regla`); await foto(a, `sa-${d}-11-encender`);
    }
    await v(a.locator('textarea')).fill('Motivo de la prueba'); await v(a.getByRole('button', { name: 'Encender', exact: true }).last()).click();
    ok(await espera(() => sql(`select catalog_on from categories where id = 'NEG-HOGAR'`) === 't') && sql(`select after->>'subcategorias_con_permiso' || '/' || (after->>'sin_regla_en_ningun_estado') from audit_entries where action = 'catalogo.cat.experiencia_encender' order by id desc limit 1`) === '1/0', 'encendida, con la cuenta en la auditoría');;

    console.log('3b · Una subcategoría que revisa un abogado (C-0a), sin experiencia propia');
    const ctlAb = () => sql(`select control || '|' || coalesce(control_at::text, '') from subcategory_controls where subcategory_id = '${AB}'`), motivo = JSON.parse(motivoAb), NUEVO_ES = 'Motivo de prueba en español';
    for (const [d] of DISP) { a = P[d + 'A'];
      await a.goto(`${B}/admin/catalogo?c=NEG-BELL`); ok(await contiene(a, 'SUBCATEGORÍAS CON CONTROL') && await contiene(a, motivo.es.slice(0, 40)), `${d}: Belleza la lista con su motivo`); await cabe(a, d); await foto(a, `sa-${d}-12-abogado-lista`, 'SUBCATEGORÍAS CON CONTROL');
      await a.goto(`${B}/admin/catalogo?c=NEG-BELL&s=${AB}`); ok(await contiene(a, 'CONTROL DE LA SUBCATEGORÍA') && await contiene(a, motivo.es) && await contiene(a, 'esta subcategoría se queda apagada'), `${d}: su ficha dice que la revisa un abogado y por qué`); await cabe(a, d); await foto(a, `sa-${d}-13-abogado`, 'CONTROL DE LA SUBCATEGORÍA'); }
    a = P.telA; await v(a.getByRole('button', { name: 'Cambiar el control o el plazo' })).click(); await v(a.getByText('Normal', { exact: true })).click(); await v(a.getByRole('button', { name: 'Cambiar el control', exact: true })).click();
    await contiene(a, 'Cambiar el control de'); await v(a.locator('textarea')).fill('Motivo de la prueba'); await foto(a, 'sa-tel-14-quitar'); await v(a.getByRole('button', { name: 'Cambiar', exact: true }).last()).click();
    ok(await espera(() => ctlAb() === '') && await contiene(a, 'Esta subcategoría entera no tiene control'), 'quitarla con su motivo la deja sin control');
    await v(a.getByRole('button', { name: 'Poner un control a toda la subcategoría' })).click(); await v(a.getByText('Lo revisa un abogado', { exact: true })).click();
    await v(a.getByLabel('POR QUÉ · ESPAÑOL', { exact: true })).fill(NUEVO_ES); ok(await v(a.getByRole('button', { name: 'Cambiar el control', exact: true })).isDisabled(), 'sin su motivo en inglés no se puede poner');
    await v(a.getByLabel('POR QUÉ · INGLÉS', { exact: true })).fill('Test reason in English'); await cabe(a, 'control de abogado'); await foto(a, 'sa-tel-15-poner'); await v(a.getByRole('button', { name: 'Cambiar el control', exact: true })).click();
    await contiene(a, 'Cambiar el control de'); await a.locator('textarea').last().fill('Motivo de la prueba'); await v(a.getByRole('button', { name: 'Cambiar', exact: true }).last()).click();
    ok(await espera(() => ctlAb() === 'abogado|') && await contiene(a, NUEVO_ES), 'y ponerla otra vez, con los dos');
    ok(Number(sql(`select count(*) from audit_entries where action = 'catalogo.sub.control' and target_id = '${AB}' and reason = 'Motivo de la prueba'`)) >= 2, 'las dos, en la auditoría');

    console.log('4 · Fuera de Pensilvania');
    sql(`insert into cities select (jsonb_populate_record(c, '{"id":"nj-prueba","state":"NJ","status":"on"}')).* from cities c where c.id = '${antes.ciudad}'; update businesses set city_id = 'nj-prueba' where id = '${NEG}'`);
    for (const [d] of DISP) { await P[d].goto(`${B}/panel/${NEG}/pagina/lic`); ok(await contiene(P[d], 'Todavía no podemos comprobar este permiso en tu estado') && await contiene(P[d], 'En Nueva Jersey todavía no sabemos'), `${d}: sin regla en su estado, lo dice`); await cabe(P[d], d); await foto(P[d], `${d}-7-otro-estado`); }
    ok(!(await enFicha()), 'y el servicio no sale');
    const en = await nueva(TEL, 'en'); await entrar(en, DUENO); await en.goto(`${B}/panel/${NEG}/pagina/lic`); ok(await contiene(en, 'We can’t check this permit in your state yet') && !(await texto(en)).includes('Todavía no podemos'), 'en inglés, igual'); await foto(en, 'tel-8-en-ingles');
    sql(`update businesses set city_id = '${antes.ciudad}' where id = '${NEG}'`);

    console.log('5 · El alta');
    const { telLibre } = require('../lib/negocio-nuevo.cjs');
    for (const [d, o] of DISP) { const n = await nueva(o), tel = telLibre(); await hastaD1(n, tel, sql(`select name->>'es' from subcategories where id = '${SUB}'`), `Camaras CA7 ${tel.slice(-4)}`);
      const t = (await n.locator('[data-screen-label^="ONB-NEG-D1"]').first().innerText()).replace(/\s+/g, ' '); ok(t.includes('PIDE PERMISO') && t.includes('Necesitas: '), `${d}: el sugerido dice qué permiso pide`); await cabe(n, `alta ${d}`); await foto(n, `${d}-9-alta`, 'PIDE PERMISO'); await n.context().close(); }
    ok(!err.length, `sin errores de página (${err.slice(0, 2).join(' | ')})`);
    console.log('PERMISOS-GESTION en verde');
  } catch (e) { for (const [k, p] of Object.entries(P)) await p.screenshot({ path: path.join(CAP, `fallo-${k}.png`) }).catch(() => {}); throw e; } finally { await br.close().catch(() => {}); quita(); dejaAb(); }
})().catch((e) => { console.error(e); process.exit(1); });
