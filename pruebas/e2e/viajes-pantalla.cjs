// 23 dic (Transporte TR-2) · Lo del cliente y lo del dueño en pantalla, en teléfono y computadora, ES y EN: «¿A dónde vas?» (destino y día) en la categoría, el permiso con su estado y su
// fecha en la ficha, «Te avisamos» sin interruptor al reservar, y «Te falta esto» en Tu herramienta. Capturas en docs/capturas/transporte/ (PRUEBAS_CAPTURAS cambia el destino).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/viajes-pantalla.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const B = ENT.B, VAN = 'van-express-nyc', DUENO = '5705550322', CAP = process.env.PRUEBAS_CAPTURAS || path.join(ENT.RAIZ, 'docs', 'capturas', 'transporte'); fs.mkdirSync(CAP, { recursive: true });
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 };
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const texto = async (p) => (await p.innerText('body')).replace(/\u00ad/g, '').replace(/\s+/g, ' ');
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const contiene = (p, t) => espera(async () => (await texto(p)).toLowerCase().includes(t.toLowerCase()));
// 1 ene · Los dos diseños del cliente (interruptor cliente.limpio): `[data-lc]` en la página = el nuevo. Se comprueba lo mismo en los dos.
const esNuevo = async (p) => (await p.locator('[data-lc]').count()) > 0;

(async () => {
  const br = await chromium.launch(), err = [];
  const nueva = async (o, lang) => { const c = await br.newContext(o); if (lang === 'en') await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const foto = async (p, n, ancla) => { if (ancla) await ancla.first().evaluate((x) => { x.scrollIntoView({ block: 'start' }); window.scrollBy(0, -130); }); await p.waitForTimeout(400); await p.screenshot({ path: path.join(CAP, `${n}.png`) }); };
  const cabe = async (p, d) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${d}: nada se sale del ancho`);
  const ruta = sql(`select id from items where business_id = '${VAN}' and svc_kind = 'asiento' and svc_attrs->>'st' = 'NY' and removed_at is null and sell order by id limit 1`), man = sql(`select ((now() at time zone c.timezone)::date + 1)::text from businesses b join cities c on c.id = b.city_id where b.id = '${VAN}'`);
  const antes = sql(`select coalesce(json_agg(json_build_object('id', id, 'sal', svc_attrs->'sal')), '[]') from items where id = ${ruta}`);
  try {
    for (const [d, o] of [['tel', TEL], ['esc', ESC]]) for (const lang of ['es', 'en']) {
      const es = lang === 'es', E = (a, b) => (es ? a : b), n = `${d}-${lang}`;
      const p = await nueva(o, lang); await p.goto(B + '/c/transporte');
      const f = p.locator('[data-buscar-viaje]').filter({ visible: true }); await f.first().waitFor(); ok(await contiene(p, E('¿A dónde vas?', 'Where are you going?')), `${n}: «¿A dónde vas?» en la categoría`);
      const ops = await f.locator('select[name=destino] option').allInnerTexts(), dias = await f.locator('select[name=dia] option').count(); ok(ops.some((x) => /Washington Heights/.test(x)) && dias === 8, `${n}: los destinos de los negocios y sus 7 días`);
      await foto(p, `viaje-${n}-1-buscar`);
      await f.locator('select[name=destino]').selectOption('washington-heights-ny'); await f.locator('select[name=dia]').selectOption(man); await f.getByRole('button', { name: E('Buscar viaje', 'Find a ride') }).click();
      await p.waitForURL(/destino=washington-heights-ny.*dia=|dia=.*destino=/); await p.locator(`a[href^="/n/${VAN}"]`).filter({ visible: true }).first().waitFor(); ok(await contiene(p, E('Con un lugar libre ese día.', 'With a seat open that day.')), `${n}: con destino y mañana sale quien va`);
      ok((await p.locator(`a[href^="/n/"]`).evaluateAll((L) => [...new Set(L.map((x) => x.getAttribute('href').split(/[?#]/)[0]))])).length === 1, `${n}: y solo quien va`);
      await cabe(p, `búsqueda ${n}`); await foto(p, `viaje-${n}-2-resultado`);
      // En el nuevo los permisos van juntos en una línea del Resumen, cada uno con su nombre y su fecha.
      await p.goto(B + `/n/${VAN}`); await p.locator('h1').filter({ visible: true }).first().waitFor(); const nuevo = await esNuevo(p);
      ok(await contiene(p, nuevo ? E('verificadas por To’Latino', 'verified by To’Latino') : E('verificada por To’Latino', 'verified by To’Latino')), `${n}: la ficha dice el permiso verificado`);
      const permisos = Number(sql(`select count(*) from licenses where business_id = '${VAN}' and status = 'valid' and expires_on is not null`));
      const ancla = nuevo ? p.locator('[data-screen-label="Resumen · licencia"]').filter({ visible: true }) : p.getByText(E('LICENCIA', 'LICENSE'), { exact: true }).filter({ visible: true });
      const lic = nuevo ? ((await ancla.first().innerText()).match(E(/, vence el /g, /, expires /g)) || []).length : await ancla.count(); ok(lic > 0 && (!nuevo || lic === permisos), `${n}: cada permiso con su línea o su fecha (${lic})`); await foto(p, `viaje-${n}-3-permiso`, ancla);
      await entrar(p, '5705550122'); await p.goto(B + `/n/${VAN}/viaje?s=${ruta}`); await p.locator('h1').or(p.getByRole('button', { name: E('Continuar', 'Continue') })).filter({ visible: true }).first().waitFor(); await p.waitForLoadState('networkidle').catch(() => {});
      if (d === 'tel' && !(await esNuevo(p))) { // en el viejo, en el teléfono son tres pasos y «Te avisamos» está en el último; el nuevo es una sola hoja
        const sig = p.getByRole('button', { name: E('Continuar', 'Continue') }).filter({ visible: true }), radio = p.getByRole('radio').filter({ visible: true });
        await sig.click(); await radio.first().waitFor(); await radio.nth(1).click(); await p.locator('[role=radio]:not([aria-disabled="true"])').filter({ visible: true }).last().click(); await sig.click(); await p.locator('[data-avisos-viaje]').filter({ visible: true }).waitFor();
      }
      ok(await contiene(p, E('Te avisamos', (await esNuevo(p)) ? 'We let you know' : 'We keep you posted')) && !(await p.getByRole('switch', { name: E('Recordatorio', 'Reminder') }).count()), `${n}: al reservar, «Te avisamos» sin un interruptor que no hacía nada`);
      await cabe(p, `reserva ${n}`); await foto(p, `viaje-${n}-4-reservar`, p.locator('[data-avisos-viaje]').filter({ visible: true })); await p.context().close();
    }
    sql(`update items set svc_attrs = jsonb_set(svc_attrs, '{sal}', '[]') where id = ${ruta}`);
    for (const [d, o] of [['tel', TEL], ['esc', ESC]]) for (const lang of ['es', 'en']) {
      const E = (a, b) => (lang === 'es' ? a : b), n = `${d}-${lang}`, p = await nueva(o, lang); await entrar(p, DUENO); if (lang === 'en') await p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
      await p.goto(B + `/panel/${VAN}/vendes/herramienta`); ok(await contiene(p, E('TE FALTA ESTO', 'WHAT IS LEFT')) && await contiene(p, E('Marca a qué hora sales', 'Mark your departure times')), `${n}: el panel dice lo que falta`);
      ok(await contiene(p, E('TUS PERMISOS', 'YOUR PERMITS')), `${n}: y los permisos verificados`); await cabe(p, `panel ${n}`); await foto(p, `viaje-${n}-5-te-falta`); await p.context().close();
    }
    // Lo que encontró la revisión en pantalla (23 dic): quién cobra, el equipaje y el nombre del precio, el borrador de la caja y «Otra hora».
    const CJ = 'envios-quisqueya-cargo', caja = sql(`select id from items where business_id = '${CJ}' and svc_kind = 'caja' and sell and removed_at is null and viaje_permiso(id) = 'ok' order by id limit 1`);
    require('../lib/negocio-nuevo.cjs').direccion('5705550122');
    for (const [d, o] of [['tel', TEL], ['esc', ESC]]) for (const lang of ['es', 'en']) {
      const E = (a, b) => (lang === 'es' ? a : b), n = `${d}-${lang}`, p = await nueva(o, lang);
      // En el nuevo, cómo se paga y lo del envío van en la pestaña «Viajes» de la página; en el viejo, en el Resumen.
      await p.goto(B + '/n/taxi-latino-hzl'); await p.locator('h1').filter({ visible: true }).first().waitFor(); const tab = (await esNuevo(p)) ? '?tab=svc' : ''; if (tab) await p.goto(B + `/n/taxi-latino-hzl${tab}`);
      const pago = p.getByText(/^pago$|^payment$/i).filter({ visible: true });
      ok(await contiene(p, E('Le pagas directo al negocio', 'You pay the business directly')) && !/Se retiene en tu tarjeta|Con tarjeta al confirmar|Held on your card|By card on confirmation/.test(await texto(p)), `${n}: sin cobro en la app, la ficha no promete una retención`);
      await cabe(p, `taxi ${n}`); await foto(p, `viaje-${n}-6-paga-al-negocio`, pago);
      await p.goto(B + `/n/${CJ}${tab}`); ok(await contiene(p, E('El precio del envío es cerrado', 'The shipping price is fixed')) && !/maletas incluidas|bags included/.test(await texto(p)), `${n}: un negocio de cajas habla de envíos y no de maletas`);
      await entrar(p, '5705550122'); if (lang === 'en') await p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
      await p.goto(B + `/n/${CJ}/viaje?s=${caja}`); const quien = p.locator('input[maxlength="80"]').filter({ visible: true }).first(); await quien.fill('Rosa Peralta');
      await p.getByRole('button', { name: E('otra dirección', 'another address') }).filter({ visible: true }).first().click(); await p.waitForURL(/cuenta\/direcciones\?volver=/);
      await p.getByRole('button', { name: E('Volver', 'Back'), exact: true }).or(p.getByRole('link', { name: E('Volver', 'Back'), exact: true })).filter({ visible: true }).first().click(); await p.waitForURL(new RegExp(`/n/${CJ}/viaje\\?s=${caja}`));
      ok(await espera(async () => (await quien.inputValue().catch(() => '')) === 'Rosa Peralta'), `${n}: ir a guardar una dirección y volver no borra lo escrito`); ok(await p.evaluate(() => !Object.keys(sessionStorage).some((k) => k.startsWith('viaje-borrador'))), `${n}: y el destinatario no queda guardado en el teléfono`); await foto(p, `viaje-${n}-7-borrador`); await p.context().close();
    }
    const num = `V-8${String(Date.now()).slice(-7)}`, op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, pay_mode, respond_by, client_key, is_test)
      select '${num}', 'trip', b.city_id, b.id, (select id from users where phone = '+15705550122'), 'pending', ((((now() at time zone 'America/New_York')::date + 2) + time '10:00') at time zone 'America/New_York'), 60, jsonb_build_object('k', 'caja', 'boxes', 1, 'svcId', '${caja}', 'svc', '{"es":"Caja","en":"Box"}'::jsonb), 9000, 9000, 'local', now() + interval '1 day', gen_random_uuid(), true from businesses b where b.id = '${CJ}' returning id`).split('\n')[0];
    try { for (const [d, o] of [['tel', TEL], ['esc', ESC]]) {
      const p = await nueva(o, 'en'); await entrar(p, sql(`select right(u.phone, 10) from business_members m join users u on u.id = m.user_id where m.business_id = '${CJ}' and m.role->>'en' = 'Owner' limit 1`)); await p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
      await p.goto(B + `/panel/${CJ}/hoy?det=viaje:${num}`); await require('../lib/detalle.cjs').detalleOPagina(p).getByRole('button', { name: 'Another time' }).filter({ visible: true }).first().click(); ok(await contiene(p, 'WHAT TIME CAN YOU DO'), `${d}: «Otra hora» de una caja enseña las horas`);
      const h = sql(`select extract(month from d)::int || '/' || extract(day from d)::int from (select (now() at time zone 'America/New_York')::date + 2 as d) x`); ok((await texto(p)).includes(h), `${d}: en inglés la fecha es mes/día (${h})`); await foto(p, `viaje-${d}-en-8-otra-hora`, p.getByText('WHAT TIME CAN YOU DO').filter({ visible: true })); await p.context().close();
    } } finally { sql(`delete from operations where id = ${op}`); }
    // S-56 · Un servicio que cambió de tipo: el equipo lo ve por revisar en Permisos por estado y en la ficha del negocio, y lo da por revisado con su motivo.
    const TX = 'taxi-latino-hzl', antesTx = sql(`select subcategory_ids from businesses where id = '${TX}'`);
    const esc = sql(`insert into items (business_id, module, name, price_cents, duration_min, svc_kind, svc_attrs, sell, status, subcategory_id) values ('${TX}', 'svc', '{"es":"Ruta de la escuela","en":"School route"}', 2000, 60, 'priv', '{"st":"PA"}', false, 'live', 'NEG-TRANS-08') returning id`).split('\n')[0];
    try {
      sql(`update businesses set subcategory_ids = subcategory_ids || '{NEG-TRANS-08}'::text[] where id = '${TX}'; update businesses set subcategory_ids = '${antesTx}' where id = '${TX}'`);
      for (const [d, o] of [['tel', TEL], ['esc', ESC]]) for (const lang of d === 'tel' ? ['en', 'es'] : ['es']) {
        const E = (a, b) => (lang === 'es' ? a : b), p = await nueva(o, lang); await entrar(p, '5705550199'); await p.context().addCookies([{ name: 'tl_lang', value: lang, url: B }]);
        await p.goto(B + '/admin/catalogo?tab=perm'); ok(await contiene(p, E('CAMBIARON DE TIPO', 'CHANGED TYPE')) && await contiene(p, E('Ruta de la escuela', 'School route')), `${d}-${lang}: Permisos por estado enseña lo que está por revisar`); await cabe(p, `permisos ${d}`); await foto(p, `admin-${d}-${lang}-tipo-1-lista`);
        await p.getByText(E('Ruta de la escuela', 'School route')).filter({ visible: true }).first().click(); await p.waitForURL(new RegExp(`/admin/negocios/${TX}\\?tab=vende`)); ok(await contiene(p, E('POR REVISAR', 'TO REVIEW')) && await contiene(p, E('Cambió de tipo: antes pedía', 'Changed type: it used to need')), `${d}-${lang}: y su ficha dice qué pedía antes`);
        await cabe(p, `ficha ${d}`); const bot = p.getByRole('button', { name: E('Dar por revisado', 'Mark reviewed') }).filter({ visible: true }).last(); await foto(p, `admin-${d}-${lang}-tipo-2-ficha`, bot);
        if (d === 'esc') { await bot.click(); await p.locator('textarea').filter({ visible: true }).first().fill('Motivo de la prueba'); await foto(p, 'admin-esc-es-tipo-3-hoja'); await p.getByRole('button', { name: /^(Confirmar|Guardar|Listo|Dar por revisado)$/ }).filter({ visible: true }).last().click(); ok(await espera(async () => sql(`select kinds_before from items where id = ${esc}`) === '{}'), 'con su motivo, queda revisado'); }
        await p.context().close(); }
    } finally { sql(`update businesses set subcategory_ids = '${antesTx}' where id = '${TX}'; delete from items where id = ${esc}; update items set kinds_before = '{}' where business_id = '${TX}'`); }
    ok(!err.length, `sin errores en las pantallas (${err.slice(0, 2).join(' | ')})`); console.log('VIAJES-PANTALLA en verde');
  } finally { await br.close().catch(() => {}); for (const x of JSON.parse(antes)) sql(`update items set svc_attrs = jsonb_set(svc_attrs, '{sal}', '${JSON.stringify(x.sal)}') where id = ${x.id}`); }
})().catch((e) => { console.error(e); process.exit(1); });
