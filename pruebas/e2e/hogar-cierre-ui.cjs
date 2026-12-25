// 25 dic (cierre de Hogar) · Por la PANTALLA real, teléfono 393 y escritorio 1440, ES y EN, con un negocio y personas propios:
//   1. HGR-57: el panel cuenta como «se ven en tu página» solo los servicios que de verdad salen; el que no tiene precio no cuenta, y con su precio sí.
//   2. HGR-54: la visita de un plan, y la que vuelve sin cargo por garantía, dicen que no se cobra nada; la normal sigue con su total.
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

    console.log('3 · «Agregar casa»');
    const dir = (u, calle) => primero(sql(`insert into user_addresses (user_id, street, zip, is_default) values ('${u}', '${calle}', '18201', true) returning id`)), d1 = dir(Ana.id, '12 W Broad St'), ajena = dir(Otra.id, '99 Ajena St');
    sql(`insert into user_homes (user_id, address_id, kind, tenure, is_default) values ('${Ana.id}', '${d1}', 'casa', 'dueno', true)`);
    let i = 0;
    for (const v of VISTAS) { const p = await tab(Ana, v, 'es'), calle = `${40 + ++i} N Laurel St`; await ir(p, '/cuenta/casas'); await p.getByRole('button', { name: 'Agregar casa', exact: true }).first().click(); await p.waitForURL(/\/cuenta\/direcciones\/nueva/);
      await p.getByPlaceholder('58 W Oak St').first().fill(calle); await p.locator('input[inputmode="numeric"]').first().fill('18201'); await p.getByRole('button', { name: /^Guardar/ }).last().click(); await p.waitForURL(/\/cuenta\/casas\?dir=/, { timeout: 20000 });
      const g = p.getByRole('button', { name: 'Guardar casa', exact: true }).first(); await g.waitFor({ timeout: 20000 }); ok((await texto(p)).includes(calle), `${v.k}: al volver, el formulario de ${calle} ya está abierto`); if (FOTOS) await p.screenshot({ path: `${FOTOS}/agregar-casa-${v.k}-es.png` });
      for (const b of ['Casa', 'Soy dueño']) await p.getByText(b, { exact: true }).first().click();
      await g.click(); for (let k = 0; k < 60 && sql(`select count(*) from user_homes where user_id = '${Ana.id}'`) !== String(1 + i); k++) await p.waitForTimeout(200); ok(sql(`select count(*) from user_homes where user_id = '${Ana.id}'`) === String(1 + i), `${v.k}: la casa queda guardada`); }
    { const p = await tab(Ana, VISTAS[0], 'es'); await ir(p, `/cuenta/casas?dir=${ajena}`); ok(!(await p.getByRole('button', { name: 'Guardar casa', exact: true }).count()) && !(await texto(p)).includes('Ajena'), 'con la dirección de otra persona en el enlace no se abre nada'); }

    ok(!errores.length, `sin errores de página (${errores.join(' | ').slice(0, 300)})`); console.log('\nOK');
  } finally { X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
