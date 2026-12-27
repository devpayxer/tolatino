// Productos P-2, pieza 5 (DB; plan docs/diseno/plan/productos-p2.md) · Los encargos con fecha de Tiendas en el navegador (teléfono 390 y escritorio): la tienda
// lo dice («Por encargo · 2 días antes»), la hoja pide el texto (un obligatorio vacío cae en su campo) y la foto; al apartar se eligen día y hora, solo tarjeta y
// solo recoger, y antes de enviar se ven total, cobro y plazos; una tarjeta rechazada no deja nada; el panel confirma (cobra), marca listo y entrega con código
// sin volver a cobrar; la tarjeta que no se deja cobrar al confirmar se dice a los dos; y cancelar dice qué vuelve.
// Crea su negocio y sus productos; al terminar lo suspende y deja el interruptor como estaba.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { detalle } = require('../lib/detalle.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, RUN = crypto.randomBytes(3).toString('hex'), N = `prd2tu-${RUN}`, TEL = '5705550122', DUE = '5705550299';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q }).toString().trim().split('\n')[0];
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const dice = async (p) => (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x && await x.isEnabled()) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await dice(l.page())).slice(0, 900)); };
const espera = async (l) => { for (let i = 0; i < 48; i++) { if (await vis(l)) return true; await new Promise((r) => setTimeout(r, 250)); } console.log('    la página dice: ' + (await dice(l.page())).slice(0, 900)); return false; };
const desborde = async (p, n) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin desborde horizontal (${n})`);
const foto = async (p, n, full = true) => { await p.waitForTimeout(900); await desborde(p, n); await p.screenshot({ path: `${OUT}p2t-${n}.png`, fullPage: full }); };

const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D });
const cobrar = PAS.pasarela.cobrar.bind(PAS.pasarela); let decir = null;
PAS.pasarela.cobrar = async (...a) => decir ?? cobrar(...a);
const APT = cargarApp('apps/web/lib/apartados.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null } });
const O = (n, col) => sql(`select ${col} from operations o where o.number = '${n}'`);
const PAGO = (n) => sql(`select p.status || '|' || coalesce(p.amount_cents, 0) || '|' || p.refunded_cents from payments p join operations o on o.id = p.operation_id where o.number = '${n}' order by p.id desc limit 1`);
/* Hoy es el día del encargo (y su preparación ya empezó): la base no deja mover la fecha, así que se mueve sin sus disparadores. */
const esHoy = (n) => sql(`begin; set local session_replication_role = replica;
  update operation_encargos set fecha = (now() at time zone 'America/New_York')::date, prep_from = now() - interval '2 hours', cancel_until = now() - interval '2 hours' where operation_id = (select id from operations where number = '${n}');
  update operations set scheduled_at = now() - interval '1 hour' where number = '${n}'; commit;`);

(async () => {
  const flag = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = 'productos.encargos'`).split('|');
  let b;
  try {
    sql(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'productos.encargos'`);
    sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, address, phone) values ('${N}', 'hzl', 'NEG-TIENDA', 'Grabados Prueba ${RUN}', 'active', '{shop,pedidos}', '12 W Broad St', '+15705550999')`);
    sql(`insert into business_stats_cache (business_id, plan) values ('${N}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
    for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${N}', '', ${d}, true, '[["09:00","18:00"]]')`);
    sql(`insert into delivery_settings (business_id, pickup, pay_card) values ('${N}', true, true) on conflict (business_id) do update set pickup = true, pay_card = true`);
    sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${N}', 'acct_sim_${N}', 'enabled', true, true, true)`);
    const DUENO = sql(`select id from users where phone = '+1${DUE}'`);
    sql(`insert into business_members (business_id, user_id, kind, status, display_name) values ('${N}', '${DUENO}', 'owner', 'active', 'Dueña')`);
    const item = (es, en, cents, tax) => sql(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, stock_left) values ('${N}', 'shop', '{"es":"${es}","en":"${en}"}', '{"es":"","en":""}', ${cents}, ${tax}, true, 'live', 'none', 0) returning id`);
    const PLACA = item('Placa grabada', 'Engraved plaque', 3333, 6); item('Llavero', 'Keychain', 500, 0);
    sql(`insert into item_encargo (item_id, business_id, city_id, enabled, lead_days, pack, min_packs, campos) values (${PLACA}, '${N}', 'hzl', true, 2, 1, 1, '[{"k":"c1","tipo":"texto","es":"Qué grabamos","en":"What to engrave","req":true,"tope":60},{"k":"c2","tipo":"foto","es":"Foto de referencia","en":"Reference photo","req":false}]')`);
    const NN = require('../lib/negocio-nuevo.cjs'); NN.tarjeta(TEL); NN.tarjeta(TEL, '0002', { predeterminada: false });
    const sharp = require(require.resolve('sharp', { paths: [__dirname + '/../../apps/web'] }));
    const IMG = `${ENT.S}/p2t-ref-${RUN}.jpg`; await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 225, g: 190, b: 170 } } }).jpeg().toFile(IMG);

    b = await chromium.launch(); const err = [];
    const nuevo = async (tel, movil) => {
      const c = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
      const p = await c.newPage(); await entrar(p, tel);
      p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push('console ' + x.text()); });
      return p;
    };
    const m = await nuevo(TEL, true), md = await nuevo(TEL, false), h = await nuevo(DUE, false), hm = await nuevo(DUE, true);
    const det = async (p, n) => { await p.goto(B + `/panel/${N}/hoy?det=apt:${n}`); await p.getByText(`#${n}`).first().waitFor(); };

    console.log('La tienda y la hoja');
    await m.goto(B + `/n/${N}?tab=shop`);
    ok(await espera(m.getByText(/POR ENCARGO · 2 DÍAS ANTES/i)), 'el producto dice «Por encargo · 2 días antes»');
    await foto(m, 'tienda-m');
    await md.goto(B + `/n/${N}?tab=shop`); ok(await espera(md.getByText(/POR ENCARGO/)), 'escritorio: también'); await foto(md, 'tienda-d');
    const hoja = m.getByRole('dialog', { name: 'Placa grabada' });
    await clic(m.getByRole('button', { name: /Encargar Placa grabada|Placa grabada/ }));
    ok(await espera(hoja.getByText('Personalízalo')), 'la hoja pide lo suyo');
    await foto(m, 'hoja-m', false);
    await clic(hoja.getByRole('button', { name: 'Encargar', exact: true }));
    ok(await espera(hoja.getByRole('alert').getByText('Falta «Qué grabamos».')), 'un obligatorio vacío cae en su campo');
    await foto(m, 'hoja-falta-m', false);
    await hoja.getByRole('textbox', { name: 'Qué grabamos' }).fill('Para Zenaida');
    await hoja.locator('input[type="file"]').setInputFiles(IMG);
    ok(await espera(hoja.getByRole('button', { name: 'Quitar' })), 'la foto subió');
    await clic(hoja.getByRole('button', { name: 'Encargar', exact: true }));
    await clic(m.getByRole('button', { name: /Ver tu encargo|Ver encargo/ })); await m.waitForURL(/\/apartar$/);

    console.log('Apartar: día, hora, tarjeta y lo que se ve antes de enviar');
    const pg = m.locator('[data-screen-label="APP-NEG-TIENDA-APARTADO · móvil"]');
    ok(await espera(pg.getByText('«Para Zenaida»')), 'lo personalizado, para quien encarga');
    await clic(pg.getByRole('button', { name: 'Continuar' }));
    ok(await espera(pg.getByText('¿PARA CUÁNDO?')) && !(await pg.getByText('¿CUÁNDO PAGAS?').count()) && !(await pg.getByText('Envío a tu casa').count()), 'solo tarjeta y solo recoger');
    const elegir = async (zona) => { await clic(zona.locator('[data-para-cuando] [role=radio]:not([aria-disabled])').first()); await clic(zona.locator('[data-para-cuando]').getByRole('radio', { name: /^\d{1,2}:\d\d (AM|PM)$/ })); };
    await elegir(pg);
    await foto(m, 'cuando-m');
    await clic(pg.getByRole('button', { name: 'Continuar' }));
    const cond = pg.locator('[data-encargo-condiciones]');
    ok(await espera(cond.getByText('$35.33')) && await espera(cond.getByText('Todo, cuando la tienda confirma (no al recoger)')) && await espera(cond.getByText('La tienda contesta antes del')) && await espera(cond.getByText('Cancelas gratis hasta el')), 'antes de enviar: total con impuesto, cuándo se cobra, hasta cuándo contestan y hasta cuándo se cancela');
    await foto(m, 'revisa-m');
    ok(!(await pg.getByText('· ×').count()), 'sin talla no queda un punto suelto');
    // Escritorio: la misma página de una vez, y la tarjeta que el banco rechaza no deja nada.
    await md.goto(B + `/n/${N}?tab=shop`);
    await md.evaluate(([k, v]) => localStorage.setItem(k, v), [`tl-apartado-${N}`, JSON.stringify([{ item: PLACA, qty: 1, c: { c1: 'Para Zenaida' } }])]);
    await md.goto(B + `/n/${N}/apartar`);
    const pd = md.locator('[data-screen-label="APP-NEG-TIENDA-APARTADO · desktop"]');
    await pd.getByText('¿PARA CUÁNDO?').waitFor(); await elegir(pd);
    await clic(pd.locator('[data-screen-label="Apartado · tarjeta del encargo"]').getByRole('button', { name: 'Cambiar' }));
    await clic(md.getByRole('dialog', { name: 'Método de pago' }).getByText(/0002/)); await clic(md.getByRole('button', { name: /^Usar/ }));
    ok(await espera(pd.locator('[data-encargo-condiciones]').getByText('$35.33')), 'escritorio: total con impuesto');
    await foto(md, 'apartar-d');
    await clic(pd.getByRole('button', { name: 'Enviar encargo' }));
    ok(await espera(pd.getByRole('alert')), 'tarjeta rechazada: se dice');
    ok(sql(`select count(*) from operations where business_id = '${N}'`) === '0', 'tarjeta rechazada: nada quedó guardado');
    await foto(md, 'rechazada-envio-d', false);

    console.log('Enviar, confirmar, listo y entregar');
    await clic(pg.getByRole('button', { name: 'Enviar encargo' })); await m.waitForURL(/\/apartado\/A-\d+/);
    const A = m.url().split('/apartado/')[1];
    ok(O(A, "o.details->>'como' || '|' || o.total_cents") === 'encargo|3533' && PAGO(A) === 'held|3533|0', `${A}: retenido $35.33`);
    ok(await espera(m.getByText('ENCARGO ENVIADO · PAGO RETENIDO')) && await espera(m.getByText('«Para Zenaida»')) && !(await m.getByText(/en la caja/i).count()), 'cliente: enviado, retenido, con lo suyo y sin «en la caja»');
    await foto(m, 'estado-enviado-m');
    await m.goto(B + '/cuenta/pedidos'); ok(await espera(m.getByText(/PARA EL /)) && await espera(m.getByText('PAGO RETENIDO')), 'mis apartados: con su fecha'); await foto(m, 'pedidos-m');
    await det(h, A);
    ok(await espera(h.getByText(/Al confirmar se cobra todo ahora/)) && await espera(h.getByText(/«Para Zenaida»/)), 'panel: lo que pidió y que confirmar cobra todo');
    await foto(h, 'panel-confirmar-d');
    await clic(detalle(h).getByRole('button', { name: 'Confirmar · cobrar $35.33' }));
    ok(await espera(h.getByText(/Confirmado y cobrado|Empieza a prepararlo/)), 'panel: confirmado');
    ok(PAGO(A) === 'captured|3533|0', 'se cobró todo al confirmar');
    const K = sql(`select dc.cliente from delivery_codes dc join operations o on o.id = dc.operation_id where o.number = '${A}'`);
    await m.goto(B + `/apartado/${A}`);
    ok(await espera(m.getByText('CONFIRMADO Y COBRADO')) && (await m.locator('[data-screen-label="Apartado · código"]').innerText()).includes(K), 'cliente: confirmado, cobrado y su código');
    await foto(m, 'estado-confirmado-m');
    await md.goto(B + `/apartado/${A}`); ok(await espera(md.getByText('CONFIRMADO Y COBRADO')), 'escritorio: confirmado'); await foto(md, 'estado-confirmado-d');
    esHoy(A);
    await det(hm, A); await clic(hm.getByRole('button', { name: 'Está listo' }));
    ok(await espera(hm.getByText(/Listo y pagado/)), 'panel: listo');
    await foto(hm, 'panel-listo-m');
    await m.goto(B + `/apartado/${A}`); ok(await espera(m.getByText('LISTO PARA RECOGER')), 'cliente: listo, con código'); await foto(m, 'estado-listo-m');
    await det(h, A); await detalle(h).getByPlaceholder('0000').first().fill(K); await clic(detalle(h).getByRole('button', { name: 'Entregar', exact: true }));
    ok(await espera(h.getByText(/Entregado · \$35\.33 cobrado en línea/)), 'panel: entregado con su código');
    ok(O(A, "o.status || '|' || (o.details->>'recogido_con')") === 'done|codigo' && PAGO(A) === 'captured|3533|0' && sql(`select count(*) from payments p join operations o on o.id = p.operation_id where o.number = '${A}'`) === '1', 'no se volvió a cobrar');
    await foto(h, 'panel-entregado-d');
    await m.goto(B + `/apartado/${A}`); ok(await espera(m.getByText('RECOGIDO', { exact: true })), 'cliente: recogido'); await foto(m, 'estado-recogido-m');

    console.log('Cancelar y la tarjeta que no se deja cobrar al confirmar');
    const encargar = async () => {
      await md.goto(B + `/n/${N}?tab=shop`);
      await md.evaluate(([k, v]) => localStorage.setItem(k, v), [`tl-apartado-${N}`, JSON.stringify([{ item: PLACA, qty: 1, c: { c1: 'Para Zenaida' } }])]);
      await md.goto(B + `/n/${N}/apartar`); await pd.getByText('¿PARA CUÁNDO?').waitFor(); await elegir(pd);
      await clic(pd.getByRole('button', { name: 'Enviar encargo' })); await md.waitForURL(/\/apartado\/A-\d+/);
      return md.url().split('/apartado/')[1];
    };
    const C = await encargar();
    await det(h, C); await clic(detalle(h).getByRole('button', { name: 'Confirmar · cobrar $35.33' })); ok(await espera(h.getByText(/Confirmado y cobrado|Empieza a prepararlo/)), 'panel: contesta al confirmar');
    // TIE-0 · Devuelto por To'Latino sin entregar: ni «ya está pagado» ni «no le cobres», y no se ofrece entregarlo. Con una parte devuelta, se dice cuánto.
    const pagoC = (dev, st) => sql(`update payments set refunded_cents = ${dev}, status = '${st}' where operation_id = (select id from operations where number = '${C}')`);
    pagoC(1000, 'partially_refunded'); await m.goto(B + `/apartado/${C}`); ok(await espera(m.getByText(/Te devolvimos \$10 a tu tarjeta/)), 'cliente: una parte devuelta se dice');
    await det(hm, C); await clic(hm.getByRole('button', { name: 'Cancelar y devolver' })); ok(await espera(hm.getByText(/Se devuelven \$25\.33 a la tarjeta/)), 'panel: cancelar devuelve solo lo que queda');
    pagoC(3533, 'refunded'); await m.goto(B + `/apartado/${C}`); ok(await espera(m.getByText('SE DEVOLVIÓ EL DINERO')) && !(await m.getByText(/ya está pagado, no|Ya está pagado:|TU CÓDIGO DE RECOGIDA/).count()), 'cliente: devuelto entero, ya no está pagado'); await foto(m, 'estado-devuelto-m');
    await det(hm, C); ok(await espera(hm.getByText(/este encargo ya no está pagado/)) && !(await hm.getByRole('button', { name: /^(Entregar|Está listo)$/ }).count()), 'panel: ni listo ni entregar'); await foto(hm, 'panel-devuelto-m');
    pagoC(0, 'captured');
    await m.goto(B + `/apartado/${C}`); await clic(m.getByRole('button', { name: 'Cancelar', exact: true }));
    ok(await espera(m.getByText(/Vuelve todo: los \$35\.33 cobrados se devuelven a tu tarjeta/)), 'antes de cancelar: qué vuelve');
    await foto(m, 'cancelar-m', false);
    await clic(m.getByRole('button', { name: 'Sí, cancelar' }));
    ok(await espera(m.getByText('CANCELADO', { exact: true })), 'cliente: cancelado');
    ok(O(C, 'o.status') === 'cancelled' && sql(`select coalesce(sum(r.amount_cents), 0) from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id where o.number = '${C}'`) === '3533', 'devuelto completo, una vez');
    await foto(m, 'estado-cancelado-m');
    const R = await encargar();
    decir = { ok: false, codigo: 'card_declined', mensaje: { es: 'x', en: 'x' } };
    const r = await APT.apartadoNegocio(N, R, { que: 'tengo' }, DUENO); decir = null;
    ok(!r.ok && /no se dejó cobrar/.test(r.msg.es), 'la tienda lo sabe: no quedó aceptado');
    await m.goto(B + `/apartado/${R}`); ok(await espera(m.getByText('TARJETA RECHAZADA')) && !(await m.getByText(/en la caja/i).count()), 'cliente: tarjeta rechazada, nunca «en la caja»');
    await foto(m, 'estado-rechazada-m');
    await det(hm, R); ok(await espera(hm.getByText(/no quedó en pie/)), 'panel: tarjeta rechazada'); await foto(hm, 'panel-rechazada-m');

    ok(!err.length, 'sin errores de consola: ' + err.join(' | '));
    console.log('PRD2-TIENDAS-UI OK');
  } catch (e) { console.log('✗', e.message); process.exitCode = 1; } finally {
    if (b) await b.close();
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where business_id = '${N}' and status in ('pending', 'confirmed')`);
    sql(`update businesses set status = 'suspended' where id = '${N}'`);
    sql(`update feature_flags set enabled = ${flag[0]}, scope = '${flag[1]}', cities = '${flag[2]}' where key = 'productos.encargos'`);
    await db.end();
  }
})();
