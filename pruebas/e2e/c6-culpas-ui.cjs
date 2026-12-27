// 23 dic (docs/diseno/plan/doordash-culpas.md) · Super Admin › Transacciones › DoorDash, la pantalla servida en teléfono y computadora: «Resolver el pedido» enseña quién paga
// antes de confirmar y cierra una vez; «Anotar crédito» con su referencia; «Devolver por culpa de DoorDash» en uno entregado. Las reglas contra la base: c6-culpas-base.
// Uso: node pruebas/correr.mjs c6-culpas-ui · Capturas en <salida>/cap/culpas-*.png
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { hidratado } = require('../lib/hidratado.cjs');
const { chromium, devices } = require('playwright');
const F = require('./c6-culpas-base.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const U = ENT.B, CAP = path.join(ENT.S, 'cap', 'culpas-');
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const usd = (c) => `$${(c / 100).toFixed(2).replace('.00', '')}`;

(async () => {
  let br; const err = [], f0 = await F.q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive'`);
  try {
    await F.abrir();
    await F.q(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array[$1]::text[])) where key = 'reparto.drive'`, [F.CIU]);
    const mk = async (n) => (await F.q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Culpas') returning id::text`, [await F.telNuevo(), n])).id;
    const u = await mk('Cliente'), jefe = await mk('Jefe'), B = await F.negocio('ui', { nombre: 'La Esquina del Sabor' });
    await F.regla(B.id, jefe, { modo: 'always' });
    const P1 = await F.recogido({ B, u }), P2 = await F.recogido({ B, u }), P3 = await F.recogido({ B, u, hasta: 'entregado' });
    br = await chromium.launch();
    const abre = async (tel, lang) => {
      const c = await br.newContext({ ...(tel ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }) });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: U }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
      await p.goto(`${U}/entrar`);
      await F.q("delete from otp_codes where phone = '+15705550199'");
      const a = await api(p, '/api/cuenta/codigo', { telefono: '5705550199' }); await api(p, '/api/cuenta/verificar', { telefono: '5705550199', codigo: a.codigoPrueba });
      return p;
    };
    const boton = (p, n) => p.getByRole('button', { name: n, exact: true }).locator('visible=true').first();
    const abrir = async (p, estado, x) => { await p.goto(`${U}/admin/transacciones/doordash?estado=${estado}`); const f = p.getByText(new RegExp(`^#${x.num} · `)).locator('visible=true').first(); await hidratado(f); await f.click(); };
    const cabe = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    const foto = async (p, n) => { ok(await cabe(p), `${n}: nada se sale de la pantalla`); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300); await p.screenshot({ path: `${CAP}${n}.png` }); await p.screenshot({ path: `${CAP}${n}-todo.png`, fullPage: true }); };

    const t = await abre(true, 'es');
    await abrir(t, 'soporte', P1); await boton(t, 'Resolver el pedido').waitFor();
    ok(await t.getByText(/lo recogió y no lo entregó/).locator('visible=true').count() === 1, 'en soporte dice qué pasó');
    ok(!(await boton(t, 'Volver a pedir Dasher').count()), 'lo recogido no ofrece «Volver a pedir Dasher»');
    await foto(t, 'tel-1-detalle');
    await boton(t, 'Resolver el pedido').click(); await boton(t, 'Cerrar el pedido').waitFor();
    ok((await t.locator('body').innerText()).includes(`${usd(P1.total)}`), 'antes de confirmar dice cuánto se devuelve');
    ok(await boton(t, 'Cerrar el pedido').isDisabled(), 'sin elegir ni escribir el motivo no deja');
    await t.getByText('DoorDash la perdió', { exact: true }).locator('visible=true').first().click();
    await t.getByText('El soporte de DoorDash confirmó que se perdió', { exact: true }).locator('visible=true').first().click();
    await foto(t, 'tel-2-resolver');
    await boton(t, 'Cerrar el pedido').click(); await t.getByText(/Listo: al cliente se le devuelve todo/).waitFor();
    ok((await F.estado(P1.op)).det === 'dd_perdido' && await F.devuelto(P1.op) === P1.total && (await F.cierre(P1.e)).length === 1, 'perdido: el pedido se cerró y el cliente recuperó todo');
    await abrir(t, 'terminadas', P1); await boton(t, 'Anotar crédito de DoorDash').waitFor();
    ok(await t.getByText('POR RECLAMARLE').locator('visible=true').count() === 1 && !(await boton(t, 'Resolver el pedido').count()), 'la ficha dice cómo quedó y ya no se resuelve otra vez');
    ok(!(await t.getByText('Averigua con el soporte').count()), 'resuelto: el aviso ya no pide resolverlo');
    await foto(t, 'tel-3-resuelto');
    await boton(t, 'Anotar crédito de DoorDash').click();
    const monto = t.locator('input[inputmode="decimal"]:visible').first(), ref = t.locator('input:visible:not([inputmode="decimal"])').first();
    await monto.fill('12.50'); await ref.fill('dd-ui 1'); await t.getByText('Crédito confirmado por su soporte', { exact: true }).locator('visible=true').first().click();
    await boton(t, 'Anotar').click(); await t.getByText(/letras, números y guiones/).waitFor();
    const REF = `dd-ui-${Date.now()}`; await ref.fill(REF); await foto(t, 'tel-4-credito');
    await boton(t, 'Anotar').click(); await t.getByText(/Crédito anotado/).waitFor();
    ok(Number((await F.q1(`select amount_cents as n from drive_ledger where idem_key = $1`, [`drive-dd-credit-${REF.toUpperCase()}`]))?.n) === 1250, 'el crédito queda en el libro con su referencia');

    const d = await abre(false, 'en');
    await abrir(d, 'soporte', P2); await boton(d, 'Resolve the order').waitFor(); await foto(d, 'esc-1-detalle');
    await boton(d, 'Resolve the order').click(); await boton(d, 'Close the order').waitFor();
    await d.getByText('It was on the customer', { exact: true }).locator('visible=true').first().click(); await d.getByText('The customer did not open or answer', { exact: true }).locator('visible=true').first().click();
    await foto(d, 'esc-2-resolver');
    await boton(d, 'Close the order').click(); await d.getByText(/closed with no refund/).waitFor();
    ok((await F.estado(P2.op)).det === 'dd_cliente' && await F.devuelto(P2.op) === 0, 'por el cliente: cerrado sin devolución');
    await abrir(d, 'terminadas', P3); await boton(d, "Refund for DoorDash's fault").click();
    await d.locator('input:visible').first().fill('5'); await d.getByText('The order arrived damaged', { exact: true }).locator('visible=true').first().click(); await foto(d, 'esc-3-devolver');
    await boton(d, 'Refund').click(); await d.getByText(/Refunded to the customer/).waitFor();
    ok(await F.devuelto(P3.op) === 500, 'entregado: se devuelven $5.00, una vez');
    ok(!err.length, 'sin errores en las páginas', err.slice(0, 3));
  } catch (e) { fallas++; await br?.contexts().at(-1)?.pages().at(-1)?.screenshot({ path: `${CAP}corte.png` }).catch(() => {}); console.log(`  ✗ se cortó: ${String(e.stack ?? e).split('\n').slice(0, 5).join(' | ')}`); } finally {
    await br?.close().catch(() => {});
    await F.q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive'`, [f0?.enabled ?? false, f0?.scope ?? 'all', f0?.cities ?? []]).catch(() => undefined);
    await F.fin();
  }
  console.log(`\n${checks - fallas}/${checks} bien`);
  process.exit(fallas ? 1 : 0);
})();
