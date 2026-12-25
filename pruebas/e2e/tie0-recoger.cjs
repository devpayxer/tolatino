// TIE-0 · S8 (docs/diseno/plan/tiendas-completa.md, decisión FL) · Lo ya pagado que nadie recoge, contra la base y el simulador de pagos: el aviso del día y el de los
// 3 días, los días de la tienda (escritos la primera vez), la cola del equipo con su ciudad, que se cierra sola, y que NADA se devuelve ni se cobra solo. Los días
// se corren en la base (rol de réplica): el reloj no se espera. Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/tie0-recoger.cjs
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const db = cargar('apps/web/lib/db.ts').db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); } };

(async () => {
  // Fuera de Next no hay página que refrescar: lo único que se calla de la acción del Super Admin.
  require(require.resolve('next/cache', { paths: [ENT.RAIZ + '/apps/web'] })).revalidatePath = () => undefined;
  const P = panelAcciones(); let T = null, equipo = null, otroEquipo = null;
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
      await db.query(`insert into staff_mfa_pruebas (phone, note) select phone, 'tie0-recoger' from users where id = $1::uuid on conflict do nothing`, [u]); return u; }; // el segundo paso, como el equipo de pruebas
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
    const e1 = await encargo(), e2 = await encargo(), caja = await pedir(CAMISA, {}), espera = await pedir(PLACA, { encargo: { fecha: (await fechasApartado(T, [{ item: PLACA, qty: 1 }])).dias.find((x) => x.horas.length).fecha, hora: (await fechasApartado(T, [{ item: PLACA, qty: 1 }])).dias.find((x) => x.horas.length).horas[0] }, pago: { pm: PM }, visto: await cuenta(PLACA, 'encargo') }).catch(() => null);

    console.log('1 · Antes de su día, nada');
    await barrer(); let o = await op(e1); ok(o.g?.dias === 30 && !(await avisos(e1)).length && (await SR.guardaDe({ usuario: C }, e1)) === null, 'un encargo para otro día: sus días ya están prometidos, y todavía no se dice ni se avisa nada', o);

    console.log('2 · El día');
    await correr(e1, 0); await barrer(24); o = await op(e1); ok(o.g?.dias === 30 && o.g.desde === o.hoy, 'quedan escritos los 30 días de fábrica desde su día', o);
    let L = await avisos(e1); ok(L.length === 0, 'antes de la hora de avisar, todavía no', L); await barrer(); L = await avisos(e1); ok(L.length === 1 && /Hoy es el día/.test(L[0]), `un aviso: «${L[0]}»`, L);
    await Promise.all([barrer(), barrer()]); ok((await avisos(e1)).length === 1, 'otra vez (dos a la vez): sigue siendo uno');
    const g = await SR.guardaDe({ usuario: C }, e1); ok(g && !g.paso && /\d/.test(g.hasta.es) && (await SR.guardaDe({ negocio: T }, e1))?.hasta.en === g.hasta.en, `el cliente y la tienda ven hasta cuándo: ${g?.hasta.es}`, g);
    ok((await SR.guardaDe({ usuario: duena }, e1)) === null && (await SR.guardaDe({ negocio: 'otra-tienda' }, e1)) === null, 'nadie más lo ve');

    console.log('3 · Los días de la tienda');
    await P.sesion(duena); r = await tiendaGuardar(T, { guarda: 20 }); ok(!r.ok, '20 días no es una opción', r); r = await tiendaGuardar(T, { guarda: 15 }); ok(r.ok && (await q1(`select keep_days as d from retail_settings where business_id = $1`, [T])).d === 15, 'la tienda los baja a 15', r);
    await barrer(); ok((await op(e1)).g.dias === 30, 'a quien ya tenía 30 le siguen valiendo 30'); await correr(e2, 0); await barrer(); ok((await op(e2)).g.dias === 30, 'y a quien pagó antes del cambio, aunque su día sea después'); const e3 = await encargo(); await barrer(); ok((await op(e3)).g.dias === 15, 'al que paga después, 15'); await replica(`update operations set details = jsonb_set(details, '{guarda,dias}', '15') where number = $1`, [e2]);

    console.log('4 · A los 3 días');
    await pasan(e2, 3); await barrer(); L = await avisos(e2); ok(L.filter((x) => /sigue en la tienda/.test(x)).length === 1, `«${L.at(-1)}»`, L);
    const n3 = L.length; await barrer(); ok((await avisos(e2)).length === n3, 'una sola vez'); ok((await cola(e2)) === null, 'y todavía no va al equipo');

    console.log('5 · Pasan sus días: la cola del equipo');
    await pasan(e2, 15); await barrer(); ok((await cola(e2)) === null, 'el último día todavía se guarda'); await pasan(e2, 16); const antes = await dinero(e2); await Promise.all([barrer(), barrer()]); let k = await cola(e2);
    ok(k && k.monto === 3000 && !k.nota, 'al día siguiente entra en la cola del equipo, una vez', k); L = await avisos(e2, 'biz_sin_recoger', duena); ok(L.length === 1, `y la tienda lo sabe: «${L[0]}»`, L);
    ok((await op(e2)).st === 'confirmed' && antes === 3000 && (await dinero(e2)) === 3000, 'nada se cancela ni se devuelve solo'); ok((await SR.guardaDe({ usuario: C }, e2)).paso, 'el cliente ve que pasaron los días');
    const deRol = (cities) => ({ id: equipo, cities, ciudadesRol: cities }); ok((await SR.sinRecogerAdmin(deRol(['hzl']))).some((x) => x.num === e2) && !(await SR.sinRecogerAdmin(deRol(['alw']))).some((x) => x.num === e2), 'lo ve el equipo de su ciudad y no el de otra');
    const cobroE2 = await q1(`select p.id::text from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.kind = 'full'`, [e2]);
    const disp = (st) => replica(`update disputes set status = $2 where payment_id = $1::bigint`, [cobroE2.id, st]);
    await replica(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status) select 'dp_' || md5(random()::text), p.id, p.operation_id, p.business_id, p.city_id, p.amount_cents, 'general', 'needs_response' from payments p where p.id = $1::bigint`, [cobroE2.id]);
    await barrer(); ok((await cola(e2)).nota === 'resuelta_sola' && (await SR.guardaDe({ negocio: T }, e2)) === null, 'con el cobro en disputa ya no se dice «está pagado» y sale de la cola');
    await disp('won'); await barrer(24); ok((await cola(e2)).nota === 'resuelta_sola', 'ganada, de madrugada todavía no se avisa'); await barrer(); ok((await cola(e2)).nota === 'reabierta_sola' && !!(await SR.guardaDe({ negocio: T }, e2)), 'ganada: vuelve a la cola');
    await P.sesion(duena); r = await apartadoAccionPanel(T, e2, { que: 'cancelarEncargo', motivo: 'cierre', texto: '' }); ok(r.ok && (await dinero(e2)) === 0, 'la tienda lo cancela y vuelve todo', r); await barrer(); ok((await cola(e2)).nota === 'resuelta_sola', 'y la alerta se cierra sola');

    console.log('6 · El plan terminado de pagar');
    const pl = await pedir(VAJILLA, { plan: { pm: PM, acepto: true } }); await panel(pl, { que: 'tengo' }); await panel(pl, { que: 'pagoTienda', cuota: await cuota(pl) }); await barrer(); ok(!(await op(pl)).g, 'un plan a medias no entra');
    await panel(pl, { que: 'pagoTienda', cuota: await cuota(pl) }); await barrer(); ok((await op(pl)).g?.dias === 15 && !(await avisos(pl)).length, 'terminado: 15 días, sin repetirle el aviso de «pasa a recogerlo»');
    await pasan(pl, 3); await barrer(); L = await avisos(pl); ok(L.length === 1, `a los 3 días: «${L[0]}»`, L); await pasan(pl, 16); await barrer(); ok(!!(await cola(pl)) && (await dinero(pl)) === 1800, 'pasados sus días, al equipo, con su dinero intacto');
    await panel(pl, { que: 'recogio' }); await barrer(); ok((await op(pl)).st === 'done' && (await cola(pl)).nota === 'resuelta_sola' && (await SR.guardaDe({ usuario: C }, pl)) === null, 'si al fin lo recoge, todo se cierra');

    console.log('7 · Lo que no entra');
    await barrer(); ok(!(await op(caja)).g, 'un apartado que se paga en la caja (vence solo)'); if (espera) { await correr(espera, 1); await barrer(); ok(!(await op(espera)).g, 'un encargo que nadie ha cobrado'); }
    const viejo = await encargo(); await correr(viejo, 60); await barrer(); o = await op(viejo); ok(o.g?.desde === o.hoy && (await cola(viejo)) === null, 'uno viejo que se mira por primera vez cuenta desde hoy: no se le acaba un plazo que no se le dijo', o);
    await correr(viejo, -4); await barrer(); ok((await SR.guardaDe({ usuario: C }, viejo)) === null, 'y si se cambia para más adelante, deja de esperar');
  } catch (x) { fallas++; console.log('  ✗ excepción:', (x && x.stack) || x); }
  finally {
    await db.query(`delete from staff_mfa_pruebas where note = 'tie0-recoger'`).catch(() => undefined);
    await db.query(`update staff_members set status = 'removed' where user_id = any($1::uuid[])`, [[equipo, otroEquipo].filter(Boolean)]).catch((x) => console.log('  (equipo:', x.message, ')'));
    if (T) await db.query(`update businesses set status = 'suspended' where id = $1`, [T]).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} tie0-recoger: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
