// Auto C1 · Panel › Lo que vendes › Servicios › servicio de grúa › «Qué urgencias atiendes». Patrón de of-auto-esp.cjs.
// El dueño de Grúas El Primo abre su servicio de grúa, ve los cinco tipos con los marcados de la semilla (u:grua y u:ponch), cambia la selección y guarda:
// svc_attrs.sym queda con exactamente esas «u:» y conserva las claves que no son «u:» («s:»). Un servicio que no es grúa no muestra el bloque; una petición
// con una «u:» inventada, o sobre un servicio que no es grúa, no guarda la «u:»; el equipo en solo lectura no puede guardar. Teléfono 390 y escritorio 1440
// sin errores de consola propios. Deja la base como estaba (salvo la auditoría, solo inserción).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = process.env.CAP_DIR ? process.env.CAP_DIR + '/' : ENT.S + '/cap/', B = ENT.B, G = 'gruas-el-primo', DUENO = '5705550234', T = 'taller-hermanos-pena', TD = '5705550211', LECTURA = '5705550693';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const espera = async (f, v) => { for (let i = 0; i < 80; i++) { if (f() === v) return v; await new Promise((r) => setTimeout(r, 250)); } return f(); };
// Lo que la pantalla nunca manda se prueba repitiendo la petición de guardar que la pantalla sí hizo, con el cuerpo cambiado, como llamada directa a la
// acción del servidor (no alterándola con route(): WebKit no deja cambiar el cuerpo de un fetch en route() y el guardado válido pasaría sin la alteración).
const repetir = async (p, g, cambia) => {
  const args = JSON.parse(g.body); cambia(args);
  const r = await p.evaluate(async ([id, c]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: c }); return await x.text(); }, [g.id, JSON.stringify(args)]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const TIPOS = ['Remolque', 'Ponchadura', 'Sin gasolina', 'Paso de corriente', 'Abrir el carro'];
const item = sql(`select id from items where business_id = '${G}' and module = 'svc' and svc_kind = 'grua' and removed_at is null order by id limit 1`);
const sym = () => sql(`select coalesce((select string_agg(v, ',' order by v) from jsonb_array_elements_text(svc_attrs->'sym') v), '') from items where id = ${item}`);
const attrs0 = sql(`select svc_attrs::text from items where id = ${item}`);
const fila0 = sql(`select name::text || '|' || price_cents || '|' || sell from items where id = ${item}`);
const tItem = sql(`select id from items where business_id = '${T}' and module = 'svc' and svc_kind <> 'grua' and removed_at is null order by id limit 1`);
const tAttrs0 = sql(`select svc_attrs::text from items where id = ${tItem}`);
const tNom0 = sql(`select name::text from items where id = ${tItem}`); // el nombre original del servicio que la prueba cambia: se restaura al terminar
const restaurar = () => {
  sql(`update items set svc_attrs = '${attrs0.replace(/'/g, "''")}'::jsonb where id = ${item}`);
  sql(`update items set svc_attrs = '${tAttrs0.replace(/'/g, "''")}'::jsonb, name = '${tNom0.replace(/'/g, "''")}'::jsonb where id = ${tItem}`);
};
(async () => {
  if (sym() !== 'u:grua,u:ponch') throw new Error('la base no está recién sembrada: sym = ' + sym());
  // Una clave «s:» que el panel no muestra y que debe sobrevivir al guardar.
  sql(`update items set svc_attrs = jsonb_set(svc_attrs, '{sym}', '["u:grua","u:ponch","s:bateria"]'::jsonb) where id = ${item}`);
  sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${LECTURA}', 'pan-auto-urgencias · equipo en solo lectura') on conflict do nothing`);
  require('../lib/negocio-nuevo.cjs').equipo(LECTURA);
  process.on('exit', restaurar);
  const b = await chromium.launch(); const err = []; globalThis.__p = [];
  const nuevo = async (nom, ancho, alto, movil) => {
    const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: movil ? 2 : 1, isMobile: !!movil, hasTouch: !!movil });
    const p = await ctx.newPage(); globalThis.__p.push(p);
    p.on('pageerror', (e) => err.push(nom + ' ' + e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push(nom + ' console ' + x.text()); });
    return p;
  };
  const URL = (n) => B + `/panel/${n}/vendes/servicios?det=of:`;
  const marcado = async (p, n) => { const x = await vis(p.getByRole('button', { name: n, exact: true })); if (!x) return null; return x.evaluate((e) => e.getAttribute('aria-pressed') === 'true'); };
  const esperaBloque = async (p) => p.getByText('QUÉ URGENCIAS ATIENDES').first().waitFor();

  // ── Teléfono 390: los cinco tipos, con los marcados de la semilla ──
  const m = await nuevo('móvil', 390, 844, true); await entrar(m, DUENO);
  await m.goto(URL(G) + item); await esperaBloque(m);
  for (const t of TIPOS) ok(!!(await vis(m.getByRole('button', { name: t, exact: true }))), `sale el tipo «${t}»`);
  ok(!!(await vis(m.getByText('Si no marcas ninguna, recibes las de tus especialidades.', { exact: true }))), 'y la línea de qué pasa si no marca ninguna');
  ok(await marcado(m, 'Remolque') === true && await marcado(m, 'Ponchadura') === true, 'vienen marcados Remolque y Ponchadura (los de la semilla)');
  ok(await marcado(m, 'Sin gasolina') === false && await marcado(m, 'Paso de corriente') === false && await marcado(m, 'Abrir el carro') === false, 'y los otros tres sin marcar');
  (await vis(m.getByText('QUÉ URGENCIAS ATIENDES'))).scrollIntoViewIfNeeded();
  await m.evaluate(() => window.scrollBy(0, -80)); await pausa(400);
  await m.screenshot({ path: OUT + 'panel-urgencias-movil.png' });

  // ── Cambia la selección y guarda: quita Ponchadura, pone Paso de corriente y Abrir el carro ──
  await clic(m.getByRole('button', { name: 'Ponchadura', exact: true }));
  await clic(m.getByRole('button', { name: 'Paso de corriente', exact: true }));
  await clic(m.getByRole('button', { name: 'Abrir el carro', exact: true }));
  let guardar = null;
  m.on('request', (q) => { if (q.method() === 'POST' && q.headers()['next-action'] && (q.postData() || '').includes('u:corr')) guardar = { id: q.headers()['next-action'], body: q.postData() }; });
  await clic(m.getByRole('button', { name: 'Guardar', exact: true }));
  ok(await espera(sym, 's:bateria,u:corr,u:grua,u:llave') === 's:bateria,u:corr,u:grua,u:llave', 'guardó exactamente las «u:» marcadas y conservó la «s:»');
  ok(!!guardar, 'se vio la petición de guardar');
  ok(sql(`select name::text || '|' || price_cents || '|' || sell from items where id = ${item}`) === fila0, 'el resto del servicio no cambió');
  await m.goto(URL(G) + item); await esperaBloque(m); // al guardar el editor se cierra: se vuelve a abrir (no depende de cuándo navega la pantalla)
  ok(await marcado(m, 'Remolque') === true && await marcado(m, 'Ponchadura') === false && await marcado(m, 'Paso de corriente') === true && await marcado(m, 'Abrir el carro') === true, 'recargando, la selección sigue ahí');

  // ── Sin marcar ninguna: se guarda sin «u:» y la «s:» queda ──
  for (const t of ['Remolque', 'Paso de corriente', 'Abrir el carro']) await clic(m.getByRole('button', { name: t, exact: true }));
  await clic(m.getByRole('button', { name: 'Guardar', exact: true }));
  ok(await espera(sym, 's:bateria') === 's:bateria', 'sin marcar ninguna no queda ninguna «u:» (y la «s:» sigue)');

  // ── El servidor rechaza una «u:» inventada ──
  const inv = await nuevo('inventada', 1440, 900); await entrar(inv, DUENO);
  await inv.goto(URL(G) + item); await esperaBloque(inv);
  const rInv = await repetir(inv, guardar, (a) => { a[2].a.sym = ['s:bateria', 'u:zzzz', 'u:grua']; });
  ok(!!rInv && rInv.ok === true && await espera(sym, 's:bateria,u:grua') === 's:bateria,u:grua', 'una «u:» inventada se descarta en el servidor y la válida sí se guarda');

  // ── Escritorio 1440 ──
  await inv.goto(URL(G) + item); await esperaBloque(inv);
  (await vis(inv.getByText('QUÉ URGENCIAS ATIENDES'))).scrollIntoViewIfNeeded(); await pausa(400);
  await inv.screenshot({ path: OUT + 'panel-urgencias-desk.png' });

  // ── Un servicio que no es grúa no muestra el bloque, y la petición con una «u:» no la guarda ──
  let guardaT = null;
  const t = await nuevo('taller', 1440, 900); await entrar(t, TD);
  t.on('request', (q) => { if (q.method() === 'POST' && q.headers()['next-action'] && (q.postData() || '').includes('"a":{')) guardaT = { id: q.headers()['next-action'], body: q.postData() }; });
  await t.goto(URL(T) + tItem); await t.getByText('CÓMO LO COBRAS').first().waitFor();
  ok(!(await vis(t.getByText('QUÉ URGENCIAS ATIENDES'))), 'un servicio que no es grúa no muestra «Qué urgencias atiendes»');
  const nom = await vis(t.getByRole('textbox').first());
  await nom.fill((await nom.inputValue()) + ' '); await nom.fill((await nom.inputValue()).trim() + 'x'); await pausa(300);
  await clic(t.getByRole('button', { name: 'Guardar', exact: true }));
  // Antes de mirar sym: el guardado sí se aplicó (el nombre cambió), para distinguir «descartó la u:» de «rechazó todo».
  ok(await espera(() => sql(`select name::text <> '${tNom0.replace(/'/g, "''")}' from items where id = ${tItem}`), 't') === 't', 'el guardado del taller sí se aplicó (el nombre cambió)');
  ok(!!guardaT, 'se vio la petición de guardar del taller');
  const rT = await repetir(t, guardaT, (a) => { a[2].a.sym = ['u:grua']; a[2].name = 'Prueba urgencias'; a[2].en = 'Prueba urgencias'; });
  ok(!!rT && rT.ok === true && await espera(() => sql(`select name->>'es' from items where id = ${tItem}`), 'Prueba urgencias') === 'Prueba urgencias', 'la petición con la «u:» añadida sí se aplicó (el nombre cambió)');
  ok(sql(`select coalesce(svc_attrs->>'sym', '') not like '%u:%' from items where id = ${tItem}`) === 't', 'una petición con una «u:» sobre un servicio que no es grúa no la guarda');

  // ── El equipo en solo lectura no puede guardar ──
  const ro = await nuevo('equipo', 1440, 900); await entrar(ro, LECTURA);
  await ro.goto(B + `/panel/${G}/hoy?equipo=1`); await ro.getByText('VISTA DEL EQUIPO', { exact: false }).first().waitFor();
  const antesRo = sym();
  await ro.evaluate(async ([u, a, c]) => (await fetch(u, { method: 'POST', headers: { 'next-action': a, 'content-type': 'text/plain;charset=UTF-8', accept: 'text/x-component' }, body: c })).text(), [B + `/panel/${G}/hoy?equipo=1`, guardar.id, guardar.body]);
  await pausa(500);
  ok(sym() === antesRo && !/u:llave/.test(sym()), 'el miembro de solo lectura del equipo no guarda: svc_attrs.sym queda igual');

  restaurar();
  ok(sql(`select svc_attrs::text from items where id = ${item}`) === attrs0 && sql(`select svc_attrs::text from items where id = ${tItem}`) === tAttrs0 && sql(`select name::text from items where id = ${tItem}`) === tNom0, 'la base queda como estaba');
  ok(err.length === 0, 'sin errores de consola propios: ' + err.join(' | ')); await b.close(); console.log('OK');
})().catch(async (e) => { console.error(e); try { for (const p of globalThis.__p || []) await p.screenshot({ path: OUT + 'fail-' + Math.random().toString(36).slice(2, 6) + '.png', fullPage: true }); } catch {} try { restaurar(); } catch {} process.exit(1); });
