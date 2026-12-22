// A5 · Panel › Tu herramienta (Auto) › «Datos de tu especialidad». Patrón de of-auto-sug.cjs.
// El dueño de un taller marca dos interruptores y dos marcas y se guardan en category_attrs.esp (sin pisar las otras claves); una clave que su especialidad no
// pide y un valor fuera de lista se rechazan en el servidor; recargando siguen ahí; un negocio de Hogar no ve el bloque. Deja la base como estaba (salvo la auditoría, solo inserción).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process'); const fs = require('fs');
const OUT = process.env.CAP_DIR ? process.env.CAP_DIR + '/' : ENT.S + '/cap/', B = ENT.B, T = 'taller-hermanos-pena', H = 'plomeria-rodriguez';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const espera = async (f, v) => { for (let i = 0; i < 40; i++) { if (f() === v) return v; await new Promise((r) => setTimeout(r, 250)); } return f(); };
// Lo que la pantalla nunca manda se prueba llamando a la acción del servidor directamente (no alterando la petición con route(): WebKit no
// deja ver ni cambiar el cuerpo de un fetch en route() y el guardado válido pasaría sin la alteración). El id sale del manifiesto de acciones.
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && (!archivo || JSON.stringify(v).includes(archivo)));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
// Y lo que la persona VE cuando el servidor rechaza: toca algo válido en la pantalla y la petición sale cambiada desde la propia página (fetch envuelto:
// vale en todos los motores). Solo el último cambio queda puesto; se va al navegar.
const cambiarCuerpo = (p, de, a) => p.evaluate(([de, a]) => { const f = window.__tlFetch || (window.__tlFetch = window.fetch.bind(window)); window.fetch = (u, o) => (o && typeof o.body === 'string' && o.body.includes(de) ? f(u, { ...o, body: o.body.replace(de, a) }) : f(u, o)); }, [de, a]);
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return await x.text(); }, [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const esp = () => sql(`select coalesce(category_attrs->'esp', '{}'::jsonb)::text from businesses where id = '${T}'`);
// «mk» y «veh» (la compatibilidad de la ficha y del Booking) salen de las marcas y los tipos de la especialidad: cambian con ella a propósito.
const resto = () => sql(`select (category_attrs - 'esp' - 'mk' - 'veh')::text from businesses where id = '${T}'`);
const orig = sql(`select coalesce(category_attrs::text, 'null') from businesses where id = '${T}'`);
const subs0 = sql(`select subcategory_ids::text from businesses where id = '${T}'`); // «{NEG-AUTO-01,NEG-AUTO-04,NEG-AUTO-05}» (Mecánico general, Diagnóstico y escáner y Frenos)
const fv0 = sql(`select filter_values::text from businesses where id = '${T}'`);
const restaurar = () => sql(`update businesses set category_attrs = '${orig.replace(/'/g, "''")}'::jsonb, subcategory_ids = '${subs0}'::text[], filter_values = '${fv0}'::text[] where id = '${T}'`);
const URL_T = B + `/panel/${T}/vendes/herramienta`;
(async () => {
  // Para la prueba, solo dos especialidades (ninguna pide «instala»); al final vuelven las de siempre.
  sql(`update businesses set category_attrs = coalesce(category_attrs, '{}'::jsonb) - 'esp', subcategory_ids = array['NEG-AUTO-01','NEG-AUTO-04'] where id = '${T}'`);
  const antesResto = resto();
  const b = await chromium.launch(); const err = [];
  const d = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); globalThis.__p = [d];
  d.on('pageerror', e => err.push('panel ' + e.message)); d.on('console', x => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push('console ' + x.text()); });
  await entrar(d, '5705550211');
  await d.goto(URL_T); await d.getByText('DATOS DE TU ESPECIALIDAD').first().waitFor();
  ok(!!(await vis(d.getByText('DATOS DE TU ESPECIALIDAD'))), 'el bloque «Datos de tu especialidad» sale en Tu herramienta');
  for (const n of ['Sala de espera', 'Transporte de cortesía', 'Vendes piezas', 'Pago a plazos']) ok(!!(await vis(d.getByText(n, { exact: true }))), `pide lo de su especialidad: ${n}`);
  ok(!(await vis(d.getByText('Instalas lo que vendes', { exact: true }))), 'no sale lo que su especialidad no pide («Instalas lo que vendes»)');
  ok(!(await vis(d.getByText('tipos_veh', { exact: false }))), 'ninguna clave cruda a la vista');
  await d.screenshot({ path: OUT + 'panel-1-d.png', fullPage: true });
  const sel = async (n) => { const x = await vis(d.getByRole('button', { name: n, exact: true })); return x ? (await x.evaluate((e) => e.getAttribute('aria-pressed') || e.className)) : null; };
  const marcada = async (n) => { for (let i = 0; i < 40; i++) { if ((await sel(n)) !== (await sel('Nissan'))) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
  // ── Marca dos interruptores y dos marcas ──
  await clic(d.getByRole('switch', { name: 'Sala de espera', exact: true })); ok(await espera(() => sql(`select category_attrs->'esp'->>'espera_sala' from businesses where id = '${T}'`), 'true') === 'true', 'el interruptor «Sala de espera» se guarda');
  await clic(d.getByRole('switch', { name: 'Pago a plazos', exact: true })); ok(await espera(() => sql(`select category_attrs->'esp'->>'pago_plazos' from businesses where id = '${T}'`), 'true') === 'true', 'el interruptor «Pago a plazos» se guarda');
  await clic(d.getByRole('button', { name: 'Toyota', exact: true })); ok(await espera(() => sql(`select category_attrs->'esp'->'marcas'->>0 from businesses where id = '${T}'`), 'toyota') === 'toyota', 'la marca Toyota se guarda'); ok(await marcada('Toyota'), 'y la pantalla la muestra marcada');
  await clic(d.getByRole('button', { name: 'Honda', exact: true })); ok(await espera(() => sql(`select jsonb_array_length(category_attrs->'esp'->'marcas') from businesses where id = '${T}'`), '2') === '2', 'la marca Honda se suma');
  ok(resto() === antesResto, 'no pisó las otras claves de category_attrs (fuera de la compatibilidad, que sale de aquí)');
  // ── Recargando siguen ahí ──
  await d.reload(); await d.getByText('DATOS DE TU ESPECIALIDAD').first().waitFor();
  ok(await marcada('Toyota') && await marcada('Honda'), 'recargando, Toyota y Honda siguen marcadas y Nissan no');
  ok(JSON.parse(esp()).espera_sala === true, 'y el dato sigue en la base');
  await d.screenshot({ path: OUT + 'panel-2-d.png', fullPage: true });
  // ── El servidor rechaza lo que no va ──
  const antes = esp();
  const GUARDAR = idDe('especialidadGuardar', 'acciones-oficios');
  const m = await d.context().newPage(); globalThis.__p.push(m);
  await m.goto(URL_T); await m.getByText('DATOS DE TU ESPECIALIDAD').first().waitFor();
  await cambiarCuerpo(m, '"vende_piezas"', '"instala"'); await clic(m.getByRole('switch', { name: 'Vendes piezas', exact: true }));
  await m.getByText('Tu especialidad no pide ese dato.', { exact: false }).first().waitFor({ timeout: 10000 }).catch(() => {});
  ok(esp() === antes && !!(await vis(m.getByText('Tu especialidad no pide ese dato.', { exact: false }))), 'en la pantalla, una clave que su especialidad no pide no se guarda y le dice por qué');
  await cambiarCuerpo(m, '"nissan"', '"zzz"'); await clic(m.getByRole('button', { name: 'Nissan', exact: true }));
  await m.getByText('Elige solo de la lista.', { exact: false }).first().waitFor({ timeout: 10000 }).catch(() => {});
  ok(esp() === antes && !!(await vis(m.getByText('Elige solo de la lista.', { exact: false }))), 'en la pantalla, una marca fuera de la lista no se guarda y le dice por qué');
  const r1 = await accion(m, GUARDAR, [T, { instala: true }]); await new Promise((r) => setTimeout(r, 500));
  ok(esp() === antes && !!r1 && r1.ok === false, 'una clave que su especialidad no pide («instala») se rechaza en el servidor: no se guardó');
  ok(!!r1 && /Tu especialidad no pide ese dato\./.test(r1.mensaje?.es || ''), 'y le dice por qué');
  const r2 = await accion(m, GUARDAR, [T, { marcas: ['nissan', 'zzz'] }]); await new Promise((r) => setTimeout(r, 500));
  ok(esp() === antes && !!r2 && r2.ok === false, 'una marca fuera de la lista se rechaza en el servidor: no se guardó');
  ok(!!r2 && /Elige solo de la lista\./.test(r2.mensaje?.es || ''), 'y le dice por qué');
  // ── Apagar vuelve a false y Hogar no ve el bloque ──
  await clic(d.getByRole('switch', { name: 'Sala de espera', exact: true })); ok(await espera(() => sql(`select category_attrs->'esp'->>'espera_sala' from businesses where id = '${T}'`), 'false') === 'false', 'apagar guarda false');
  const h = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); globalThis.__p.push(h); h.on('pageerror', e => err.push('hogar ' + e.message));
  await entrar(h, '5705550222'); await h.goto(B + `/panel/${H}/vendes/herramienta`); await h.getByText('HASTA DÓNDE VAS', { exact: false }).first().waitFor();
  ok(!(await vis(h.getByText('DATOS DE TU ESPECIALIDAD'))), 'un negocio de Hogar no ve «Datos de tu especialidad»');
  // 22 dic · Dos toques seguidos, sin esperar el refresco: no se pierde ninguno (cada toque manda solo lo suyo).
  const marcas = () => sql(`select coalesce((select string_agg(v, ',' order by v) from jsonb_array_elements_text(category_attrs->'esp'->'marcas') v), '') from businesses where id = '${T}'`);
  await d.reload(); await d.getByText('DATOS DE TU ESPECIALIDAD').first().waitFor();
  const [mz, kia] = [await vis(d.getByRole('button', { name: 'Mazda', exact: true })), await vis(d.getByRole('button', { name: 'Kia', exact: true }))];
  await mz.click(); await kia.click();
  ok(await espera(marcas, 'honda,kia,mazda,toyota') === 'honda,kia,mazda,toyota', 'dos marcas tocadas seguidas: quedan las dos y las de antes (' + marcas() + ')');
  ok(sql(`select (category_attrs->'mk') ?& array['mazda','kia','toyota','honda'] from businesses where id = '${T}'`) === 't', 'y la compatibilidad de la ficha las trae');
  // 22 dic · ASE se DECLARA: queda en category_attrs.declarado y nunca se vuelve verificada (filter_values y la ficha no cambian).
  const fvSin = () => sql(`select array_remove(filter_values, 'ase')::text from businesses where id = '${T}'`), conAse = () => sql(`select 'ase' = any(filter_values) from businesses where id = '${T}'`);
  sql(`update businesses set filter_values = array_remove(filter_values, 'ase'), subcategory_ids = array['NEG-AUTO-01','NEG-AUTO-04','NEG-AUTO-16'] where id = '${T}'`); const fv = fvSin(); // la carrocería (16) es la que pide ASE
  await d.reload(); await d.getByText('LO QUE DECLARAS').first().waitFor();
  await clic(d.getByRole('switch', { name: 'Certificación ASE', exact: true }));
  ok(await espera(() => sql(`select category_attrs->'declarado'->>'ase' from businesses where id = '${T}'`), 'true') === 'true', 'declarar ASE se guarda como declarado');
  ok(conAse() === 'f' && fvSin() === fv, 'declararlo no lo pone como verificado');
  await d.getByText('Declarado por ti, sin verificar', { exact: false }).first().waitFor({ timeout: 10000 });
  ok(true, 'el panel dice «Declarado por ti, sin verificar»');
  await d.screenshot({ path: OUT + 'declarado-d.png', fullPage: false });
  ok(!(await (await d.request.get(`${B}/n/${T}`)).text()).includes('Certificación ASE'), 'la ficha pública no lo muestra');
  const DECL = idDe('especialidadDeclarar', 'acciones-oficios'), r3 = await accion(d, DECL, [T, 'zzz', true]);
  ok(!!r3 && r3.ok === false, 'una clave fuera de la lista se rechaza en el servidor');
  const ad = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); globalThis.__p.push(ad);
  await entrar(ad, '5705550199'); await ad.goto(B + `/admin/negocios/${T}?tab=ficha`);
  await ad.getByText('Declarado por el negocio, sin verificar', { exact: false }).first().waitFor({ timeout: 30000 });
  ok(true, 'el Super Admin lo ve como declarado, sin verificar');
  await ad.getByText('Declarado por el negocio, sin verificar', { exact: false }).first().scrollIntoViewIfNeeded(); await ad.screenshot({ path: OUT + 'declarado-admin-m.png' });
  sql(`update businesses set filter_values = '${fv0}'::text[] where id = '${T}'`);
  restaurar();
  ok(sql(`select coalesce(category_attrs::text, 'null') from businesses where id = '${T}'`) === orig, 'la base queda como estaba');
  ok(err.length === 0, 'sin errores: ' + err.join(' | ')); await b.close(); console.log('OK');
})().catch(async e => { console.error(e); try { for (const p of globalThis.__p || []) { await p.screenshot({ path: OUT + 'fail-' + Math.random().toString(36).slice(2, 6) + '.png', fullPage: true }); console.log('url', p.url()); } } catch {} try { restaurar(); } catch {} process.exit(1); });
