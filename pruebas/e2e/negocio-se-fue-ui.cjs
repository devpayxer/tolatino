// H-1b, pieza 2 (docs/diseno/plan/hogar-1b.md, P2) · El negocio que deja de dar servicio, por la PANTALLA real (teléfono 393 y escritorio 1440, ES y EN), con un negocio propio
// (pruebas/lib/citas-negocio-base.cjs): la franja en la cita, la página del negocio para quien tiene algo vivo, «no existe» para los demás, la solicitud que esperaba respuesta,
// y que todo se quita cuando el negocio vuelve. Lo demás del servidor: pruebas/e2e/negocio-se-fue.cjs. Uso: node pruebas/e2e/negocio-se-fue-ui.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, cita, B } = X;
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const VISTAS = [{ k: 'telefono', viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, { k: 'escritorio', viewport: { width: 1440, height: 900 } }];
const DELATA = /suspend|sancion|fraud|closed for|cerr[óo] su/i;

(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = []; let neg = null;
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), Luz = await X.persona(br, 'Luz');
    neg = X.negocio('NEG-HOGAR', 'hogar', Dora);
    const nombre = sql(`select name from businesses where id = '${neg.id}'`), c1 = cita(neg.id, Ana, 'hogar', { d: 3, h: 10 }, {}), c2 = cita(neg.id, Ana, 'hogar', 30, { paso: 'work' }), sol = 'P-' + (800000000 + Math.floor(Math.random() * 99999999));
    sql(`with r as (insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, status, respond_by) values ('${sol}', 'pre', '${Ana.id}', 'hzl', 'NEG-HOGAR', 'hogar', '{"svc":{"es":"Fuga","en":"Leak"},"k":"cotiza"}', 'sent', now() + interval '1 day') returning id)
      insert into request_targets (request_id, business_id, status, sort) select id, '${neg.id}', 'sent', 0 from r`);
    const abrir = async (quien, v, lang, url) => {
      const { k: _k, ...o } = v, ctx = await br.newContext({ ...o, ...(quien ? { storageState: await quien.p.context().storageState() } : {}) });
      await ctx.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await ctx.newPage(); p.on('pageerror', (e) => errores.push(e.message));
      const r = await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => undefined); return { p, st: r.status(), fin: () => ctx.close() };
    };
    const franja = (p) => p.locator('[data-negocio-se-fue="franja"]:visible'), pagina = (p) => p.locator('[data-negocio-se-fue="pagina"]:visible');

    const a0 = await abrir(Ana, VISTAS[0], 'es', `/cita/${c1}`); ok((await franja(a0.p).count()) === 0, 'con el negocio activo no sale la franja'); await a0.fin();
    sql(`update businesses set status = 'suspended', status_reason = 'Fraude', status_at = now() where id = '${neg.id}'`);
    for (const v of VISTAS) for (const lang of ['es', 'en']) {
      const es = lang === 'es', m = `${v.k} ${lang}`, sin = async (p, que) => ok(!DELATA.test(await p.innerText('body')), `${m}: ${que} no dice el motivo`), foto = (p, x) => (FOTOS ? p.screenshot({ path: `${FOTOS}/${x}-${v.k}-${lang}.png` }) : null);
      const a = await abrir(Ana, v, lang, `/cita/${c1}`), t = await franja(a.p).innerText();
      ok((await franja(a.p).count()) === 1 && t.includes(`${nombre} ${es ? 'no está recibiendo nada nuevo por ahora. Lo que ya te aceptó sigue igual.' : 'is not taking anything new right now. What it already accepted stays the same.'}`), `${m}: la cita enseña la franja, una vez`); ok(t.includes(es ? 'aquí puedes cancelarlo o pedir ayuda.' : 'you can cancel it or ask for help here.'), `${m}: y ofrece cancelar o pedir ayuda`);
      ok(await a.p.getByRole('button', { name: es ? /^Cancelar cita$/ : /^Cancel booking$/ }).count() > 0, `${m}: y se puede cancelar ahí`); await sin(a.p, 'la cita'); await foto(a.p, 'cita'); await a.fin();
      const w = await abrir(Ana, v, lang, `/cita/${c2}`), tw = await franja(w.p).innerText(); // ya están trabajando: esa pantalla no deja cancelar
      ok(!/cancel/i.test(tw) && tw.includes(es ? 'puedes pedir ayuda.' : 'you can ask for help.') && await w.p.getByRole('button', { name: es ? /^Cancelar cita$/ : /^Cancel booking$/ }).count() === 0, `${m}: ya trabajando, solo ofrece pedir ayuda`); await w.fin();
      const b = await abrir(Ana, v, lang, `/n/${neg.id}`), h = await pagina(b.p).locator('a').evaluateAll((L) => L.map((x) => x.getAttribute('href')));
      ok(h.includes(`/cita/${c1}`) && h.includes(`/cita/${c2}`) && h.includes(`/pre/${sol}`) && h.length === 3, `${m}: la página del negocio le enseña sus citas y su solicitud`); await sin(b.p, 'la página'); await foto(b.p, 'negocio'); await b.fin();
      const d = await abrir(Ana, v, lang, `/pre/${sol}`);
      ok(new RegExp(es ? `${nombre} ya no está disponible` : `${nombre} is no longer available`).test(await d.p.innerText('body')) && await d.p.getByText(es ? 'Buscar otro negocio' : 'Find another business', { exact: true }).count() > 0, `${m}: la solicitud dice que ya no está disponible y ofrece otro`); await sin(d.p, 'la solicitud'); await foto(d.p, 'solicitud'); await d.fin();
    }
    // Su plan, que la persona tenía en pausa (el que estaba activo se para solo y ya lo dice): solo habla de cancelar, que es lo que esa pantalla tiene.
    const pl = 'PL-' + (800000000 + Math.floor(Math.random() * 99999999)), it = X.servicio(neg.id, null, 4000);
    sql(`with o as (insert into operations (number, kind, city_id, business_id, user_id, status, details, total_cents, pay_mode, sent_at, confirmed_at, client_key, is_test, service_fee_cents, small_order_fee_cents) values ('${pl}', 'plan', 'hzl', '${neg.id}', '${Ana.id}', 'confirmed', '{"svc":{"es":"Plan","en":"Plan"},"casa":{"dir":"1 Calle"}}', 4000, 'none', now(), now(), gen_random_uuid(), true, 0, 0) returning id)
      insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_visit_on, next_charge_on, payment_method, status, paused_until) select id, '${neg.id}', '${Ana.id}', 'hzl', ${it}, 4000, 1, 1, 600, 10, current_date + 20, current_date + 50, current_date + 50, 'pm_sim_visa_4242', 'paused', current_date + 40 from o`);
    for (const v of VISTAS) for (const lang of ['es', 'en']) { const es = lang === 'es', x = await abrir(Ana, v, lang, `/plan/${pl}`), tx = await franja(x.p).innerText().catch(() => ''); ok(tx.includes(es ? 'aquí puedes cancelarlo.' : 'you can cancel it here.') && !/ayuda|help/i.test(tx) && await x.p.getByText(es ? 'Cancelar el plan' : 'Cancel the plan', { exact: true }).count() > 0, `${v.k} ${lang}: su plan enseña la franja y solo ofrece cancelarlo`); if (FOTOS) await x.p.screenshot({ path: `${FOTOS}/plan-${v.k}-${lang}.png` }); await x.fin(); }
    sql(`update plan_subscriptions set status = 'active', paused_until = null where business_id = '${neg.id}'`);
    { const x = await abrir(Ana, VISTAS[0], 'es', `/plan/${pl}`), tx = await x.p.innerText('body'); ok(/El negocio no está dando servicio por ahora/.test(tx) && (await franja(x.p).count()) === 0, 'el que estaba activo ya lo dice arriba: sin repetirlo'); await x.fin(); }
    sql(`update plan_subscriptions set status = 'cancelled', cancelled_at = now() where business_id = '${neg.id}'; update operations set status = 'cancelled', cancelled_at = now() where number = '${pl}'`);
    for (const [quien, q] of [[Luz, 'otra persona'], [null, 'sin sesión']]) { const o = await abrir(quien, VISTAS[0], 'es', `/n/${neg.id}`); ok(o.st === 404 && (await pagina(o.p).count()) === 0 && !(await o.p.innerText('body')).includes(nombre), `${q}: la página del negocio no existe`); await o.fin(); }
    sql(`update businesses set status = 'active', status_reason = null, status_at = now() where id = '${neg.id}'`);
    const z = await abrir(Ana, VISTAS[0], 'es', `/cita/${c1}`); ok((await franja(z.p).count()) === 0, 'el negocio vuelve: la franja se quita sola'); await z.fin();
    // La dueña pide borrar su cuenta: la página sigue abierta para los demás, y quien tiene lo suyo ve lo suyo.
    sql(`insert into business_stats_cache (business_id) values ('${neg.id}') on conflict (business_id) do nothing`); // sin ella no hay ficha
    sql(`update users set delete_at = now() + interval '30 days' where id = '${Dora.id}'`);
    const y = await abrir(Ana, VISTAS[0], 'es', `/n/${neg.id}`); ok((await pagina(y.p).locator('a').count()) === 3 && /míralo ahí/.test(await pagina(y.p).innerText()), 'la dueña borra su cuenta: a quien tiene dos o más cosas, la página le enseña lo suyo'); if (FOTOS) await y.p.screenshot({ path: `${FOTOS}/negocio-duena.png` }); await y.fin();
    const y2 = await abrir(Luz, VISTAS[0], 'es', `/n/${neg.id}`); ok(y2.st === 200 && (await pagina(y2.p).count()) === 0 && (await y2.p.innerText('body')).includes(nombre), 'los demás siguen viendo la página de siempre'); await y2.fin();
    sql(`update users set delete_at = null where id = '${Dora.id}'`);
    ok(!errores.length, `sin errores de página ${errores.join(' | ').slice(0, 300)}`);
    console.log(`\n✓ negocio-se-fue-ui: ${n}`);
  } catch (e) { console.error('✗', e.message); process.exitCode = 1; } finally {
    if (neg) sql(`update operations set status = 'cancelled', cancelled_at = now() where business_id = '${neg.id}' and status in ('pending', 'confirmed'); update service_requests set status = 'cancelled' where id in (select request_id from request_targets where business_id = '${neg.id}'); update businesses set status = 'hidden' where id = '${neg.id}'`);
    await br.close();
  }
})();
