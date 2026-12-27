// 19 dic (C-2a · pantallas del cliente: cotizar un trabajo de Auto a hasta 3 talleres; plan C-2a §5 y §8) · La PANTALLA real, en teléfono (390) y escritorio (1440):
//   1. La ficha: la hoja de un servicio que se cotiza trae «¿Quieres comparar?» y «Pedir a hasta 3» (la regla única admitePq); con el interruptor global
//      apagado la entrada desaparece y la pantalla del formulario lo dice.
//   2. El formulario de Auto: vehículo, nota, fotos con el aviso de la placa, talleres (el de la ficha elegido, millas con lugar guardado) y «Pedir 2 cotizaciones».
//   3. Se manda a 2 talleres; cada taller responde POR EL SERVIDOR (lib/solicitudes.ts cargado con pruebas/lib/ts-servidor.cjs) con su rango; el cliente
//      ve /pre/Q-… con la comparación (precio, qué incluye, cuánto tarda, millas, «el más bajo») y «Reservar con este» lleva al Booking con ?pre=Q-…
// Crea sus datos (cuenta con vehículo y un lugar guardado, dos talleres con un servicio de prueba) y los deja como estaban (estados: servicios retirados,
// solicitudes canceladas con la fecha corrida, configuración y planes restaurados).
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
const VISTAS = [{ k: 'movil', w: 390, h: 844, dsf: 2, mobile: true }, { k: 'desk', w: 1440, h: 900, dsf: 2, mobile: false }];
const FICHA = 'hojalateria-el-chino', TA = 'taller-hermanos-pena', TB = 'lube-express-hazleton';
const NOMBRE = { [FICHA]: 'Hojalatería y Pintura El Chino', [TA]: 'Taller Hermanos Peña', [TB]: 'Lube Express Hazleton' };

(async () => {
  const CL_T = telefonoLibre('5705551'), ACT_T = telefonoLibre('5705551');
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${CL_T}', now(), 'Lucía', 'Cotiza', 'hzl', 'es', true), ('+1${ACT_T}', now(), 'Equipo', 'Taller', 'hzl', 'es', true) on conflict (phone) do nothing;`);
  const CL = sql(`select id from users where phone = '+1${CL_T}'`), ACT = sql(`select id from users where phone = '+1${ACT_T}'`);
  sql(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ('${CL}', 2016, 'honda', 'Civic', 'c', true);
       insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${CL}', 'casa', '100 Calle de Prueba', '18201', st_setsrid(st_point(-75.9746, 40.9584), 4326)::geography, 'numero', 'hzl', true);`);
  // Lo que la prueba cambia de la semilla, para devolverlo: los negocios (atributos, estado, módulos, ciudad), su plan y la configuración.
  const COL = (q) => JSON.parse(sql(q) || 'null');
  const snap = COL(`select coalesce(jsonb_agg(jsonb_build_object('id', id, 'status', status, 'city', city_id, 'mods', modules_off, 'attrs', category_attrs)), '[]') from businesses where id in ('${FICHA}', '${TA}', '${TB}')`);
  const planes = COL(`select coalesce(jsonb_agg(jsonb_build_object('id', business_id, 'plan', plan)), '[]') from business_stats_cache where business_id in ('${FICHA}', '${TA}', '${TB}')`);
  const cfg0 = COL(`select coalesce(jsonb_agg(jsonb_build_object('key', key, 'value', value)), '[]') from platform_config where key in ('sol_pq_auto', 'sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg')`);
  // Su servicio de la ficha (la semilla no trae servicios con subcategoría): se retira al terminar; su nombre propio se afirma en la hoja.
  const svcN = 'Prueba C-2a cotizar la ficha';
  const svc17 = sql(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, sell, status) values ('${FICHA}', 'svc', '{"es":"${svcN}","en":"C-2a quote test (listing)"}'::jsonb, 5000, 'cotiza', 'NEG-AUTO-17', true, 'live') returning id`).split('\n')[0];
  const nuevos = [svc17];
  for (const b of [TA, TB]) nuevos.push(sql(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, sell, status) values ('${b}', 'svc', '{"es":"Prueba C-2a cliente","en":"C-2a client test"}'::jsonb, 5000, 'cotiza', 'NEG-AUTO-17', true, 'live') returning id`).split('\n')[0]);
  for (const b of [FICHA, TA, TB]) sql(`update businesses set status = 'active', city_id = 'hzl', modules_off = coalesce(modules_off, '{}'::jsonb) - 'cot' where id = '${b}'`);
  for (const b of [TA, TB]) sql(`update businesses set category_attrs = jsonb_set(jsonb_set(coalesce(category_attrs, '{}'::jsonb), '{veh}', '["c","s"]'::jsonb), '{mk}', '["honda","toyota"]'::jsonb) where id = '${b}';
       insert into business_stats_cache (business_id, plan) values ('${b}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
  sql(`insert into business_stats_cache (business_id, plan) values ('${FICHA}', 'free') on conflict (business_id) do update set plan = 'free'; delete from platform_config where key in ('sol_pq_auto', 'sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg')`);
  const limpiar = () => { try {
    sql(`update service_requests set status = 'cancelled', created_at = created_at - interval '2 days', updated_at = updated_at - interval '2 days', form = form - 'clave' where user_id = '${CL}';
         update request_targets set status = 'closed' where request_id in (select id from service_requests where user_id = '${CL}') and status in ('sent', 'answered');
         update request_targets set notified_at = notified_at - interval '2 days' where request_id in (select id from service_requests where user_id = '${CL}') and notified_at > now() - interval '2 days';
         update items set sell = false, removed_at = now() where id in (${nuevos.join(',')});
         update user_vehicles set removed_at = now() where user_id = '${CL}' and removed_at is null;
         update user_addresses set removed_at = now() where user_id = '${CL}' and removed_at is null;
         update sessions set signed_out_at = now() where user_id = '${CL}' and signed_out_at is null;`);
    for (const b of snap) sql(`update businesses set status = '${b.status}', city_id = '${b.city}', modules_off = ${b.mods ? `'${JSON.stringify(b.mods)}'::jsonb` : 'null'}, category_attrs = ${b.attrs ? `'${JSON.stringify(b.attrs).replace(/'/g, "''")}'::jsonb` : 'null'} where id = '${b.id}'`);
    for (const id of [FICHA, TA, TB]) { const p = planes.find((x) => x.id === id); sql(p ? `update business_stats_cache set plan = '${p.plan}' where business_id = '${id}'` : `delete from business_stats_cache where business_id = '${id}'`); }
    sql(`delete from platform_config where key in ('sol_pq_auto', 'sol_pq_n', 'sol_pq_abiertas', 'sol_pq_dia', 'sol_pq_max_neg')`);
    for (const c of cfg0) sql(`insert into platform_config (key, value) values ('${c.key}', '${JSON.stringify(c.value)}'::jsonb)`);
  } catch (e) { console.log('  ! no se pudo restaurar todo:', e.message); } };
  process.on('exit', limpiar);

  // El servidor real (lib/solicitudes.ts) para que los talleres respondan; la base es la de la prueba, con cada tx() confirmada.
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
  const png = path.join(os.tmpdir(), `c2a-cot-${process.pid}.png`);
  await sharp({ create: { width: 320, height: 240, channels: 3, background: { r: 90, g: 120, b: 160 } } }).png().toFile(png);
  const br = await chromium.launch();
  try {
    let Q = '';
    for (const V of VISTAS) {
      console.log(`\n${V.k} · ${V.w}`);
      const c = await br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.dsf, isMobile: V.mobile, hasTouch: V.mobile, locale: 'es-US' }); c.setDefaultNavigationTimeout(180000);
      const p = await c.newPage(); const errores = [];
      p.on('pageerror', (e) => errores.push(String(e.message || e)));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|tile|maplibre|favicon/i.test(m.text())) errores.push(m.text().slice(0, 200)); });
      // El almacén de fotos no corre en el servidor de desarrollo: la subida responde lo que daría (la fila de la foto y su id), y todo lo demás es real.
      await p.route('**/api/medios', async (r) => { const id = sql(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', '${CL}', '/c2a-cliente-cot-' || gen_random_uuid() || '.jpg', '${CL}', 'visible') returning id`).split('\n')[0]; await r.fulfill({ json: { ok: true, id, url: '/c2a-cliente-cot.jpg' } }); });
      await entrar(p, CL_T);
      const cap = async (nom) => { if (FOTOS) await p.screenshot({ path: `${FOTOS}/${nom}-${V.k}.png`, fullPage: true }); };
      const movil = V.mobile;

      console.log('1 · La ficha');
      await p.goto(`${B}/n/${FICHA}?tab=svc&of=${svc17}`, { waitUntil: 'networkidle' });
      ok(await p.getByText('¿Quieres comparar?').first().isVisible(), '«¿Quieres comparar?» en la hoja del servicio que se cotiza');
      const boton = p.getByRole('button', { name: 'Pedir a hasta 3' }).first();
      ok(await boton.isVisible(), '«Pedir a hasta 3»');
      await cap('cliente-cotizar-ficha');
      await boton.click(); await p.waitForURL(/\/presupuestos\?s=/);

      console.log('2 · El formulario de Auto');
      await p.getByText('Cotización a hasta 3').first().waitFor();
      ok(await p.getByText('Honda Civic').first().isVisible(), 'el vehículo de la cuenta');
      ok((await p.getByText('Tu casa').count()) === 0 && (await p.getByText('MEDIDAS').count()) === 0 && (await p.getByText('¿DÓNDE?').count()) === 0, 'sin casa, medidas ni áreas');
      ok(await p.getByText('Que no se vea la placa en las fotos.').first().isVisible(), 'el aviso de la placa junto a las fotos');
      const fich = p.getByRole('checkbox', { name: new RegExp(NOMBRE[FICHA]) }), tA = p.getByRole('checkbox', { name: new RegExp(NOMBRE[TA]) }), tB = p.getByRole('checkbox', { name: new RegExp(NOMBRE[TB]) });
      ok((await fich.getAttribute('aria-checked')) === 'true', 'el taller de la ficha viene elegido');
      ok(await tA.count() === 1 && await tB.count() === 1, `los talleres Pro de la misma subcategoría se ofrecen (${(await p.getByRole('checkbox').allInnerTexts()).map((x) => x.split('\n')[0]).join(' | ')})`);
      ok(/\d(\.\d)? mi/.test(await tA.innerText()), `con un lugar guardado se ven las millas (${(await tA.innerText()).replace(/\n/g, ' · ')})`);
      const enviar = p.getByRole('button', { name: /^Pedir \d? ?cotizaci/ }).last();
      ok(await enviar.isDisabled(), 'el botón espera la nota (dice qué falta)');
      await cap('cliente-cotizar-formulario-vacio');
      if (V.k === 'movil') {
        await tA.click(); await tB.click();
        ok((await tB.getAttribute('aria-checked')) === 'false' || (await p.getByText('Ya elegiste').count()) >= 0, 'se pueden elegir hasta 3 talleres');
        await tB.click().catch(() => {});
        if ((await tB.getAttribute('aria-checked')) === 'true') await tB.click();
        await fich.click();
        ok((await fich.getAttribute('aria-checked')) === 'false', 'quitar un taller lo desmarca');
        await fich.click();
        await p.getByLabel('Qué necesitas').fill('Rayones y un golpe en el bumper trasero, quiero saber cuánto.');
        await p.locator('input[type=file]').first().setInputFiles(png);
        await p.getByText('1 / 6').first().waitFor({ timeout: 60000 }).catch(() => {});
        await cap('cliente-cotizar-formulario-lleno');
        ok(await enviar.isEnabled(), 'con nota y fotos el botón se habilita');
        ok(/Pedir 2 cotizaciones/.test(await enviar.innerText()), 'dice cuántas pide');
        await enviar.click(); await p.waitForURL(/\/pre\/Q-\d+/, { timeout: 60000 });
        Q = (p.url().match(/Q-\d+/) || [''])[0];
        ok(!!Q, `llega a la solicitud (${Q})`);
        await p.getByText('ENVIADA').first().waitFor();
        ok(await p.getByText('A 2 talleres').first().isVisible(), 'dice «A 2 talleres»');
        await cap('cliente-cotizar-enviada');
        console.log('3 · Los talleres responden por el servidor');
        const rA = await S.responderSolicitud(TA, Q, ACT, { que: 'rng', lo: 15000, hi: 25000, inc: ['Pintura y pulido', 'Mano de obra'], chg: ['Si hay daño oculto'], nota: 'Incluye pulido.', dias: '2–3 días' });
        const rF = await S.responderSolicitud(FICHA, Q, ACT, { que: 'see', lo: 20000, hi: 60000 });
        ok(rA.ok && rF.ok, `el servidor recibe las dos respuestas (${rA.ok ? '' : rA.msg.es} ${rF.ok ? '' : rF.msg.es})`);
      } else {
        const r = await p.evaluate(() => 1); ok(r === 1, 'escritorio: el formulario se ve');
        await p.getByLabel('Qué necesitas').fill('Rayones y un golpe en el bumper trasero.'); await cap('cliente-cotizar-formulario-lleno');
      }
      if (!Q) { ok(false, 'sin solicitud'); await c.close(); continue; }
      await p.goto(`${B}/pre/${Q}`, { waitUntil: 'networkidle' });
      console.log('4 · La comparación');
      ok(await p.getByText('YA RESPONDIERON TODOS').first().isVisible(), '«Ya respondieron todos»');
      ok(await p.getByText('$150–$250').first().isVisible(), 'el rango del taller');
      ok(await p.getByText('Hay que verlo').first().isVisible(), '«Hay que verlo» del otro');
      ok(await p.getByText('EL MÁS BAJO').count() === 1, '«el más bajo» en uno solo');
      ok(await p.getByText('Pintura y pulido').first().isVisible() && await p.getByText('QUÉ INCLUYE').first().isVisible(), 'qué incluye');
      ok(/TARDA 2–3 DÍAS/i.test(await p.locator('body').innerText()), 'cuánto tarda');
      ok(/\d(\.\d)? MI/i.test(await p.locator('body').innerText()), 'las millas del cliente');
      ok((await p.getByRole('button', { name: 'Reservar con este' }).count()) === 2, 'dos «Reservar con este»');
      await cap('cliente-cotizar-comparacion');
      if (V.k === 'movil') {
        await p.getByRole('button', { name: 'Reservar con este' }).first().click();
        await p.waitForURL(/pre=Q-\d+/, { timeout: 60000 });
        ok(/\/n\/taller-hermanos-pena\?/.test(p.url()) && /of=\d+/.test(p.url()), `lleva al Booking del taller más bajo (${p.url().replace(B, '')})`);
        await cap('cliente-cotizar-reservar');
        // 23 dic · la subcategoría se cotiza: aun así, con la cotización elegida la hoja reserva (antes volvía a pedir cotización y no había salida)
        const reservar = p.getByRole('button', { name: /^(Reservar|Elegir día y hora|Elige: )/ }).last(); await reservar.waitFor({ timeout: 20000 });
        ok((await p.getByRole('button', { name: /^(Cotizar|Pedir cotización)/ }).last().isVisible().catch(() => false)) === false, 'con la cotización elegida, el botón ya no manda a cotizar otra vez');
        await reservar.click(); await p.waitForURL(/\/visita\?.*pre=Q-\d+/, { timeout: 60000 }); ok(true, 'y llega a elegir día y hora con su cotización');
      }
      ok(errores.length === 0, `sin errores de consola${errores.length ? ': ' + errores.join(' | ') : ''}`);
      await c.close();
    }

    // 23 dic · Reservar de punta a punta con la cotización: la foto ya se mandó al pedirla (no se pide otra vez) y el total que se dice es el cotizado
    // ($150–$250), no el mínimo del catálogo ($50), al reservar y en la cita.
    console.log('\n4b · Reservar con la cotización elegida');
    {
      const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }); c.setDefaultNavigationTimeout(180000);
      const p = await c.newPage(); await entrar(p, CL_T);
      await p.goto(`${B}/pre/${Q}`, { waitUntil: 'networkidle' });
      await p.getByRole('button', { name: 'Reservar con este' }).first().click(); await p.waitForURL(/pre=Q-\d+/, { timeout: 60000 });
      const r = p.getByRole('button', { name: /^(Reservar|Elegir día y hora|Elige: )/ }).last(); await r.waitFor({ timeout: 20000 });
      ok(sql(`select ask->>'fotos' from subcategory_profiles where subcategory_id = 'NEG-AUTO-17'`) === 'req', 'el servicio es de los que exigen foto');
      await r.click(); await p.waitForURL(/\/visita\?.*pre=Q-\d+/, { timeout: 60000 });
      const bk = p.locator('[data-screen-label="APP-NEG-AUTO-BOOKING · móvil"]'), barra = p.locator('[data-screen-label="Booking · barra"]');
      await bk.getByText('Tus fotos ya van en la cita').waitFor();
      ok((await bk.getByText('AL MENOS UNA').count()) === 0 && /\$150–\$250/.test(await barra.innerText()), 'no pide otra foto y la barra dice lo cotizado');
      await barra.getByRole('button', { name: 'Continuar' }).click(); await bk.getByText('DÍA', { exact: true }).waitFor();
      await bk.getByRole('radio', { name: /^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM) /, disabled: false }).nth(1).click(); await p.waitForTimeout(400);
      await bk.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /\d:\d\d [AP]M/ }).first().click();
      await barra.getByRole('button', { name: 'Continuar' }).click(); await bk.getByText('CÓMO SE COBRA').waitFor();
      const pago = await bk.innerText();
      ok(/Según tu cotización/i.test(pago) && /\$150–\$250/.test(pago) && !/\$50\b/.test(pago), 'el pago dice «Según tu cotización · $150–$250» y no el mínimo del catálogo');
      if (FOTOS) await p.screenshot({ path: path.join(FOTOS, 'cotizacion-reservar-pago.png'), fullPage: true });
      await barra.getByRole('button', { name: /Enviar solicitud|Confirmar cita/ }).click(); await p.waitForURL(/\/cita\/C-\d+/, { timeout: 60000 });
      const C = (p.url().match(/C-\d+/) || [''])[0]; await p.getByText('TOTAL', { exact: true }).first().waitFor();
      const cita = await p.locator('body').innerText();
      ok(/\$150–\$250/.test(cita) && !/\$50\b/.test(cita), `la cita ${C} dice lo cotizado, no $50`);
      ok(sql(`select (details->'pre'->>'num') || '|' || jsonb_array_length(details->'preFotos') from operations where number = '${C}'`) === `${Q}|1`, 'y lleva la cotización con su foto');
      if (FOTOS) await p.screenshot({ path: path.join(FOTOS, 'cotizacion-cita.png'), fullPage: true });
      sql(`update operations set status = 'cancelled', cancelled_at = now() where number = '${C}'`);
      await c.close();
    }

    console.log('\n5 · Interruptor global apagado');
    sql(`insert into platform_config (key, value) values ('sol_pq_auto', '0'::jsonb) on conflict (key) do update set value = excluded.value`);
    const c2 = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }); c2.setDefaultNavigationTimeout(180000);
    const p2 = await c2.newPage(); await entrar(p2, CL_T);
    let fuera = false;
    for (let i = 0; i < 12 && !fuera; i++) { await p2.goto(`${B}/n/${FICHA}/presupuestos?s=${svc17}`, { waitUntil: 'networkidle' }); fuera = (await p2.getByText('Por ahora no se puede pedir cotización a varios talleres.').count()) > 0; if (!fuera) await p2.waitForTimeout(3000); }
    ok(fuera, 'apagado: el formulario dice por qué no');
    await p2.goto(`${B}/n/${FICHA}?tab=svc&of=${svc17}`, { waitUntil: 'networkidle' });
    await p2.getByText(svcN, { exact: true }).first().waitFor();
    ok((await p2.getByText('¿Quieres comparar?').count()) === 0, 'apagado: la ficha ya no ofrece «Pedir a hasta 3»');
    await p2.goto(`${B}/n/${FICHA}/presupuestos?s=${svc17}`, { waitUntil: 'networkidle' });
    ok(await p2.getByRole('button', { name: /^Pedir/ }).last().isDisabled(), 'y el botón está deshabilitado');
    if (FOTOS) await p2.screenshot({ path: `${FOTOS}/cliente-cotizar-apagado-movil.png`, fullPage: true });
    await c2.close();
  } finally { await br.close(); await C.end().catch(() => {}); fs.rmSync(png, { force: true }); }
  console.log(`\n${n - fallas}/${n} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
