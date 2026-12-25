// TIE-0 · S4 en pantalla (teléfono y computadora): «Ya no puedo dárselo» en el panel (en la caja con dos artículos; pagado; en plan; quien no tiene «Cobros»; en
// inglés), «Cancelar apartado» en Transacciones y lo que ve el cliente. Datos propios (corre dos veces seguidas). El dinero y las carreras: tie0-soltar.cjs.
// Uso: node pruebas/e2e/tie0-soltar-ui.cjs
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const db = cargar('apps/web/lib/db.ts').db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
const { chromium } = require('playwright');
const { detalleOPagina } = require('../lib/detalle.cjs');
const { entrarComo, medios } = require('../lib/negocio-nuevo.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); } };

(async () => {
  // Fuera de Next no hay página que refrescar: lo único que se calla de la acción del Super Admin.
  require(require.resolve('next/cache', { paths: [ENT.RAIZ + '/apps/web'] })).revalidatePath = () => undefined;
  const P = panelAcciones(); let b = null, T = null, equipo = null;
  try {
    const APT = cargarApp('apps/web/lib/apartados.ts', { 'apps/web/lib/db.ts': P.D });
    const { pedidoCancelarEquipo } = P.accion('app/admin/acciones-pedidos-equipo'), { mandarApartado, verCuenta, fechasApartado } = P.accion('app/(app)/n/[id]/apartar/acciones');
    const { apartadoAccionPanel, apartadoSoltar } = P.accion('app/panel/acciones-apartados'), { encargoGuardarItem, encargoGuardarAjustes } = P.accion('app/panel/acciones-encargos'), { apartadoAccion, pagarPlan } = P.accion('app/(app)/apartado/[num]/acciones');
    ok((await P.q1(`select current_user as u`)).u === 'tolatino_app', 'corre con el rol de la app');
    // ── Su tienda, su gente y su equipo ──
    const duena = await P.persona('Dueña'); T = (await P.negocio('NEG-TIENDA', duena)).id;
    await db.query(`update businesses set modules_on = '{shop,pedidos}' where id = $1`, [T]);
    await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d on conflict do nothing`, [T]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [T, `acct_sim_${T}`]);
    await db.query(`insert into delivery_settings (business_id, pickup, delivery, ship, ship_fee_cents, ship_free_over_cents, ship_days, pay_card) values ($1, true, false, true, 500, 0, '3-5', true) on conflict (business_id) do update set ship = true, ship_fee_cents = 500, pay_card = true`, [T]);
    await db.query(`insert into retail_settings (business_id, layaway, lay_down_pct, lay_payments, lay_every_days, lay_cancel_pct) values ($1, true, 20, 2, 14, 10)`, [T]);
    const art = async (es, cents, k = null) => (await q1(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, stock_left, shop_kind) values ($1, 'shop', $2::jsonb, '{"es":"","en":""}', $3, 0, true, 'live', 'qty', 500, $4) returning id::text`, [T, JSON.stringify({ es, en: es }), cents, k])).id;
    const CAMISA = await art('Camisa', 2000), PLACA = await art('Placa', 3000), VAJILLA = await art('Vajilla', 9000, 'plan');
    const C = await P.persona('Clara'), PM = `pm_sim_visa_4242_${crypto.randomBytes(4).toString('hex')}`;
    await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', true, true, 'active')`, [C, PM]);
    const DIR = (await q1(`insert into user_addresses (user_id, label, street, zip, city_id, state) values ($1, 'casa', '12 W Broad St', '18201', 'hzl', 'PA') returning id::text`, [C])).id;
    const deEquipo = async (rol, ciudades) => { const u = await P.persona('Equipo'); await db.query(`insert into staff_members (user_id, role, cities) values ($1::uuid, $2, $3::text[])`, [u, rol, ciudades]);
      await db.query(`insert into staff_mfa_pruebas (phone, note) select phone, 'tie0-soltar-ui' from users where id = $1::uuid on conflict do nothing`, [u]); return u; }; // el segundo paso, como el equipo de pruebas
    equipo = await deEquipo('finanzas', ['hzl']);

    const cuando = async () => { const d = [...(await APT.opcionesApartar(T, C)).dias].reverse().find((x) => x.horas.length); return { dia: d.f, hora: d.horas[0] }; };
    const cuenta = async (item, como, dir) => { await P.sesion(C); const v = await verCuenta({ negocio: T, lineas: [{ item, qty: 1, v: null }], como, dir }); return v.total; };
    const pedir = async (item, x) => { await P.sesion(C); const r = await mandarApartado({ negocio: T, lineas: [{ item, qty: 1, v: null }], ...(await cuando()), clave: crypto.randomUUID(), ...(await require('../lib/apartado-visto.cjs')(APT, T, C, [{ item, qty: 1 }], x)) }); if (!r.ok) throw new Error('no se pudo apartar: ' + JSON.stringify(r)); return r.numero; };
    const cuota = async (num) => (await q1(`select min(z.seq)::int as s from layaway_payments z join layaway_plans y on y.id = z.plan_id join operations o on o.id = y.operation_id where o.number = $1 and z.seq >= 1 and z.status in ('due', 'late')`, [num]))?.s; // S-65 · la que se ve en la pantalla
    const panel = async (num, a) => { await P.sesion(duena); const r = await apartadoAccionPanel(T, num, a); if (!r.ok) throw new Error(`panel ${a.que}: ` + JSON.stringify(r)); return r; };
    const pago = (num) => q1(`select p.status as st, p.amount_cents as amt, p.refunded_cents as ref, (select count(*)::int from refunds r where r.payment_id = p.id and r.status = 'done') as devs, (select coalesce(sum(r.amount_cents), 0)::int from refunds r where r.payment_id = p.id and r.status = 'done') as salio
      from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.kind = 'full' order by p.id desc limit 1`, [num]);
    // Un pagado en línea ya recogido y cobrado (se entrega con su código).
    await db.query(`update retail_settings set pay_pickup = true where business_id = $1`, [T]);
    const pagado = async () => pedir(CAMISA, { pago: { pm: PM }, visto: await cuenta(CAMISA, 'pagado') });

    const cajera = await P.persona('Cajera'); await P.equipoCon(T, cajera, ['ord']);
    await db.query(`update items set name = '{"es":"Placa grabada","en":"Engraved plaque"}' where id = $1::bigint`, [PLACA]); await db.query(`update items set name = '{"es":"Camisa de lino","en":"Linen shirt"}' where id = $1::bigint`, [CAMISA]);
    await P.sesion(C); const caja = (await mandarApartado({ negocio: T, lineas: [{ item: CAMISA, qty: 2, v: null }, { item: PLACA, qty: 1, v: null }], ...(await cuando()), clave: crypto.randomUUID(), ...(await require('../lib/apartado-visto.cjs')(APT, T, C, [{ item: CAMISA, qty: 2, v: null }, { item: PLACA, qty: 1, v: null }])) })).numero; await panel(caja, { que: 'tengo' });
    const linea = await pagado(); await panel(linea, { que: 'tengo' });
    const enPlan = await pedir(VAJILLA, { plan: { pm: PM, acepto: true } }); await panel(enPlan, { que: 'tengo' }); await panel(enPlan, { que: 'pagoTienda', cuota: await cuota(enPlan) });
    const est = (num) => q1(`select status as st, cancelled_by as por, cancel_reason as m from operations where number = $1`, [num]), tel = async (u) => (await q1(`select phone from users where id = $1::uuid`, [u])).phone.replace(/^\+1/, '');

    const dormir = (ms) => new Promise((z) => setTimeout(z, ms)), errs = [];
    const vis = async (l) => { for (let i = 0; i < 100; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await dormir(250); } throw new Error(`no visible: ${l} · la página dice: ${(await l.page().locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 1200)}`); };
    const clic = async (l) => (await vis(l)).click(), bt = (z, n) => z.getByRole('button', { name: n, exact: true }), txt = async (z) => (await z.innerText()).replace(/\s+/g, ' ');
    const foto = async (p, n, l) => { if (l) await (await vis(l)).evaluate((e) => e.scrollIntoView({ block: 'center' })); await dormir(600); await p.screenshot({ path: `${ENT.OUT}tie0-soltar-${n}.png` }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${n}: nada se sale a lo ancho`); };
    const cerrado = async (num) => { for (let i = 0; i < 60; i++) { const e = await est(num); if (e.st === 'cancelled') return e; await dormir(250); } return est(num); };
    b = await chromium.launch();
    const mk = async (movil, u, n) => { const cx = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }); await medios(cx); const p = await cx.newPage(); p.setDefaultTimeout(30000);
      p.on('pageerror', (e) => errs.push(`${n}: ${e.message}`)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|403|pexels|ERR_|EventSource/.test(x.text())) errs.push(`${n} console ${x.text()}`); }); await entrarComo(p, await tel(u)); return p; };
    const pd = await mk(false, duena, 'panel-d'), pm = await mk(true, duena, 'panel-m');
    const ir = async (p, num) => { await p.goto(`${ENT.B}/panel/${T}/hoy?det=apt:${num}`); return p === pm ? detalleOPagina(p) : p.locator('aside[data-screen-label="Panel v2 · detalle"]'); };

    console.log('1 · En la caja, con dos artículos');
    for (const [p, n] of [[pd, 'd'], [pm, 'm']]) {
      const z = await ir(p, caja); await clic(bt(z, 'Ya no puedo dárselo')); const si = bt(z, 'Sí, cancelar el apartado');
      ok(await (await vis(si)).isDisabled(), `${n}: sin motivo no se puede`); ok((await (await vis(si)).boundingBox()).height >= 44, `${n}: táctil de 44 px o más`);
      await clic(z.getByText('Ya se vendió', { exact: true })); await vis(z.getByText('¿CUÁL YA NO TIENES?')); ok(await (await vis(si)).isDisabled(), `${n}: con dos artículos falta decir cuál`);
      await clic(z.getByText('Placa grabada', { exact: true }).last()); await vis(z.getByText('YA NO LO TENGO', { exact: true })); ok(!(await (await vis(si)).isDisabled()), `${n}: ya se puede`);
      ok(/no ha pagado nada: no hay dinero que devolver\. Lo que marques no vuelve a tus existencias; lo demás sí\./.test(await txt(z)), `${n}: dice qué pasa con el dinero y con las existencias`); await foto(p, `caja-${n}`, si);
      if (p === pm) { await clic(si); const e = await cerrado(caja); ok(e.st === 'cancelled' && e.m === 'vendido', 'soltado desde el teléfono', e); }
    }
    console.log('2 · Pagado y en plan');
    for (const [p, n] of [[pd, 'd'], [pm, 'm']]) {
      let z = await ir(p, linea); await clic(bt(z, 'Ya no puedo dárselo')); await clic(z.getByText('Se dañó', { exact: true })); await vis(z.getByText(/Se suelta lo retenido en la tarjeta de Clara\. No se le cobra nada\. No vuelve a tus existencias\./)); ok(true, `${n}: pagado: se suelta lo retenido`); await foto(p, `pagado-${n}`, bt(z, 'Sí, cancelar el apartado'));
      z = await ir(p, enPlan); await clic(bt(z, 'Ya no puedo dárselo')); await clic(z.getByText('Otro motivo', { exact: true })); await vis(z.getByText(/le vuelve todo lo que abonó \(\$54\), sin cargo por cancelar: \$36 se los devuelves tú/)); ok(await (await vis(bt(z, 'Sí, cancelar el apartado'))).isDisabled(), `${n}: en plan dice qué devuelve cada uno, y «Otro motivo» se escribe`); await foto(p, `plan-${n}`, bt(z, 'Sí, cancelar el apartado'));
    }
    console.log('3 · Sin «Cobros», y en inglés');
    const pc = await mk(true, cajera, 'cajera'); await pc.goto(`${ENT.B}/panel/${T}/hoy?det=apt:${linea}`); const zc = await detalleOPagina(pc); await vis(zc.getByText(/lo hace el dueño o quien tiene «Cobros»/)); ok(await bt(zc, 'Ya no puedo dárselo').count() === 0, 'quien no tiene «Cobros» ve quién lo hace, sin botón'); await foto(pc, 'sin-cobros-m', zc.getByText(/lo hace el dueño o quien tiene «Cobros»/));
    await db.query(`update users set lang = 'en' where id = $1::uuid`, [duena]); const pe = await mk(true, duena, 'panel-en'); await pe.context().addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]); await pe.goto(`${ENT.B}/panel/${T}/hoy?det=apt:${enPlan}&lang=en`); const ze = await detalleOPagina(pe), en = await txt(ze);
    if (/I can’t hand it over anymore/.test(en)) { await clic(bt(ze, 'I can’t hand it over anymore')); ok(!/dárselo|Se dañó|existencias|tarjeta/.test(await txt(ze)), 'en inglés, sin español'); await foto(pe, 'en-m', bt(ze, 'Yes, cancel the hold')); } else ok(false, 'el panel en inglés', en.slice(0, 300));
    console.log('4 · El equipo lo cancela, y lo que ve el cliente');
    const ad = await mk(false, equipo, 'admin-d'), am = await mk(true, equipo, 'admin-m');
    for (const [p, n] of [[ad, 'd'], [am, 'm']]) {
      await p.goto(`${ENT.B}/admin/transacciones?q=${enPlan}`); await clic(bt(p, 'Cancelar apartado')); await vis(p.getByText(/Vuelven \$18\.00 a la tarjeta del cliente\. La tienda le devuelve los \$36\.00 que pagó allí\. Sin cargo/)); ok(await p.getByText('No hay quien lo entregue', { exact: true }).count() === 0, `${n}: solo los motivos de un apartado`);
      await clic(p.getByText('Error nuestro', { exact: true })); const si = bt(p, 'Cancelar y devolver $18.00'); await foto(p, `admin-${n}`, si); if (p === am) { await clic(si); const e = await cerrado(enPlan); ok(e.st === 'cancelled' && e.por === 'admin', 'cancelado desde el teléfono', e); }
    }
    for (const [movil, n] of [[true, 'm'], [false, 'd']]) { const p = await mk(movil, C, `cliente-${n}`);
      await p.goto(`${ENT.B}/apartado/${enPlan}`); await vis(p.getByText(/El equipo de To[’']Latino canceló/)); ok(/\$18/.test(await txt(p.locator('body'))) && /\$36/.test(await txt(p.locator('body'))), `${n}: el cliente ve quién canceló y su dinero`); ok(/NO SE COBRA/.test(await txt(p.locator('body'))) && !/POR PAGAR/.test(await txt(p.locator('body'))), `${n}: y ningún pago por pagar`); await foto(p, `cliente-plan-${n}`, p.getByText(/El equipo de To[’']Latino canceló/));
      await p.goto(`${ENT.B}/apartado/${caja}`); await vis(p.getByText(/La tienda canceló tu pedido/)); ok(/Ya se vendió/.test(await txt(p.locator('body'))), `${n}: y el motivo de la tienda`); await foto(p, `cliente-caja-${n}`, p.getByText(/La tienda canceló tu pedido/)); }
    ok(!errs.length, `sin errores en el navegador ${errs.slice(0, 3).join(' | ')}`);
  } catch (x) { fallas++; console.log('  ✗ excepción:', (x && x.stack) || x); }
  finally { if (b) await b.close();
    await db.query(`delete from staff_mfa_pruebas where note = 'tie0-soltar-ui'`).catch(() => undefined);
    await db.query(`update staff_members set status = 'removed' where user_id = any($1::uuid[])`, [[equipo].filter(Boolean)]).catch((x) => console.log('  (equipo:', x.message, ')'));
    if (T) await db.query(`update businesses set status = 'suspended' where id = $1`, [T]).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} tie0-soltar-ui: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
