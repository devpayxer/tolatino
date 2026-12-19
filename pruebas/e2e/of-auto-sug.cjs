// A3 · Servicios de Auto › «Sugeridos para tu negocio» por subcategoría (0484/0485). Patrón de of4a.cjs.
// El dueño ve sus sugeridos, agrega uno poniendo SU precio, queda en su lista con su especialidad y ya no sale como pendiente; una forma de cobrar
// que no es de la especialidad se rechaza en el servidor; un negocio de Hogar no ve el bloque. Deja la base como estaba (salvo las líneas de auditoría, que son de solo inserción).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = process.env.CAP_DIR ? process.env.CAP_DIR + '/' : ENT.S + '/cap/', B = ENT.B, T = 'taller-hermanos-pena', H = 'plomeria-rodriguez';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const espera = async (f, v) => { for (let i = 0; i < 40; i++) { if (f() === v) return v; await new Promise((r) => setTimeout(r, 250)); } return f(); };
const llenar = async (p, label, v) => { const re = new RegExp('^' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '( \\d+/\\d+)?$'); const x = await vis(p.getByLabel(label, { exact: true })); if (!x) throw new Error('sin campo ' + label); await x.fill(v); };
// Las plantillas se buscan por (subcategoría, clave), nunca por un id fijo.
const tpl = (sub, key) => sql(`select id from service_templates where subcategory_id = '${sub}' and key = '${key}'`);
const TPL = tpl('NEG-AUTO-04', 'lectura_de_codigos_con_escaner'); // «Lectura de códigos con escáner» (fijo)
const GRUA = tpl('NEG-AUTO-34', 'remolque_local'); // «Remolque local» (grúa)
const SUBS0 = sql(`select subcategory_ids::text from businesses where id = '${T}'`);
const limpiar = () => {
  sql(`delete from items where business_id = '${T}' and module = 'svc' and (template_id in (${TPL}, ${GRUA}) or name->>'es' like 'Prueba %')`);
  sql(`update businesses set subcategory_ids = '${SUBS0}'::text[] where id = '${T}'`);
};
// Las filas del bloque de sugeridos: cada etiqueta «AGREGAR» o «YA LO OFRECES» con el texto de su fila (el ancestro más grande que solo lleva esa etiqueta).
const filasSug = (p) => p.evaluate(() => {
  const etiq = (n) => /^(AGREGAR|YA LO OFRECES)$/.test((n.textContent || '').trim());
  const hojas = [...document.querySelectorAll('body *')].filter((n) => n.children.length === 0 && etiq(n) && n.offsetParent !== null);
  return hojas.map((h) => { let x = h; while (x.parentElement && [...x.parentElement.querySelectorAll('*')].filter((n) => n.children.length === 0 && etiq(n)).length === 1) x = x.parentElement; return { tag: h.textContent.trim(), texto: (x.textContent || '').replace(/\s+/g, ' ').trim() }; });
});
(async () => {
  limpiar();
  const antes = sql(`select count(*) from items where business_id = '${T}' and module = 'svc' and removed_at is null`);
  const b = await chromium.launch(); const err = [];
  const d = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); globalThis.__p = [d];
  d.on('pageerror', e => err.push('panel ' + e.message)); d.on('console', x => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push('console ' + x.text()); });
  await entrar(d, '5705550211');
  // ── Ve sus sugeridos, por especialidad ──
  await d.goto(B + `/panel/${T}/vendes/servicios`); await d.getByText('SUGERIDOS PARA TU NEGOCIO').first().waitFor();
  ok(!!(await vis(d.getByText('SUGERIDOS PARA TU NEGOCIO'))), 'el bloque «Sugeridos para tu negocio» sale arriba de la lista');
  ok(!!(await vis(d.getByText('El precio es solo tuyo: no te sugerimos ninguno.', { exact: false }))), 'dice que el precio es del negocio');
  for (const n of ['Mecánico general', 'Diagnóstico y escáner', 'Frenos']) ok(!!(await vis(d.getByText(new RegExp('^' + n + ' · \\d+$')))), `una sección por especialidad: ${n}`);
  const filas0 = await filasSug(d);
  ok(filas0.length > 0 && filas0.every((x) => !x.texto.includes('$')), `los sugeridos no traen precio (${filas0.length} filas leídas)`);
  await d.screenshot({ path: OUT + 'sug1-lista-d.png', fullPage: true });
  // ── Agrega uno poniendo SU precio ──
  await clic(d.getByText(/^Diagnóstico y escáner · \d+$/));
  const fila = d.getByText('Lectura de códigos con escáner', { exact: true }).first(); await fila.waitFor();
  await fila.click();
  await d.getByText('Ya viene lleno: pon tu precio y guarda.').first().waitFor();
  ok(!!(await vis(d.getByLabel('NOMBRE', { exact: true }))) && (await (await vis(d.getByLabel('NOMBRE', { exact: true }))).inputValue()) === 'Lectura de códigos con escáner', 'el formulario llega con el nombre lleno');
  ok(!!(await vis(d.getByText('Pon tu precio', { exact: true }))), 'sin precio hasta que el negocio lo pone');
  ok(!!(await vis(d.getByText('Para guardar falta: el precio', { exact: false }))), 'no deja guardar sin precio');
  await d.screenshot({ path: OUT + 'sug2-formulario-d.png', fullPage: true });
  await llenar(d, 'PRECIO', '35');
  await clic(d.getByRole('button', { name: 'Agregar', exact: true }).last());
  ok(await espera(() => sql(`select price_cents || '|' || svc_kind || '|' || subcategory_id || '|' || template_id from items where business_id = '${T}' and template_id = ${TPL} and removed_at is null`), `3500|fijo|NEG-AUTO-04|${TPL}`) === `3500|fijo|NEG-AUTO-04|${TPL}`, 'guardado con SU precio, la subcategoría y la plantilla');
  // ── Queda en su lista con su especialidad y ya no sale pendiente ──
  await d.goto(B + `/panel/${T}/vendes/servicios`); await d.getByText('SUGERIDOS PARA TU NEGOCIO').first().waitFor();
  ok(!!(await vis(d.getByText(/Lectura de códigos con escáner/).last())), 'el servicio sale en su lista');
  ok(!!(await vis(d.getByText(/\$35/).first())), 'con el precio que puso');
  ok(!!(await vis(d.getByText(/· Diagnóstico y escáner$/).first())), 'la lista muestra su especialidad (tiene más de una)');
  await clic(d.getByText(/^Diagnóstico y escáner · \d+$/));
  ok(!!(await vis(d.getByText('YA LO OFRECES').first())), 'el que ya tiene sale marcado «Ya lo ofreces»');
  const filas1 = await filasSug(d);
  ok(filas1.filter((x) => x.tag === 'AGREGAR' && x.texto.includes('Lectura de códigos con escáner')).length === 0 && filas1.filter((x) => x.tag === 'YA LO OFRECES' && x.texto.includes('Lectura de códigos con escáner')).length === 1, 'ya no sale como sugerido para agregar (una sola fila: «Ya lo ofreces»)');
  await d.screenshot({ path: OUT + 'sug3-despues-d.png', fullPage: true });
  // ── Una forma de cobrar que no es de la especialidad se rechaza en el servidor ──
  const m = await d.context().newPage(); globalThis.__p.push(m);
  await m.route('**/*', async (r) => { const q = r.request(); const pd = q.postData() || '';
    if (q.method() === 'POST' && q.headers()['next-action'] && pd.includes('Prueba rechazo')) return r.continue({ postData: pd.replace('"k":"fijo"', '"k":"goma"') });
    return r.continue(); });
  await m.goto(B + `/panel/${T}/vendes/servicios?det=of:new`); await m.getByText('Nuevo servicio').first().waitFor();
  ok(!(await vis(m.getByText('Montaje, balanceo o ponchadura.', { exact: true }))), 'la forma «Por goma» no se ofrece: no es de la especialidad');
  await llenar(m, 'NOMBRE', 'Prueba rechazo'); await clic(m.getByText('Precio cerrado', { exact: true })); await llenar(m, 'PRECIO', '40');
  await clic(m.getByRole('button', { name: 'Agregar', exact: true }).last());
  await m.getByText('Esa forma de cobrar no va con esta especialidad.').first().waitFor({ timeout: 10000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1500));
  ok(sql(`select count(*) from items where business_id = '${T}' and name->>'es' = 'Prueba rechazo' and removed_at is null`) === '0', 'el servidor rechaza la forma de cobrar de otra especialidad: no se guardó');
  ok(!!(await vis(m.getByText('Esa forma de cobrar no va con esta especialidad.', { exact: false }))), 'y le dice por qué');
  // ── Un sugerido de grúa también pide su precio: sin precio no se guarda (la pantalla lo avisa y el servidor lo rechaza) ──
  sql(`update businesses set subcategory_ids = array_append('${SUBS0}'::text[], 'NEG-AUTO-34') where id = '${T}'`);
  const g = await d.context().newPage(); globalThis.__p.push(g);
  let sinPrecio = false;
  await g.route('**/*', async (r) => { const q = r.request(); const pd = q.postData() || '';
    if (sinPrecio && q.method() === 'POST' && q.headers()['next-action'] && pd.includes('"cents":3500')) return r.continue({ postData: pd.replace('"cents":3500', '"cents":0') });
    return r.continue(); });
  await g.goto(B + `/panel/${T}/vendes/servicios`); await g.getByText('SUGERIDOS PARA TU NEGOCIO').first().waitFor();
  await clic(g.getByText(/^Grúas · \d+$/));
  await g.getByText('Remolque local', { exact: true }).first().click();
  await g.getByText('Ya viene lleno: pon tu precio y guarda.').first().waitFor();
  ok(!!(await vis(g.getByText('Para guardar falta: el precio', { exact: false }))), 'el sugerido de grúa no deja guardar sin precio');
  ok((await g.getByRole('button', { name: 'Agregar', exact: true }).last().getAttribute('aria-disabled')) === 'true', 'el botón «Agregar» está apagado mientras falta el precio');
  ok(sql(`select count(*) from items where business_id = '${T}' and template_id = ${GRUA} and removed_at is null`) === '0', 'y sin precio no se guardó');
  await llenar(g, 'REMOLQUE HASTA 10 MILLAS', '35'); sinPrecio = true;
  await clic(g.getByRole('button', { name: 'Agregar', exact: true }).last());
  await g.getByText('Ponle tu precio.').first().waitFor({ timeout: 10000 }).catch(() => {});
  ok(!!(await vis(g.getByText('Ponle tu precio.', { exact: false }))), 'el servidor rechaza un sugerido de grúa con precio 0 y se lo dice');
  ok(sql(`select count(*) from items where business_id = '${T}' and template_id = ${GRUA} and removed_at is null`) === '0', 'con la petición forzada a precio 0 tampoco se guardó');
  // ── Hogar no ve el bloque ──
  const h = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); globalThis.__p.push(h); h.on('pageerror', e => err.push('hogar ' + e.message));
  await entrar(h, '5705550222');
  await h.goto(B + `/panel/${H}/vendes/servicios`); await h.getByText('Precio completo antes de empezar', { exact: false }).first().waitFor();
  ok(!(await vis(h.getByText('SUGERIDOS PARA TU NEGOCIO'))), 'un negocio de Hogar no ve «Sugeridos para tu negocio»');
  limpiar();
  ok(sql(`select count(*) from items where business_id = '${T}' and module = 'svc' and removed_at is null`) === antes, 'la base queda como estaba');
  ok(err.length === 0, 'sin errores: ' + err.join(' | ')); await b.close(); console.log('OK');
})().catch(async e => { console.error(e); try { for (const p of globalThis.__p || []) { await p.screenshot({ path: OUT + 'fail-' + Math.random().toString(36).slice(2, 6) + '.png', fullPage: true }); console.log('url', p.url()); } } catch {} try { limpiar(); } catch {} process.exit(1); });
