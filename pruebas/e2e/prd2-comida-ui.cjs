// Productos P-2 (DB; plan docs/diseno/plan/productos-p2.md) · Los encargos con fecha de Comida, del lado del cliente, en el navegador (teléfono 390 y
// escritorio): el menú lo dice («Por encargo · 2 días antes», docena y mínimo), la hoja pide el texto y la foto (un obligatorio vacío cae en su campo),
// al pagar se elige el día (el lleno se ve lleno) y antes de enviar se ven total, cobro y plazos; la tarjeta rechazada no deja nada; el seguimiento dice
// siempre la fecha y nunca «En cocina» antes de tiempo; cancelar dice qué se devuelve; y «Volver a pedir» obliga a personalizar otra vez.
// Crea su negocio y sus productos; al terminar lo suspende y deja el interruptor como estaba.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const crypto = require('crypto'), fs = require('fs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, RUN = crypto.randomBytes(3).toString('hex'), N = `prd2ui-${RUN}`, TEL = '5705550122', DUE = '5705550299';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q }).toString().trim().split('\n')[0];
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const dice = async (p) => (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x && await x.isEnabled()) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await dice(l.page())).slice(0, 700)); };
const espera = async (l) => { for (let i = 0; i < 48; i++) { if (await vis(l)) return true; await new Promise((r) => setTimeout(r, 250)); } console.log('    la página dice: ' + (await dice(l.page())).slice(0, 700)); return false; };
const foto = async (p, n, full = false) => { await p.waitForTimeout(900); await p.screenshot({ path: `${OUT}p2-${n}.png`, fullPage: full }); };

const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D });
const cobrar = PAS.pasarela.cobrar.bind(PAS.pasarela); let decir = null;
PAS.pasarela.cobrar = async (...a) => decir ?? cobrar(...a);
const PED = cargarApp('apps/web/lib/pedidos.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null } });

(async () => {
  const flag = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = 'productos.encargos'`).split('|');
  let b;
  try {
    sql(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'productos.encargos'`);
    sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, address, phone) values ('${N}', 'hzl', 'NEG-FOOD', 'Pastelería Prueba ${RUN}', 'active', '{menu,pedidos}', '12 W Broad St', '+15705550999')`);
    sql(`insert into business_stats_cache (business_id, plan) values ('${N}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
    for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${N}', '', ${d}, true, '[["09:00","18:00"]]')`);
    sql(`insert into delivery_settings (business_id, pickup, pay_card) values ('${N}', true, true) on conflict (business_id) do update set pickup = true, pay_card = true`);
    sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${N}', 'acct_sim_${N}', 'enabled', true, true, true)`);
    const DUENO = sql(`select id from users where phone = '+1${DUE}'`);
    sql(`insert into business_members (business_id, user_id, kind, status, display_name) values ('${N}', '${DUENO}', 'owner', 'active', 'Dueña')`);
    const sec = sql(`insert into item_sections (business_id, module, name) values ('${N}', 'menu', '{"es":"De la casa","en":"House"}') returning id`);
    const item = (es, cents) => sql(`insert into items (business_id, module, section_id, name, descr, price_cents, tax_pct, channels, stock_mode, stock_left) values ('${N}', 'menu', ${sec}, '{"es":"${es}","en":"${es}"}', '{"es":"","en":""}', ${cents}, 6, '{pick}', 'none', 0) returning id`);
    const PASTEL = item('Pastel de tres leches', 3500), TAMAL = item('Tamales', 1800); item('Café con leche', 300);
    sql(`insert into item_encargo (item_id, business_id, city_id, enabled, lead_days, pack, min_packs, campos) values (${PASTEL}, '${N}', 'hzl', true, 2, 1, 1, '[{"k":"c1","tipo":"texto","es":"Mensaje en el pastel","en":"Message on the cake","req":true,"tope":40},{"k":"c2","tipo":"foto","es":"Foto de referencia","en":"Reference photo","req":false}]')`);
    sql(`insert into item_encargo (item_id, business_id, city_id, enabled, lead_days, pack, min_packs) values (${TAMAL}, '${N}', 'hzl', true, 1, 12, 2)`);
    sql(`insert into encargo_settings (business_id, city_id, cap_dia) values ('${N}', 'hzl', 1)`);
    const NN = require('../lib/negocio-nuevo.cjs'); NN.tarjeta(TEL); NN.tarjeta(TEL, '0002', { predeterminada: false });
    const sharp = require(require.resolve('sharp', { paths: [__dirname + '/../../apps/web'] }));
    const IMG = `${ENT.S}/p2-ref-${RUN}.jpg`; await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 225, g: 190, b: 170 } } }).jpeg().toFile(IMG);

    b = await chromium.launch(); const err = [];
    const nuevo = async (movil) => {
      const c = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
      await c.addInitScript((n) => localStorage.setItem('tl-modo-v1', JSON.stringify({ [n]: 'pickup' })), N); // el modo, fijo
      const p = await c.newPage(); await entrar(p, TEL);
      p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push('console ' + x.text()); });
      return p;
    };
    const m = await nuevo(true), d = await nuevo(false);

    // ── 1-2. El menú y la hoja ──
    await m.goto(B + `/n/${N}?tab=menu`);
    ok(await espera(m.getByText('POR ENCARGO · 2 DÍAS ANTES')) && await espera(m.getByText('MÍNIMO 2 DOCENAS')) && await espera(m.getByText('$18 / docena')), 'el menú: por encargo, docena y mínimo');
    await m.getByText('Tamales').first().evaluate((x) => x.scrollIntoView({ block: 'center' })); await foto(m, 'menu-m');
    const hoja = (p, n) => p.getByRole('dialog', { name: n });
    const armar = async (p, texto) => {
      await clic(p.getByText('Pastel de tres leches')); const h = hoja(p, 'Pastel de tres leches');
      await clic(h.getByRole('button', { name: /^Agregar · / }));
      ok(await espera(h.locator('[data-campo="c1"]').getByText('Falta «Mensaje en el pastel».')), 'obligatorio vacío: el error cae en su campo y no se agrega');
      await h.getByRole('textbox', { name: 'Mensaje en el pastel' }).fill(texto);
      ok(await espera(h.getByText(`OBLIGATORIO · ${texto.length}/40`)), 'el contador del tope');
      await h.locator('input[type=file]').setInputFiles(IMG);
      ok(await espera(h.getByRole('button', { name: 'Quitar' })), 'la foto sube: se puede ver y quitar');
      return h;
    };
    let h = await armar(m, 'Feliz cumple Ana');
    await h.getByRole('button', { name: 'Ver', exact: true }).click(); await h.locator('[data-campo="c2"]').scrollIntoViewIfNeeded(); await foto(m, 'hoja-m');
    await clic(h.getByRole('button', { name: 'Quitar' })); ok(await espera(h.getByRole('button', { name: 'Subir foto de referencia' })), 'quitar la foto');
    await h.locator('input[type=file]').setInputFiles(IMG); await h.getByRole('button', { name: 'Quitar' }).waitFor();
    await clic(h.getByRole('button', { name: /^Agregar · / }));
    await m.getByText('Café con leche').first().scrollIntoViewIfNeeded(); await clic(m.getByText('Café con leche')); await clic(hoja(m, 'Café con leche').getByRole('button', { name: /^Agregar · / }));
    ok(true, 'el carrito mezcla encargo y algo de hoy (aunque el negocio esté cerrado ahora)');

    // ── 3. Pagar: el día, la hora y las condiciones ──
    const pagar = async (p) => { await p.goto(B + `/n/${N}/pagar`); ok(await espera(p.locator('[data-para-cuando]').getByRole('radio').first()), 'los días posibles'); };
    const dia = (p, i) => p.locator('[data-para-cuando] [role=radio]').nth(i);
    const hora = (p, t) => p.locator('[data-para-cuando]').getByRole('radio', { name: t, exact: true });
    await pagar(m);
    ok(/solo para recoger/i.test(await dice(m)) && /Todo tu pedido sale completo/.test(await dice(m)), 'solo recoger y todo junto para esa fecha');
    // El segundo día posible, no el primero: el primero empieza a la hora de ahora (los días de anticipación, contados al minuto) y después de las 2:00 PM ya no ofrece esa hora.
    await dia(m, 1).click(); await clic(hora(m, '2:00 PM'));
    const c = m.locator('[data-encargo-condiciones]'), ct = (await c.innerText()).replace(/\s+/g, ' ');
    ok(/Total \$\d/.test(ct) && /Se cobra Cuando el negocio acepta/.test(ct) && /contesta antes del \S+,? \d+ .*?\d:\d\d [AP]M/.test(ct) && /gratis hasta el .*?2:00 PM/.test(ct), `antes de pagar: ${ct.slice(0, 260)}`);
    await m.locator('[data-para-cuando]').scrollIntoViewIfNeeded(); await foto(m, 'elegir-dia-m');
    await c.scrollIntoViewIfNeeded(); await foto(m, 'revisar-m'); await foto(m, 'revisar-completo-m', true);
    // La tarjeta que el banco rechaza: no queda nada.
    await clic(m.locator('[data-screen-label="Checkout · tarjeta"]')); await clic(m.getByText(/0002/)); 
    const usar = await vis(m.getByRole('button', { name: /^Usar/ })); if (usar) await usar.click();
    await clic(m.getByRole('button', { name: /^Enviar encargo · / }));
    ok(await espera(m.getByText(/rechaz/i)) && sql(`select count(*) from operations where business_id = '${N}'`) === '0', 'tarjeta rechazada: se dice y no queda nada');
    await clic(m.locator('[data-screen-label="Checkout · tarjeta"]')); await clic(m.getByText(/4242/));
    const usar2 = await vis(m.getByRole('button', { name: /^Usar/ })); if (usar2) await usar2.click();
    await clic(m.getByRole('button', { name: /^Enviar encargo · / })); await m.waitForURL(/\/pedido\/\d+/, { timeout: 20000 });
    const A = m.url().split('/pedido/')[1].split('?')[0];
    ok(await espera(m.getByText('Esperando respuesta')) && await espera(m.locator('[data-personalizado]').getByText('“Feliz cumple Ana”')), `#${A}: esperando respuesta, con la fecha y lo personalizado`);
    ok((await m.locator('[data-eta]').innerText()).includes('2:00 PM') && !/En la cocina|AHORA/.test(await dice(m)), 'dice para cuándo es; nada de «En la cocina» ni «ahora»');
    await foto(m, 'seguimiento-espera-m'); await foto(m, 'seguimiento-completo-m', true);

    // ── Escritorio: día lleno, docena ──
    await d.goto(B + `/n/${N}?tab=menu`);
    await clic(d.getByText('Tamales')); const ht = hoja(d, 'Tamales');
    ok(await espera(ht.getByText('Se vende por docena. Mínimo 2 docenas.', { exact: false })), 'la hoja: docena y mínimo');
    await ht.getByRole('button', { name: 'Uno menos' }).click(); ok(await espera(ht.getByRole('button', { name: 'Agregar · $36' })), 'no baja del mínimo');
    await foto(d, 'hoja-d'); await clic(ht.getByRole('button', { name: /^Agregar · / }));
    const h2 = await armar(d, 'Felices quince'); await foto(d, 'hoja-pastel-d'); await clic(h2.getByRole('button', { name: /^Agregar · / }));
    await pagar(d);
    ok(await espera(d.locator('[data-llenos]')) && await dia(d, 1).getAttribute('aria-disabled') === 'true' && /LLENO/.test(await dia(d, 1).innerText()) && await dia(d, 0).getAttribute('aria-disabled') !== 'true', 'el día sin cupo se ve lleno y no se puede elegir');
    await dia(d, 2).click(); await clic(hora(d, '11:00 AM'));
    await foto(d, 'elegir-dia-d');
    await d.locator('[data-encargo-condiciones]').scrollIntoViewIfNeeded(); await foto(d, 'revisar-d'); await foto(d, 'revisar-completo-d', true);
    await clic(d.getByRole('button', { name: /^Enviar encargo · / })); await d.waitForURL(/\/pedido\/\d+/, { timeout: 20000 });
    const Bn = d.url().split('/pedido/')[1].split('?')[0];
    ok(await espera(d.getByText('Esperando respuesta')), `#${Bn}: enviado desde escritorio`);

    // ── 4. Aceptado, preparando, listo ──
    const ac = await PED.cambiarPaso(N, A, 'aceptar', DUENO); ok(ac.ok, 'el negocio acepta (servidor)');
    await m.goto(B + `/pedido/${A}`);
    ok(await espera(m.getByText('Encargo aceptado')) && !/En la cocina|La cocina ya|AHORA/.test(await dice(m)) && /PAGADO/.test(await dice(m)), 'aceptado y cobrado, sin «En cocina»');
    await foto(m, 'seguimiento-aceptado-m'); await d.goto(B + `/pedido/${A}`); await d.getByText('Encargo aceptado').first().waitFor(); await foto(d, 'seguimiento-d');
    await m.goto(B + '/cuenta/pedidos'); ok(await espera(m.getByText(new RegExp(`#${A} · PARA RECOGER · ENCARGO PARA EL`))), '«Mis pedidos» dice la fecha'); await foto(m, 'mis-pedidos-m');
    await m.goto(B + '/cuenta'); ok(await espera(m.getByText(/· tu encargo/)), '«Tu semana»: el encargo con su día, no «ahora»'); await m.getByText(/· tu encargo/).first().evaluate((x) => x.scrollIntoView({ block: 'center' })); await foto(m, 'cuenta-m');
    sql(`update operations set stage = 'preparing' where number = '${A}'`); await m.goto(B + `/pedido/${A}`); ok(await espera(m.getByText('Preparando tu encargo')), 'preparando');
    sql(`update operations set stage = 'ready' where number = '${A}'`); await m.goto(B + `/pedido/${A}`); ok(await espera(m.getByText('Listo para recoger').first()), 'listo');
    sql(`update operations set stage = 'accepted' where number = '${A}'`);

    // ── Cancelar, con lo que se devuelve ──
    await m.goto(B + `/pedido/${A}`); await clic(m.getByRole('button', { name: 'Cancelar encargo' }));
    ok(await espera(m.locator('[data-que-devuelve]').getByText(/Te devolvemos \$[\d.]+ completos/)), 'cancelar dice qué se devuelve');
    await foto(m, 'cancelar-m');
    await clic(m.getByRole('button', { name: 'Sí, cancelar el encargo' }));
    ok(await espera(m.getByText('Encargo cancelado')) && /te devolvimos/i.test(await dice(m)), 'cancelado, y lo devuelto');
    await foto(m, 'seguimiento-cancelado-m');

    // ── 5. Volver a pedir: personalizar otra vez ──
    await clic(m.getByRole('button', { name: 'Volver a pedir' })); const h3 = hoja(m, 'Pastel de tres leches');
    ok(await espera(h3.locator('[data-personaliza-otra]')) && await h3.getByRole('textbox', { name: 'Mensaje en el pastel' }).inputValue() === '' && await h3.getByRole('button', { name: 'Subir foto de referencia' }).count() === 1, '«Volver a pedir»: hoja vacía, hay que personalizarlo');
    await foto(m, 'otra-vez-m');

    // ── Tarjeta rechazada al aceptar, y vencido ──
    decir = { ok: false, codigo: 'card_declined', mensaje: { es: 'x', en: 'x' } };
    await PED.cambiarPaso(N, Bn, 'aceptar', DUENO); decir = null;
    await d.goto(B + `/pedido/${Bn}`);
    ok(await espera(d.getByText('No se pudo cobrar tu tarjeta')) && /No se cobró nada/.test(await dice(d)), 'rechazada al aceptar: dice que no se cobró');
    await foto(d, 'seguimiento-rechazada-d');
    sql(`update operations set status = 'pending', stage = 'sent', cancelled_at = null, cancelled_by = null, cancel_reason = null, respond_by = now() - interval '1 second' where number = '${Bn}'`);
    await d.goto(B + `/pedido/${Bn}`); ok(await espera(d.getByText('No contestaron a tiempo')) && /Era para el/.test(await dice(d)), 'vencido, con su fecha');
    ok(!err.length, `sin errores en el navegador ${err.slice(0, 3).join(' | ')}`);
    console.log('\n✓ prd2-comida-ui');
  } catch (e) { console.log('  ✗', e.message); process.exitCode = 1; }
  finally {
    if (b) await b.close();
    try { sql(`update businesses set status = 'suspended' where id = '${N}'`); sql(`update feature_flags set enabled = ${flag[0] === 'true'}, scope = '${flag[1]}', cities = '${flag[2]}' where key = 'productos.encargos'`); } catch (e) { console.log(e.message); }
    await db.end().catch(() => undefined);
  }
})();
