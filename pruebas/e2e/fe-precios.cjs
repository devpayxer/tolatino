// Ig-2 · Iglesias, precios de verdad: precio de caja (solo tienda religiosa y botánica) y pieza suelta (solo funeraria), lista de precios con fecha, países de repatriación con los
// días que puso el negocio, y lo sugerido de tienda que ya se puede activar (D6). La app no recibe nada. Plan: docs/diseno/plan/iglesias-completa.md; comparado con la regla de
// funerarias de la FTC (lista de precios con fecha) y Square (lo que se vende en la tienda, con su precio de caja).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, FUN = 'funeraria-la-paz', CRE = 'cremacion-memorial-del-valle', TDA = 'capilla-sud-hazleton', IGL = 'parroquia-santa-maria';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -v ON_ERROR_STOP=1 -U tolatino -d tolatino -qAt`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const ve = (l) => l.first().waitFor({ timeout: 6000 }).then(() => true).catch(() => false);
const espera = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const rechaza = (q) => { try { sql(q); return false; } catch (e) { return /no va en este negocio|no cobra dep/.test(String(e.stderr)); } };
const HOY = `(now() at time zone 'America/New_York')::date`, PRB = 'Prueba de precios';
const pon = (neg, fe, extra = '') => `begin; insert into items (business_id, module, section_id, name, price_cents, svc_kind, svc_attrs, sell${extra ? ', deposit_cents' : ''}) select '${neg}', 'svc', (select id from item_sections where business_id = '${neg}' and module = 'svc' and removed_at is null order by id limit 1), '{"es":"${PRB}","en":"x"}', 2000, 'fijo', '{"fe":"${fe}"}', false${extra}; rollback;`;
(async () => {
  const antes = sql(`select jsonb_agg(jsonb_build_object('b', business_id, 'l', prices_on, 'r', rep_countries, 'k', kind_override)) from fe_settings where business_id in ('${FUN}', '${CRE}', '${TDA}')`), marca = sql('select now()');
  const subs = sql(`select subcategory_ids from businesses where id = '${TDA}'`), on = sql(`select catalog_on from categories where id = 'NEG-FE'`);
  for (const n of [FUN, TDA]) sql(`insert into business_members (business_id, user_id, kind, display_name, role, status, show_on_page, panel_access, since_year, sort, same_as_business_hours) select '${n}', u.id, 'owner', 'Padre Luis Herrera', '{"es":"Prueba","en":"Test"}'::jsonb, 'active', false, '{all}', 2020, 9, true from users u where u.phone = '+15705550422' and not exists (select 1 from business_members m where m.business_id = '${n}' and m.user_id = u.id)`);
  const b = await chromium.launch(); const err = []; let P = null;
  try {
    const mira = (pg) => { pg.on('pageerror', (e) => err.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/net::ERR_TUNNEL_CONNECTION_FAILED/.test(m.text()) && !/\/teselas\//.test(m.location()?.url ?? '')) err.push('console: ' + m.text()); }); };
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); mira(p);
    const d = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); mira(d);
    const texto = async (n) => { await p.goto(`${B}/n/${n}?tab=svc`); await p.waitForLoadState('networkidle'); return p.locator('body').innerText(); };

    console.log('1 · La base: cada forma, solo en su familia y sin depósito');
    ok(rechaza(pon(IGL, 'pcaja')) && rechaza(pon(FUN, 'pcaja')) && rechaza(pon('despensa-manos-unidas', 'pcaja')), 'precio de caja: ni una parroquia, ni una funeraria, ni una despensa');
    ok(rechaza(pon(IGL, 'pieza')) && rechaza(pon('barberia-el-primo', 'pieza')), 'pieza suelta: ni una parroquia ni otra categoría');
    ok(rechaza(pon(FUN, 'pieza', ', 500')) && !rechaza(pon(FUN, 'pieza')), 'una pieza en la funeraria sí, y con depósito no');
    ok(sql(`select string_agg(distinct form, ',') from service_templates where subcategory_id in ('NEG-FE-42', 'NEG-FE-43')`) === 'pcaja', 'lo sugerido de tienda y botánica va con precio de caja');

    console.log('2 · La funeraria: sin lista «Pregunta el precio»; con lista, «precio claro» y su fecha');
    sql(`update fe_settings set prices_on = null, rep_countries = '[]' where business_id in ('${FUN}', '${CRE}')`);
    let h = await texto(CRE); ok(/Pregunta el precio/.test(h) && !/precio claro/i.test(h), 'sin lista: «Pregunta el precio»'); await p.screenshot({ path: OUT + 'fe-precios-sin-lista-m.png', fullPage: true });
    h = await texto(FUN); ok(/Pregunta a qué países/.test(h) && !/\d+ ?(a|–) ?\d+ días\b.*consulado/.test(h), 'sin países puestos, no inventa días');
    await entrar(p, '5705550422'); await p.goto(`${B}/panel/${FUN}/vendes/herramienta`); await p.getByText('TU LISTA DE PRECIOS').first().waitFor();
    await clic(p.getByRole('button', { name: 'Son los de hoy' })); ok(await espera(() => sql(`select prices_on = ${HOY} from fe_settings where business_id = '${FUN}'`) === 't'), '«Son los de hoy» pone la fecha');
    for (const [pais, a, z] of [['Guatemala', 6, 9], ['México', 4, 4]]) {
      await clic(p.getByRole('button', { name: 'Agregar país' })); await p.getByText('País de repatriación', { exact: true }).first().waitFor(); await clic(p.getByRole('button', { name: pais, exact: true }));
      for (let i = 0; i < a; i++) await clic(p.getByRole('button', { name: 'Mínimo +' })); for (let i = a; i < z; i++) await clic(p.getByRole('button', { name: 'Máximo +' }));
      await clic(p.getByRole('button', { name: 'Agregar', exact: true }).last()); await p.getByText('TU LISTA DE PRECIOS').first().waitFor();
    }
    ok(await espera(() => sql(`select rep_countries::text from fe_settings where business_id = '${FUN}'`) === '[{"a": 6, "b": 9, "p": "GT"}, {"a": 4, "b": 4, "p": "MX"}]'), 'países: Guatemala 6 a 9 días y México 4 días');

    console.log('3 · Una pieza suelta de $20');
    sql(`update fe_settings set prices_on = ${HOY} - 40 where business_id = '${FUN}'`);
    await p.goto(`${B}/panel/${FUN}/vendes/herramienta?det=svc:new`); await clic(p.getByRole('button', { name: 'Pieza suelta', exact: true })); ok(!(await vis(p.getByText('CUÁNDO Y CUÁNTO DURA · OPCIONAL'))), 'una pieza no tiene «cuándo»');
    await p.getByPlaceholder('Ej. Fade').fill(PRB); await p.getByPlaceholder('0', { exact: true }).last().fill('20'); await p.screenshot({ path: OUT + 'fe-precios-pieza-m.png', fullPage: true }); await clic(p.getByRole('button', { name: 'Agregar', exact: true }).last());
    ok(await espera(() => sql(`select svc_kind || ':' || price_cents || ':' || deposit_cents || ':' || (svc_attrs->>'fe') from items where business_id = '${FUN}' and name->>'es' = '${PRB}' and removed_at is null`) === 'fijo:2000:0:pieza'), 'guardada a $20, sin depósito');
    ok(sql(`select prices_on = ${HOY} from fe_settings where business_id = '${FUN}'`) === 't', 'la fecha de la lista pasa a la de hoy');
    await p.goto(`${B}/panel/${FUN}/vendes/herramienta`); await p.getByText('TU LISTA DE PRECIOS').first().waitFor(); await p.screenshot({ path: OUT + 'fe-precios-panel-m.png', fullPage: true });
    h = await texto(FUN); ok(/precio claro/i.test(h) && /Lista de precios al \d+ [a-z]{3}/.test(h), 'la ficha dice «precio claro» y la fecha'); ok(/PIEZA SUELTA/.test(h) && /\$20\b/.test(h) && /Guatemala: 6 a 9 días/.test(h) && /México: 4 días/.test(h), 'la pieza y los países');
    ok(!/12 pagos|Pedir fecha/.test(h), 'sin «12 pagos» ni «Pedir fecha»'); await p.screenshot({ path: OUT + 'fe-precios-funeraria-m.png', fullPage: true });
    await d.goto(`${B}/n/${FUN}?tab=svc`); await d.waitForLoadState('networkidle'); await d.screenshot({ path: OUT + 'fe-precios-funeraria-d.png', fullPage: true });

    console.log('4 · La tienda religiosa: activar un sugerido con su precio de caja (D6, D1)');
    sql(`update fe_settings set kind_override = null where business_id = '${TDA}'; update businesses set subcategory_ids = '{NEG-FE-42}' where id = '${TDA}'; update categories set catalog_on = true where id = 'NEG-FE'`);
    await p.goto(`${B}/panel/${TDA}/vendes/servicios`); await p.getByText('SUGERIDOS PARA TU NEGOCIO').first().waitFor(); const todos = await vis(p.getByRole('button', { name: /^Ver los \d+ sugeridos$/ })); if (todos) await todos.click();
    await clic(p.getByText('Rosario', { exact: true })); const it = (c) => sql(`select ${c} from items where business_id = '${TDA}' and name->>'es' = 'Rosario' and removed_at is null`);
    ok(await espera(() => it(`svc_kind || ':' || price_cents || ':' || sell || ':' || (svc_attrs->>'fe')`) === 'fijo:0:false:pcaja'), 'agregado sin precio y sin vender'); const id = it('id');
    await p.goto(`${B}/panel/${TDA}/vendes/servicios?det=svc:${id}`); await p.getByText('PRECIO DE CAJA', { exact: true }).first().waitFor(); ok(!(await vis(p.getByRole('button', { name: 'Donativo sugerido', exact: true }))), 'una tienda no ofrece «Donativo sugerido»');
    await p.getByPlaceholder('0', { exact: true }).last().fill('15.50'); const sw = await vis(p.getByRole('switch', { name: 'Se ve en tu página' })); if (await sw.getAttribute('aria-checked') !== 'true') await sw.click();
    await p.screenshot({ path: OUT + 'fe-precios-tienda-panel-m.png', fullPage: true }); await clic(p.getByRole('button', { name: 'Guardar', exact: true }).last());
    ok(await espera(() => it(`price_cents || ':' || sell || ':' || deposit_cents`) === '1550:true:0'), 'a la venta a $15.50, sin depósito');
    h = await texto(TDA); ok(/PRECIO DE CAJA/.test(h) && /\$15\.50/.test(h) && !/donativo/i.test(h) && !/Pedir fecha/.test(h), 'la ficha: precio de caja, sin donativo y sin «Pedir fecha»'); await p.screenshot({ path: OUT + 'fe-precios-tienda-m.png', fullPage: true });
    const r = await p.goto(`${B}/n/${TDA}/inscribirme?svc=${id}`); ok(r.status() === 404 || !/inscribirme/.test(p.url()), 'por la dirección directa tampoco se pide fecha');

    console.log('5 · Super Admin, y lo que deja de caber');
    await entrar(d, '5705550199'); await d.goto(`${B}/admin/negocios/${TDA}?tab=vende`); ok(await ve(d.getByText(/Precio de caja \$15\.50/)), '360: precio de caja');
    await d.goto(`${B}/admin/negocios/${FUN}?tab=vende`); ok(await ve(d.getByText(/^Lista de precios al /)) && await ve(d.getByText('Guatemala: 6 a 9 días')) && await ve(d.getByText(/Pieza suelta \$20/)), '360: lista, países y piezas en solo lectura'); await d.screenshot({ path: OUT + 'fe-precios-admin-d.png', fullPage: true });
    sql(`update businesses set subcategory_ids = '${subs}' where id = '${TDA}'`); ok(it('sell') === 'f', 'si deja de ser tienda, el precio de caja deja de venderse');
    ok(sql(`select count(*) from operations where business_id in ('${FUN}', '${TDA}') and updated_at >= '${marca}'`) === '0', 'nada de esto creó una operación');
    ok(err.filter((e) => !/404/.test(e)).length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));

    console.log('6 · Una tienda que además hace bautizos: cada cosa por lo que es (las acciones de verdad del panel)');
    sql(`update businesses set subcategory_ids = '{NEG-FE-42,NEG-FE-22}' where id = '${TDA}'`);
    P = require('../lib/panel-acciones.cjs').panelAcciones(); await P.sesion(sql(`select id from users where phone = '+15705550422'`));
    const sec = sql(`select id from item_sections where business_id = '${TDA}' and module = 'svc' and removed_at is null order by id limit 1`);
    const guarda = (neg, i, name, k, price, o = {}) => P.servicios.servicioGuardar(neg, i, { name, en: name, desc: '', descEn: '', sec: o.sec ?? sec, newSec: '', price, desde: false, dur: 30, buf: 0, foto: null, visible: true, extra: false, hacen: {}, opts: [], k, a: {}, ...o });
    let g = await guarda(TDA, 'new', 'Bautizo', 'pcaja', 150); ok(!g.ok && /Donativo sugerido/.test(g.mensaje?.es), 'un bautizo no lleva precio de caja: ofrece «Donativo sugerido» o «Gratis»');
    ok((await guarda(TDA, 'new', 'Bautizo', 'don', 150)).ok, 'y como donativo sugerido sí');
    g = await guarda(TDA, 'new', 'Vela de bautizo', 'pcaja', 12.5); ok(g.ok, 'una vela de bautizo sí lleva precio de caja'); const vela = g.id;
    const sac = sql(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, svc_attrs, sell, subcategory_id) values ('${TDA}', 'svc', ${sec}, '{"es":"Ceremonia del domingo","en":"Sunday"}', 5000, 'clase', '{"fe":"don"}', true, 'NEG-FE-22') returning id`);
    ok(!(await guarda(TDA, sac, 'Rosario grande', 'pcaja', 50)).ok, 'lo que es de Bautizos no lleva precio de caja aunque cambie de nombre'); ok((await guarda(TDA, sac, 'Ceremonia del domingo', 'don', 50)).ok, 'y sigue como donativo');
    ok(rechaza(`update items set svc_kind = 'fijo', svc_attrs = '{"fe":"pcaja"}' where id = ${sac}`), 'la base tampoco lo deja');
    // Tienda primero y además iglesia: una ofrenda, o algo que no se sabe qué es, se queda como lo escribió, en los tres lados.
    const SVC = P.accion('lib/servicios'), ADM = P.accion('lib/admin-negocios'), staff = { id: sql(`select id from users where phone = '+15705550199'`), role: 'admin', cities: [], ciudadesRol: [], ciudadVista: null, colas: [], puede: () => true };
    const tres = async (name) => { const pg = (await SVC.serviciosPanel(TDA)).servicios.find((x) => x.name.es === name), ad = (await ADM.negocio360(staff, TDA)).servicios.find((x) => x.name === name); return `${pg?.a?.fe}/${ad?.a?.fe}`; };
    sql(`update businesses set subcategory_ids = '{NEG-FE-42,NEG-FE-01}' where id = '${TDA}'`);
    for (const x of ['Ofrenda', 'Apoyo al coro']) { g = await guarda(TDA, 'new', x, 'don', 20); ok(g.ok, `«${x}» se guarda como donativo sugerido`); sql(`update items set sort = -1 where id = ${g.id}`); /* sin plan, la página enseña los 5 primeros */ ok(await tres(x) === 'don/don', `«${x}»: donativo en el panel y en el 360`); h = await texto(TDA); ok(/DONATIVO SUGERIDO/.test(h.slice(h.indexOf(x), h.indexOf(x) + 160)), `«${x}»: donativo en la ficha`); }

    console.log('7 · Lo que la tienda tenía como «donativo» se enseña como su precio');
    const vieja = sql(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, svc_attrs, sell) values ('${TDA}', 'svc', ${sec}, '{"es":"Medalla antigua","en":"Old medal"}', 1500, 'clase', '{"fe":"don"}', true) returning id`);
    sql(`update businesses set subcategory_ids = '{NEG-FE-42}' where id = '${TDA}'`); ok(await tres('Medalla antigua') === 'pcaja/pcaja', 'la medalla: precio de caja en el panel y en el 360');
    h = await texto(TDA); const cerca = (n) => h.slice(h.indexOf(n), h.indexOf(n) + 160); ok(/PRECIO DE CAJA/.test(cerca('Medalla antigua')) && !/DONATIVO|Pedir fecha/.test(cerca('Medalla antigua').split('$15')[0]), 'la medalla: precio de caja'); ok(/DONATIVO SUGERIDO/.test(h), 'el bautizo: donativo sugerido');
    ok(sql(`select svc_attrs->>'fe' from items where id = ${vieja}`) === 'don', 'sin tocar la fila'); ok((await guarda(TDA, vieja, 'Medalla antigua', 'pcaja', 15)).ok && sql(`select svc_attrs->>'fe' from items where id = ${vieja}`) === 'pcaja', 'al guardarla pasa a precio de caja');

    console.log('8 · Una iglesia que además es tienda, y lo que deja de caber no se vuelve a encender');
    sql(`update businesses set subcategory_ids = '{NEG-FE-22,NEG-FE-42}' where id = '${TDA}'`); await p.goto(`${B}/panel/${TDA}/vendes/servicios?det=svc:new`); ok(!!(await vis(p.getByRole('button', { name: 'Precio de caja', exact: true }))) || await ve(p.getByRole('button', { name: 'Precio de caja', exact: true })), 'le ofrece «Precio de caja»');
    ok((await guarda(TDA, 'new', 'Estampa', 'pcaja', 2)).ok && !(await guarda(TDA, 'new', 'Boda', 'pcaja', 200)).ok, 'para una estampa sí, para una boda no');
    sql(`update businesses set subcategory_ids = '{NEG-FE-22}' where id = '${TDA}'`); ok(sql(`select sell from items where id = ${vela}`) === 'f', 'deja de ser tienda: la vela se apaga');
    g = await P.servicios.servicioVisible(TDA, vela, true); ok(!g.ok && /ya no lo es/.test(g.mensaje?.es), '«Mostrar» explica por qué no'); ok(rechaza(`update items set sell = true where id = ${vela}`), 'y la base no la deja encender'); ok((await P.servicios.servicioVisible(TDA, vela, false)).ok, 'ocultarla sí se puede');

    console.log('9 · La fecha de la lista cambia con un precio, no con un nombre');
    const pz = sql(`select id || ':' || section_id from items where business_id = '${FUN}' and name->>'es' = '${PRB}' and removed_at is null`).split(':'), ayer = () => sql(`update fe_settings set prices_on = ${HOY} - 5 where business_id = '${FUN}'`), esHoy = () => sql(`select prices_on = ${HOY} from fe_settings where business_id = '${FUN}'`) === 't';
    ayer(); ok((await guarda(FUN, pz[0], `${PRB} 2`, 'pieza', 20, { sec: pz[1] })).ok && !esHoy(), 'otro nombre: la misma fecha'); ok((await guarda(FUN, pz[0], `${PRB} 2`, 'pieza', 25, { sec: pz[1] })).ok && esHoy(), 'otro precio: la de hoy');
    ayer(); ok((await guarda(FUN, 'new', 'Pieza nueva', 'pieza', 30, { sec: pz[1] })).ok && esHoy(), 'una pieza nueva con precio: la de hoy');
    const en = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' })).newPage(); await en.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await en.goto(`${B}/n/${FUN}?tab=info`); ok(!/as of [a-z]{3} \d/.test(await en.locator('body').innerText()), 'en inglés el mes va con mayúscula');
  } finally {
    await b.close(); if (P) await P.cerrarSesiones();
    sql(`update items set removed_at = now(), sell = false where created_at >= '${marca}' and business_id in ('${FUN}', '${TDA}'); update businesses set subcategory_ids = '${subs}' where id = '${TDA}'; update categories set catalog_on = ${on === 't'} where id = 'NEG-FE';
      update fe_settings s set prices_on = (x->>'l')::date, rep_countries = x->'r', kind_override = x->>'k', derived_on = null from jsonb_array_elements('${antes}'::jsonb) x where s.business_id = x->>'b';
      delete from business_members where business_id = '${TDA}' and display_name = 'Padre Luis Herrera' and updated_at >= '${marca}';`);
  }
  console.log('OK fe-precios'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
