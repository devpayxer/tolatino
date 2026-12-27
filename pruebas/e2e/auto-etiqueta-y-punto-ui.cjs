// 24 dic (permisos y zona) · Por la PANTALLA real (teléfono 393 y escritorio 1440, ES y EN), con un taller propio que se cierra al terminar:
//   1. La inspección del estado sin etiqueta: el cliente no la ve; el panel dice qué falta; el dueño la declara ahí; el equipo la verifica desde Colas; la inspección sale sola.
//   2. A domicilio sin punto en el mapa: la ficha y la hoja lo dicen y ofrecen llamar o ir; el enlace directo a reservar vuelve a la hoja; el panel y «Lo que sigue» piden el punto. Con él, vuelve.
// El servidor, regla por regla: inspeccion-estado.cjs y domicilio-sin-punto.cjs. Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/auto-etiqueta-y-punto-ui.cjs [carpeta]
const { chromium } = require('playwright');
const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, B } = X, api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '', ADM = '5705550199';
const VISTAS = [{ k: 'telefono', viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, { k: 'escritorio', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }];
(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = []; let taller = null;
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), P = X.negocio('NEG-AUTO', 'insp', Dora); taller = P.id;
    sql(`update businesses set name = 'Taller Peña CN', phone = '+15705550100', subcategory_ids = '{NEG-AUTO-06}', geo = null, service_radius_mi = 15 where id = '${taller}'`);
    sql(`insert into business_stats_cache (business_id, plan) values ('${taller}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
    sql(`insert into item_sections (business_id, module, name) values ('${taller}', 'svc', '{"es":"Mantenimiento","en":"Maintenance"}')`);
    const svc = (es, en, k, cents, a) => sql(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, duration_min, sell, status, svc_attrs) select '${taller}', 'svc', max(id), '{"es":"${es}","en":"${en}"}', ${cents}, '${k}', 45, true, 'live', '${JSON.stringify(a)}'::jsonb from item_sections where business_id = '${taller}' returning id`).split('\n')[0];
    svc('Inspección estatal', 'State inspection', 'insp', 4500, { w: 'espera' }); const aceite = svc('Cambio de aceite', 'Oil change', 'fijo', 5500, { w: 'espera' }), dom = svc('Batería donde estás', 'Battery where you are', 'fijo', 12000, { w: 'dom' }); void aceite;
    const tabs = new Map();
    const tab = async (quien, v, lang) => { const k = `${quien.id}|${v.k}|${lang}`;
      if (!tabs.has(k)) { const { k: _n, ...o } = v, ctx = await br.newContext({ ...o, storageState: await ((o.isMobile && quien.pTel) || quien.p).context().storageState() }); await ctx.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await ctx.newPage(); p.on('pageerror', (e) => errores.push(e.message)); await p.goto(B + '/'); await p.waitForLoadState('networkidle').catch(() => undefined); tabs.set(k, p); }
      return tabs.get(k); };
    const ir = async (p, u) => { await p.goto(B + u); await p.waitForLoadState('networkidle').catch(() => undefined); };
    const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
    const hay = async (p, re, m) => { const l = p.getByText(re).locator('visible=true').first(); await l.waitFor({ timeout: 20000 }).catch(async () => { throw new Error(`ASSERT ${m} · no sale ${re}: ${(await texto(p)).slice(0, 1200)}`); }); ok(true, m); return l; };
    const cada = async (quien, url, nombre, hacer) => { for (const v of VISTAS) for (const lang of ['es', 'en']) { const p = await tab(quien, v, lang); await ir(p, url); const en = await hacer(p, lang === 'es', `${v.k} ${lang}`); if (FOTOS) { if (en) await en.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await p.screenshot({ path: `${FOTOS}/${nombre}-${v.k}-${lang}.png` }); } } };
    const ficha = `/n/${taller}?tab=svc`, lic = `/panel/${taller}/pagina/lic`;

    console.log('1 · La inspección y su etiqueta');
    await cada(Ana, ficha, 'insp-1-cliente-sin-etiqueta', async (p, es, m) => { const l = await hay(p, es ? /Cambio de aceite/ : /Oil change/, `${m}: los demás servicios salen`); ok(!/Inspección estatal|State inspection/.test(await texto(p)), `${m}: la inspección no sale`); return l; });
    await cada(Dora, lic, 'insp-2-panel-falta', async (p, es, m) => { const l = await hay(p, es ? /^Inspector autorizado por el estado$/ : /^State-authorized inspector$/, `${m}: el panel nombra lo que falta`); await hay(p, es ? /Soy inspector autorizado/ : /I’m an authorized inspector/, `${m}: y lo declara ahí`); return l; });
    // Un estado que todavía no se comprobó: el panel no afirma que ahí la pidan.
    sql(`insert into cities select (jsonb_populate_record(c, jsonb_build_object('id', 'prueba-nj', 'name', 'Prueba NJ', 'state', 'NJ', 'status', 'on', 'zips', '{}'::text[]))).* from cities c where c.id = 'hzl' on conflict (id) do update set status = 'on'; update businesses set city_id = 'prueba-nj' where id = '${taller}'`);
    await cada(Dora, lic, 'insp-2b-panel-sin-comprobar', async (p, es, m) => { const l = await hay(p, es ? /Todavía no comprobamos las reglas/ : /We haven’t checked/, `${m}: dice que su estado no se ha comprobado`); await hay(p, es ? /escríbenos por Ayuda y Soporte/ : /write to us from Help and Support/, `${m}: y qué hacer`); ok(!/la hace solo un taller autorizado|Only an authorized shop/.test(await texto(p)), `${m}: sin afirmar que ahí la pidan`); return l; });
    sql(`update businesses set city_id = 'hzl' where id = '${taller}'; update cities set status = 'off' where id = 'prueba-nj'`);
    // El equipo entra una vez por vista: su sesión recuerda el ancho con que entró.
    const entra = async (v) => { const { k: _k, ...o } = v, p = await (await br.newContext(o)).newPage(); await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${ADM}'`); const c0 = await api(p, '/api/cuenta/codigo', { telefono: ADM }); await api(p, '/api/cuenta/verificar', { telefono: ADM, codigo: c0.codigoPrueba }); return p; };
    const adm = { id: 'adm', p: await entra(VISTAS[1]), pTel: await entra(VISTAS[0]) };
    const sinDecir = sql(`select id from queue_items where queue = 'lic' and status = 'open' and subject_kind = 'business' and subject_id = '${taller}'`).split('\n')[0]; ok(/^\d+$/.test(sinDecir), 'la ofrece sin declararla: le llega al equipo');
    await cada(adm, `/admin/colas?cola=lic&caso=${sinDecir}`, 'insp-2c-equipo-sin-declarar', async (p, es, m) => { const l = await hay(p, es ? /no ha dicho que es inspector autorizado/ : /hasn’t said it is an authorized inspector/, `${m}: Colas explica el caso`); await hay(p, es ? /^Ya le escribimos$/ : /^We wrote to them$/, `${m}: y cómo se cierra`); return l; });
    const d = await tab(Dora, VISTAS[0], 'es'); await ir(d, lic); await d.getByText(/^Soy inspector autorizado$/).locator('visible=true').first().click(); await hay(d, /Ya la declaraste/, 'el dueño la declara: en revisión');
    await cada(Dora, lic, 'insp-3-panel-revision', async (p, es, m) => hay(p, es ? /Ya la declaraste/ : /You declared it/, `${m}: en revisión`));
    const caso = sql(`select q.id from queue_items q join licenses l on l.id::text = q.subject_id where q.queue = 'lic' and q.status = 'open' and l.business_id = '${taller}'`).split('\n')[0]; ok(/^\d+$/.test(caso) && sql(`select status from queue_items where id = ${sinDecir}`) === 'decided', 'sale en la cola del equipo y el caso de antes se cierra solo');
    await cada(adm, `/admin/colas?cola=lic&caso=${caso}`, 'insp-4-equipo-cola', async (p, es, m) => { const l = await hay(p, es ? /^Verificar etiqueta$/ : /^Verify label$/, `${m}: el equipo la verifica desde su caso`); ok(!/Verificada con vencimiento|Verified with expiration/.test(await texto(p)), `${m}: sin fecha ni número`); return l; });
    const a = await tab(adm, VISTAS[1], 'es'); await ir(a, `/admin/colas?cola=lic&caso=${caso}`); await a.getByText(/^Verificar etiqueta$/).locator('visible=true').first().click(); await a.getByRole('textbox').last().fill('Está en el registro oficial [prueba]'); await a.getByRole('button', { name: 'Verificar', exact: true }).last().click();
    for (let i = 0; i < 40 && sql(`select 'inspector' = any(filter_values) from businesses where id = '${taller}'`) !== 't'; i++) await new Promise((r) => setTimeout(r, 250));
    ok(sql(`select l.status || '|' || q.status from licenses l join queue_items q on q.subject_id = l.id::text and q.queue = 'lic' where l.business_id = '${taller}'`) === 'valid|decided', 'verificada con motivo: la licencia vale y el caso se cierra');
    ok(sql(`select count(*) from audit_entries where target_id = '${taller}' and action = 'negocio.declarado.verificar'`) === '1', 'queda en la auditoría');
    await cada(Ana, ficha, 'insp-5-cliente-verificada', async (p, es, m) => hay(p, es ? /^Inspección estatal$/ : /^State inspection$/, `${m}: la inspección sale sola`));
    await cada(Dora, lic, 'insp-6-panel-verificada', async (p, es, m) => hay(p, es ? /tu inspección sale en tu página/ : /your inspection shows on your page/, `${m}: el panel lo dice`));

    console.log('2 · A domicilio, sin punto en el mapa');
    await cada(Ana, ficha, 'dom-1-ficha', async (p, es, m) => hay(p, es ? /TODAVÍA NO ATIENDE A DOMICILIO/ : /NO HOME SERVICE YET/, `${m}: la lista lo dice`));
    await cada(Ana, `/n/${taller}/visita?s=${dom}`, 'dom-2-hoja', async (p, es, m) => { const l = p.locator('[data-pieza="sin-domicilio"]').locator('visible=true').first(); await l.waitFor({ timeout: 20000 }); const t = await texto(p);
      ok((es ? /todavía no puede atender a domicilio/ : /can’t do home service yet/).test(t) && !/fuera de la zona|outside/i.test(t), `${m}: el enlace directo a reservar lo dice, sin «fuera de la zona»`);
      ok((es ? /Llamar al negocio/ : /Call the business/).test(t) && (es ? /Cómo llegar/ : /Directions/).test(t), `${m}: ofrece llamar o ir`); return l; });
    await cada(Dora, `/panel/${taller}/vendes/servicios`, 'dom-3-panel', async (p, es, m) => hay(p, es ? /Te falta tu punto en el mapa/ : /Your point on the map is missing/, `${m}: el panel lo dice donde están sus servicios`));
    { const p = await tab(Dora, VISTAS[0], 'es'); await ir(p, `/panel/${taller}/vendes/servicios`); await p.getByText('Batería donde estás').locator('visible=true').first().click(); await hay(p, /Vas donde está el carro/, 'en el servicio, «Vas donde está el carro»'); const l = await hay(p, /Te falta tu punto en el mapa/, 'y ahí mismo se dice que falta el punto'); if (FOTOS) { await l.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await p.screenshot({ path: `${FOTOS}/dom-4-panel-servicio-telefono-es.png` }); }
      await p.getByText(/^Dirección y mapa$/).locator('visible=true').first().click(); await p.waitForURL(/\/pagina\/dir/, { timeout: 15000 }); ok(true, 'y lleva a Dirección y mapa'); }
    sql(`insert into onboarding_drafts (user_id, step, answers, business_id, completed_at) values ('${Dora.id}', 'listo', '{}'::jsonb, '${taller}', now())`);
    await cada(Dora, '/publica?paso=H1', 'dom-5-lo-que-sigue', async (p, es, m) => { const l = await hay(p, es ? /^Pon tu punto en el mapa$/ : /^Put your point on the map$/, `${m}: «Lo que sigue» pide el punto`); await hay(p, es ? /Vas donde está el carro: hasta que lo pongas/ : /You go to the car: until you add it/, `${m}: y dice por qué`); return l; });
    sql(`update businesses set geo = st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography where id = '${taller}'`);
    await cada(Ana, `/n/${taller}/visita?s=${dom}`, 'dom-6-con-punto', async (p, es, m) => { const l = await hay(p, es ? /Dónde está tu carro/ : /Where is your car|Where your car is/, `${m}: con el punto, se reserva a domicilio`); return l; });
    ok(!errores.length, `sin errores en la pantalla ${errores.slice(0, 2).join(' | ')}`);
    console.log('TODO BIEN');
  } catch (e) { console.log('  ✗', e.message); process.exitCode = 1; } finally {
    sql(`update businesses set city_id = 'hzl' where city_id = 'prueba-nj'; update cities set status = 'off' where id = 'prueba-nj'`);
    if (taller) sql(`delete from onboarding_drafts where business_id = '${taller}'; update items set status = 'hidden', sell = false where business_id = '${taller}'; update businesses set status = 'suspended', filter_values = array_remove(filter_values, 'inspector') where id = '${taller}'; update queue_items set status = 'decided', decision = 'withdrawn', decided_at = now() where business_id = '${taller}' and status = 'open'`);
    await br.close();
  }
})();
