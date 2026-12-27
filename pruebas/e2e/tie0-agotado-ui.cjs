// TIE-0 · Lo agotado se dice antes de enviar (teléfono y computadora): la barra de la tienda no lo cuenta, «Tu apartado» lo señala y deja quitarlo o bajar la cantidad, y
// Guardados dice «Agotado» en vez de ofrecer «Apartar». Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/tie0-agotado-ui.cjs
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
    await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [T]); // sin esta fila la ficha no abre
    const art = async (es, cents, k = null) => (await q1(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, stock_left, shop_kind) values ($1, 'shop', $2::jsonb, '{"es":"","en":""}', $3, 0, true, 'live', 'qty', 500, $4) returning id::text`, [T, JSON.stringify({ es, en: es }), cents, k])).id;
    const CAMISA = await art('Camisa', 2000), PLACA = await art('Placa', 3000), VAJILLA = await art('Vajilla', 9000, 'plan');
    const C = await P.persona('Clara'), PM = `pm_sim_visa_4242_${crypto.randomBytes(4).toString('hex')}`;
    await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', true, true, 'active')`, [C, PM]);
    const DIR = (await q1(`insert into user_addresses (user_id, label, street, zip, city_id, state) values ($1, 'casa', '12 W Broad St', '18201', 'hzl', 'PA') returning id::text`, [C])).id;
    const deEquipo = async (rol, ciudades) => { const u = await P.persona('Equipo'); await db.query(`insert into staff_members (user_id, role, cities) values ($1::uuid, $2, $3::text[])`, [u, rol, ciudades]);
      await db.query(`insert into staff_mfa_pruebas (phone, note) select phone, 'tie0-agotado-ui' from users where id = $1::uuid on conflict do nothing`, [u]); return u; }; // el segundo paso, como el equipo de pruebas
    equipo = await deEquipo('finanzas', ['hzl']); otroEquipo = await deEquipo('finanzas', ['alw']);

    const cuando = async () => { const d = [...(await APT.opcionesApartar(T, C)).dias].reverse().find((x) => x.horas.length); return { dia: d.f, hora: d.horas[0] }; };
    const cuenta = async (item, como, dir) => { await P.sesion(C); const v = await verCuenta({ negocio: T, lineas: [{ item, qty: 1, v: null }], como, dir }); return v.total; };
    const pedir = async (item, x) => { await P.sesion(C); const r = await mandarApartado({ negocio: T, lineas: [{ item, qty: 1, v: null }], ...(await cuando()), clave: crypto.randomUUID(), ...x }); if (!r.ok) throw new Error('no se pudo apartar: ' + JSON.stringify(r)); return r.numero; };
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
    // Ocho de cada uno; después se agotan en la base, como cuando otro se lo lleva.
    const bolso = await art('Bolso', 4500), falda = await art('Falda', 2000), blusa = await art('Blusa', 2500);
    const quedan = (id, n) => db.query(`update items set stock_mode = 'qty', stock_left = $2 where id = $1::bigint`, [id, n]), ago = (id, on) => db.query(`update items set sold_out = $2, sold_out_until = 'manual', sold_out_at = case when $2 then now() end where id = $1::bigint`, [id, on]);
    const tel = async (u) => (await q1(`select phone from users where id = $1::uuid`, [u])).phone.replace(/^\+1/, '');
    const dormir = (ms) => new Promise((z) => setTimeout(z, ms)), errs = [];
    const vis = async (l) => { for (let i = 0; i < 100; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await dormir(250); } throw new Error(`no visible: ${l} · la página dice: ${(await l.page().locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 1200)}`); };
    const clic = async (l) => (await vis(l)).click(), bt = (z, n) => z.getByRole('button', { name: n, exact: true }), txt = async (z) => (await z.innerText()).replace(/\s+/g, ' ');
    const foto = async (p, n, l) => { if (l) await (await vis(l)).evaluate((e) => e.scrollIntoView({ block: 'center' })); await dormir(600); await p.screenshot({ path: `${ENT.OUT}tie0-agotado-${n}.png` }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${n}: nada se sale a lo ancho`); };
    b = await chromium.launch();
    const mk = async (movil, u, n) => { const cx = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }); await medios(cx); const p = await cx.newPage(); p.setDefaultTimeout(30000);
      p.on('pageerror', (e) => errs.push(`${n}: ${e.message}`)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|403|pexels|ERR_|EventSource/.test(x.text())) errs.push(`${n} console ${x.text()}`); }); await entrarComo(p, await tel(u)); return p; };
    for (const id of [bolso, falda, blusa]) await db.query(`insert into item_saves (user_id, item_id, city_id) values ($1::uuid, $2::bigint, 'hzl')`, [C, id]);
    for (const [movil, n] of [[true, 'm'], [false, 'd']]) {
      await quedan(bolso, 8); await quedan(falda, 8); await quedan(blusa, 8); await ago(falda, false);
      const c = await mk(movil, C, `cliente-${n}`), carro = (L) => c.evaluate(([T, L]) => localStorage.setItem(Object.keys(localStorage).find((k) => k.includes(T)) ?? `tl_tienda_${T}`, JSON.stringify(L)), [T, L]);
      await c.goto(`${ENT.B}/n/${T}?tab=shop&producto=${bolso}`); await clic(c.locator('[data-screen-label="Tienda · artículo"]').getByRole('button', { name: /Apartar/ })); await dormir(400);
      const clave = await c.evaluate((T) => Object.keys(localStorage).find((k) => k.includes(T)), T); ok(!!clave, `${n}: el carrito se guarda en el teléfono`, clave);
      await carro([{ item: bolso, qty: 3 }, { item: falda, qty: 1 }, { item: blusa, qty: 1 }]);
      await ago(falda, true); await quedan(bolso, 2);
      await c.goto(`${ENT.B}/n/${T}?tab=shop`); await vis(c.getByText(/4 (artículos|ARTÍCULOS)/)); ok(true, `${n}: la barra de la tienda no cuenta lo agotado`);
      await c.goto(`${ENT.B}/n/${T}/apartar`); await vis(c.getByText('Se agotó. Quítalo para seguir.')); await vis(c.getByText('Solo quedan 2')); ok(true, `${n}: «Tu apartado» dice qué se agotó y cuántos quedan`); await foto(c, `apartar-${n}`, c.getByText('Se agotó. Quítalo para seguir.'));
      const bot = () => c.getByRole('button', { name: movil ? 'Continuar' : /^Apartar|^Enviar|^Confirmar/ }).last(); ok(await bot().isDisabled(), `${n}: no deja seguir así`);
      await clic(c.getByRole('button', { name: 'Dejar 2' })); await clic(c.getByRole('button', { name: 'Quitar Falda' })); await vis(c.getByText(/3 artículos · \$115/)); ok((await c.getByText('Solo quedan 2').count()) === 0, `${n}: con «Dejar 2» y «Quitar» queda en 3 artículos y $115`); if (movil) ok(!(await bot().isDisabled()), `${n}: y ya deja seguir`);
      if (!movil) { // Se agota con la pantalla ya abierta: el servidor no lo deja pasar y su línea lo dice.
        await clic(c.getByText(/^\d+(:\d\d)? PM$/).last()); await quedan(blusa, 0); await clic(c.getByRole('button', { name: /^Apartar/ })); await vis(c.getByText('Se agotó. Quítalo para seguir.'));
        ok((await q1(`select count(*)::int as n from operations where business_id = $1`, [T])).n === 0, 'd: si se agota con la pantalla abierta, no se aparta y su línea lo dice'); }
      await quedan(blusa, 0); await c.goto(`${ENT.B}/cuenta/guardados?f=items`); await vis(c.getByText('Blusa')); ok((await c.getByText('AGOTADO', { exact: true }).count()) === 2 && (await c.getByRole('button', { name: 'Ver', exact: true }).count()) === 2 && (await c.getByRole('button', { name: 'Apartar', exact: true }).count()) === 1, `${n}: Guardados dice «Agotado» en los dos (marcado y sin existencias) y «Apartar» solo en el que hay`); await foto(c, `guardados-${n}`, c.getByText('Blusa'));
    }
    ok(!errs.length, `sin errores en el navegador ${errs.slice(0, 3).join(' | ')}`);
  } catch (x) { fallas++; console.log('  ✗ excepción:', (x && x.stack) || x); }
  finally { if (b) await b.close();
    await db.query(`delete from staff_mfa_pruebas where note = 'tie0-agotado-ui'`).catch(() => undefined);
    await db.query(`update staff_members set status = 'removed' where user_id = any($1::uuid[])`, [[equipo].filter(Boolean)]).catch((x) => console.log('  (equipo:', x.message, ')'));
    if (T) await db.query(`update businesses set status = 'suspended' where id = $1`, [T]).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} tie0-agotado-ui: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
