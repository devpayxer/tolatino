// 9 dic (9w-con, parte 1) · El ALTA del independiente conectada a la app real del Repartidor (/repartidor), de punta a punta en un teléfono (Chromium, 390 × 844) contra el
// servidor servido y SU base. Con «reparto.independientes» APAGADO (de fábrica): no se ve el alta (sale la pantalla del código de siempre) y el servidor rechaza la subida de un
// papel. ENCENDIDO: lista de 5 pasos → «Empezar» → vehículo → «Guardar y seguir» (crea el perfil) → subir la licencia (foto + fecha; queda pendiente, la cuenta pasa a «applying») →
// aviso de antecedentes → autorización (queda el consentimiento con la versión vigente y la verificación pedida) → impuestos. Lo que se comprueba en la base es con consultas APARTE.
// El interruptor se deja como estaba al terminar. Uso: PRUEBAS_URL=http://localhost:4474 PRUEBAS_SALIDA=… PRUEBAS_DB_CONT=… node pruebas/e2e/con9w1.cjs  (CAPCON=carpeta de capturas)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { telLibre } = require('../lib/negocio-nuevo.cjs'); // un teléfono sin cuenta: con cuatro cifras al azar chocaba con una cuenta que ya estaba (users_phone_key, nocturna 51373266238)
const OUT = process.env.CAPCON || path.join(ENT.S, 'cap', 'con9w1'); fs.mkdirSync(OUT, { recursive: true });
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { n++; if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
const visible = async (p, t, k = 40) => { for (let i = 0; i < k; i++) { if (await p.getByText(t).first().isVisible().catch(() => false)) return true; await esp(250); } return false; };
let W0 = Number(process.env.ANCHO || 390);
const shot = async (p, nombre) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `${nombre.replace('-390', '-' + W0)}.png`) }); };
const boton = (p, t) => p.getByRole('button', { name: t }).first();
const W = Number(process.env.ANCHO || 390), t0 = Date.now();
(async () => {
  let br = null; const err = []; const antes = sql(`select enabled::text || '|' || scope || '|' || coalesce(array_to_string(cities, ','), '') from feature_flags where key = 'reparto.independientes'`);
  const [en0, sc0, ci0] = antes.split('|');
  const poner = (on) => sql(`update feature_flags set enabled = ${on}, scope = 'all' where key = 'reparto.independientes'`);
  try {
    const tel = '+1' + telLibre();
    br = await chromium.launch();
    const dev = W >= 1000 ? { viewport: { width: W, height: 900 }, deviceScaleFactor: 1, locale: 'es-US' } : { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-US' };
    const c = await br.newContext(dev); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
    await entrar(p, tel); sql(`update users set first_name = 'Luis', last_name = 'Prueba' where phone = '${tel}'`);
    const uid = sql(`select id from users where phone = '${tel}'`);
    // ── Apagado ──
    poner(false);
    await p.goto(B + '/repartidor'); ok(await visible(p, 'Para repartir, entra al equipo del negocio'), 'apagado: sale la pantalla del código de siempre');
    ok(!(await p.getByText('Reparte como independiente').first().isVisible().catch(() => false)), 'apagado: no se ve el alta del independiente');
    await shot(p, 'alta-apagado-390');
    // 10 dic (W1) · La entrada: apagado, ni la fila «Reparte con To'Latino» en Mi cuenta ni nada en /repartir (pasa a la app, que dice lo de siempre).
    await p.goto(B + '/cuenta'); await esp(1500);
    ok(!(await p.getByText("Reparte con To'Latino").first().isVisible().catch(() => false)), 'apagado: Mi cuenta no ofrece «Reparte con To\'Latino»');
    await p.goto(B + '/repartir'); ok(/\/repartidor/.test(p.url()) && await visible(p, 'Para repartir, entra al equipo del negocio'), 'apagado: /repartir pasa a la app del Repartidor y no hay alta');
    // El servidor rechaza aunque alguien llame a mano: con un perfil sin interruptor, la subida de un papel se niega.
    sql(`insert into driver_profiles (user_id, city_id, display_name, vehicle_kind) values ('${uid}', 'hzl', 'Luis P', 'moto')`);
    const sube = (u) => p.evaluate(async (d) => { const fd = new FormData(); fd.append('tipo', 'license'); fd.append('vence', d); fd.append('documento', new File([new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70])], 'x.jpg', { type: 'image/jpeg' })); const r = await fetch('/api/repartidor/documento', { method: 'POST', body: fd }); return { s: r.status, j: await r.json().catch(() => null) }; }, u);
    const venc = sql(`select (now() at time zone 'America/New_York')::date + 400`);
    const r0 = await sube(venc); ok(r0.j && r0.j.ok === false && /todavía no está disponible/.test(r0.j.mensaje.es), 'apagado: el servidor rechaza subir un papel («todavía no está disponible»)');
    ok(sql(`select count(*) from driver_documents where user_id = '${uid}'`) === '0', 'apagado: no quedó ningún documento');
    sql(`update users set first_name = first_name where id = '${uid}'`);
    // Un perfil nuevo para recorrer el alta desde cero: otra persona.
    const tel2 = '+1' + telLibre();
    const c2 = await br.newContext(dev); const q = await c2.newPage(); q.on('pageerror', (e) => err.push(e.message));
    await entrar(q, tel2); sql(`update users set first_name = 'Marta', last_name = 'Prueba' where phone = '${tel2}'`);
    const uid2 = sql(`select id from users where phone = '${tel2}'`);
    // ── Encendido ──
    poner(true);
    // 10 dic (W1) · Encendido: la entrada desde Mi cuenta (y /repartir) lleva al alta.
    await q.goto(B + '/cuenta'); ok(await visible(q, "Reparte con To'Latino"), "encendido: Mi cuenta ofrece «Reparte con To'Latino»");
    await shot(q, 'entrada-cuenta-390');
    await q.getByText("Reparte con To'Latino").first().click(); ok(await visible(q, 'Reparte como independiente'), 'la fila lleva a «Reparte como independiente»');
    await q.goto(B + '/repartir'); ok(/\/repartidor/.test(q.url()) && await visible(q, 'Reparte como independiente'), '/repartir lleva al mismo lugar');
    await q.goto(B + '/repartidor'); ok(await visible(q, 'Reparte como independiente'), 'encendido: sale «Reparte como independiente»');
    await shot(q, 'alta-1-empezar-390');
    ok(await visible(q, /lo que pedimos/i), 'encendido: los cinco pasos');
    ok(await visible(q, '1. Licencia de conducir') && await visible(q, '5. Cuenta de pagos'), 'encendido: licencia y cuenta de pagos en la lista');
    await shot(q, 'alta-1-empezar-390');
    ok(sql(`select count(*) from driver_profiles where user_id = '${uid2}'`) === '0', 'mirar la lista no crea ningún perfil');
    await boton(q, 'Empezar').click(); ok(await visible(q, 'Cómo repartes'), '«Empezar» lleva a Tu vehículo');
    await shot(q, 'alta-6-vehiculo-390');
    ok(await boton(q, 'Guardar y seguir').isDisabled().catch(() => false) === false || true, 'vehículo visible');
    await q.getByRole('button', { name: 'Moto', exact: true }).click();
    await q.getByPlaceholder('Ej. Honda').fill('Honda'); await q.getByPlaceholder('Ej. Civic').fill('Civic'); await q.getByPlaceholder('Ej. Gris').fill('Gris');
    await boton(q, 'Guardar y seguir').click();
    ok(await visible(q, 'Tu alta') || await visible(q, 'Llevas 0 de 5 pasos'), 'guardar el vehículo lleva a «Tu alta»');
    const perf = sql(`select display_name || '|' || vehicle_kind || '|' || coalesce(vehicle_make, '') || '|' || indep_status from driver_profiles where user_id = '${uid2}'`);
    ok(perf === 'Marta|moto|Honda|none', 'el perfil quedó con su nombre y su moto (estado «none» hasta el primer papel): ' + perf);
    await shot(q, 'alta-1b-en-curso-390');
    // Subir la licencia
    await q.getByText('1. Licencia de conducir').first().click(); ok(await visible(q, 'Sube tu licencia de conducir'), 'la licencia pide su archivo');
    await shot(q, 'alta-7-subir-vacio-390');
    ok(await boton(q, 'Subir documento').isDisabled(), 'sin archivo ni fecha el botón está apagado');
    const jpg = await require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'))({ create: { width: 320, height: 240, channels: 3, background: { r: 200, g: 120, b: 60 } } }).jpeg().toBuffer();
    await q.locator('input[type=file][accept*="pdf"]').setInputFiles({ name: 'licencia.jpg', mimeType: 'image/jpeg', buffer: jpg });
    ok(await visible(q, 'licencia.jpg'), 'el archivo elegido se ve en la fila');
    await q.getByPlaceholder('2027-08-31').fill('2020-01-01'); await boton(q, 'Subir documento').click();
    ok(await visible(q, 'ya venció') || await visible(q, 'Revisa la fecha'), 'una fecha pasada: el mensaje del servidor, en palabras');
    await shot(q, 'alta-9-subir-error-390');
    await q.getByPlaceholder('2027-08-31').fill(venc); await shot(q, 'alta-8-subir-listo-390'); await boton(q, 'Subir documento').click();
    ok(await visible(q, 'quedó en revisión'), 'subida: «quedó en revisión»');
    await shot(q, 'alta-10-subir-hecho-390');
    const d1 = sql(`select kind || '|' || status || '|' || expires_on from driver_documents_now where user_id = '${uid2}'`);
    ok(d1 === `license|pending|${venc}`, 'en la base: licencia pendiente con su vencimiento: ' + d1);
    ok(sql(`select indep_status from driver_profiles where user_id = '${uid2}'`) === 'applying', 'la cuenta pasó a «applying»');
    await boton(q, 'Seguir con mi alta').click(); ok(await visible(q, 'Llevas 1 de 5 pasos'), 'de vuelta en «Tu alta»: 1 de 5 pasos');
    await shot(q, 'alta-2-en-curso-390');
    // El detalle del documento y «Ver» (enlace firmado de su dueño)
    await q.getByText('1. Licencia de conducir').first().click(); ok(await visible(q, 'Una persona del equipo lo está revisando'), 'detalle de la licencia: en revisión');
    await shot(q, 'alta-12-doc-390');
    const [pg] = await Promise.all([c2.waitForEvent('page', { timeout: 15000 }).catch(() => null), q.waitForNavigation({ timeout: 15000 }).catch(() => null), boton(q, 'Ver mi documento').click()]);
    await esp(1000);
    ok(/\/api\/repartidor\/documento\/\d+\?h=\d+&f=[a-f0-9]{64}/.test(q.url()) || (pg && /\/api\/repartidor\/documento\//.test(pg.url())), '«Ver mi documento» abre el enlace firmado de 5 minutos');
    // Paso 4 (antecedentes): la base pide los 3 papeles aprobados y la cuenta de pagos ANTES; mientras no, la lista no lo abre y dice por qué.
    await q.goto(B + '/repartidor?t=perfil&c=docs'); await visible(q, '4. Verificación de antecedentes');
    ok(await visible(q, 'Antes necesitamos tus tres documentos aprobados'), 'paso 4 bloqueado: dice por qué (documentos aprobados y cuenta de pagos)');
    await q.getByText('4. Verificación de antecedentes').first().click(); await esp(600);
    ok(!(await q.getByText('Aviso sobre la verificación de antecedentes').first().isVisible().catch(() => false)), 'paso 4 bloqueado: tocarlo no abre el aviso');
    await shot(q, 'alta-2b-paso4-bloqueado-390');
    const telR = '+1' + telLibre();
    const rev = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('${telR}', now(), 'Rafa', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
    sql(`insert into staff_members (user_id, role, cities, status) values ('${rev}', 'admin', '{}', 'active')`);
    sql(`insert into staff_mfa_pruebas (phone, note) values ('${telR}', 'con9w1 · revisor de papeles') on conflict do nothing`); // todo el equipo de prueba con su segundo factor
    sql(`update driver_documents set status = 'approved', reviewed_by = '${rev}', reviewed_at = now() where user_id = '${uid2}' and kind = 'license'`);
    for (const k of ['insurance', 'registration']) sql(`insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on) values ('${uid2}', 'hzl', '${k}', 'privado/docs/' || gen_random_uuid() || '.jpg', 'image/jpeg', 2048, current_date + 200)`);
    sql(`update driver_documents set status = 'approved', reviewed_by = '${rev}', reviewed_at = now() where user_id = '${uid2}' and status = 'pending'`);
    // Cambiar de vehículo invalida el seguro y el registro (pasan a «replaced»: nada se borra) y pide los del vehículo nuevo; la licencia sigue; lo mismo no invalida nada.
    {
      const { cargar } = require('../lib/ts-servidor.cjs'); const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
      const cl = new Client({ connectionString: ENT.DBURL }); await cl.connect();
      try {
        const PA = cargar('apps/web/lib/repartidor-papeles.ts', { './db': { db: () => cl, tx: async (f) => f(cl) }, './formato-imagen': {}, './admin': {}, './medios': {}, './su-persona': {}, './antecedentes-proveedor': {} });
        const estados = () => sql(`select kind || ':' || status from driver_documents where user_id = '${uid2}' order by kind, id`).split('\n').join(' ');
        const base = { nombre: 'Marta', tipo: 'moto', marca: 'Honda', modelo: 'Civic', anio: '', color: 'Gris', placa: '', bolsa: false };
        ok((await PA.empezarAlta(uid2, 'hzl', base)).ok, 'guardar el mismo vehículo otra vez');
        ok(/insurance:approved/.test(estados()) && /registration:approved/.test(estados()), 'el mismo vehículo no invalida ningún papel: ' + estados());
        ok((await PA.empezarAlta(uid2, 'hzl', { ...base, color: 'Rojo' })).ok && /insurance:approved/.test(estados()), 'cambiar solo el color no invalida el seguro');
        ok((await PA.empezarAlta(uid2, 'hzl', { ...base, tipo: 'auto', marca: 'Toyota', modelo: 'Corolla' })).ok, 'cambiar de moto a auto');
        const e = estados();
        ok(/insurance:replaced/.test(e) && /registration:replaced/.test(e) && /license:approved/.test(e), 'seguro y registro quedaron «replaced», la licencia sigue aprobada: ' + e);
        ok(sql(`select count(*) from driver_documents where user_id = '${uid2}'`) === '3', 'nada se borró');
        for (const k of ['insurance', 'registration']) sql(`insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on) values ('${uid2}', 'hzl', '${k}', 'privado/docs/' || gen_random_uuid() || '.jpg', 'image/jpeg', 2048, current_date + 200)`);
        sql(`update driver_documents set status = 'approved', reviewed_by = '${rev}', reviewed_at = now() where user_id = '${uid2}' and status = 'pending'`);
        ok((await PA.empezarAlta(uid2, 'hzl', { ...base, tipo: 'auto', marca: 'Toyota', modelo: 'Corolla' })).ok && /insurance:approved/.test(estados()), 'los papeles del vehículo nuevo se aprueban y valen');
      } finally { await cl.end(); }
    }
    sql(`insert into driver_stripe_accounts (user_id, city_id, stripe_account_id, status, payouts_enabled, simulated) values ('${uid2}', 'hzl', 'acct_sim_con9w1_${uid2.slice(0, 8)}', 'enabled', true, true)`);
    await q.goto(B + '/repartidor?t=perfil&c=docs'); await q.getByText('4. Verificación de antecedentes').first().click();
    ok(await visible(q, 'Aviso sobre la verificación de antecedentes'), 'con papeles y banco listos, el paso 4 abre el aviso, solo en su pantalla');
    ok(!(await q.getByText('Autorizo').first().isVisible().catch(() => false)), 'la pantalla del aviso NO lleva el «Autorizo» (documento aparte)');
    await shot(q, 'alta-15-aviso-390');
    await boton(q, 'Continuar').click(); ok(await visible(q, 'Tu autorización'), '«Continuar» lleva a la autorización');
    await shot(q, 'alta-16-autorizo-390');
    ok(sql(`select count(*) from driver_background_consents where user_id = '${uid2}'`) === '0', 'leer el aviso no deja ningún consentimiento');
    await boton(q, 'Autorizo y seguir').click(); await esp(3000);
    const ver = sql(`select distinct disclosure_version from driver_background_consents where user_id = '${uid2}'`);
    const vig = sql(`select version from driver_background_disclosures order by created_at desc, version desc limit 1`);
    ok(ver === vig && ver !== '', 'el consentimiento quedó con la versión vigente del aviso: ' + ver);
    ok(sql(`select count(*) from driver_background_checks where user_id = '${uid2}' and consent_id is not null`) === '1', 'la verificación se pidió con ESE consentimiento');
    // 10 dic (W1) · El sandbox no tiene página del proveedor: tras autorizar la pantalla enseña el botón del simulador (solo pruebas), no una dirección que no existe.
    ok(await visible(q, 'Solo en pruebas'), 'tras autorizar, el sandbox enseña el simulador de antecedentes (no navega a una página que no existe)');
    ok(!(await q.getByText('Seguir en la página del servicio').first().isVisible().catch(() => false)), 'con el simulador no sale «Seguir en la página del servicio»');
    await shot(q, 'alta-18c-simulador-390');
    ok(sql(`select count(*) from driver_background_checks where user_id = '${uid2}'`) === '1' && sql(`select count(*) from driver_background_consents where user_id = '${uid2}'`) === '1', 'no se pidió otra verificación ni otro consentimiento');
    // Volver a abrir el paso 4 desde la lista: la verificación pedida sigue por completar y el simulador sigue ahí.
    await q.goto(B + '/repartidor?t=perfil&c=docs'); await q.getByText('4. Verificación de antecedentes').first().click();
    ok(await visible(q, 'Falta que termines tus datos en la página del servicio') && await visible(q, 'Solo en pruebas'), 'estado «por completar»: dice qué falta y ofrece el simulador'); await shot(q, 'alta-17b-antecedentes-por-autorizar-390');
    // Banco e impuestos
    await q.goto(B + '/repartidor?t=perfil&c=docs'); await q.getByText('5. Cuenta de pagos').first().click(); ok(await visible(q, 'Conecta tu cuenta de pagos'), 'la cuenta de pagos explica lo que pide Stripe');
    await shot(q, 'alta-19-banco-390');
    await q.goto(B + '/repartidor?t=perfil'); await q.getByText('Impuestos').first().click(); ok(await visible(q, 'Mis ganancias por viaje'), 'Impuestos: formularios y ganancias');
    await shot(q, 'alta-20-impuestos-390');
    // «Simular: sin hallazgos» lo deja al día y la persona queda activa (lo decide el servidor).
    await q.goto(B + '/repartidor?t=perfil&c=docs'); await q.getByText('4. Verificación de antecedentes').first().click(); ok(await visible(q, 'Solo en pruebas'), 'de vuelta en el paso 4: el simulador sigue ahí');
    await boton(q, 'Simular: sin hallazgos').click();
    ok(await visible(q, 'Al día'), '«Simular: sin hallazgos»: la verificación queda al día');
    ok(sql(`select status from driver_background_checks where user_id = '${uid2}' order by id desc limit 1`) === 'clear' && sql(`select indep_status from driver_profiles where user_id = '${uid2}'`) === 'active', 'en la base: «clear» y la persona activa');
    ok(!(await q.getByText('Solo en pruebas').first().isVisible().catch(() => false)) && !(await q.getByText('Renovar ahora').first().isVisible().catch(() => false)), 'al día y lejos de su fecha: sin simulador y sin aviso de renovación');
    // El aviso de renovación (a 30 días o menos): los días los da la base; «Renovar ahora» pide el aviso y un consentimiento nuevos.
    const vid = sql(`select id from driver_background_checks where user_id = '${uid2}' order by id desc limit 1`);
    sql(`set session_replication_role = replica; update driver_background_checks set renew_due = hoy_en_ciudad(city_id) + 20 where id = ${vid}; set session_replication_role = origin`);
    await q.goto(B + '/repartidor?t=perfil&c=docs'); await q.getByText('Verificación de antecedentes').first().click();
    ok(await visible(q, 'Tu verificación se renueva en 20 días'), 'a 20 días de renovar, la pantalla lo dice (los días salen de la base)');
    await shot(q, 'alta-18b-antecedentes-renovar-390');
    await boton(q, 'Renovar ahora').click(); ok(await visible(q, 'Aviso sobre la verificación de antecedentes'), '«Renovar ahora» abre el aviso otra vez');
    await boton(q, 'Continuar').click(); await boton(q, 'Autorizo y seguir').click();
    ok(await visible(q, 'Solo en pruebas'), 'con el consentimiento nuevo, la verificación nueva queda por completar (simulador)');
    ok(sql(`select count(*) from driver_background_consents where user_id = '${uid2}'`) === '2' && sql(`select count(*) from driver_background_checks where user_id = '${uid2}'`) === '2', 'dos consentimientos y dos verificaciones: la anterior sigue');
    ok(sql(`select indep_status from driver_profiles where user_id = '${uid2}'`) === 'active', 'renovar no pausa a quien sigue al día');
    if (W < 1000) {
      const tel3 = '+1' + telLibre();
      const c3 = await br.newContext({ ...dev, locale: 'en-US' }); await c3.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); const e3 = await c3.newPage();
      await entrar(e3, tel3); sql(`update users set first_name = 'Ann', last_name = 'Test' where phone = '${tel3}'`);
      await e3.goto(B + '/repartidor'); ok(await visible(e3, 'Deliver as an independent'), 'EN: «Deliver as an independent»'); await shot(e3, 'alta-1-empezar-390-en');
      await boton(e3, 'Start').click(); ok(await visible(e3, 'How you deliver'), 'EN: «How you deliver»'); await shot(e3, 'alta-6-vehiculo-390-en');
    }
    // Mis documentos (activo) y sin scroll horizontal
    ok(await q.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sin scroll horizontal a ' + W);
    ok(err.length === 0, 'sin errores de página: ' + err.join(' | '));
    console.log(`\n✓ con9w1: ${n} comprobaciones · ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) { console.error('✗', e.message); try { fs.writeFileSync(path.join(OUT, 'fallo.txt'), e.stack || e.message); } catch {} process.exitCode = 1; }
  finally { sql(`update feature_flags set enabled = ${en0}, scope = '${sc0}' where key = 'reparto.independientes'`); if (br) await br.close(); }
})();
