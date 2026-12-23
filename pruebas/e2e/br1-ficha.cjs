// 23 dic (Br-1; docs/diseno/plan/bienes-raices-completa.md, D1 a D8 y D11) · En el navegador, teléfono y computadora, ES y EN:
//   1. La hoja de una casa en venta: la cuota abierta en partes, con su tasa, fecha y fuente; mover el enganche y la tasa cambia el total y se vuelve a la referencia.
//   2. «Gratis» solo en lo que el negocio marcó; la ficha de derechos no promete lo que nadie confirmó ni habla de un solo estado cuando no tiene la regla.
//   3. El panel: varios pagos para mudarse, la asociación, lo de las nuevas aparte de lo de cada una, y el aviso antes de «Vendida» (decir que no la deja como estaba).
const ENT = require('../lib/entorno.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, OUT = ENT.S + '/cap/', VEN = 'casa-propia-agentes', DER = 'derechos-inquilino-hzl', CIE = 'keystone-inspeccion-cierre', REN = 'rentas-hazleton-latino', TEL = '5705550142';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone like '%${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
const vis = async (l) => { const t0 = Date.now(); while (Date.now() - t0 < 12000) { for (let i = 0, n = await l.count(); i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); await new Promise((r) => setTimeout(r, 200)); } throw new Error('no visible: ' + l + ' · ' + (await texto(l.page())).slice(0, 400)); };
const tocar = async (l) => (await hidratado(await vis(l))).click();
const espera = async (f, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const VISTAS = [['tel', { width: 390, height: 844 }], ['pc', { width: 1360, height: 900 }]];
(async () => {
  const dueno = sql(`select u.id from users u where u.phone like '%${TEL}'`) || sql(`insert into users (phone, first_name, last_name) values ('+1${TEL}', 'Prueba', 'Ficha') returning id`).split('\n')[0];
  for (const n of [VEN, REN]) sql(`insert into business_members (business_id, user_id, kind, display_name, status, show_on_page) select '${n}', '${dueno}', 'owner', 'Prueba Br1 ficha', 'active', false where not exists (select 1 from business_members where business_id = '${n}' and user_id = '${dueno}')`);
  sql(`update business_members set status = 'active' where user_id = '${dueno}'`);
  const casa = sql(`select pl.item_id from property_listings pl join items i on i.id = pl.item_id where pl.business_id = '${VEN}' and pl.price_cents is not null and pl.kind = 'venta_casa' and i.removed_at is null and i.status = 'live' order by i.id limit 1`);
  const antes = sql(`select status || ':' || coalesce(hoa_cents::text, 'null') from property_listings where item_id = ${casa}`).split(':');
  sql(`update property_listings set status = 'available', hoa_cents = null where item_id = ${casa}`);
  const br = await chromium.launch();
  try {
    for (const [n, vp] of VISTAS) {
      const cx = await br.newContext({ viewport: vp, locale: 'es-US' }), p = await cx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e)));
      console.log(`1 · La hoja de una casa (${n})`);
      await p.goto(`${B}/n/${VEN}?item=${casa}`); const caja = p.locator('[data-screen-label="Propiedad · cuota estimada"]'); await vis(caja);
      const total = async () => Number((await caja.innerText()).match(/\$([\d,]+) estimada/)[1].replace(/,/g, '')), t0 = await total(), c0 = (await caja.innerText()).replace(/\s+/g, ' ');
      ok(/Préstamo \$/.test(c0) && /Impuesto a la propiedad \$/.test(c0) && /Seguro de la casa \$/.test(c0) && /Seguro hipotecario/.test(c0) && /Asociación de vecinos Pregunta/.test(c0), 'cada parte, con el seguro hipotecario, y la asociación que nadie dijo');
      ok(/Tasa de referencia [\d.]+ % a 30 años \(/.test(c0) && /no una oferta de préstamo/.test(c0), 'dice la tasa, el plazo y la fuente, y que no es una oferta');
      await caja.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${OUT}br1f-hoja-${n}.png` });
      await tocar(caja.getByRole('button', { name: '20 %', exact: true })); ok(await espera(async () => (await total()) < t0) && !/Seguro hipotecario/.test(await caja.innerText()), 'con 20 % baja y sale el seguro hipotecario');
      const t1 = await total(); await tocar(caja.getByRole('button', { name: 'Subir la tasa' })); ok(await espera(async () => (await total()) > t1), 'con más tasa, sube');
      await caja.getByText('PLAZO', { exact: true }).scrollIntoViewIfNeeded(); await p.screenshot({ path: `${OUT}br1f-hoja-movida-${n}.png` });
      await tocar(caja.getByRole('button', { name: 'Volver a la referencia' })); ok(await espera(async () => (await total()) === t0), 'y vuelve a la referencia');
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nada se sale de lado');
      console.log(`2 · Promesas (${n})`);
      await p.goto(`${B}/n/${DER}`); let t = await texto(p); ok(/no son abogados/.test(t) && !/nadie te pregunta tu estatus/.test(t), 'derechos: no promete lo que nadie confirmó'); await p.screenshot({ path: `${OUT}br1f-derechos-${n}.png`, fullPage: true });
      await p.goto(`${B}/n/${CIE}`); t = await texto(p); ok(/Pregunta el precio/.test(t), '«Título y cierre» no tiene precio y no dice «Gratis»'); await p.screenshot({ path: `${OUT}br1f-cierre-${n}.png`, fullPage: true });
      ok(!errs.length, `sin errores (${errs.join(' · ').slice(0, 200)})`); await cx.close();
    }
    for (const [n, vp] of VISTAS) {
      console.log(`3 · El panel (${n})`);
      const cx = await br.newContext({ viewport: vp, locale: 'es-US' }), p = await cx.newPage(); await entrar(p, TEL);
      await p.goto(`${B}/panel/${VEN}/vendes/herramienta`); await vis(p.getByText('Casas en venta', { exact: true }));
      const st = () => sql(`select status from property_listings where item_id = ${casa}`), nom = sql(`select name->>'es' from items where id = ${casa}`);
      const orden = sql(`select i.name->>'es' from property_listings pl join items i on i.id = pl.item_id where pl.business_id = '${VEN}' and pl.price_cents is not null and i.removed_at is null and i.status = 'live' and pl.status <> 'sold' order by i.sort, i.id`).split('\n').indexOf(nom);
      await vis(p.getByRole('switch', { name: 'En venta' })); await (await hidratado(p.getByRole('switch', { name: 'En venta' }).nth(orden))).click();
      await vis(p.getByText(/¿Ya se vendió\? Sale de tu página/)); ok(st() === 'available', 'antes de «Vendida» avisa de las visitas'); await p.screenshot({ path: `${OUT}br1f-confirmar-${n}.png` });
      await tocar(p.getByRole('button', { name: 'No, dejarla' })); await p.waitForTimeout(700); ok(st() === 'available', 'decir que no la deja a la venta');
      await p.goto(`${B}/panel/${VEN}/vendes/propiedades?det=inm:${casa}`); await (await vis(p.getByLabel('ASOCIACIÓN DE VECINOS AL MES · OPCIONAL'))).fill(n === 'tel' ? '120' : '0'); await tocar(p.getByRole('button', { name: 'Guardar', exact: true }));
      ok(await espera(() => sql(`select hoa_cents from property_listings where item_id = ${casa}`) === (n === 'tel' ? '12000' : '0')), 'la asociación se guarda (y 0 es «no tiene»)');
      await p.goto(`${B}/panel/${REN}/vendes/propiedades?det=inm:new`); await (await vis(p.getByLabel('RENTA AL MES'))).fill('1.000');
      ok(/¿1\.000 es 1 o 1,000\?/.test(await texto(p)), 'lo que se puede leer de dos maneras se pregunta'); await p.screenshot({ path: `${OUT}br1f-monto-${n}.png` });
      await (await vis(p.getByLabel('RENTA AL MES'))).fill('1,000'); ok(/Se lee \$1,000/.test(await texto(p)), 'y debajo se ve lo que se leyó');
      ok(/Donde estás, hasta 2 meses de renta: \$2,000/.test(await texto(p)), 'el tope es el de su estado');
      await tocar(p.getByRole('button', { name: 'Último mes', exact: true })); await tocar(p.getByRole('button', { name: 'Depósito de mascota', exact: true }));
      ok(/OTRO PAGO 2/.test(await texto(p)) && /Por un animal de servicio o de apoyo no se cobra/.test(await texto(p)) && /Cuenta para el tope del depósito/.test(await texto(p)), 'caben varios pagos, cuáles cuentan para el tope y que por un animal de servicio no se cobra');
      await (await vis(p.getByLabel('OTRO PAGO 1 · QUÉ ES'))).scrollIntoViewIfNeeded(); await p.screenshot({ path: `${OUT}br1f-pagos-${n}.png` });
      const una = sql(`select pl.item_id || ':' || pl.rent_cents from property_listings pl join items i on i.id = pl.item_id where pl.business_id = '${REN}' and pl.kind = 'apto' and pl.status = 'available' and i.removed_at is null order by i.id limit 1`).split(':'), rentaDe = () => sql(`select rent_cents from property_listings where item_id = ${una[0]}`);
      await p.goto(`${B}/panel/${REN}/vendes/propiedades?det=inm:${una[0]}`); await (await vis(p.getByLabel('RENTA AL MES'))).fill(String(Number(una[1]) / 10)); await tocar(p.getByRole('button', { name: 'Guardar', exact: true }));
      await vis(p.getByText(/Este precio cambia diez veces o más/)); await p.screenshot({ path: `${OUT}br1f-diez-${n}.png` }); await tocar(p.getByRole('button', { name: 'Corregir' })); ok(rentaDe() === una[1], 'diez veces más se confirma, y corregir no guarda nada');
      await p.goto(`${B}/panel/${REN}/vendes/herramienta`); await vis(p.getByText('LAS PROPIEDADES NUEVAS EMPIEZAN CON')); ok(/\d+ de \d+ ya puestas? lo tiene/.test(await texto(p)), 'lo de las nuevas va aparte y dice cuántas ya lo tienen'); await p.screenshot({ path: `${OUT}br1f-herramienta-${n}.png`, fullPage: true });
      await cx.close();
    }
    const cx = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' }), p = await cx.newPage(); await cx.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    await p.goto(`${B}/n/${VEN}?item=${casa}`); const c = p.locator('[data-screen-label="Propiedad · cuota estimada"]'); await vis(c); const t = (await c.innerText()).replace(/\s+/g, ' ');
    ok(/ESTIMATED MONTHLY PAYMENT/.test(t) && /Property tax/.test(t) && /HOA dues None/.test(t) && /not a loan offer/.test(t) && !/Préstamo|Enganche/i.test(t), 'en inglés, toda la cuota sale en inglés'); await p.screenshot({ path: `${OUT}br1f-hoja-en.png` }); await cx.close();
    console.log('OK br1-ficha');
  } finally { sql(`update property_listings set status = '${antes[0]}', hoa_cents = ${antes[1]} where item_id = ${casa}; update business_members set status = 'removed' where user_id = '${dueno}'`); await br.close(); }
})().catch((e) => { console.error(e.stack ?? e); process.exit(1); });
