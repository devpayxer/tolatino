// 25 dic (cierre de Hogar) · Por la PANTALLA real, teléfono 393 y escritorio 1440, ES y EN, con un negocio y personas propios:
//   1. HGR-57: el panel cuenta como «se ven en tu página» solo los servicios que de verdad salen; el que no tiene precio no cuenta, y con su precio sí.
//   2. HGR-54: la visita de un plan, y la que vuelve sin cargo por garantía, dicen que no se cobra nada; la normal sigue con su total.
//   4. HGR-60: la reserva con cotización enseña la casa cotizada, no la principal.   5. HGR-59: un plan de meses fijos se contrata con la visita a meses; sin días, se dice y se ofrece llamar.
//   6. Al comparar presupuestos sale lo que incluye cada uno; el plan en pausa por la tarjeta no dice «Próxima visita»; «No lo hacemos» no promete otros negocios.
//   3. HGR-30: «Agregar casa» sin una dirección libre: se guarda la dirección y al volver el formulario de esa casa ya está abierto; una dirección ajena en el enlace no abre nada.
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/hogar-cierre-ui.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, B } = X, ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const VISTAS = [{ k: 'telefono', viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, { k: 'escritorio', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }];
(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Otra = await X.persona(br, 'Otra'), Dora = await X.persona(br, 'Dora'), N = X.negocio('NEG-HOGAR', 'hcierre', Dora), primero = (s) => s.split('\n')[0];
    const tabs = new Map();
    const tab = async (quien, v, lang) => { const k = `${quien.id}|${v.k}|${lang}`;
      if (!tabs.has(k)) { const { k: _n, ...o } = v, ctx = await br.newContext({ ...o, storageState: await quien.p.context().storageState() }); await ctx.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await ctx.newPage(); p.on('pageerror', (e) => errores.push(e.message)); tabs.set(k, p); }
      return tabs.get(k); };
    const ir = async (p, u) => { await p.goto(B + u); await p.waitForLoadState('networkidle').catch(() => undefined); };
    const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
    const hay = async (p, re, m) => { const l = p.getByText(re).locator('visible=true').first(); await l.waitFor({ timeout: 20000 }).catch(async () => { throw new Error(`ASSERT ${m} · no sale ${re}: ${(await texto(p)).slice(0, 1500)}`); }); ok(true, m); return l; };
    const cada = async (quien, url, nombre, hacer) => { for (const v of VISTAS) for (const lang of ['es', 'en']) { const p = await tab(quien, v, lang); await ir(p, url); const en = await hacer(p, lang === 'es', `${v.k} ${lang}`); if (FOTOS) { if (en) await en.scrollIntoViewIfNeeded(); await p.waitForTimeout(350); await p.screenshot({ path: `${FOTOS}/${nombre}-${v.k}-${lang}.png` }); } } };

    console.log('1 · Los que se ven');
    sql(`insert into business_stats_cache (business_id) values ('${N.id}') on conflict do nothing`); // sin ella su página no abre
    sql(`insert into item_sections (business_id, module, name) values ('${N.id}', 'svc', '{"es":"Plomería","en":"Plumbing"}')`);
    const svc = (es, en, cents) => primero(sql(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, duration_min, sell, status, svc_attrs) select '${N.id}', 'svc', max(id), '{"es":"${es}","en":"${en}"}', ${cents}, 'fijo', 60, true, 'live', '{}'::jsonb from item_sections where business_id = '${N.id}' returning id`));
    svc('Destape de drenaje', 'Drain cleaning', 18500); const sin = svc('Cambio de llave', 'Faucet swap', 0); sql(`update items set subcategory_id = 'NEG-HOGAR-01' where id = ${sin}`); // del catálogo y en $0: todavía sin precio
    await cada(Dora, `/panel/${N.id}/vendes/servicios`, 'panel-cuantos-se-ven', (p, es, m) => hay(p, es ? /^1 de 2 se ven en tu página$/ : /^1 of 2 show on your page$/, `${m}: el que no tiene precio no cuenta`));
    { const p = await tab(Ana, VISTAS[0], 'es'); await ir(p, `/n/${N.id}?tab=svc`); const t = await texto(p); ok(/Destape de drenaje/.test(t) && !/Cambio de llave/.test(t), 'y es lo que sale en su página', t.slice(0, 700)); }
    sql(`update items set price_cents = 9500 where id = ${sin}`); { const p = await tab(Dora, VISTAS[0], 'es'); await ir(p, `/panel/${N.id}/vendes/servicios`); await hay(p, /^2 de 2 se ven en tu página$/, 'con su precio, cuentan los dos'); }

    console.log('2 · La visita que ya está cubierta');
    const plan = X.cita(N.id, Ana, 'hogar', 60 * 26, { total: 0, det: { plan: 'PL-0' } }), gar = X.cita(N.id, Ana, 'hogar', 60 * 50, { total: 0, det: { warr: 'H-0' } }), normal = X.cita(N.id, Ana, 'hogar', 60 * 74, { total: 18500 });
    for (const [n, k, re, nota] of [[plan, 'plan', [/Incluida en su plan/, /Included in their plan/], [/La incluye su plan: no cobras nada al terminar/, /Their plan includes it: you collect nothing/]], [gar, 'garantia', [/Sin cargo · garantía/, /No charge · warranty/], [/Es por garantía, sin cargo/, /It is under warranty/]]])
      await cada(Dora, `/panel/${N.id}/hoy?det=cita:${n}`, `panel-visita-${k}`, async (p, es, m) => { const l = await hay(p, es ? re[0] : re[1], `${k} ${m}: el total dice que está cubierta`); await hay(p, es ? nota[0] : nota[1], `${k} ${m}: y que no se cobra al terminar`); const t = await texto(p); ok(!/Por definir|To be set|Cobras el resto|collect the rest/i.test(t), `${k} ${m}: sin «Por definir» ni «cobras el resto»`); return l; });
    { const p = await tab(Dora, VISTAS[0], 'es'); await ir(p, `/panel/${N.id}/hoy?det=cita:${normal}`); const l = await hay(p, /\$185/, 'la normal sigue con su total'); void l; ok(!/Incluida en su plan|Sin cargo · garantía/.test(await texto(p)), 'y no dice que está cubierta'); }

    console.log('2 bis · 27 dic: «Listo» de lo que el cliente no paga, y Mi cuenta sin palabras del taller en casa');
    { const Eva = await X.persona(br, 'Eva'), NA = X.negocio('NEG-AUTO', 'hcierrt', Otra), li = (n, rubro, det, o = {}) => X.cita(n, Eva, rubro, 30, { total: 0, paso: 'ready', det, ...o });
      const COB = [['garantia', li(N.id, 'hogar', { warr: 'H-0' }), /Esta visita es por garantía: no le pagas nada al negocio/, /This visit is under warranty: you pay the business nothing/], ['gratis', li(N.id, 'hogar', { gratis: true }), /Esta visita es gratis: no le pagas nada al negocio/, /This visit is free: you pay the business nothing/],
        ['plan', li(N.id, 'hogar', { plan: 'PL-0' }), /Esta visita la cubre tu plan: no le pagas nada al negocio/, /Your plan covers this visit: you pay the business nothing/], ['auto-garantia', li(NA.id, 'auto', { warr: 'H-0' }, { dom: true }), /Esta visita es por garantía: no le pagas nada al negocio/, /This visit is under warranty: you pay the business nothing/]];
      for (const [k, n, es, en] of COB) await cada(Eva, `/cita/${n}`, `lista-${k}`, async (p, e, m) => { const l = await hay(p, e ? es : en, `${k} ${m}: dice por qué no paga`), t = await texto(p); ok(!/antes de pagar|before (you )?pay|LE PAGAS AL NEGOCIO|YOU PAY THE BUSINESS \$|APROBADO \$0|APPROVED \$0/i.test(t), `${k} ${m}: sin «antes de pagar» ni «$0»`); return l; });
      const paga = li(N.id, 'hogar', {}, { total: 18500 }); { const p = await tab(Eva, VISTAS[0], 'es'); await ir(p, `/cita/${paga}`); await hay(p, /Revisa el trabajo antes de pagar/, 'la que sí se paga lo sigue diciendo'); }
      X.cita(N.id, Eva, 'hogar', 20, { paso: 'work' }); X.cita(NA.id, Eva, 'auto', 20, { paso: 'work', dom: true });
      const lista = async (u, m) => cada(Eva, u, m, async (p, es, v) => { const l = await hay(p, es ? /TERMINADO · REVÍSALO/ : /DONE · CHECK IT/, `${m} ${v}: terminado, para revisar`), t = await texto(p); ok(!/EN EL TALLER|LISTO PARA RECOGER|Tu carro|AT THE SHOP|READY FOR PICKUP|Your car (is|at)|Pick up your car/i.test(t) && (es ? /EN CURSO/ : /IN PROGRESS/).test(t), `${m} ${v}: ni «en el taller» ni «pasa por tu carro» en lo que va a tu casa o a donde está el carro`); return l; });
      await lista('/cuenta/citas', 'mis-citas'); await lista('/cuenta', 'resumen');
      X.cita(N.id, Eva, 'hogar', -60 * 30, { status: 'done', paso: 'noshow' }); await cada(Eva, '/cuenta/citas?f=past', 'mis-citas-nadie', async (p, es, v) => { const l = await hay(p, es ? /NO HABÍA NADIE/ : /NOBODY HOME/, `${v}: a domicilio, «No había nadie»`); ok(!/NO LLEGASTE|NO-SHOW/.test(await texto(p)), `${v}: nunca «No llegaste» a tu propia casa`); return l; });
      // Al revés: el carro que sí está en el taller lo sigue diciendo.
      const Tom = await X.persona(br, 'Tom'); X.cita(NA.id, Tom, 'auto', 20, { paso: 'work' }); X.cita(NA.id, Tom, 'auto', 25, { paso: 'ready' }); { const p = await tab(Tom, VISTAS[0], 'es'); await ir(p, '/cuenta/citas'); await hay(p, /EN EL TALLER/, 'el carro en el taller, sí'); await hay(p, /Tu carro está listo\. Pasa por él/, 'y el listo para recoger, también'); } }

    console.log('3 · «Agregar casa»');
    const dir = (u, calle, def = true) => primero(sql(`insert into user_addresses (user_id, street, zip, is_default) values ('${u}', '${calle}', '18201', ${def}) returning id`)), d1 = dir(Ana.id, '12 W Broad St'), ajena = dir(Otra.id, '99 Ajena St');
    sql(`insert into user_homes (user_id, address_id, kind, tenure, is_default) values ('${Ana.id}', '${d1}', 'casa', 'dueno', true)`);
    let i = 0;
    for (const v of VISTAS) { const p = await tab(Ana, v, 'es'), calle = `${40 + ++i} N Laurel St`; await ir(p, '/cuenta/casas'); await p.getByRole('button', { name: 'Agregar casa', exact: true }).first().click(); await p.waitForURL(/\/cuenta\/direcciones\/nueva/);
      await p.getByPlaceholder('58 W Oak St').first().fill(calle); await p.locator('input[inputmode="numeric"]').first().fill('18201'); await p.getByRole('button', { name: /^Guardar/ }).last().click(); await p.waitForURL(/\/cuenta\/casas\?dir=/, { timeout: 20000 });
      const g = p.getByRole('button', { name: 'Guardar casa', exact: true }).first(); await g.waitFor({ timeout: 20000 }); ok((await texto(p)).includes(calle), `${v.k}: al volver, el formulario de ${calle} ya está abierto`); if (FOTOS) await p.screenshot({ path: `${FOTOS}/agregar-casa-${v.k}-es.png` });
      for (const b of ['Casa', 'Soy dueño']) await p.getByText(b, { exact: true }).first().click();
      await g.click(); for (let k = 0; k < 60 && sql(`select count(*) from user_homes where user_id = '${Ana.id}'`) !== String(1 + i); k++) await p.waitForTimeout(200); ok(sql(`select count(*) from user_homes where user_id = '${Ana.id}'`) === String(1 + i), `${v.k}: la casa queda guardada`); }
    { const p = await tab(Ana, VISTAS[0], 'es'); await ir(p, `/cuenta/casas?dir=${ajena}`); ok(!(await p.getByRole('button', { name: 'Guardar casa', exact: true }).count()) && !(await texto(p)).includes('Ajena'), 'con la dirección de otra persona en el enlace no se abre nada'); }

    console.log('4 · HGR-60: la casa que se cotizó');
    { const Luz = await X.persona(br, 'Luz'), casa = (calle, def) => primero(sql(`insert into user_homes (user_id, address_id, kind, tenure, is_default) values ('${Luz.id}', '${dir(Luz.id, calle, def)}', 'casa', 'dueno', ${def}) returning id`));
      const cot = casa('31 Cotizada St', false); casa('77 Principal St', true); const item = primero(sql(`select id from items where business_id = '${N.id}' and price_cents = 18500`)), Q = `Q-${Date.now() % 1e9}`;
      const r = primero(sql(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, status, respond_by, valid_until) values ('${Q}', 'pq', '${Luz.id}', 'hzl', 'NEG-HOGAR', 'hogar', '${cot}', '{"svc":{"es":"Destape","en":"Drain"},"nota":"El fregadero no baja.","origen":"${item}"}', 'answered', now(), now() + interval '3 days') returning id`));
      sql(`insert into request_targets (request_id, business_id, item_id, sort, status, reply, answered_at) values (${r}, '${N.id}', ${item}, 0, 'rng', '{"lo":20000,"hi":30000}', now())`);
      const url = `/n/${N.id}/visita?s=${item}&pre=${Q}`;
      await cada(Luz, url, 'visita-casa-cotizada', async (p, es, m) => { const l = await hay(p, /31 Cotizada St/, `${m}: sale la casa cotizada`); const t = await texto(p); ok(!/77 Principal/.test(t) && t.includes(es ? 'El precio es de esta casa. Para otra, pide otra cotización.' : 'This price is for this home. For another one, request a new quote.') && !(await p.getByRole('button', { name: /VA A TU CASA|COMING TO YOUR HOME/ }).count()), `${m}: no la principal, y no se cambia aquí`); return l; });
      // El camino de verdad: desde la solicitud, por la hoja del servicio, con una principal de inquilino que ese negocio no atiende.
      sql(`update user_homes set tenure = 'inq' where user_id = '${Luz.id}' and id <> '${cot}'`); sql(`update businesses set filter_values = '{dueno}' where id = '${N.id}'`);
      for (const v of VISTAS) for (const lang of ['es', 'en']) { const p = await tab(Luz, v, lang), m = `${v.k} ${lang}`; await ir(p, `/pre/${Q}`); await p.getByRole('button', { name: /hcierre/i }).filter({ hasText: /\$200/ }).locator('visible=true').first().click(); const h = p.locator('[data-screen-label="Servicio · opciones"]'); await h.waitFor({ timeout: 20000 }); await p.waitForLoadState('networkidle').catch(() => undefined);
        const t = (await h.innerText()).replace(/\s+/g, ' '); ok(!/77 Principal|No se puede con este|Not possible with this one/.test(t), `${m}: la hoja no enseña la principal ni cierra el paso por ella`); if (FOTOS) await p.screenshot({ path: `${FOTOS}/hoja-con-cotizacion-${v.k}-${lang}.png` });
        await h.getByRole('button', { name: lang === 'es' ? /Elegir franja|Reservar/ : /Choose a time window|Book/ }).locator('visible=true').last().click(); await p.waitForURL(/\/visita\?/, { timeout: 20000 }); await hay(p, /31 Cotizada St/, `${m}: y llega a la reserva con la casa cotizada`); }
      sql(`update user_homes set tenure = 'dueno' where user_id = '${Luz.id}'`); sql(`update businesses set filter_values = '{}' where id = '${N.id}'`);
      sql(`update user_homes set removed_at = now() where id = '${cot}'`);
      await cada(Luz, url, 'visita-casa-quitada', async (p, es, m) => { const l = await hay(p, es ? /La casa que te cotizaron ya no está en Mi casa/ : /The home this quote was for is no longer in My home/, `${m}: si ya no está guardada, lo dice`); ok(!/77 Principal/.test(await texto(p)), `${m}: y no pone la otra`); return l; });
      sql(`update user_homes set removed_at = null where id = '${cot}'`); await ir(await tab(Luz, VISTAS[0], 'es'), `/n/${N.id}/visita?s=${item}`); ok(/77 Principal/.test(await texto(await tab(Luz, VISTAS[0], 'es'))), 'sin cotización sale la principal, como siempre');

      console.log('5 · HGR-59: contratar un plan cuya visita está a meses');
      const hoy = new Date(), mes = (n) => ((hoy.getUTCMonth() + n) % 12) + 1, plan2 = primero(sql(`insert into items (business_id, module, name, price_cents, svc_kind, sell, status, svc_attrs) values ('${N.id}', 'svc', '{"es":"Plan de confort","en":"Comfort plan"}', 1800, 'plan', true, 'live', '{"fr":"mes","vis":[${[mes(4), mes(9)].sort((x, y) => x - y)}]}') returning id`));
      await cada(Luz, `/n/${N.id}/plan?s=${plan2}`, 'plan-lejos', async (p, es, m) => { const l = p.getByRole('radio').first(); await l.waitFor({ timeout: 20000 }); const t = await texto(p); ok((await p.getByRole('radio').count()) === 3 && !/Elige el día|Pick the day/.test(t) && !/no hay días|no days open/.test(t), `${m}: con la próxima visita a cuatro meses salen sus tres fechas`); return l; });
      sql(`update businesses set phone = '+15705550999' where id = '${N.id}'; insert into special_hours (business_id, date_from, date_to, kind, closed, status) values ('${N.id}', current_date - 1, current_date + 400, 'holiday', true, 'active')`);
      await cada(Luz, `/n/${N.id}/plan?s=${plan2}`, 'plan-sin-dias', async (p, es, m) => { const l = p.locator('[data-pieza="plan-sin-dias"]'); await l.waitFor({ timeout: 20000 }); ok((await l.innerText()).includes(es ? 'Llama al negocio' : 'Call the business') && (await l.getByRole('button', { name: es ? 'Llamar' : 'Call', exact: true }).count()) === 1 && !(await p.getByRole('radio').count()), `${m}: sin ningún día, lo dice y ofrece llamar`); return l; });
    }

    console.log('6 · Lo que incluye un presupuesto, el plan en pausa por la tarjeta y «No lo hacemos»');
    { const Sol = await X.persona(br, 'Sol'), N2 = X.negocio('NEG-HOGAR', 'hcierrb', Otra); sql(`delete from special_hours where business_id = '${N.id}'`);
      const item = primero(sql(`select id from items where business_id = '${N.id}' and price_cents = 18500`)), Q = `Q-${(Date.now() + 7) % 1e9}`, casa = primero(sql(`insert into user_homes (user_id, address_id, kind, tenure, is_default) values ('${Sol.id}', '${dir(Sol.id, '5 Sol St')}', 'casa', 'dueno', true) returning id`));
      const pide = (num, st) => primero(sql(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, status, respond_by, valid_until) values ('${num}', 'pq', '${Sol.id}', 'hzl', 'NEG-HOGAR', 'hogar', '${casa}', '{"svc":{"es":"Destape","en":"Drain"},"nota":"El fregadero no baja.","origen":"${item}"}', '${st}', now() + interval '3 hours', ${st === 'answered' ? "now() + interval '3 days'" : 'null'}) returning id`)), r = pide(Q, 'answered');
      const de = (b, i, k, st, rep) => sql(`insert into request_targets (request_id, business_id, item_id, sort, status, reply, answered_at) values (${r}, '${b}', ${i}, ${k}, '${st}', ${rep ? `'${JSON.stringify(rep)}'` : 'null'}, ${rep ? 'now()' : 'null'})`);
      de(N.id, item, 0, 'rng', { lo: 20000, hi: 30000, inc: ['Destape de la línea principal', 'Limpieza al terminar'], chg: ['Si hay que cambiar tubería'] }); de(N2.id, 'null', 1, 'see', { lo: 15000, hi: 40000, chg: ['El acceso al sótano'] });
      await cada(Sol, `/pre/${Q}`, 'comparar-incluye', async (p, es, m) => { const c = p.locator('[data-screen-label="Presupuestos · comparar"]').locator('visible=true').first(); await c.waitFor({ timeout: 20000 }); const A = await c.getByRole('button', { name: /hcierre/i }).innerText(), Bx = await c.getByRole('button', { name: /hcierrb/i }).innerText();
        ok(A.includes(es ? 'INCLUYE' : 'INCLUDES') && /Destape de la línea principal/.test(A) && /Limpieza al terminar/.test(A) && A.includes(es ? 'PUEDE CAMBIAR EL PRECIO' : 'CAN CHANGE THE PRICE') && /Si hay que cambiar tubería/.test(A), `${m}: junto al precio, lo que incluye y lo que puede cambiarlo`);
        ok(/El acceso al sótano/.test(Bx) && !/INCLUYE|INCLUDES/.test(Bx) && !/tubería/.test(Bx), `${m}: cada negocio con lo suyo, y sin título si no lo escribió`); return c; });

      // En pausa por la tarjeta: la fila lo dice, sin «Próxima visita». Con una visita ya puesta, la nombra.
      const dia = primero(sql(`select (now() at time zone 'America/New_York')::date + 20`)), pl = (k, meses) => { const num = `PL-${(Date.now() + k) % 1e9}`, it = primero(sql(`insert into items (business_id, module, name, price_cents, svc_kind, sell, status, svc_attrs) values ('${N.id}', 'svc', '{"es":"Plan ${k}","en":"Plan ${k}"}', 14900, 'plan', true, 'live', '{"fr":"mes"}') returning id`));
        const o = primero(sql(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) values ('${num}', 'plan', 'hzl', '${N.id}', '${Sol.id}', 'confirmed', '{"rubro":"hogar"}', 14900, 14900, 'app', gen_random_uuid(), true) returning id`));
        sql(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_visit_on, next_charge_on, payment_method, visit_months, status, fail_count, charges_ok) values (${o}, '${N.id}', '${Sol.id}', 'hzl', ${it}, 14900, extract(dow from '${dia}'::date), 1, 600, 1, '${dia}', '${dia}', null, 'pm_sim_visa_4242', ${meses}, 'paused', 3, 1)`); return num; };
      const m1 = pl(1, 'null'), m2 = pl(2, `array[extract(month from '${dia}'::date)::int]::smallint[]`);
      await cada(Dora, `/panel/${N.id}/hoy`, 'panel-plan-en-pausa', async (p, es, m) => { const l = await hay(p, es ? /TUS PLANES/ : /YOUR PLANS/, `${m}: salen los planes`); const t = await texto(p);
        ok(!(es ? /Próxima visita/ : /Next visit/).test(t) && (t.match(es ? /TARJETA RECHAZADA/g : /CARD DECLINED/g) ?? []).length === 2, `${m}: en pausa por la tarjeta, sin «Próxima visita»`);
        ok(t.includes(es ? 'En pausa por la tarjeta del cliente: sin visitas nuevas ni cobros hasta que la cambie' : 'Paused because of the customer’s card: no new visits or charges until they change it') && t.includes(es ? 'En pausa por la tarjeta del cliente: no se cobra hasta que la cambie.' : "Paused because of the customer's card: nothing is charged until they change it."), `${m}: y dice por qué, en el de meses fijos y en el de cada mes`); return l; });
      X.cita(N.id, Sol, 'hogar', 60 * 24 * 20, { total: 0, det: { plan: m2 } }); { const p = await tab(Dora, VISTAS[0], 'es'); await ir(p, `/panel/${N.id}/hoy`); await hay(p, /Queda la visita del/, 'con una visita ya puesta, dice cuál queda'); } void m1;

      // «No lo hacemos» no promete a nadie.
      const Q2 = `Q-${(Date.now() + 99) % 1e9}`, r2 = pide(Q2, 'sent'); sql(`insert into request_targets (request_id, business_id, item_id, sort, status) values (${r2}, '${N.id}', ${item}, 0, 'sent')`);
      await cada(Dora, `/panel/${N.id}/hoy?det=sol:${Q2}`, 'panel-no-lo-hacemos', async (p, es, m) => { await p.getByText(es ? 'No lo hacemos' : 'We don’t do it', { exact: true }).locator('visible=true').first().click(); return hay(p, es ? /Si otros negocios de la ciudad lo hacen, se los enseñamos/ : /If other businesses in the city do it, we show them/, `${m}: solo si los hay`); });
      ok(!/otros que sí|others that do/.test(sql(`select body::text from notif_templates where key = 'preest_no'`)), 'y el aviso tampoco'); }

    ok(!errores.length, `sin errores de página (${errores.join(' | ').slice(0, 300)})`); console.log('\nOK');
  } finally { X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
