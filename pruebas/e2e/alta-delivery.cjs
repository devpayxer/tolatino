// 24 dic (alta, IX) · «Delivery propio» en el alta termina en un pedido de verdad.
//   1 · Dice que hace delivery, cuánto cuesta y que le pagan en efectivo al entregar → un cliente pide a su casa, con ese costo → el dueño lo ve en Hoy.
//   3 · Un camión que marca delivery: E1 le dice que queda apagado, y así nace. Una dirección que no se ubica: E1 lo dice antes de publicar, y publicar no se detiene.
//   2 · Dice que hace delivery y que no le pagan en efectivo → su página no lo ofrece hasta que cobre con tarjeta.
// Uso: node pruebas/e2e/alta-delivery.cjs   Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright'), N = require('../lib/negocio-nuevo.cjs'), { hastaD1 } = require('../lib/alta-hasta-d1.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/', CAP = process.env.PRUEBAS_CAPTURAS || '', sql = N.sql;
if (CAP) fs.mkdirSync(CAP, { recursive: true });
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const foto = async (p, x) => { if (CAP) await p.screenshot({ path: path.join(CAP, x + '.png'), fullPage: true }); };
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true };

async function alta(br, efectivo, nombre, enE1 = null) {
  const ctx = await br.newContext(TEL); await N.medios(ctx); const p = await ctx.newPage(), tel = N.telLibre();
  await hastaD1(p, B, tel, 'Comida y Bebidas', ['Comida casera'], `${nombre} ${tel.slice(-4)}`, [async () => {
    await p.locator('[data-q="how"]').getByText('Delivery propio', { exact: true }).click();
    const fee = p.locator('[data-q="fee"]'); await fee.waitFor();
    if (efectivo) ok((await fee.innerText()).replace(/\s+/g, ' ').includes('Gratis $2 $3 $4 $5'), 'el costo ofrece los mismos valores que Entrega en el panel');
    await fee.getByText('$3', { exact: true }).click();
    const s = p.locator('[data-q="efe"] [role=switch]'); ok(await s.getAttribute('aria-checked') === 'false', 'el efectivo no viene contestado'); if (efectivo) await s.click();
    await foto(p, `alta-${efectivo ? 'si' : 'no'}`);
    if (efectivo) {
      await p.setViewportSize({ width: 1360, height: 900 }); const v = p.getByText(/^En To'Latino desde/).first(); await v.waitFor();
      ok(/desde [a-zé]{3,} \d{4}$/.test((await v.innerText()).trim()), `la vista previa dice el mes entero (${await v.innerText()})`); await foto(p, 'alta-escritorio'); await p.setViewportSize(TEL.viewport);
    }
  }]);
  const d = p.locator('[data-screen-label^="ONB-NEG-D1"]').first(); await d.getByText('Agregar otro', { exact: true }).click();
  await d.getByLabel('Nombre', { exact: true }).fill('Sancocho'); await d.getByLabel('Precio', { exact: true }).last().fill('12'); await d.getByText('Agregar', { exact: true }).click();
  await p.locator('button, span, div').filter({ hasText: /^Seguir( · .*)?$/ }).last().click();
  await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(300);
  const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await dir.fill('412 N Wyoming St'); await p.waitForTimeout(400);
  if (enE1) await enE1(p);
  await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
  await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']);
  await p.waitForFunction(() => document.querySelectorAll('[aria-label="Quitar foto"]').length === 2, null, { timeout: 20000 }); await p.waitForTimeout(800);
  await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA', { exact: true }).first().waitFor({ timeout: 20000 });
  const id = sql(`select b.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`);
  if (efectivo) { const s = p.locator('[data-sigue-auto]').locator('visible=true').first(); await s.waitFor(); const t = await s.innerText(); ok(/Sin precio no salen en tu página ni se pueden pedir/.test(t) && !/servicio|reservan/.test(t), 'COM-29 · un restaurante lee «platos» y «pedir», no «servicios»'); await foto(p, 'alta-sigue-platos'); }
  N.abiertoTodoElDia(id); // la hora del día no decide esta prueba
  return { ctx, p, id };
}

(async () => {
  const br = await chromium.launch();
  try {
    // La base de pruebas no trae las calles del Censo: una, donde están el negocio y el cliente.
    sql(`delete from geo_streets where county = 'alta-delivery'; insert into geo_streets (name, norm, l_from, l_to, r_from, r_to, zip_l, zip_r, county, state, place, geom) values
      ('N Wyoming St', dir_abrev('N Wyoming St'), 401, 499, 400, 498, '18201', '18201', 'alta-delivery', 'PA', 'Hazleton', st_geomfromtext('LINESTRING(-75.9782 40.9540, -75.9782 40.9570)', 4326));
      insert into geo_names (norm, name, zip, place, state, n, source, geom) values (dir_abrev('N Wyoming St'), 'N Wyoming St', '18201', 'Hazleton', 'PA', 4, 'alta-delivery', st_setsrid(st_point(-75.9782, 40.9554), 4326)) on conflict (norm, zip) do nothing`);
    console.log('1 · Con efectivo al entregar');
    const a = await alta(br, true, 'Delivery Sí');
    ok(sql(`select delivery, fee_cents, pay_cash_delivery, pay_card from delivery_settings where business_id = '${a.id}'`) === 't|300|t|f', 'su ajuste de Entrega queda como lo dijo');
    const plato = sql(`select id from items where business_id = '${a.id}' and status = 'live' order by id limit 1`);
    const cc = await br.newContext(TEL); await N.medios(cc); const c = await cc.newPage(), tc = N.telLibre(); await N.entrarComo(c, tc, { nombre: 'Marta', apellido: 'Vecina' });
    const u = sql(`select id from users where phone = '+1${tc}'`);
    sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) select '${u}', 'casa', '420 N Wyoming St', '18201', st_setsrid(st_point(-75.9782, 40.9546), 4326)::geography, 'numero', city_id, true from businesses where id = '${a.id}'`);
    await c.goto(B + '/n/' + a.id); await c.evaluate(([b, id]) => { localStorage.setItem('tl-modo-v1', JSON.stringify({ [b]: 'delivery' })); localStorage.setItem('tl-carrito-v1', JSON.stringify({ [b]: { at: Date.now(), lines: [{ id, ch: {}, q: 2, nt: '', k: {} }] } })); }, [a.id, plato]);
    await c.goto(B + '/n/' + a.id + '/pagar'); const barra = c.getByText(/^Enviar pedido/).last(); await barra.waitFor({ timeout: 15000 }); await foto(c, 'cliente-pagar');
    ok(/Envío\s+\$3\s/.test(await c.locator('body').innerText()), 'el cliente ve el costo que puso el dueño');
    await barra.click(); await c.waitForURL(/\/pedido\/\d+$/, { timeout: 20000 }).catch(async (e) => { await foto(c, 'cliente-no-sale'); throw e; }); const num = c.url().split('/').pop();
    ok(sql(`select business_id from operations where number::text = '${num}' and user_id = '${u}' and kind = 'order'`) === a.id, 'el pedido entra');
    await a.p.goto(B + '/panel/' + a.id + '/hoy'); await a.p.getByText(new RegExp(`Pedido #${num} · Delivery`)).first().waitFor({ timeout: 15000 }); ok(true, 'y el dueño lo ve en Hoy'); await foto(a.p, 'dueno-hoy');

    console.log('2 · Sin efectivo al entregar');
    const z = await alta(br, false, 'Delivery No');
    ok(sql(`select delivery, pay_cash_delivery, pay_card from delivery_settings where business_id = '${z.id}'`) === 't|f|f', 'queda sin forma de cobrar la entrega');
    await c.goto(B + '/n/' + z.id + '?tab=menu'); await c.waitForTimeout(1200); await foto(c, 'cliente-sin-pago');
    ok(!(await c.locator('[data-screen-label="Ficha · barra del pedido"]').count()) && !(await c.getByText(/^Agregar/).filter({ visible: true }).count()), 'su página no deja pedir');
    console.log('3 · Sin punto en el mapa');
    const nota = (p, k) => p.locator(`[data-nota="${k}"]`), escritorio = async (p, x) => { if (!CAP) return; await p.setViewportSize({ width: 1360, height: 900 }); await p.waitForTimeout(400); await foto(p, x); await p.setViewportSize(TEL.viewport); };
    const m = await alta(br, true, 'Delivery Lejos', async (p) => {
      const dir = p.getByPlaceholder('312 N Wyoming St');
      await p.waitForTimeout(1200); ok(!(await nota(p, 'sin-punto').count()), 'con una dirección que se ubica no dice nada');
      await dir.fill('9999 Calle Que No Existe'); await nota(p, 'sin-punto').waitFor({ timeout: 8000 });
      ok(/ni recibes pedidos a domicilio hasta corregirla/.test(await nota(p, 'sin-punto').innerText()), 'una que no se ubica lo dice en E1, y qué pasa con sus entregas'); await foto(p, 'sin-punto'); await escritorio(p, 'sin-punto-escritorio');
    });
    ok(sql(`select geo is null from businesses where id = '${m.id}'`) === 't', 'publica igual, sin punto en el mapa');
    const t = await alta(br, true, 'Delivery Camión', async (p) => {
      ok(!(await nota(p, 'truck-entrega').count()), 'con local no se habla del camión');
      await p.getByText('Camión o carrito', { exact: true }).click(); await nota(p, 'truck-entrega').waitFor(); ok(!(await nota(p, 'sin-punto').count()), 'el camión lee que su delivery queda apagado y por qué');
      await p.getByPlaceholder('Ej.: Wyoming St y E Broad St').fill('Wyoming St y E Broad St'); await foto(p, 'camion'); await escritorio(p, 'camion-escritorio');
    });
    ok(sql(`select delivery from delivery_settings where business_id = '${t.id}'`) === 'f', 'y nace con la entrega apagada');
    console.log(`\n${n} comprobaciones en verde`);
  } finally { sql(`delete from geo_streets where county = 'alta-delivery'; delete from geo_names where source = 'alta-delivery'`); await br.close(); }
})().then(() => process.exit(0)).catch((e) => { console.error('✗ ' + (e.stack || e.message).slice(0, 700)); process.exit(1); });
