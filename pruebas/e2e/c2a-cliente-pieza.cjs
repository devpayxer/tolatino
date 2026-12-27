// 19 dic (C-2a · pantallas del cliente: preguntar por una pieza y apartarla; plan C-2a §6 y §8) · La PANTALLA real, en teléfono (390) y escritorio (1440):
//   1. La ficha de un servicio de piezas trae «¿Buscas una pieza?» y «Preguntar por una pieza» (la regla única admitePz); apagado el interruptor sol_pz, desaparece.
//   2. El formulario: vehículo, pieza, número de parte, lado, VIN, nota, fotos con el aviso de la placa, negocios (el de la ficha elegido) y «Preguntar por la pieza».
//   3. Se manda a 2 negocios; cada uno responde POR EL SERVIDOR (lib/solicitudes.ts con pruebas/lib/ts-servidor.cjs): «la tengo» y «la consigo en N días»; el
//      cliente ve /pre/Z-… (precio exacto, condición, garantía, hasta cuándo vale, «el más bajo») y «Apartar con este» lleva a elegir la hora de recogida; confirma y
//      ve su apartado (/apartado/A-…) y lo encuentra en Mi cuenta.
// Crea sus datos y los deja como estaban (servicios retirados, solicitudes canceladas con la fecha corrida, apartado cancelado, horarios, configuración y planes restaurados).
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/c2a-cliente-cot.cjs [carpeta de capturas]
const path = require('path'), fs = require('fs'), os = require('os');
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { cargar } = require('../lib/ts-servidor.cjs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const sharp = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/sharp'));
const B = ENT.B, FOTOS = process.argv[2] || '';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar', { timeout: 180000 }); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0, fallas = 0; const ok = (c, m) => { n++; if (c) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
// Teléfono con el flujo entero; el escritorio (1440) mira las mismas pantallas con la misma sesión en cada paso (la solicitud ya apartada no se repite).
const VISTAS = [{ k: 'movil', w: 390, h: 844, dsf: 2, mobile: true }];
const FICHA = 'autopartes-yonke-el-cibaeno', P1 = 'taller-hermanos-pena';
const NOMBRE = { [FICHA]: 'Autopartes y Yonke El Cibaeño', [P1]: 'Taller Hermanos Peña' };
const VIN = '1HGCM82633A004352';

(async () => {
  const CL_T = telefonoLibre('5705551'), ACT_T = telefonoLibre('5705551');
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${CL_T}', now(), 'Mario', 'Pieza', 'hzl', 'es', true), ('+1${ACT_T}', now(), 'Equipo', 'Piezas', 'hzl', 'es', true) on conflict (phone) do nothing;`);
  const CL = sql(`select id from users where phone = '+1${CL_T}'`), ACT = sql(`select id from users where phone = '+1${ACT_T}'`);
  sql(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ('${CL}', 2016, 'honda', 'Civic', 'c', true);
       insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${CL}', 'casa', '100 Calle de Prueba', '18201', st_setsrid(st_point(-75.9746, 40.9584), 4326)::geography, 'numero', 'hzl', true);`);
  const COL = (q) => JSON.parse(sql(q) || 'null');
  const snap = COL(`select coalesce(jsonb_agg(jsonb_build_object('id', id, 'status', status, 'city', city_id, 'mods', modules_off, 'attrs', category_attrs)), '[]') from businesses where id in ('${FICHA}', '${P1}')`);
  const planes = COL(`select coalesce(jsonb_agg(jsonb_build_object('id', business_id, 'plan', plan)), '[]') from business_stats_cache where business_id in ('${FICHA}', '${P1}')`);
  const horas0 = COL(`select coalesce(jsonb_agg(to_jsonb(h)), '[]') from business_hours h where business_id = '${P1}' and module = ''`);
  const cfg0 = COL(`select coalesce(jsonb_agg(jsonb_build_object('key', key, 'value', value)), '[]') from platform_config where key in ('sol_pz', 'sol_pz_h', 'sol_pz_vale_h', 'sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg')`);
  // Su servicio de piezas de la ficha (la semilla no trae servicios con subcategoría): se retira al terminar; su nombre propio se afirma en la hoja.
  const svcN = 'Prueba C-2a piezas la ficha';
  const svc = sql(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, sell, status) values ('${FICHA}', 'svc', '{"es":"${svcN}","en":"C-2a parts test (listing)"}'::jsonb, 5000, 'cotiza', 'NEG-AUTO-37', true, 'live') returning id`).split('\n')[0];
  const nuevo = sql(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, sell, status) values ('${P1}', 'svc', '{"es":"Prueba de piezas C-2a","en":"C-2a parts test"}'::jsonb, 5000, 'cotiza', 'NEG-AUTO-37', true, 'live') returning id`).split('\n')[0];
  for (const b of [FICHA, P1]) sql(`update businesses set status = 'active', city_id = 'hzl', modules_off = coalesce(modules_off, '{}'::jsonb) - 'cot' where id = '${b}'`);
  sql(`update businesses set category_attrs = jsonb_set(jsonb_set(coalesce(category_attrs, '{}'::jsonb), '{veh}', '["c","s"]'::jsonb), '{mk}', '["honda","toyota"]'::jsonb) where id = '${P1}';
       insert into business_stats_cache (business_id, plan) values ('${P1}', 'pro') on conflict (business_id) do update set plan = 'pro';
       insert into business_stats_cache (business_id, plan) values ('${FICHA}', 'free') on conflict (business_id) do update set plan = 'free';
       delete from business_hours where business_id = '${P1}' and module = '';
       insert into business_hours (business_id, module, weekday, open, ranges) select '${P1}', '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d;
       delete from platform_config where key in ('sol_pz', 'sol_pz_h', 'sol_pz_vale_h', 'sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg')`);
  const limpiar = () => { try {
    sql(`update operations set status = 'cancelled' where user_id = '${CL}' and status in ('pending', 'change_proposed', 'confirmed');
         update service_requests set status = 'cancelled', created_at = created_at - interval '2 days', updated_at = updated_at - interval '2 days', form = form - 'clave' where user_id = '${CL}' and status in ('sent', 'answered', 'used');
         update request_targets set status = 'closed' where request_id in (select id from service_requests where user_id = '${CL}') and status in ('sent');
         update request_targets set notified_at = notified_at - interval '2 days' where request_id in (select id from service_requests where user_id = '${CL}') and notified_at > now() - interval '2 days';
         update items set sell = false, removed_at = now() where id in (${nuevo}, ${svc});
         update user_vehicles set removed_at = now() where user_id = '${CL}' and removed_at is null;
         update user_addresses set removed_at = now() where user_id = '${CL}' and removed_at is null;
         update sessions set signed_out_at = now() where user_id = '${CL}' and signed_out_at is null;`);
    for (const b of snap) sql(`update businesses set status = '${b.status}', city_id = '${b.city}', modules_off = ${b.mods ? `'${JSON.stringify(b.mods)}'::jsonb` : 'null'}, category_attrs = ${b.attrs ? `'${JSON.stringify(b.attrs).replace(/'/g, "''")}'::jsonb` : 'null'} where id = '${b.id}'`);
    for (const id of [FICHA, P1]) { const p = planes.find((x) => x.id === id); sql(p ? `update business_stats_cache set plan = '${p.plan}' where business_id = '${id}'` : `delete from business_stats_cache where business_id = '${id}'`); }
    sql(`delete from business_hours where business_id = '${P1}' and module = ''`);
    for (const h of horas0) sql(`insert into business_hours select * from jsonb_populate_record(null::business_hours, '${JSON.stringify(h).replace(/'/g, "''")}'::jsonb)`);
    sql(`delete from platform_config where key in ('sol_pz', 'sol_pz_h', 'sol_pz_vale_h', 'sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg')`);
    for (const c of cfg0) sql(`insert into platform_config (key, value) values ('${c.key}', '${JSON.stringify(c.value)}'::jsonb)`);
  } catch (e) { console.log('  ! no se pudo restaurar todo:', e.message); } };
  process.on('exit', limpiar);

  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  const q = (t, p) => C.query(t, p);
  const tx = async (f) => { await C.query('begin'); try { const r = await f(C); await C.query('commit'); return r; } catch (e) { await C.query('rollback'); throw e; } };
  const DB = { db: () => ({ query: q, connect: async () => ({ query: q, release() {} }) }), tx, txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r.ok && al) await al(c, r); return r; }) };
  const CFG = { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await q(`select cfg_int($1) as v`, [k])).rows[0].v), valores: async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await q(`select cfg_int($1) as v`, [k])).rows[0].v); return o; } };
  const AV = { avisarNegocio: async () => {}, avisar: async () => {} };
  const S = cargar('apps/web/lib/solicitudes.ts', { './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts'), './urgencia-ronda': cargar('apps/web/lib/urgencia-ronda.ts', { './config': CFG }), './directorio': { slugCat: (x) => x.toLowerCase() }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': DB }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './estado-cliente': cargar('apps/web/lib/estado-cliente.ts'),
    './config': CFG, './db': DB, './modulo-pausa': cargar('apps/web/lib/modulo-pausa.ts'), './plazo-txt': cargar('apps/web/lib/plazo-txt.ts'),
    './vista-equipo': { soloLectura: () => false }, './catalogo-sub': cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': DB, './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts') }),
    './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './solicitudes-comun': cargar('apps/web/lib/solicitudes-comun.ts'),
    './fotos-privadas': cargar('apps/web/lib/fotos-privadas.ts', { './db': {}, './medios': {}, './fotos-variantes': {} }),
    './lugar-auto': { lugarCita: async () => null, lugarDe: async () => ({ ok: false, msg: { es: '-', en: '-' } }), lugarMio: async () => null, entradaLugar: () => null, direccionCita: async () => null, millasCasa: () => 'null::float8' },
    './punto': { ZONA_GRADOS: 0.005 }, './avisos': AV,
  });
  const png = path.join(os.tmpdir(), `c2a-pieza-${process.pid}.png`);
  await sharp({ create: { width: 320, height: 240, channels: 3, background: { r: 90, g: 120, b: 160 } } }).png().toFile(png);
  const br = await chromium.launch();
  try {
    let Z = '', A = '';
    for (const V of VISTAS) {
      console.log(`\n${V.k} · ${V.w}`);
      const c = await br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.dsf, isMobile: V.mobile, hasTouch: V.mobile, locale: 'es-US' }); c.setDefaultNavigationTimeout(180000);
      const p = await c.newPage(); const errores = [];
      p.on('pageerror', (e) => errores.push(String(e.message || e)));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|tile|maplibre|favicon/i.test(m.text())) errores.push(m.text().slice(0, 200)); });
      // El almacén de fotos no corre en el servidor de desarrollo: la subida responde lo que daría (la fila de la foto y su id); todo lo demás es real.
      await p.route('**/api/medios', async (r) => { const id = sql(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', '${CL}', '/c2a-cliente-pieza-' || gen_random_uuid() || '.jpg', '${CL}', 'visible') returning id`).split('\n')[0]; await r.fulfill({ json: { ok: true, id, url: '/c2a-cliente-pieza.jpg' } }); });
      await entrar(p, CL_T);
      const desk = async (ruta, nom) => { if (!FOTOS) return; const cd = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US', storageState: await c.storageState() }); cd.setDefaultNavigationTimeout(180000);
        const pd = await cd.newPage(); await pd.goto(B + ruta, { waitUntil: 'networkidle' }); await pd.screenshot({ path: `${FOTOS}/${nom}-desk.png`, fullPage: true }); await cd.close(); };
      const cap = async (nom) => { if (FOTOS) await p.screenshot({ path: `${FOTOS}/${nom}-${V.k}.png`, fullPage: true }); };

      console.log('1 · La ficha');
      await p.goto(`${B}/n/${FICHA}?tab=svc&of=${svc}`, { waitUntil: 'networkidle' });
      await p.getByText('¿Buscas una pieza?').first().waitFor();
      const boton = p.getByRole('button', { name: 'Preguntar por una pieza' }).first();
      ok(await boton.isVisible(), '«¿Buscas una pieza?» y «Preguntar por una pieza» en la hoja del servicio de piezas');
      await cap('cliente-pieza-ficha'); await desk(`/n/${FICHA}?tab=svc&of=${svc}`, 'cliente-pieza-ficha');
      await boton.click(); await p.waitForURL(/\/pieza\?s=/);

      console.log('2 · El formulario de la pieza');
      await p.getByText('¿Qué pieza buscas?').first().waitFor();
      ok(await p.getByText('Honda Civic').first().isVisible(), 'el vehículo de la cuenta');
      ok(await p.getByText('Que no se vea la placa en las fotos.').first().isVisible(), 'el aviso de la placa junto a las fotos');
      const fich = p.getByRole('checkbox', { name: new RegExp(NOMBRE[FICHA]) }), t1 = p.getByRole('checkbox', { name: new RegExp(NOMBRE[P1]) });
      ok((await fich.getAttribute('aria-checked')) === 'true', 'el negocio de la ficha viene elegido');
      ok(await t1.count() === 1, `el negocio Pro de piezas se ofrece (${(await p.getByRole('checkbox').allInnerTexts()).map((x) => x.split('\n')[0]).join(' | ')})`);
      const enviar = p.getByRole('button', { name: 'Preguntar por la pieza' }).last();
      ok(await enviar.isDisabled(), 'el botón espera la pieza (dice qué falta)');
      await cap('cliente-pieza-formulario-vacio'); await desk(`/n/${FICHA}/pieza?s=${svc}`, 'cliente-pieza-formulario-vacio');
      if (V.k === 'movil') {
        await t1.click();
        await p.getByLabel('Pieza', { exact: true }).fill('Alternador');
        await p.getByLabel('Número de parte').fill('AL-1234');
        await p.getByRole('button', { name: 'Izquierdo' }).click().catch(async () => { await p.getByText('Izquierdo', { exact: true }).click(); });
        await p.getByLabel('VIN').fill(VIN);
        await p.getByLabel('Nota', { exact: true }).fill('Es para el motor 1.8.');
        await p.locator('input[type=file]').first().setInputFiles(png);
        await p.getByText('1 / 4').first().waitFor({ timeout: 60000 }).catch(() => {});
        await cap('cliente-pieza-formulario-lleno');
        ok(await enviar.isEnabled(), 'con la pieza el botón se habilita');
        await enviar.click(); await p.waitForURL(/\/pre\/Z-\d+/, { timeout: 60000 });
        Z = (p.url().match(/Z-\d+/) || [''])[0];
        ok(!!Z, `llega a la solicitud (${Z})`);
        await p.getByText('ENVIADA').first().waitFor();
        ok(await p.getByText('A 2 negocios de piezas').first().isVisible(), 'dice «A 2 negocios de piezas»');
        const fila = sql(`select customer_vin || '|' || (form ? 'vin')::text || '|' || coalesce(form->>'lado', '') from service_requests where number = '${Z}'`);
        ok(fila === `${VIN}|false|izq`, `el VIN va en su columna y nunca en form; el lado es de la lista (${fila})`);
        await cap('cliente-pieza-enviada');
        console.log('3 · Los negocios responden por el servidor');
        const a1 = await S.responderSolicitud(P1, Z, ACT, { que: 'ten', pz: { precio: 12500, cond: 'usada', gar: 30, nota: 'Probado y limpio.' } });
        const a2 = await S.responderSolicitud(FICHA, Z, ACT, { que: 'con', pz: { precio: 9900, cond: 'nueva', gar: 90, dias: 5 } });
        ok(a1.ok && a2.ok, `el servidor recibe «la tengo» y «la consigo en 5 días» (${a1.ok ? '' : a1.msg.es} ${a2.ok ? '' : a2.msg.es})`);
      }
      if (!Z) { ok(false, 'sin solicitud'); await c.close(); continue; }
      await p.goto(`${B}/pre/${Z}`, { waitUntil: 'networkidle' });
      console.log('4 · Las respuestas');
      ok(await p.getByText('YA RESPONDIERON TODOS').first().isVisible(), '«Ya respondieron todos»');
      ok(await p.getByText('$125', { exact: true }).first().isVisible() && await p.getByText('$99', { exact: true }).first().isVisible(), 'precio exacto de cada uno');
      ok(await p.getByText('LA TIENE', { exact: true }).first().isVisible() && await p.getByText('LA CONSIGUE EN 5 DÍAS').first().isVisible(), '«la tiene» y «la consigue en 5 días»');
      ok(await p.getByText('Usada', { exact: true }).first().isVisible() && await p.getByText('30 días').first().isVisible(), 'condición y garantía');
      ok(await p.getByText('EL MÁS BAJO').count() === 1, '«el más bajo» en uno solo');
      ok(await p.getByText(/El precio vale hasta/).count() === 2, 'hasta cuándo vale cada precio');
      ok((await p.getByRole('button', { name: 'Apartar con este' }).count()) === 2, 'dos «Apartar con este»');
      await cap('cliente-pieza-respuestas'); await desk(`/pre/${Z}`, 'cliente-pieza-respuestas');
      if (V.k === 'movil') {
        await p.locator('[data-screen-label="Cotización · comparar"] > div').filter({ hasText: NOMBRE[P1] }).getByRole('button', { name: 'Apartar con este' }).click();
        await p.waitForURL(/\/apartar\?n=/, { timeout: 60000 });
        await p.getByText('RESUMEN').first().waitFor();
        ok(await p.getByText('$125', { exact: true }).first().isVisible() && await p.getByText('Alternador').first().isVisible(), 'la pantalla de apartar lleva la pieza y el precio de la respuesta');
        ok(await p.getByText('En caja, al recogerla').first().isVisible(), 'dice cómo se paga: en caja');
        const hora = p.getByText(/^\d{1,2}(:\d\d)? (AM|PM)$/).first();
        await hora.waitFor({ timeout: 30000 }).catch(() => {});
        await cap('cliente-pieza-apartar'); await desk(`/pre/${Z}/apartar?n=${P1}`, 'cliente-pieza-apartar');
        await hora.click();
        const conf = p.getByRole('button', { name: 'Apartar la pieza' }).last();
        ok(await conf.isEnabled(), 'con la hora elegida se puede apartar');
        await conf.click(); await p.waitForURL(/\/apartado\/A-\d+/, { timeout: 60000 });
        A = (p.url().match(/A-\d+/) || [''])[0];
        ok(!!A, `confirma y llega a su apartado (${A})`);
        await p.waitForLoadState('networkidle'); await cap('cliente-pieza-apartado'); await desk(`/apartado/${A}`, 'cliente-pieza-apartado');
        // La línea lleva el nombre fijo «Pieza»; lo que escribió la persona va en details.pieza (sale al borrar la cuenta) y la pantalla lo muestra.
        const op = sql(`select (select count(*) from operation_lines l where l.operation_id = o.id and l.item_id is null and l.name->>'es' = 'Pieza') || '|' || coalesce(o.details->>'pieza', '') || '|' || o.total_cents from operations o where o.number = '${A}'`);
        ok(/^1\|Alternador\|12500$/.test(op), `el apartado lleva la línea de la pieza y el precio de la respuesta (${op})`);
        ok(((await p.textContent('body')) || '').includes('Alternador'), 'la pantalla del apartado dice la pieza');
        ok(sql(`select status from service_requests where number = '${Z}'`) === 'used', 'la solicitud quedó usada y ligada');
        await p.goto(`${B}/pre/${Z}`, { waitUntil: 'networkidle' });
        ok(await p.getByText('LA APARTASTE').first().isVisible() && await p.getByRole('button', { name: 'Ver tu apartado' }).isVisible(), 'la solicitud dice «La apartaste» y lleva al apartado');
        await cap('cliente-pieza-apartada'); await desk(`/pre/${Z}`, 'cliente-pieza-apartada');
        await p.goto(`${B}/cuenta/pedidos`, { waitUntil: 'networkidle' });
        ok((await p.locator('body').innerText()).includes(A) || (await p.locator('body').innerText()).includes('Alternador'), 'el apartado se ve en Mi cuenta');
        await cap('cliente-pieza-cuenta');
      }
      ok(errores.length === 0, `sin errores de consola${errores.length ? ': ' + errores.join(' | ') : ''}`);
      await c.close();
    }

    console.log('\n5 · Interruptor global apagado');
    sql(`insert into platform_config (key, value) values ('sol_pz', '0'::jsonb) on conflict (key) do update set value = excluded.value`);
    const c2 = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }); c2.setDefaultNavigationTimeout(180000);
    const p2 = await c2.newPage(); await entrar(p2, CL_T);
    let fuera = false;
    for (let i = 0; i < 12 && !fuera; i++) { await p2.goto(`${B}/n/${FICHA}/pieza?s=${svc}`, { waitUntil: 'networkidle' }); fuera = (await p2.getByText('Por ahora no se puede preguntar por una pieza en la app.').count()) > 0; if (!fuera) await p2.waitForTimeout(3000); }
    ok(fuera, 'apagado: el formulario dice por qué no');
    ok(await p2.getByRole('button', { name: 'Preguntar por la pieza' }).last().isDisabled(), 'y el botón está deshabilitado');
    if (FOTOS) await p2.screenshot({ path: `${FOTOS}/cliente-pieza-apagado-movil.png`, fullPage: true });
    await p2.goto(`${B}/n/${FICHA}?tab=svc&of=${svc}`, { waitUntil: 'networkidle' });
    await p2.getByText(svcN, { exact: true }).first().waitFor();
    ok((await p2.getByText('¿Buscas una pieza?').count()) === 0, 'apagado: la ficha ya no ofrece «Preguntar por una pieza»');
    await c2.close();
  } finally { await br.close(); await C.end().catch(() => {}); fs.rmSync(png, { force: true }); }
  console.log(`\n${n - fallas}/${n} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
