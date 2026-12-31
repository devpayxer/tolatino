// 24 dic · Urgencias que se caen, en pantalla: lo que ven la persona, el negocio y el equipo en cada estado (teléfono y computadora, español e inglés), y lo nuevo del servidor: «La dirección
// está mal», la pausa con su revisión y quién la quita, la respuesta con foto a «no ha llegado nadie» y el mensaje de texto de noche solo a quien lo aceptó.
// CAPTURAS=<carpeta> deja las imágenes.
const fs = require('fs');
const { ENT, B, sql, ok, llamar, TXT, RUBROS, montar, cuantas } = require('../lib/urgencia-base.cjs');
const CAP = process.env.CAPTURAS || '';
const TEL = { width: 390, height: 844 }, PC = { width: 1360, height: 900 };
(async () => {
  const X = await montar(), H = RUBROS.hogar, A = RUBROS.auto;
  const zona = sql(`select timezone from cities where id = 'hzl'`);
  const tel = sql(`select right(phone, 10) from users where id = '${X.CL}'`);
  const idioma = (l) => sql(`update users set lang = '${l}' where id in ('${X.CL}', '${X.EQ}')`);
  // Una pestaña de teléfono (a doble densidad) con la misma sesión que la de la prueba.
  const movil = async (p) => { const c = await X.br.newContext({ viewport: TEL, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US', storageState: await p.context().storageState() }); return c.newPage(); };
  const clm = await movil(X.cl), eqm = await movil(X.eq);
  const errores = []; for (const p of [X.cl, X.eq, clm, eqm]) p.on('pageerror', (e) => errores.push(e.message));
  // Va a la pantalla, exige lo que debe decir (y lo que no) y, si hay CAPTURAS, la guarda entera en teléfono y computadora, español e inglés.
  const ver = async (quien, nombre, url, es, en, noDice = []) => {
    const [pc, mv] = quien === 'cl' ? [X.cl, clm] : [X.eq, eqm];
    for (const [l, txt] of [['es', es], ['en', en]]) {
      idioma(l);
      for (const [disp, p] of [['tel', mv], ['pc', pc]]) {
        await p.context().addCookies([{ name: 'tl_lang', value: l, url: B }]);
        await p.goto(B + url, { waitUntil: 'load' }); await p.waitForTimeout(500);
        const t = await p.evaluate(() => document.body.innerText);
        const falta = txt.filter((x) => !t.toLowerCase().includes(x.toLowerCase())), sobra = noDice.filter((x) => t.toLowerCase().includes(x.toLowerCase()));
        if (falta.length || sobra.length) { if (CAP) await p.screenshot({ path: `${CAP}/FALLO-${nombre}-${disp}-${l}.png`, fullPage: true }); }
        ok(!falta.length && !sobra.length, `${nombre} (${disp}, ${l})${falta.length ? ` · falta: ${falta.join(' | ')}` : ''}${sobra.length ? ` · sobra: ${sobra.join(' | ')}` : ''}`);
        const ancho = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (ancho > 1) throw new Error(`${nombre} (${disp}, ${l}) se sale a lo ancho ${ancho}px`);
        if (CAP) await p.screenshot({ path: `${CAP}/${nombre}-${disp}-${l}.png`, fullPage: true });
      }
    }
    idioma('es'); for (const p of [pc, mv]) await p.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
  };
  const panel = (b, det) => `/panel/${b}/hoy${det ? `?det=${det}` : ''}`;
  const noche = () => { const u = +sql(`select extract(hour from now() at time zone 'UTC')::int`); let d = 2 - u; if (d > 14) d -= 24; if (d < -12) d += 24; return `Etc/GMT${d > 0 ? '-' : '+'}${Math.abs(d)}`; };
  const st0 = () => sql(`select string_agg(distinct n.sms_status, ',') from notifications n where n.tpl = 'biz_em' and n.ref_id = (select max(number) from service_requests where user_id = '${X.CL}') and exists (select 1 from business_members m where m.user_id = n.user_id and m.kind = 'owner' and m.status = 'active' and split_part(n.href, '/', 3) = m.business_id)`); // E-3 · el mensaje de texto es para la dueña; al resto del equipo solo le llega la notificación
  try {
    X.limpiar(); sql(`update request_targets set fell_at = fell_at - interval '30 days' where business_id in ('${H.a}', '${H.b}', '${A.a}', '${A.b}') and fell_at is not null`);
    console.log('grúa · buscando, en camino, cancela el negocio');
    const E = await X.pedir('auto'); const C = await X.tomada(A.a, E);
    await ver('cl', '01-cita-en-camino', `/cita/${C}`, ['va en camino', 'Llega cerca de las', 'puedes buscar a otro', '911'], ['is on the way', 'you can find someone else', '911'], ['Llega dentro de tu franja']);
    { const hm = (m) => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }, w = +sql(`select details->>'win' from operations where number = '${C}'`); // AUT-74
      await ver('cl', '01b-cita-ventana', `/cita/${C}`, [`– ${hm(w)}`], [`– ${hm(w)}`]); }
    await ver('cl', '02-solicitud-tomada', `/pre/${E}`, ['Llega cerca de las', 'Ver en camino', '911'], ['Arrives around', 'See it on the way', '911']);
    await ver('eq', '03-panel-prometiste', panel(A.a, `cita:${C}`), ['Prometiste llegar cerca de las', 'Marca «Llegué»'], ['You promised to arrive around', 'I arrived']);
    await eqm.goto(B + panel(A.a, `cita:${C}`), { waitUntil: 'load' }); await eqm.getByRole('button', { name: 'Cancelar cita' }).first().click(); await eqm.waitForTimeout(700);
    const hoja = await eqm.evaluate(() => document.body.innerText); ok(/no vuelve a ti/.test(hoja) && /La dirección está mal/.test(hoja), 'antes de cancelar se le dice que sale a otros y no vuelve a él');
    if (CAP) await eqm.screenshot({ path: `${CAP}/04-panel-antes-de-cancelar-tel-es.png`, fullPage: true });
    console.log('«La dirección está mal»: no cuenta, la persona lo ve y puede decir que no');
    const s = await llamar(X.eq, panel(A.a), 'panel/acciones-urgencias.ts', 'urgenciaSoltarDireccion', [A.a, C, true]);
    ok(s.ok === true && sql(`select fell_why from request_targets where business_id = '${A.a}' and request_id = (select id from service_requests where number = '${E}')`) === 'address' && X.st(E) === 'sent' && !X.viva(E).includes(A.a), 'se cancela, sale a los demás sin él y queda con su motivo');
    ok(sql(`select count(*) from notifications where tpl = 'em_otra' and ref_id = '${E}' and body like '%dirección está mal%'`) === '1' && X.avisos('biz_em_cx', C) === 0, 'la persona lo lee en su aviso; al negocio no se le dice que el cliente buscó a otro');
    await ver('cl', '05-buscando-otro-direccion', `/pre/${E}`, ['no puede ir. Estamos buscando a otro', 'No se cobró nada', 'la dirección está mal', 'La dirección está bien', '911'], ['cannot make it', 'Nothing was charged', 'address is wrong', 'The address is right'], ['va en camino']);
    await ver('cl', '06-cita-caida', `/cita/${C}`, ['Estamos buscando a otro', 'Ver tu urgencia', '911'], ['looking for someone else', 'See your emergency'], ['Buscar otra hora', 'va en camino']);
    await ver('eq', '07-panel-cancelaste', panel(A.a, `cita:${C}`), ['Ya no te vuelve a salir'], ['will not come to you again']);
    await ver('eq', '08-panel-emergencia-dejada', panel(A.a, `sol:${E}`), ['Ya no te vuelve a salir'], ['will not come to you again']);
    const d = await llamar(X.cl, `/pre/${E}`, 'pre/[num]/acciones-urgencia.ts', 'urgenciaDireccionBien', [E]);
    ok(d.ok === true && sql(`select fell_why || '|' || (denied_at is not null) from request_targets where business_id = '${A.a}' and request_id = (select id from service_requests where number = '${E}')`) === 'cancelled|true', '«La dirección está bien»: ahora sí cuenta');
    await ver('cl', '09-direccion-contestada', `/pre/${E}`, ['Quedó anotado'], ['It is noted']);

    console.log('la hora pasó sin «Llegué»: ¿ya llegó?');
    const C2 = await X.tomada(A.b, E); X.prometida(C2, 20); await X.barrido();
    await ver('cl', '10-solicitud-ya-llego', `/pre/${E}`, ['¿Ya llegó', 'Buscar a otro', 'Ya no la necesito', 'Llamar a', '911'], ['arrived?', 'Find someone else', 'No longer needed', 'Call ']);
    await ver('cl', '11-cita-ya-llego', `/cita/${C2}`, ['¿Ya llegó', 'Buscar a otro', '911'], ['arrived?', 'Find someone else'], ['No llegó']);
    ok((await X.cita(C2, 'nollego')).ok === true, '«Buscar a otro»');
    await ver('cl', '12-nadie-mas', `/pre/${E}`, ['Nadie más puede ir ahora', 'ya no va', 'No se cobró nada', '911'], ['Nobody else can come right now', 'no longer coming', 'Nothing was charged'], ['va en camino']);
    await ver('eq', '13-panel-no-vayas', panel(A.b, `cita:${C2}`), ['buscó a otro. No vayas'], ['found someone else. Do not go']);

    console.log('hogar · «Llegué» y no hay nadie: el negocio contesta con su foto');
    const E2 = await X.pedir('hogar'); const D = await X.tomada(H.a, E2); ok((await X.paso(H.a, D, 'llegue')).ok === true, 'marca «Llegué»');
    await ver('cl', '14-dice-que-llego', `/pre/${E2}`, ['dice que ya llegó. ¿No hay nadie?', 'Buscar a otro', 'gas'], ['says they arrived', 'Find someone else']);
    ok((await X.cita(D, 'nollego', 1)).ok === true && X.st(E2) === 'sent', '«No hay nadie»: vuelve a salir');
    await ver('cl', '15-buscando-otro-no-llego', `/pre/${E2}`, ['Estamos buscando a otro', 'que no vaya', 'No se cobró nada'], ['looking for someone else', 'not to come', 'Nothing was charged'], ['va en camino']);
    await ver('eq', '16-panel-contesta-con-foto', panel(H.a), ['no había llegado nadie', 'Subir mi foto del lugar'], ['nobody had arrived', 'Upload my photo']);
    await eqm.goto(B + panel(H.a), { waitUntil: 'load' });
    const [elige] = await Promise.all([eqm.waitForEvent('filechooser'), eqm.getByRole('button', { name: 'Subir mi foto del lugar' }).first().click()]);
    await elige.setFiles(ENT.rec('fotos') + '/portada.jpg'); await eqm.waitForTimeout(3500);
    ok(sql(`select (reply_photo is not null) and reply_at is not null from request_targets where business_id = '${H.a}' and request_id = (select id from service_requests where number = '${E2}')`) === 't', 'la foto queda con su respuesta');
    const foto = sql(`select '/api/medios/privada/' || reply_photo from request_targets where business_id = '${H.a}' and request_id = (select id from service_requests where number = '${E2}')`);
    const pide = (p) => p.evaluate(async (u) => (await fetch(u)).status, foto);
    ok((await pide(X.eq)) === 200 && (await pide(X.cl)) === 404, 'la ve el negocio; la persona no');
    sql(`update media set uploaded_by = null where url = '${foto}'`); ok((await pide(X.eq)) === 200 && (await pide(X.cl)) === 404, 'y la ve el equipo del negocio aunque no la haya subido quien mira');

    console.log('«No había nadie» y sí estaba; y una que cayó tarde, sin buscar a otro');
    X.limpiar(); const E3 = await X.pedir('auto'), D3 = await X.tomada(A.a, E3);
    sql(`update operations set status = 'done', status_detail = 'noshow', done_at = now() where number = '${D3}'`); // cuándo se puede marcar es otra regla, con su prueba
    await ver('cl', '22-dicen-que-no-habia-nadie', `/pre/${E3}`, ['dice que no había nadie', 'Buscar a otro', 'Llamar a', '911'], ['says nobody was there', 'Find someone else', '911'], ['La visita ya terminó', 'va en camino', 'Ya no la necesito']);
    await ver('cl', '23-cita-no-habia-nadie', `/cita/${D3}`, ['dice que no había nadie', 'Buscar a otro', '911'], ['says nobody was there', 'Find someone else'], ['Cita terminada', 'va en camino']);
    X.limpiar(); const E4 = await X.pedir('hogar'), D4 = await X.tomada(H.b, E4); sql(`update service_requests set accepted_at = now() - interval '7 hours' where number = '${E4}'`); await X.suelta(H.b, D4);
    await ver('cl', '24-cayo-sin-buscar', `/pre/${E4}`, ['ya no va', 'Mándala otra vez para buscar a otro', 'Mandarla otra vez', '911'], ['is no longer coming', 'Send it again to find someone else', 'Send again'], ['Nadie más puede ir', 'No tenemos otro negocio']);

    console.log('tres caídas en 24 horas: pausa, revisión y el equipo la quita');
    X.limpiar();
    sql(`update request_targets set fell_at = fell_at - interval '30 days' where business_id in ('${H.a}', '${H.b}') and fell_at is not null and fell_why <> 'not_there'`);
    for (let i = 0; i < 3; i++) { const e = await X.pedir('hogar'); const c = await X.tomada(H.a, e); ok((await X.suelta(H.a, c)).ok === true, `caída ${i + 1}`); sql(`update service_requests set status = 'cancelled', created_at = created_at - interval '2 days', updated_at = updated_at - interval '2 days' where number = '${e}'`); }
    const e4 = await X.pedir('hogar'); ok(!X.viva(e4).includes(H.a), 'en pausa no le sale');
    await ver('eq', '17-panel-en-pausa', panel(H.a), ['Urgencias en pausa', 'Pedir revisión'], ['Emergencies paused', 'Ask for a review']);
    ok((await llamar(X.eq, panel(H.a), 'panel/acciones-urgencias.ts', 'urgenciaPedirRevision', [H.a])).ok === true, 'pide revisión');
    await ver('eq', '18-panel-revision-pedida', panel(H.a), ['Ya pediste que el equipo lo mire'], ['You already asked the team']);
    // El equipo: una persona aparte (Admin), no la dueña de esos negocios.
    const { telefonoLibre } = require('../lib/telefono-libre.cjs'); const AT = telefonoLibre('5705553');
    sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${AT}', now(), 'Ana', 'Admin', 'hzl', 'es', true) on conflict (phone) do nothing`);
    const AU = sql(`select id from users where phone = '+1${AT}'`);
    sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${AU}', 'admin', '{}', 'active', '${AU}') on conflict (user_id) do update set role = 'admin', cities = '{}', status = 'active'`);
    sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${AT}', 'urgencia-ui · Admin de la corrida') on conflict do nothing`);
    const ad = await X.nueva(AT), adm = await movil(ad);
    try {
      for (const [l, pide] of [['es', ['Para revisar', 'PIDE REVISIÓN', 'Quitar la pausa', 'no ha llegado nadie', 'contestó con su foto']], ['en', ['To review', 'ASKS FOR REVIEW', 'Lift the pause', 'nobody has arrived', 'answered with a photo']]]) {
        sql(`update users set lang = '${l}' where id = '${AU}'`);
        for (const [disp, p] of [['tel', adm], ['pc', ad]]) { await p.context().addCookies([{ name: 'tl_lang', value: l, url: B }]); await p.goto(B + '/admin/colas/urgencias', { waitUntil: 'load' }); await p.waitForTimeout(700);
          const t = (await p.evaluate(() => document.body.innerText)).toLowerCase(), falta = pide.filter((x) => !t.includes(x.toLowerCase()));
          if (CAP) await p.screenshot({ path: `${CAP}/19-admin-para-revisar-${disp}-${l}.png`, fullPage: true });
          ok(!falta.length && !t.includes(H.secreto.toLowerCase()) && !t.includes(H.calle.toLowerCase()), `19-admin (${disp}, ${l})${falta.length ? ` · falta: ${falta.join(' | ')}` : ' · sin dirección ni cómo entrar'}`); }
      }
      sql(`update users set lang = 'es' where id = '${AU}'`);
      const visto = await pide(ad); sql(`update request_targets set fell_at = fell_at - interval '8 days' where reply_photo::text = '${foto.split('/').pop()}'`); const luego = await pide(ad);
      sql(`update request_targets set fell_at = fell_at + interval '8 days' where reply_photo::text = '${foto.split('/').pop()}'`); ok(visto === 200 && luego === 404, `la foto del lugar tiene el plazo de su lista (${visto}, ${luego})`);
      const corto = await llamar(ad, '/admin/colas/urgencias', 'admin/acciones-urgencias-adm.ts', 'urgenciaQuitarPausa', [H.a, 'no']);
      const q = await llamar(ad, '/admin/colas/urgencias', 'admin/acciones-urgencias-adm.ts', 'urgenciaQuitarPausa', [H.a, 'El camión se dañó: hay factura']);
      ok(corto.ok === false && q.ok === true && sql(`select count(*) from audit_entries where action = 'urgencias.quitar_pausa' and target_id = '${H.a}' and actor_id = '${AU}' and reason like 'El camión%'`) === '1', 'la quita con un motivo, que queda en el registro');
      const e5 = await (async () => { sql(`update service_requests set status = 'cancelled' where number = '${e4}'`); return X.pedir('hogar'); })();
      ok(X.viva(e5).includes(H.a), 'y le vuelven a salir');
      sql(`update service_requests set status = 'cancelled' where number = '${e5}'`);
    } finally { sql(`update staff_members set status = 'removed' where user_id = '${AU}'`); sql(`update sessions set signed_out_at = now() where user_id = '${AU}' and signed_out_at is null`); }

    console.log('24/7 de noche: el mensaje de texto solo a quien lo aceptó; antes de encender se dice');
    X.limpiar(); sql(`update request_targets set fell_at = fell_at - interval '30 days' where business_id in ('${H.a}', '${H.b}') and fell_at is not null`);
    const antes = sql(`select coalesce(h24_noche_at::text, '') from trade_settings where business_id = '${H.a}'`);
    try {
      sql(`update cities set timezone = '${noche()}' where id = 'hzl'; update trade_settings set h24_noche_at = null where business_id in (select id from businesses where city_id = 'hzl')`);
      await X.pedir('hogar'); ok(st0() === 'apagado', `sin haberlo aceptado, de noche no sale el mensaje (${st0()})`);
      X.limpiar(); sql(`update trade_settings set h24_noche_at = now() where business_id in (select id from businesses where city_id = 'hzl')`);
      await X.pedir('hogar'); ok(st0() && st0() !== 'apagado', `quien lo aceptó, sí (${st0()})`);
      X.limpiar(); sql(`update trade_settings set h24_noche_at = null where business_id = '${H.a}'`);
    } finally { sql(`update cities set timezone = '${zona}' where id = 'hzl'`); }
    await ver('eq', '20-panel-aceptar-noche', panel(H.a).replace('/hoy', '/vendes/herramienta'), ['De noche te llega la notificación', 'Aceptar mensajes de noche'], ['At night you get the notification', 'Accept night texts']);
    await eqm.goto(B + `/panel/${H.a}/vendes/herramienta`, { waitUntil: 'load' });
    await eqm.getByRole('button', { name: 'Aceptar mensajes de noche' }).click(); await eqm.waitForTimeout(1500);
    ok(sql(`select (h24_noche_at is not null)::text from trade_settings where business_id = '${H.a}'`) === 'true', 'aceptarlo queda guardado con su fecha');
    const sw = () => eqm.getByText('Emergencias 24 h', { exact: true }).locator('xpath=ancestor::*[.//*[@role="switch"] or .//button[@aria-pressed]][1]').locator('[role="switch"], button[aria-pressed]').first();
    await sw().click(); await eqm.waitForTimeout(1500);
    ok(sql(`select h24::text || '|' || (h24_noche_at is null) from trade_settings where business_id = '${H.a}'`) === 'false|true', 'apagarlo es un toque');
    await sw().click(); await eqm.waitForTimeout(800);
    ok(/Te sonarán de noche/.test(await eqm.evaluate(() => document.body.innerText)) && sql(`select h24::text from trade_settings where business_id = '${H.a}'`) === 'false', 'al encenderlo primero se dice que suena de noche; todavía no está encendido');
    if (CAP) await eqm.screenshot({ path: `${CAP}/21-panel-antes-de-encender-tel-es.png`, fullPage: true });
    await eqm.getByRole('button', { name: 'Encender 24/7' }).click(); await eqm.waitForTimeout(1500);
    ok(sql(`select h24::text from trade_settings where business_id = '${H.a}'`) === 'true', 'encendido');
    console.log('app nueva: con quien ya va en camino, «Está mal» cancela esa urgencia');
    X.limpiar(); sql(`update request_targets set fell_at = fell_at - interval '30 days' where business_id in ('${H.a}', '${H.b}', '${A.a}', '${A.b}') and fell_at is not null`);
    const lim = sql(`select enabled::text from feature_flags where key = 'cliente.limpio'`), E9 = await X.pedir('auto'), C9 = await X.tomada(A.a, E9);
    const s9 = await llamar(X.eq, panel(A.a), 'panel/acciones-urgencias.ts', 'urgenciaSoltarDireccion', [A.a, C9, true]), D9 = await X.tomada(A.b, E9);
    try {
      sql(`update feature_flags set enabled = true where key = 'cliente.limpio'`);
      for (let i = 0; i < 20; i++) { await clm.goto(B + `/pre/${E9}`, { waitUntil: 'load' }); if (await clm.getByRole('button', { name: 'Está mal' }).count()) break; await clm.waitForTimeout(1500); }
      await clm.getByRole('button', { name: 'Está mal' }).click(); await clm.getByRole('button', { name: 'Cancelar esta' }).click(); await clm.waitForTimeout(2500);
      const fin = sql(`select status from operations where number = '${D9}'`); ok(s9.ok === true && fin === 'cancelled', `la visita queda cancelada (${fin})`);
    } finally { sql(`update feature_flags set enabled = ${lim} where key = 'cliente.limpio'`); }
    ok(!errores.length, 'sin errores de página' + (errores.length ? ': ' + errores[0] : ''));
    console.log(`✓ urgencia-ui: ${cuantas()} comprobaciones`);
  } finally {
    idioma('es'); sql(`update cities set timezone = '${zona}' where id = 'hzl'; update trade_settings set h24 = true where business_id in ('${H.a}', '${H.b}', '${A.a}', '${A.b}')`);
    sql(`update request_targets set fell_at = fell_at - interval '30 days', review_asked_at = null where business_id in ('${H.a}', '${H.b}', '${A.a}', '${A.b}') and fell_at is not null and fell_at > now() - interval '8 days'`);
    await X.fin();
  }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
