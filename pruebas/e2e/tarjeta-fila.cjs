// 20 dic · La fila de la tarjeta y el botón principal en «Revisa y envía» (Visita de Hogar con depósito), en teléfono y en escritorio:
//   1. Sin tarjetas guardadas, con sesión: la fila dice «Agregar tarjeta» (no «Tu tarjeta» ni «Elegir»), el botón dice «Agregar tarjeta»
//      y NO está apagado, la línea «ELIGE LA TARJETA PARA EL DEPÓSITO» ya no sale.
//   2. El botón abre la hoja del método de pago (no envía nada: no hay cita ni cobro).
//   3. Con 4242 agregada, el botón vuelve a «Enviar solicitud», la fila dice «Cambiar» y la solicitud se envía con el depósito retenido.
//   4. Con tarjetas guardadas y ninguna elegida, el rótulo es «Elegir tarjeta» (la hoja se abre con la lista).
//   5. Si falta otra cosa (el permiso del landlord), todo queda como antes: el botón apagado y la línea que dice qué falta.
// Crea sus propias cuentas (teléfonos 570-555) y deja limpio lo suyo. Uso: PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/tarjeta-fila.cjs
// Capturas (si TARJETA_CAP apunta a una carpeta): visita-sin-tarjeta-telefono/escritorio y visita-con-tarjeta-telefono/escritorio.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const NN = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, H = 'plomeria-rodriguez', CAP = process.env.TARJETA_CAP ? process.env.TARJETA_CAP.replace(/\/?$/, '/') : null;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const ESPERA = async (p) => { await p.waitForTimeout(300); await p.waitForFunction(() => !document.querySelector('[aria-busy="true"]')); };
const cuentas = [];
const limpiar = () => {
  for (const u of cuentas) {
    sql(`update payments set status = 'released', released_at = now() where status = 'held' and operation_id in (select id from operations where user_id = '${u}')`);
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${u}' and status in ('pending', 'change_proposed', 'confirmed')`);
  }
};
// Una cuenta nueva, inquilina, sin ninguna tarjeta guardada.
const nueva = async (b, ctxOpts, nombre) => {
  const tel = NN.telLibre(); const ctx = await b.newContext(ctxOpts); const p = await ctx.newPage();
  await NN.entrarComo(p, tel, { nombre });
  const uid = sql(`select id from users where phone = '+1${tel}'`); cuentas.push(uid);
  sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${uid}', 'casa', '112 W Oak St', '18201', ST_SetSRID(ST_MakePoint(-75.9775, 40.9584), 4326)::geography, 'numero', 'hzl', false)`);
  sql(`insert into user_homes (user_id, address_id, kind, tenure, is_default) select '${uid}', id, 'casa', 'inq', true from user_addresses where user_id = '${uid}' and removed_at is null limit 1`);
  return { p, uid, tel };
};
// Hasta «Revisa y envía»: la franja y el permiso del landlord (la visita pide depósito de $40).
const hastaRevisa = async (p, desk, sid, conLandlord) => {
  await p.goto(B + `/n/${H}/visita?s=${sid}&o=0-0`);
  if (!desk) {
    const bh = p.locator('[data-screen-label="APP-NEG-HOGAR-BOOKING · móvil"]'), barra = p.locator('[data-screen-label="Booking · barra"]');
    await bh.getByText('VA A TU CASA').waitFor();
    await clic(bh.getByText('Cocina', { exact: true }).or(bh.getByText('Baño', { exact: true }))).catch(() => undefined);
    await barra.getByRole('button', { name: 'Continuar' }).click(); await bh.getByText('LLEGA ENTRE').waitFor(); await ESPERA(p);
    await bh.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /\d (AM|PM)–\d+ (AM|PM)/ }).first().click();
    await barra.getByRole('button', { name: 'Continuar' }).click(); await bh.getByText('Tengo el permiso de mi landlord').waitFor();
    if (conLandlord) await clic(bh.getByRole('switch', { name: 'Tengo el permiso de mi landlord' }));
    return { c: bh, barra };
  }
  const dk = p.locator('[data-screen-label="APP-NEG-HOGAR-BOOKING · desktop"]');
  await dk.getByText('Franja de llegada').first().waitFor(); await ESPERA(p);
  await clic(dk.getByText('Cocina', { exact: true }).or(dk.getByText('Baño', { exact: true }))).catch(() => undefined);
  await dk.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /\d (AM|PM)–\d+ (AM|PM)/ }).first().click();
  if (conLandlord) await clic(dk.getByRole('switch', { name: 'Tengo el permiso de mi landlord' }));
  return { c: dk, barra: dk };
};
const agregar4242 = async (p) => {
  const mp = p.locator('[data-screen-label^="Método de pago"]:visible').first(); await mp.waitFor();
  const add = p.getByText('Agregar tarjeta de crédito o débito'); if (await add.count()) await add.click();
  const campo = (ac, v) => p.locator(`input[autocomplete="${ac}"]`).filter({ visible: true }).first().pressSequentially(v, { delay: 10 });
  await campo('cc-number', '4242424242424242'); await campo('cc-exp', '1230'); await campo('cc-csc', '123'); await campo('postal-code', '18201'); await campo('cc-name', 'Prueba Tarjeta');
  await clic(p.getByRole('button', { name: /^Usar esta tarjeta$/ })); await p.locator('[data-screen-label^="Método de pago"]:visible').first().waitFor({ state: 'detached' });
};
(async () => {
  const sid = sql(`select id from items where business_id = '${H}' and name->>'es' = 'Cambiar grifo' and removed_at is null`);
  ok(!!sid, 'el servicio «Cambiar grifo» de la plomería existe');
  sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ('${H}', 'acct_sim_${H}', 'enabled', true, true, '[]'::jsonb, '7788', true) on conflict (business_id) do nothing`);
  const b = await chromium.launch(); const err = [];
  globalThis.__p = [];
  for (const desk of [false, true]) {
    const lado = desk ? 'escritorio' : 'telefono', R = desk ? ' · escritorio' : ' · teléfono';
    console.log(`\n${desk ? 'Escritorio (1440)' : 'Teléfono (iPhone 13)'}`);
    const { p, uid } = await nueva(b, desk ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 } : { ...devices['iPhone 13'], deviceScaleFactor: 2 }, desk ? 'Beatriz' : 'Ana');
    globalThis.__p.push(p); p.on('pageerror', (e) => err.push(e.message));
    ok(sql(`select count(*) from payment_methods where user_id = '${uid}'`) === '0', `la cuenta nueva no tiene tarjetas${R}`);
    // 5 · falta el landlord: nada cambia (botón apagado y la línea de lo que falta)
    let { c, barra } = await hastaRevisa(p, desk, sid, false);
    ok(!!(await vis(c.getByText('HOY SE RETIENE').or(p.getByText('HOY SE RETIENE')))), `llegó a «Revisa y envía» con depósito${R}`);
    const sinPermiso = await vis(barra.getByRole('button', { name: /Enviar solicitud|Confirmar cita/ }));
    ok(!!sinPermiso && await sinPermiso.isDisabled(), `falta el permiso del landlord: «Enviar solicitud» queda apagado${R}`);
    ok(!(await vis(barra.getByRole('button', { name: /^(Agregar|Elegir) tarjeta$/ }))), `falta otra cosa: el botón no ofrece la tarjeta${R}`);
    // 1 · solo falta la tarjeta
    await clic(c.getByRole('switch', { name: 'Tengo el permiso de mi landlord' }));
    const fila = p.locator('[data-screen-label="Booking · método de pago"]');
    const filaT = (await (await vis(fila)).innerText()).replace(/\s+/g, ' ');
    ok(/Agregar tarjeta/.test(filaT) && !/Elegir/.test(filaT) && !/Tu tarjeta/.test(filaT) && /El depósito se retiene al enviar/.test(filaT), `sin tarjetas: la fila dice «Agregar tarjeta» y conserva el aviso del depósito (${filaT})${R}`);
    const principal = await vis(barra.getByRole('button', { name: 'Agregar tarjeta', exact: true }));
    ok(!!principal && await principal.isEnabled(), `el botón principal dice «Agregar tarjeta» y no está apagado${R}`);
    ok(!(await vis(p.getByText(/ELIGE LA TARJETA PARA EL DEPÓSITO/i))), `ya no sale la línea «ELIGE LA TARJETA PARA EL DEPÓSITO»${R}`);
    ok(!(await vis(barra.getByRole('button', { name: /Enviar solicitud|Confirmar cita/ }))), `el botón ya no se ofrece como enviar sin tarjeta${R}`);
    if (CAP) await p.screenshot({ path: `${CAP}visita-sin-tarjeta-${lado}.png`, fullPage: true });
    // 2 · el botón abre la hoja y no envía nada
    await principal.click(); await p.locator('[data-screen-label^="Método de pago"]:visible').first().waitFor();
    ok(sql(`select count(*) from operations where user_id = '${uid}'`) === '0', `abrir la hoja no envía ni cobra nada${R}`);
    // 3 · con 4242 el botón vuelve a lo de siempre y se envía
    await agregar4242(p);
    const enviar = await vis(barra.getByRole('button', { name: 'Enviar solicitud', exact: true }));
    ok(!!enviar && await enviar.isEnabled(), `con la tarjeta puesta, el botón vuelve a «Enviar solicitud»${R}`);
    const filaOk = (await (await vis(fila)).innerText()).replace(/\s+/g, ' ');
    ok(/Cambiar/.test(filaOk) && /4242/.test(filaOk) && !/Agregar tarjeta/.test(filaOk), `la fila muestra la tarjeta y «Cambiar» (${filaOk})${R}`);
    ok(!(await vis(barra.getByRole('button', { name: /^(Agregar|Elegir) tarjeta$/ }))), `ya no hay botón de tarjeta${R}`);
    if (CAP) await p.screenshot({ path: `${CAP}visita-con-tarjeta-${lado}.png`, fullPage: true });
    await enviar.click(); await p.waitForURL(/\/cita\/C-\d+/, { timeout: 30000 });
    const num = p.url().split('/').pop();
    ok(sql(`select status || '|' || deposit_cents from operations where number = '${num}'`) === 'pending|4000', `${num}: solicitud enviada con depósito de $40${R}`);
    ok(sql(`select status || '|' || amount_cents from payments where operation_id = (select id from operations where number = '${num}') and kind = 'deposit'`) === 'held|4000', `depósito de $40 retenido en la tarjeta nueva${R}`);
    // 4 · tarjetas guardadas y ninguna elegida: «Elegir tarjeta» (la tarjeta de la cuenta existe pero se quita de la selección con «Cambiar»)
    if (!desk) {
      const q = await nueva(b, { ...devices['iPhone 13'] }, 'Carla'); globalThis.__p.push(q.p); q.p.on('pageerror', (e) => err.push(e.message));
      // Su PROPIA tarjeta guardada, con un id que sale de su teléfono: NN.tarjeta le daría el id fijo que vi4b, cit3c, cit3e y silla3d reservan para Marisol, y en una base nueva se lo quitaría.
      sql(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ('${q.uid}', 'pm_sim_visa_4242_${require('crypto').createHash('md5').update('fila' + q.tel).digest('hex').slice(0, 8)}', 'visa', '4242', '12/30', false, true)`);
      await hastaRevisa(q.p, false, sid, true);
      const f2 = (await (await vis(q.p.locator('[data-screen-label="Booking · método de pago"]'))).innerText()).replace(/\s+/g, ' ');
      ok(/4242/.test(f2) && /Cambiar/.test(f2), `con una tarjeta guardada se elige sola y la fila dice «Cambiar» (${f2})`);
      await q.p.context().close();
    }
  }
  ok(err.length === 0, 'sin errores de página: ' + err.join(' | '));
  limpiar(); await b.close(); console.log('OK');
})().catch(async (e) => {
  console.error(e);
  try { for (const p of globalThis.__p || []) { await p.screenshot({ path: (CAP || ENT.OUT) + 'fail-tarjeta-' + Math.random().toString(36).slice(2, 6) + '.png', fullPage: true }); console.log('url', p.url()); } } catch { /* sin captura */ }
  try { limpiar(); } catch { /* ya limpio */ }
  process.exit(1);
});
