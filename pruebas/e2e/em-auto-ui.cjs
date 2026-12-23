// Auto C1 · La PANTALLA de urgencias de auto (auxilio en carretera con despacho): /emergencia?r=auto, su entrada desde la ficha y la vista /pre/E-…, en teléfono (390)
// y escritorio (1440). El servidor decide todo (lib/solicitudes.ts, lib/lugar-auto.ts); aquí se mira lo que la persona ve y lo que queda en la base:
//   1. Sin lugar el botón está deshabilitado y dice qué falta; la línea del 911 de Auto está arriba.
//   2. Con un lugar dentro de zona y «Remolque»: cuántos pueden ir y el rango de salida, aparece el destino; con «Ponchadura» no aparece.
//   3. Un lugar lejos de todos: «Ningún negocio Pro 24/7 llega ahora a donde estás.» y el botón sigue deshabilitado.
//   4. Se pide por la pantalla y llega a /pre/E-… con el lugar, el destino, el vehículo y el 911 de Auto; el lugar queda en sus columnas.
//   5. /emergencia (Hogar) sigue igual (título, «Tu casa», su 911). La ficha de una grúa con despacho dice «Pedir ahora».
// Base recién sembrada con infra/pruebas/semilla/0069_urgencias_auto.sql. Restaura todo: las solicitudes quedan canceladas y con la fecha corrida (no gastan el tope).
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/em-auto-ui.cjs [carpeta de capturas]
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, FOTOS = process.argv[2] || '';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar', { timeout: 180000 }); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0, fallas = 0; const ok = (c, m) => { n++; if (c) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const VISTAS = [{ k: 'movil', w: 390, h: 844, dsf: 2, mobile: true }, { k: 'desk', w: 1440, h: 900, dsf: 1, mobile: false }];
const LAT = 40.95613, LNG = -75.97987, CALLE = '200 N Wyoming St', REF = 'Frente a la farmacia azul', DEST = 'Taller Hermanos Peña en la calle 9', LEJOS = '9000 Lejos Rd';

(async () => {
  const CL_T = telefonoLibre('5705551');
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${CL_T}', now(), 'Lucía', 'Carretera', 'hzl', 'es', true) on conflict (phone) do nothing;`);
  const CL = sql(`select id from users where phone = '+1${CL_T}'`);
  const DIR = sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${CL}', 'otra', '${CALLE}', '18201', st_setsrid(st_point(${LNG}, ${LAT}), 4326)::geography, 'numero', 'hzl', false) returning id`).split('\n')[0];
  const LEJ = sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${CL}', 'trabajo', '${LEJOS}', '18201', st_setsrid(st_point(${LNG}, 41.45), 4326)::geography, 'numero', 'hzl', false) returning id`).split('\n')[0];
  sql(`insert into user_vehicles (user_id, year, make, model, is_default) values ('${CL}', 2016, 'Honda', 'Civic', true)`);
  const limpiar = () => { try {
    sql(`update service_requests set status = 'cancelled' where user_id = '${CL}' and status = 'sent';
       update service_requests set created_at = created_at - interval '2 days', updated_at = updated_at - interval '2 days', form = form - 're' where user_id = '${CL}';
       update user_addresses set removed_at = now() where user_id = '${CL}' and removed_at is null;
       update user_vehicles set removed_at = now() where user_id = '${CL}' and removed_at is null;
       update sessions set signed_out_at = now() where user_id = '${CL}' and signed_out_at is null;`);
  } catch (e) { console.log('  ! no se pudo restaurar todo:', e.message); } };
  process.on('exit', limpiar);
  const br = await chromium.launch();
  try {
    for (const V of VISTAS) {
      console.log(`\n${V.k} · ${V.w}`);
      const c = await br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.dsf, isMobile: V.mobile, hasTouch: V.mobile, locale: 'es-US' }); c.setDefaultNavigationTimeout(180000);
      const p = await c.newPage(); const errores = [];
      p.on('pageerror', (e) => errores.push(String(e.message || e)));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|tile|maplibre|favicon/i.test(m.text())) errores.push(m.text().slice(0, 200)); });
      await entrar(p, CL_T);
      const cap = async (nom, full = true) => { if (FOTOS) await p.screenshot({ path: `${FOTOS}/${nom}-${V.k}.png`, fullPage: full }); };
      const elige = async (id) => { const l = p.locator(`[data-lugar="${id}"]`); for (let i = 0; i < 6; i++) { await l.click(); if ((await l.getAttribute('aria-checked')) === 'true') return true; await p.waitForTimeout(700); } return false; };
      const chip = async (t) => { const x = p.getByText(t, { exact: true }).first(); await x.click(); await p.waitForTimeout(150); };
      const boton = p.getByRole('button', { name: 'Pedir ayuda ahora' });

      console.log('1 · Sin lugar');
      await p.goto(B + '/emergencia?r=auto', { waitUntil: 'networkidle' });
      ok(await p.getByRole('heading', { name: 'Auxilio en carretera' }).isVisible(), 'título «Auxilio en carretera»');
      ok(await p.getByText('Si hay heridos o el carro estorba en la vía, llama primero al 911.').first().isVisible(), 'la línea del 911 de Auto, arriba');
      ok(await p.locator('[data-pieza="lugar-carro"]').isVisible() && await p.getByText('Dónde está tu carro').first().isVisible(), '«Dónde está tu carro» a la vista');
      ok(await boton.last().isDisabled(), 'el botón está deshabilitado sin lugar');
      ok(/Dinos dónde está tu carro/.test(await p.locator('[data-pieza="falta"]').last().innerText()), 'dice qué falta: dónde está el carro');
      ok(await p.getByText('Honda Civic').first().isVisible(), 'el vehículo de la cuenta se ofrece');
      ok((await p.getByText('¿Para cuándo?').count()) === 0 && (await p.getByText('CÓMO ENTRAR').count()) === 0, 'sin «para cuándo» ni «cómo entrar»');

      console.log('2 · Lugar dentro de zona');
      ok(await elige(DIR), 'elige su dirección guardada');
      await chip('Remolque');
      await p.waitForFunction(() => /Pueden? ir \d/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
      const al = await p.locator('[data-pieza="alcance"]').innerText();
      ok(/Pueden? ir \d+ negocios?/.test(al) && /SALIDA \$\d+/i.test(al), `se ve cuántos pueden ir y el rango (${al.replace(/\n/g, ' · ')})`);
      ok(await p.getByLabel('A dónde lo llevamos').isVisible(), 'con Remolque aparece el destino');
      ok(await boton.last().isEnabled(), 'el botón se habilita');
      await p.locator('input[maxlength="80"]').first().fill(REF);
      await p.getByLabel('A dónde lo llevamos').fill(DEST);
      await p.getByLabel('Qué pasa').fill('No prende, se quedó en la esquina.');
      await cap('pantalla-completa');
      await chip('Ponchadura');
      ok((await p.getByLabel('A dónde lo llevamos').count()) === 0, 'con Ponchadura no aparece el destino');
      await chip('Remolque');

      console.log('3 · Lugar lejos de todos');
      ok(await elige(LEJ), 'elige la dirección lejana');
      await p.waitForFunction(() => /Ningún negocio Pro 24\/7 llega ahora a donde estás/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
      ok(await p.locator('[data-pieza="sin-alcance"]').isVisible(), '«Ningún negocio Pro 24/7 llega ahora a donde estás.»');
      ok(await boton.last().isDisabled(), 'el botón queda deshabilitado');
      await cap('nadie-llega');

      console.log('4 · Pedir');
      ok(await elige(DIR), 'vuelve a su dirección');
      await p.waitForFunction(() => /Pueden? ir \d/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
      if (!(await p.getByLabel('A dónde lo llevamos').inputValue())) await p.getByLabel('A dónde lo llevamos').fill(DEST);
      await p.locator('input[maxlength="80"]').first().fill(REF);
      await boton.last().click();
      await p.waitForURL(/\/pre\/E-\d+/, { timeout: 60000 }).catch(() => {});
      const num = (/\/pre\/(E-\d+)/.exec(p.url()) || [])[1];
      ok(!!num, `llega a /pre/${num}`);
      await p.waitForLoadState('networkidle');
      const t = await p.locator('body').innerText();
      ok(t.includes(CALLE) && t.includes(REF), 'se lee el lugar con su referencia');
      ok(t.includes(DEST), 'se lee el destino');
      ok(/Honda Civic/.test(t), 'se lee el vehículo');
      ok(t.includes('Si hay heridos o el carro estorba en la vía, llama primero al 911.'), 'se lee el 911 de Auto');
      ok(!/tu casa/i.test(t), 'no dice «tu casa»');
      await cap('pre');
      if (num) ok(sql(`select (address_text = '${CALLE}, 18201') || '|' || (address_ref = '${REF}') || '|' || (address_geom is not null) || '|' || (form::text like '%${CALLE}%') || '|' || (form->>'ek') from service_requests where number = '${num}'`) === 'true|true|true|false|u:grua', 'el lugar quedó en sus columnas, no en form');
      // El panel de un negocio al que se mandó: antes de aceptar ve la zona aproximada y no la dirección; el que acepta ve dirección, referencia, vehículo y destino.
      if (num) {
        const cn = await br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.dsf, isMobile: V.mobile, hasTouch: V.mobile, locale: 'es-US' }); cn.setDefaultNavigationTimeout(180000);
        const pn = await cn.newPage(); await entrar(pn, '5705550234');
        const texto = async () => (await pn.locator('body').innerText()).replace(/\s+/g, ' ');
        await pn.goto(B + `/panel/gruas-el-primo/hoy?det=sol:${num}`, { waitUntil: 'networkidle' });
        await pn.getByText('Aceptar · salgo ahora').first().waitFor({ timeout: 60000 }).catch(() => {});
        const antes = await texto(); if (FOTOS) await pn.screenshot({ path: `${FOTOS}/panel-candidato-${V.k}.png`, fullPage: true });
        ok(/Zona aproximada · [\d.]+ mi/.test(antes) && !antes.includes(CALLE) && !antes.includes(REF) && !antes.includes(DEST), 'el candidato ve «Zona aproximada» y no la dirección, la referencia ni el destino');
        await require('../lib/detalle.cjs').detalleOPagina(pn).getByText('Aceptar · salgo ahora').first().click();
        await pn.getByText('La tomaste tú.').first().waitFor({ timeout: 60000 }).catch(() => {});
        const despues = await texto(); if (FOTOS) await pn.screenshot({ path: `${FOTOS}/panel-acepto-${V.k}.png`, fullPage: true });
        ok(despues.includes(CALLE) && despues.includes(REF) && /Honda Civic/.test(despues) && despues.includes(DEST), 'el negocio que aceptó ve la dirección, la referencia, el vehículo y el destino');
        sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), updated_at = now() where id = (select operation_id from service_requests where number = '${num}') and status in ('pending','confirmed')`);
        await cn.close();
      }
      sql(`update service_requests set status = 'cancelled' where number = '${num || 'x'}'; update service_requests set created_at = created_at - interval '2 days', updated_at = updated_at - interval '2 days' where user_id = '${CL}';`);

      console.log('5 · Hogar y la ficha');
      await p.goto(B + '/emergencia', { waitUntil: 'networkidle' });
      ok(await p.getByText('Emergencia en casa').first().isVisible() && await p.getByText('Tu casa').first().isVisible(), 'Hogar: título y «Tu casa»');
      ok(await p.getByText('Si huele a gas, hay chispas o humo, sal de la casa y llama al 911.').first().isVisible(), 'Hogar: su 911');
      ok((await p.locator('[data-pieza="lugar-carro"]').count()) === 0, 'Hogar no trae «Dónde está tu carro»');
      await p.goto(B + '/n/gruas-el-primo?tab=svc', { waitUntil: 'networkidle' });
      ok((await p.getByText('Pedir ahora').count()) > 0, 'la ficha de una grúa con despacho dice «Pedir ahora»');
      // 19 dic · «Pedir ahora» solo donde el despacho existe (el servidor lo decide con la condición del motor): ni el Free, ni el Pro sin 24/7, ni el
      // que no tiene ubicación (los tres que em-auto.cjs comprueba que no reciben la urgencia) lo ofrecen.
      for (const x of ['gruas-hazleton-24', 'gruas-don-pepe', 'auxilio-movil-rivera']) {
        await p.goto(B + `/n/${x}?tab=svc`, { waitUntil: 'networkidle' });
        ok((await p.getByText('Pedir ahora').count()) === 0, `la ficha de ${x} (sin despacho) no dice «Pedir ahora»`);
      }
      ok(errores.length === 0, `sin errores de consola propios${errores.length ? ': ' + errores.join(' | ') : ''}`);
      await c.close();
    }
  } finally { await br.close(); }
  console.log(`\n${n - fallas}/${n}`);
  if (fallas) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
