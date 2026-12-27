// Auto C1 (19 dic) · «Dónde está tu carro» por la PANTALLA: el Booking y el pre-estimado de un servicio de Auto A DOMICILIO (app/_dir/LugarCarro.tsx, Visita.tsx,
// PreEstimado.tsx), en teléfono (390) y escritorio (1440). El servidor decide y valida todo (lib/lugar-auto.ts lugarDe); aquí se comprueba lo que la persona ve
// y lo que queda en la base:
//   1. Con una dirección guardada dentro de la zona: la reserva sale y la cita guarda la dirección en su columna (address_text); details no lleva la dirección.
//   2. Con «Otra dirección» (sugerencia del buscador, mapa) y una referencia: la reserva sale, con la referencia en su columna.
//   3. Fuera de la zona: la guardada sale marcada al elegir (no al enviar) y no se crea nada.
//   4. Una dirección guardada sin punto sale deshabilitada, con su aviso.
//   5. Un servicio de taller del mismo negocio NO muestra «Dónde está tu carro».
//   6. El pre-estimado a domicilio por la pantalla: la solicitud guarda el lugar en sus columnas (form sin dirección).
// Las sugerencias del buscador se contestan desde el navegador (la base local no trae calles); el punto de «Otra dirección» lo resuelve el servidor con una fila
// de prueba en geo_points, que se quita al final. Pensada para una base recién sembrada: crea su cliente por vista (teléfono 555 libre), su vehículo y sus
// direcciones; el servicio «Cambio de aceite» (Booking) y «Pastillas de freno» (pre-estimado) del taller de la semilla pasan a domicilio solo durante la
// prueba y vuelven a como estaban; las citas y solicitudes de la corrida quedan canceladas (nada se borra).
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/vi-auto-dom-ui.cjs [carpeta de capturas]
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const crypto = require('crypto'); const fs = require('fs'); const { execSync } = require('child_process');
const B = ENT.B, T = 'taller-hermanos-pena', FOTOS = process.argv[2] || '';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
let n = 0, fallas = 0; const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const telPropio = () => { for (let i = 0; i < 300; i++) { const t = '570555' + String(crypto.randomInt(10000)).padStart(4, '0'); if (!require('../lib/telefonos-fijos.cjs').esFijo(t) && sql(`select count(*) from users where phone = '+1${t}'`) === '0') return t; } throw new Error('no hay un teléfono 555 libre'); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar', { waitUntil: 'domcontentloaded', timeout: 180000 }); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const dir = (u, street, lat, lng) => sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality) values ('${u}', 'otra', '${street}', '18201', ${lat == null ? 'null' : `st_setsrid(st_point(${lng}, ${lat}), 4326)::geography`}, ${lat == null ? 'null' : "'punto'"}) returning id`).split('\n')[0];
const VISTAS = [{ k: 'movil', w: 390, h: 844, dsf: 2, mobile: true }, { k: 'desk', w: 1440, h: 900, dsf: 1, mobile: false }];

(async () => {
  const item = sql(`select id from items where business_id = '${T}' and name->>'es' = 'Cambio de aceite' and removed_at is null order by id limit 1`);
  const itemPre = sql(`select id from items where business_id = '${T}' and name->>'es' = 'Pastillas de freno' and removed_at is null order by id limit 1`);
  const itemTaller = sql(`select id from items where business_id = '${T}' and name->>'es' = 'Revisión de ruidos y suspensión' and removed_at is null order by id limit 1`);
  const attrs = (id) => sql(`select coalesce(svc_attrs::text, 'null') from items where id = ${id}`);
  const attrs0 = attrs(item), attrsP0 = attrs(itemPre);
  const dep0 = sql(`select deposit_cents from booking_policies where business_id = '${T}'`);
  const [bLat, bLng] = sql(`select st_y(geo::geometry) || '|' || st_x(geo::geometry) from businesses where id = '${T}'`).split('|').map(Number);
  const marca = crypto.randomBytes(3).toString('hex');
  const calleOtra = `4242 Prueba ${marca} St`, latO = bLat + 0.012, lngO = bLng;
  const optsDe = (id) => Array.from({ length: Number(sql(`select jsonb_array_length(coalesce(svc_opts, '[]'::jsonb)) from items where id = ${id}`)) }, (_, k) => `${k}-0`).join(',');
  const usuarios = [];
  let restaurado = false;
  const restaurar = () => {
    if (restaurado) return; restaurado = true;
    try {
      sql(`update items set svc_attrs = '${attrs0.replace(/'/g, "''")}'::jsonb where id = ${item}`);
      sql(`update items set svc_attrs = '${attrsP0.replace(/'/g, "''")}'::jsonb where id = ${itemPre}`);
      sql(`update booking_policies set deposit_cents = ${dep0} where business_id = '${T}'`);
      sql(`delete from geo_points where source = 'prueba-dom-ui-${marca}'`);
      for (const u of usuarios) {
        sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${u}' and status in ('pending', 'confirmed')`);
        sql(`update service_requests set status = 'cancelled' where user_id = '${u}' and status in ('sent', 'answered')`);
        sql(`update user_vehicles set removed_at = now() where user_id = '${u}' and removed_at is null`);
        sql(`update user_addresses set removed_at = now() where user_id = '${u}' and removed_at is null`);
      }
    } catch (e) { console.log('  ! no se pudo restaurar todo:', e.message); }
  };
  process.on('exit', restaurar);
  for (const sg of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sg, () => process.exit(130));
  const br = await chromium.launch();
  try {
    // La base como la necesita la prueba: aceite a domicilio, el escáner a domicilio, y el punto de la «otra dirección» (el servidor la resuelve con él).
    sql(`update items set svc_attrs = coalesce(svc_attrs, '{}'::jsonb) || '{"w":"dom"}'::jsonb where id in (${item}, ${itemPre})`);
    const norm = sql(`select calle from dir_partes('${calleOtra}')`);
    sql(`insert into geo_points (num, num_i, street, norm, state, zip, place, source, geom) values ('4242', 4242, 'Prueba ${marca} St', '${norm}', 'PA', '18201', 'Hazleton', 'prueba-dom-ui-${marca}', st_setsrid(st_point(${lngO}, ${latO}), 4326))`);

    for (const V of VISTAS) {
      console.log(`\nAuto · «Dónde está tu carro» por la pantalla · ${V.k} (${V.w})`);
      const tel = telPropio();
      const yo = sql(`insert into users (phone, first_name, last_name) values ('+1${tel}', 'Prueba', 'DomUi') returning id`).split('\n')[0]; usuarios.push(yo);
      sql(`insert into user_vehicles (user_id, year, make, model, veh_type, size, is_default) values ('${yo}', 2018, 'honda', 'Civic', 's', 's', true)`);
      const calle = `${100 + crypto.randomInt(800)} Dom ${marca} St`;
      const dentro = dir(yo, calle, bLat + 0.01, bLng), lejos = dir(yo, `9 Lejos ${marca} St`, bLat + 0.6, bLng), sinPunto = dir(yo, `3 SinPunto ${marca} St`, null, null);
      const ctx = await br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.dsf, isMobile: V.mobile, hasTouch: V.mobile });
      const p = await ctx.newPage(); const errores = [];
      p.on('pageerror', (e) => errores.push('pageerror: ' + e.message + ' ' + String(e.stack || '').split('\n').slice(0, 3).join(' / ')));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|tiles?\.|favicon|img-src 'self' data: blob: https:\/\/\*\.stripe\.com/i.test(m.text())) errores.push(m.text()); });
      // El buscador de direcciones (sugerencias): una sola, la de la prueba.
      await p.route('**/api/direcciones', (r) => 'inversa' in (r.request().postDataJSON() ?? {}) ? r.fallback() : r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, ms: 1, items: [{ linea: calleOtra, sub: 'Hazleton, PA 18201', calle: calleOtra, numero: '4242', zip: '18201', lugar: 'Hazleton', estado: 'PA', lat: latO, lng: lngO, calidad: 'punto' }] }) }));
      const foto = async (nombre) => { if (FOTOS) { fs.mkdirSync(FOTOS, { recursive: true }); await p.screenshot({ path: `${FOTOS}/${V.k}-${nombre}.png`, fullPage: V.k === 'desk' }); } };
      const bloque = () => p.locator('[data-pieza="lugar-carro"]:visible').first();
      const enBloque = (sel) => bloque().locator(sel);
      // La página se pinta antes de hidratar: el toque se repite hasta que la opción queda elegida (sin esperas fijas largas).
      const elige = async (l) => { for (let i = 0; i < 25; i++) { await l.click(); if (await l.getAttribute('aria-checked') === 'true') return; await p.waitForTimeout(400); } };
      const ver = async () => { await bloque().waitFor({ timeout: 90000 }); await bloque().scrollIntoViewIfNeeded(); };
      const cuenta = () => sql(`select (select count(*) from operations where user_id = '${yo}') || '|' || (select count(*) from service_requests where user_id = '${yo}')`);
      const sigue = async () => { if (V.mobile) await p.getByRole('button', { name: 'Continuar' }).filter({ visible: true }).first().click(); };
      const franja = async () => {
        if (V.mobile) await sigue();
        const slot = p.locator('[role=radio][aria-label]:visible:not([aria-disabled=true])', { hasText: /^\d{1,2} (AM|PM)\s*–\s*\d{1,2} (AM|PM)$/ }).first();
        await slot.waitFor({ timeout: 60000 }); await elige(slot);
        if (V.mobile) await sigue();
      };
      const mandar = () => p.getByRole('button', { name: /Confirmar cita|Enviar solicitud/ }).filter({ visible: true }).first().click();
      const abrir = async () => { await p.goto(B + `/n/${T}/visita?s=${item}&o=${optsDe(item)}`, { waitUntil: 'domcontentloaded', timeout: 180000 }); await ver(); };

      await entrar(p, tel);
      // 4 + 1. Guardadas primero: la sin punto sale deshabilitada, con su aviso y su enlace.
      await abrir();
      ok(await p.getByText(/Dónde está tu carro/).filter({ visible: true }).count() > 0, 'a domicilio: la pantalla pregunta dónde está el carro');
      const rs = await bloque().locator('[role=radiogroup] [role=radio]').count();
      ok(rs === 4, `ofrece las 3 guardadas y «Otra dirección» (${rs})`);
      ok(await enBloque(`[data-lugar="${sinPunto}"]`).isDisabled(), 'la guardada sin punto sale deshabilitada');
      ok(await bloque().getByText('Falta ubicarla en el mapa.').isVisible() && await bloque().getByRole('link', { name: 'Mis direcciones' }).isVisible(), 'dice «Falta ubicarla en el mapa» y enlaza a Mis direcciones');
      const caja = await enBloque(`[data-lugar="${dentro}"]`).boundingBox();
      ok(caja && caja.height >= 44, `el objetivo táctil de una opción mide ≥ 44 px (${caja && Math.round(caja.height)})`);
      ok(!V.mobile || await p.getByRole('button', { name: 'Continuar' }).filter({ visible: true }).first().isDisabled(), 'sin lugar, no deja seguir');
      await elige(enBloque(`[data-lugar="${dentro}"]`));
      await enBloque('input[maxlength="80"]').fill(`Frente al garaje ${marca}`);
      await foto('1-lugar-con-guardadas');
      await franja();
      await foto('3-resumen');
      const resumen = (await p.locator('body').innerText());
      ok(/Van a donde está tu carro/.test(resumen) && resumen.includes(calle) && /Frente al garaje/.test(resumen), 'el resumen dice «Van a donde está tu carro» con la dirección y la referencia');
      await mandar();
      await p.waitForURL(/\/cita\/C-/, { timeout: 120000 }).catch(() => undefined);
      const C = (/\/cita\/(C-\d+)/.exec(p.url()) || [])[1];
      ok(!!C, `con la guardada dentro de la zona, reserva (${C || p.url()})`);
      const g = C ? JSON.parse(sql(`select json_build_object('txt', address_text, 'ref', address_ref, 'geo', address_geom is not null, 'det', details::text, 'dur', duration_min) from operations where number = '${C}'`)) : {};
      ok(g.txt && g.txt.includes(calle) && g.ref === `Frente al garaje ${marca}` && g.geo === true, 'la cita guarda la dirección, la referencia y el punto en sus columnas');
      ok(g.det && !g.det.includes(calle) && !g.det.includes(marca) && /"dom": ?true/.test(g.det) && g.dur === 120, 'details no lleva la dirección y la cita es una franja de 2 h');

      // 2. «Otra dirección»: sugerencia, mapa, referencia.
      await abrir();
      await elige(enBloque('[data-lugar="otra"]'));
      const cb = enBloque('input[role=combobox]'); await cb.fill('4242 Prueba');
      const opcion = p.locator('[role=option]:visible').first(); await opcion.waitFor({ timeout: 30000 }); await opcion.click();
      await enBloque('input[maxlength="80"]').fill(`Nivel 2 del parqueo ${marca}`);
      await p.waitForTimeout(1500);
      ok(await enBloque('[data-pieza="direccion"]').isVisible(), '«Otra dirección» abre el campo de dirección con sugerencias');
      await bloque().scrollIntoViewIfNeeded(); await foto('2-otra-direccion-mapa');
      await franja(); await mandar();
      await p.waitForURL(/\/cita\/C-/, { timeout: 120000 }).catch(() => undefined);
      const C2 = (/\/cita\/(C-\d+)/.exec(p.url()) || [])[1];
      ok(!!C2, `con «Otra dirección» y una referencia, reserva (${C2 || p.url()})`);
      const g2 = C2 ? JSON.parse(sql(`select json_build_object('txt', address_text, 'ref', address_ref, 'geo', address_geom is not null, 'det', details::text) from operations where number = '${C2}'`)) : {};
      ok(g2.txt && g2.txt.includes(calleOtra) && g2.ref === `Nivel 2 del parqueo ${marca}` && g2.geo === true && !g2.det.includes(marca), 'la otra dirección y su referencia quedan en sus columnas y no en details');
      const antes = cuenta();

      // 3. Fuera de zona (20 dic: se avisa al ELEGIR, no al enviar): la guardada fuera sale marcada y deshabilitada, y nada se crea. La guarda del envío
      //    la comprueban vi-auto-dom.cjs (paso 3) y zona-al-elegir.cjs.
      await abrir();
      await enBloque(`[data-fuera-zona="${lejos}"]`).waitFor({ timeout: 60000 }).catch(() => undefined);
      await foto('4-error-fuera-de-zona');
      ok(await p.getByText(/fuera de la zona de/i).filter({ visible: true }).count() > 0, 'fuera de la zona se ve el aviso');
      ok(await enBloque(`[data-lugar="${lejos}"]`).isDisabled(), 'la guardada fuera de la zona no se puede elegir');
      ok(cuenta() === antes, 'y no se crea nada');

      // 5. Un servicio de taller del mismo negocio no pregunta dónde está el carro.
      await p.goto(B + `/n/${T}/visita?s=${itemTaller}&o=${optsDe(itemTaller)}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await p.getByText(/Booking|Tu carro/).first().waitFor({ timeout: 90000 }).catch(() => undefined);
      ok(p.url().includes('/visita') && await p.locator('[data-pieza="lugar-carro"]').count() === 0 && !/Dónde está tu carro/.test(await p.locator('body').innerText()), 'un servicio de taller del mismo negocio no muestra «Dónde está tu carro»');

      // 6. Pre-estimado a domicilio.
      await p.goto(B + `/n/${T}/preestimado?s=${itemPre}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await ver();
      await elige(enBloque(`[data-lugar="${dentro}"]`));
      await enBloque('input[maxlength="80"]').fill(`Detrás de la tienda ${marca}`);
      await p.getByRole('button', { name: 'Check engine' }).filter({ visible: true }).first().click();
      // El servicio de la semilla pide al menos una foto: se elige como la elige una persona (el botón abre el selector).
      const fc = p.waitForEvent('filechooser'); await p.getByRole('button', { name: /^Foto$/ }).filter({ visible: true }).first().click(); await (await fc).setFiles(ENT.rec('fotos') + '/portada.jpg');
      const envio = p.getByRole('button', { name: /Enviar para pre-estimado/ }).filter({ visible: true }).first();
      for (let i = 0; i < 160 && (await envio.isDisabled()); i++) await new Promise((r) => setTimeout(r, 250)); // la foto termina de subir
      await foto('5-preestimado');
      ok(!(await envio.isDisabled()), 'el pre-estimado queda listo con el lugar elegido');
      await envio.click();
      await p.waitForURL(/\/pre\/P-/, { timeout: 120000 }).catch(() => undefined);
      const P = (/\/pre\/(P-\d+)/.exec(p.url()) || [])[1];
      ok(!!P, `el pre-estimado a domicilio se envía (${P || p.url()})`);
      const s = P ? JSON.parse(sql(`select json_build_object('txt', address_text, 'ref', address_ref, 'geo', address_geom is not null, 'form', form::text) from service_requests where number = '${P}'`)) : {};
      ok(s.txt && s.txt.includes(calle) && s.ref === `Detrás de la tienda ${marca}` && s.geo === true && !s.form.includes(calle) && !s.form.includes(marca), 'la solicitud guarda el lugar en sus columnas y el form no lleva la dirección');
      ok(errores.length === 0, `sin errores de consola propios${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`);
      await ctx.close();
    }
  } catch (e) { fallas++; console.log('  ✗ excepción:', (e && e.stack) || e); }
  restaurar();
  await br.close();
  console.log(`\n${fallas ? '✗' : '✓'} vi-auto-dom-ui: ${n - fallas}/${n}`);
  process.exit(fallas ? 1 : 0);
})();
