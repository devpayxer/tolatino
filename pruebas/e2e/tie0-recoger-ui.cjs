// TIE-0 · S8 en pantalla (teléfono y computadora): hasta cuándo guarda la tienda lo ya pagado (cliente y panel), lo que se ve al pasar los días, la cola del equipo en
// Transacciones y los días de la tienda en su herramienta. Datos propios (corre dos veces seguidas). La regla: tie0-recoger.cjs. Uso: node pruebas/e2e/tie0-recoger-ui.cjs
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
  const P = panelAcciones(); let b = null, T = null, equipo = null, otroEquipo = null;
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
      await db.query(`insert into staff_mfa_pruebas (phone, note) select phone, 'tie0-recoger-ui' from users where id = $1::uuid on conflict do nothing`, [u]); return u; }; // el segundo paso, como el equipo de pruebas
    equipo = await deEquipo('finanzas', ['hzl']); otroEquipo = await deEquipo('finanzas', ['alw']);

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

    const SR = cargarApp('apps/web/lib/sin-recoger.ts', { 'apps/web/lib/db.ts': P.D }), replica = async (q, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(q, v); await c.query('commit'); } catch (x) { await c.query('rollback'); throw x; } finally { c.release(); } };
    const { tiendaGuardar } = P.accion('app/panel/acciones-retail');
    const op = (num) => q1(`select o.id::text, o.status as st, o.details->'guarda' as g, (now() at time zone zona_ciudad(o.city_id))::date::text as hoy, extract(hour from now() at time zone zona_ciudad(o.city_id))::int as hora from operations o where number = $1`, [num]);
    const avisos = async (num, tpl = 'apt_espera', u = C) => (await db.query(`select body as b from notifications where ref_id = $1 and tpl = $2 and user_id = $3::uuid order by id`, [num, tpl, u])).rows.map((x) => x.b);
    const cola = async (num) => (await q1(`select (select n.action from money_alert_notes n where n.alert_id = a.id order by n.id desc limit 1) as nota, a.amount_cents::int as monto from money_alerts a join operations o on a.subject_id = 'recoger:' || o.id where o.number = $1`, [num])) ?? null;
    const dinero = async (num) => (await q1(`select coalesce(sum(p.amount_cents - p.refunded_cents) filter (where p.status in ('captured', 'partially_refunded')), 0)::int as n from payments p join operations o on o.id = p.operation_id where o.number = $1`, [num])).n;
    const barrer = (h = 0) => SR.barrerSinRecoger(h); // 0: a cualquier hora; 24: antes de la hora de avisar
    let r;
    // Encargo: el día que se recoge pasa a ser hoy − n. Con plan: se terminó de pagar hace n días.
    const correr = async (num, n) => { await replica(`update operation_encargos e set fecha = (now() at time zone zona_ciudad(o.city_id))::date - $2::int from operations o where o.id = e.operation_id and o.number = $1`, [num, n]); await replica(`update layaway_payments l set paid_at = now() - make_interval(days => $2::int) from layaway_plans lp join operations o on o.id = lp.operation_id where l.plan_id = lp.id and o.number = $1`, [num, n]);
      await replica(`update operations set confirmed_at = now() - interval '200 days' where number = $1`, [num]); };
    // Lo que ya está escrito, n días más viejo: así pasan los días sin esperar.
    const pasan = async (num, n) => { await correr(num, n); await replica(`update operations o set details = jsonb_set(details, '{guarda}', details->'guarda' || jsonb_build_object('desde', ((now() at time zone zona_ciudad(o.city_id))::date - $2::int)::text, 'para', ((now() at time zone zona_ciudad(o.city_id))::date - $2::int)::text)) where number = $1`, [num, n]); };

    await P.sesion(duena); await encargoGuardarItem(T, PLACA, { on: true, lead: 2, pack: 1, min: 1, campos: [] }); await encargoGuardarAjustes(T, { cupoDia: 50, diasMax: 30, efectivo: false });
    const encargo = async () => { const F = await fechasApartado(T, [{ item: PLACA, qty: 1 }]), d = F.dias.find((x) => x.horas.length), n = await pedir(PLACA, { encargo: { fecha: d.fecha, hora: d.horas[0] }, pago: { pm: PM }, visto: await cuenta(PLACA, 'encargo') }); await panel(n, { que: 'tengo' }); return n; };
    const enc = await encargo(), tarde = await encargo(), plan = await pedir(VAJILLA, { plan: { pm: PM, acepto: true } }); await panel(plan, { que: 'tengo' }); await panel(plan, { que: 'pagoTienda', cuota: await cuota(plan) }); await panel(plan, { que: 'pagoTienda', cuota: await cuota(plan) });
    await correr(enc, 0); await correr(tarde, 0); await barrer(); await pasan(tarde, 31); await barrer();
    const tel = async (u) => (await q1(`select phone from users where id = $1::uuid`, [u])).phone.replace(/^\+1/, '');
    const dormir = (ms) => new Promise((z) => setTimeout(z, ms)), errs = [];
    const vis = async (l) => { for (let i = 0; i < 100; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await dormir(250); } throw new Error(`no visible: ${l} · la página dice: ${(await l.page().locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 1200)}`); };
    const clic = async (l) => (await vis(l)).click(), bt = (z, n) => z.getByRole('button', { name: n, exact: true }), txt = async (z) => (await z.innerText()).replace(/\s+/g, ' ');
    const foto = async (p, n, l) => { if (l) await (await vis(l)).evaluate((e) => e.scrollIntoView({ block: 'center' })); await dormir(600); await p.screenshot({ path: `${ENT.OUT}tie0-recoger-${n}.png` }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${n}: nada se sale a lo ancho`); };
    b = await chromium.launch();
    const mk = async (movil, u, n) => { const cx = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }); await medios(cx); const p = await cx.newPage(); p.setDefaultTimeout(30000);
      p.on('pageerror', (e) => errs.push(`${n}: ${e.message}`)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|403|pexels|ERR_|EventSource/.test(x.text())) errs.push(`${n} console ${x.text()}`); }); await entrarComo(p, await tel(u)); return p; };
    for (const [movil, n] of [[true, 'm'], [false, 'd']]) {
      const c = await mk(movil, C, `cliente-${n}`), d = await mk(movil, duena, `panel-${n}`), a = await mk(movil, equipo, `admin-${n}`), det = (p) => (movil ? detalleOPagina(p) : p.locator('aside[data-screen-label="Panel v2 · detalle"]'));
      await c.goto(`${ENT.B}/apartado/${enc}`); await vis(c.getByText(/Ya está pagado\. La tienda te lo guarda hasta el /)); ok(true, `${n}: el cliente ve hasta cuándo`); await foto(c, `cliente-${n}`, c.getByText(/La tienda te lo guarda hasta el /));
      await c.goto(`${ENT.B}/apartado/${tarde}`); await vis(c.getByText(/No has perdido tu dinero/)); ok(true, `${n}: y cuando pasaron los días`); await foto(c, `cliente-tarde-${n}`, c.getByText(/No has perdido tu dinero/));
      await d.goto(`${ENT.B}/panel/${T}/hoy?det=apt:${tarde}`); await vis((await det(d)).getByText(/Pasaron los 30 días y nadie lo recogió/)); await foto(d, `panel-tarde-${n}`, (await det(d)).getByText(/Pasaron los 30 días/));
      await d.goto(`${ENT.B}/panel/${T}/hoy?det=apt:${plan}`); await vis((await det(d)).getByText(/Ya está pagado: guárdalo hasta el /)); await foto(d, `panel-plan-${n}`, (await det(d)).getByText(/guárdalo hasta el /)); ok(true, `${n}: la tienda ve hasta cuándo, también en un plan`);
      await a.goto(`${ENT.B}/admin/transacciones`); await vis(a.getByText('PAGADO Y NADIE LO RECOGIÓ')); const fila = a.getByText(new RegExp(`^${tarde} · `)); await vis(fila); await foto(a, `admin-${n}`, fila); await clic(fila); await a.waitForURL(/[?&]b=/); /* lo buscado viaja cerrado en la dirección */ await a.getByText('PAGADO Y NADIE LO RECOGIÓ').waitFor({ state: 'hidden' }).catch(() => undefined); await vis(a.getByText(tarde).first()); ok(!a.url().includes(tarde) && (await a.locator('body').innerText()).includes(tarde), `${n}: la cola del equipo lleva a la operación, sin su número en la dirección`);
      await d.goto(`${ENT.B}/panel/${T}/vendes/herramienta`); await clic(d.getByText(movil ? '60 días' : '90 días', { exact: true })); let g = null; for (let i = 0; i < 40 && g !== (movil ? 60 : 90); i++) { await dormir(250); g = (await q1(`select keep_days as d from retail_settings where business_id = $1`, [T]))?.d; } ok(g === (movil ? 60 : 90), `${n}: la tienda cambia sus días`, g); await foto(d, `herramienta-${n}`, d.getByText('LO YA PAGADO LO GUARDAS'));
    }
    const pe = await mk(true, C, 'cliente-en'); await pe.context().addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]); await pe.goto(`${ENT.B}/apartado/${enc}`); await vis(pe.getByText(/It is already paid\. The store keeps it for you until /)); ok(true, 'en inglés');
    ok(!errs.length, `sin errores en el navegador ${errs.slice(0, 3).join(' | ')}`);
  } catch (x) { fallas++; console.log('  ✗ excepción:', (x && x.stack) || x); }
  finally { if (b) await b.close();
    await db.query(`delete from staff_mfa_pruebas where note = 'tie0-recoger-ui'`).catch(() => undefined);
    await db.query(`update staff_members set status = 'removed' where user_id = any($1::uuid[])`, [[equipo].filter(Boolean)]).catch((x) => console.log('  (equipo:', x.message, ')'));
    if (T) await db.query(`update businesses set status = 'suspended' where id = $1`, [T]).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} tie0-recoger-ui: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
