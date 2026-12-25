// TIE-0 · S4 (docs/diseno/plan/tiendas-completa.md, decisión FL; dinero y permisos) · Soltar un apartado YA confirmado, con las acciones REALES del panel y del Super
// Admin, su sesión y sus permisos (pruebas/lib/panel-acciones.cjs), contra la base y el simulador de pagos:
//   caja · varios artículos (qué vuelve a las existencias) · pagado en línea · envío antes y después de salir · plan (vuelve todo, sin cargo) · las carreras contra
//   entregar, enviar, cancelar, pagar la cuota y el doble toque · el proceso que cae tras guardar · D4 · el equipo · quién no puede · su tasa.
// Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/tie0-soltar.cjs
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
      await db.query(`insert into staff_mfa_pruebas (phone, note) select phone, 'tie0-soltar' from users where id = $1::uuid on conflict do nothing`, [u]); return u; }; // el segundo paso, como el equipo de pruebas
    equipo = await deEquipo('finanzas', ['hzl']); otroEquipo = await deEquipo('finanzas', ['alw']);

    const cuando = async () => { const d = [...(await APT.opcionesApartar(T, C)).dias].reverse().find((x) => x.horas.length); return { dia: d.f, hora: d.horas[0] }; };
    const cuenta = async (item, como, dir) => { await P.sesion(C); const v = await verCuenta({ negocio: T, lineas: [{ item, qty: 1, v: null }], como, dir }); return v.total; };
    const pedir = async (item, x) => { await P.sesion(C); const r = await mandarApartado({ negocio: T, lineas: [{ item, qty: 1, v: null }], ...(await cuando()), clave: crypto.randomUUID(), ...(await require('../lib/apartado-visto.cjs')(APT, T, C, [{ item, qty: 1 }], x)) }); if (!r.ok) throw new Error('no se pudo apartar: ' + JSON.stringify(r)); return r.numero; };
    const cuota = async (num) => (await q1(`select min(z.seq)::int as s from layaway_payments z join layaway_plans y on y.id = z.plan_id join operations o on o.id = y.operation_id where o.number = $1 and z.seq >= 1 and z.status in ('due', 'late')`, [num]))?.s; // S-65 · la que se ve en la pantalla
    const cuotaVista = async (num) => q1(`select z.seq::int as seq, z.amount_cents::int as monto from layaway_payments z join layaway_plans y on y.id = z.plan_id join operations o on o.id = y.operation_id where o.number = $1 and z.seq >= 1 and z.status in ('due', 'late') order by z.seq limit 1`, [num]); // S-48 · la persona paga la cuota y el monto que ve
    const panel = async (num, a) => { await P.sesion(duena); const r = await apartadoAccionPanel(T, num, a); if (!r.ok) throw new Error(`panel ${a.que}: ` + JSON.stringify(r)); return r; };
    const pago = (num) => q1(`select p.status as st, p.amount_cents as amt, p.refunded_cents as ref, (select count(*)::int from refunds r where r.payment_id = p.id and r.status = 'done') as devs, (select coalesce(sum(r.amount_cents), 0)::int from refunds r where r.payment_id = p.id and r.status = 'done') as salio
      from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.kind = 'full' order by p.id desc limit 1`, [num]);
    // Un pagado en línea ya recogido y cobrado (se entrega con su código).
    await db.query(`update retail_settings set pay_pickup = true where business_id = $1`, [T]);
    const pagado = async () => pedir(CAMISA, { pago: { pm: PM }, visto: await cuenta(CAMISA, 'pagado') });

    const soltar = async (num, motivo, x = {}) => { await P.sesion(x.quien ?? duena); return apartadoSoltar(x.negocio ?? T, num, motivo, x.texto ?? '', x.faltan ?? []); };
    const est = (num) => q1(`select status as st, cancelled_by as por, cancel_reason as m, status_detail as det from operations where number = $1`, [num]);
    const hay = async (it) => (await q1(`select stock_left as n from items where id = $1::bigint`, [it])).n;
    const aviso = async (num, tpl, u = C) => q1(`select count(*)::int as n, max(body) as b from notifications where ref_id = $1 and tpl = $2 and user_id = $3::uuid`, [num, tpl, u]);
    const plan = async (num) => q1(`select lp.status as st, lp.fee_kept_cents as cargo, (select coalesce(sum(p.amount_cents - p.refunded_cents) filter (where p.status in ('captured', 'partially_refunded')), 0)::int from payments p where p.operation_id = lp.operation_id) as queda,
      (select coalesce(sum(p.refunded_cents), 0)::int from payments p where p.operation_id = lp.operation_id) as dev, (select count(*)::int from payments p where p.operation_id = lp.operation_id and p.status = 'held') as ret from layaway_plans lp join operations o on o.id = lp.operation_id where o.number = $1`, [num]);
    const cargarSoltar = (extra = {}) => cargarApp('apps/web/lib/apartado-soltar.ts', { 'apps/web/lib/db.ts': P.D, ...extra });
    const CIERRE = cargarApp('apps/web/lib/cierre-cliente.ts', { 'apps/web/lib/db.ts': P.D });
    const cajera = await P.persona('Cajera'), conCobros = await P.persona('Cobros'), soloMenu = await P.persona('Menu');
    await P.equipoCon(T, cajera, ['ord']); await P.equipoCon(T, conCobros, ['ord', 'pay']); await P.equipoCon(T, soloMenu, ['cat']);
    let r, p;

    console.log('1 · Se paga en la caja');
    let s0 = await hay(CAMISA); const a = await pedir(CAMISA, {});
    r = await soltar(a, 'danado'); ok(!r.ok && /ya no está guardado/.test(r.mensaje.es) && (await est(a)).st === 'pending', 'sin confirmar no se suelta (para eso está «No lo tengo»)', r);
    await panel(a, { que: 'tengo' }); r = await soltar(a, 'lo_que_sea'); ok(!r.ok && (await est(a)).st === 'confirmed', 'un motivo que no es de la lista, no', r);
    r = await soltar(a, 'otro', { texto: 'x' }); ok(!r.ok, 'con «otro», el texto es obligatorio', r);
    r = await soltar(a, 'danado', { quien: soloMenu }); ok(!r.ok && (await est(a)).st === 'confirmed', 'sin «Hoy y pedidos», no', r);
    r = await soltar(a, 'danado', { quien: cajera }); let e = await est(a);
    ok(r.ok && e.st === 'cancelled' && e.por === 'business' && e.m === 'danado' && e.det === 'soltado', 'sin dinero en la app lo suelta quien tiene «Hoy y pedidos»', [r, e]);
    ok((await hay(CAMISA)) === s0 - 1, 'lo dañado no vuelve a las existencias');
    let av = await aviso(a, 'merc_cx_neg'); ok(av.n === 1 && /Se dañó/.test(av.b) && /No se cobró nada/.test(av.b), `el cliente lo sabe: «${av.b}»`, av);
    ok((await q1(`select count(*)::int as n from audit_entries where action = 'apartado.soltar' and target_id = $1 and after->>'apartado' = $2`, [T, a])).n === 1, 'queda en la auditoría');
    let c1 = await CIERRE.cierreDelCliente(C, a); ok(c1?.por === 'negocio' && c1.motivo.es === 'Se dañó' && c1.dinero.es === 'No se cobró nada.', 'y su página dice quién, por qué y qué pasó con el dinero', c1);
    r = await soltar(a, 'danado'); ok(!r.ok && (await aviso(a, 'merc_cx_neg')).n === 1, 'otra vez: ya no, y un solo aviso', r);
    s0 = await hay(CAMISA); const a2 = await pedir(CAMISA, {}); await panel(a2, { que: 'tengo' }); r = await soltar(a2, 'cliente_pidio'); ok(r.ok && (await hay(CAMISA)) === s0, 'si lo pidió el cliente, la unidad vuelve', r);

    console.log('2 · Varios artículos: solo vuelve lo que sí está');
    await P.sesion(C); const s1 = await hay(PLACA); s0 = await hay(CAMISA);
    const b = (await mandarApartado({ negocio: T, lineas: [{ item: CAMISA, qty: 2, v: null }, { item: PLACA, qty: 1, v: null }], ...(await cuando()), clave: crypto.randomUUID(), ...(await require('../lib/apartado-visto.cjs')(APT, T, C, [{ item: CAMISA, qty: 2, v: null }, { item: PLACA, qty: 1, v: null }])) })).numero; await panel(b, { que: 'tengo' });
    const ln = Object.fromEntries((await db.query(`select l.item_id::text as i, l.id::text from operation_lines l join operations o on o.id = l.operation_id where o.number = $1`, [b])).rows.map((x) => [x.i, x.id]));
    r = await soltar(b, 'vendido'); ok(!r.ok && /Elige qué/.test(r.mensaje.es) && (await est(b)).st === 'confirmed', 'con dos artículos hay que decir cuál falta', r);
    r = await soltar(b, 'vendido', { faltan: ['1'] }); ok(!r.ok && (await est(b)).st === 'confirmed', 'una línea de otro apartado, no', r);
    r = await soltar(b, 'vendido', { faltan: [ln[PLACA]] }); ok(r.ok && r.vuelven === 1 && r.quedan === 1 && (await hay(PLACA)) === s1 - 1 && (await hay(CAMISA)) === s0, 'la placa vendida no vuelve; las dos camisas, sí', r);

    console.log('3 · Pagado en línea y con envío');
    const c = await pagado(); await panel(c, { que: 'tengo' });
    r = await soltar(c, 'danado', { quien: cajera }); ok(!r.ok && /Cobros/.test(r.mensaje.es) && (await pago(c)).st === 'held', 'con dinero en la app, sin «Cobros» no', r);
    r = await soltar(c, 'danado', { quien: conCobros }); p = await pago(c); ok(r.ok && p.st === 'released' && p.salio === 0, `con «Cobros», sí: «${r.dinero?.es}»`, [r, p]);
    av = await aviso(c, 'merc_cx_neg'); ok(/la retención de \$20/.test(av.b), `aviso: «${av.b}»`, av);
    const d = await pedir(CAMISA, { envio: { pm: PM, dir: DIR }, visto: await cuenta(CAMISA, 'envio', DIR) }); await panel(d, { que: 'tengo' }); r = await soltar(d, 'otro', { texto: 'Se manchó en la bodega' }); p = await pago(d);
    ok(r.ok && p.st === 'released', 'un envío que no ha salido se suelta entero', [r, p]);
    av = await aviso(d, 'merc_cx_neg'); c1 = await CIERRE.cierreDelCliente(C, d); ok(!/manchó/.test(av.b) && /manchó/.test(c1.motivo.es), 'el texto libre no sale en el aviso: lo ve en su página', [av, c1]);
    const d2 = await pedir(CAMISA, { envio: { pm: PM, dir: DIR }, visto: await cuenta(CAMISA, 'envio', DIR) }); await panel(d2, { que: 'tengo' }); await panel(d2, { que: 'enviado', track: null }); r = await soltar(d2, 'danado'); p = await pago(d2);
    ok(!r.ok && /No se pudo entregar/.test(r.mensaje.es) && p.st === 'captured' && p.ref === 0, 'uno que ya salió, no: es «No se pudo entregar»', [r, p]); await panel(d2, { que: 'entregado' });

    const stSms = async (num) => (await q1(`select sms_status as s from notifications where ref_id = $1 and tpl = 'merc_cx_neg'`, [num]))?.s;
    const sm = await pedir(CAMISA, { sms: false }); await panel(sm, { que: 'tengo' }); await soltar(sm, 'danado'); const con = await stSms(c), sin = await stSms(sm);
    ok(sin === 'apagado' && con !== 'apagado', 'quien no quiso SMS recibe el aviso en la app, sin SMS', [con, sin]);

    console.log('4 · Plan de pagos: vuelve todo, sin cargo');
    const conPlan = async () => { const n = await pedir(VAJILLA, { plan: { pm: PM, acepto: true } }); await panel(n, { que: 'tengo' }); return n; };
    const g = await conPlan(); await P.sesion(C); r = await pagarPlan(g, PM, await cuotaVista(g)); ok(r.ok, 'pagó una cuota en la app', r); await panel(g, { que: 'pagoTienda', cuota: await cuota(g) });
    ok((await plan(g)).st === 'paid', 'y la última en la tienda: el plan está pagado entero');
    r = await soltar(g, 'no_aparece', { quien: cajera }); ok(!r.ok && (await plan(g)).st === 'paid', 'sin «Cobros», no', r);
    r = await soltar(g, 'no_aparece'); p = await plan(g); ok(r.ok && p.st === 'cancelled' && p.cargo === 0 && p.queda === 0 && p.dev === 5400, 'vuelven $54 a la tarjeta, sin cargo', [r, p]);
    ok(/Devuélvele tú los \$36/.test(r.dinero.es), `la tienda sabe lo que devuelve ella: «${r.dinero.es}»`); av = await aviso(g, 'merc_cx_neg'); ok(/Te devolvimos \$54/.test(av.b) && /La tienda te devuelve los \$36/.test(av.b), `aviso: «${av.b}»`, av);
    c1 = await CIERRE.cierreDelCliente(C, g); ok(/\$54/.test(c1.dinero.es) && /\$36/.test(c1.dinero.es), 'su página dice lo mismo', c1);
    await APT.repararApartados(T); ok((await plan(g)).dev === 5400, 'el barrido no devuelve otra vez');

    console.log('5 · Carreras');
    const luego = (ms, fn) => new Promise((ya) => setTimeout(ya, ms)).then(fn);
    for (let i = 0; i < 8; i++) {
      const n = await pagado(); await panel(n, { que: 'tengo' }); const k = (await q1(`select dc.cliente as k from delivery_codes dc join operations o on o.id = dc.operation_id where o.number = $1`, [n])).k;
      await P.sesion(duena); const [x, y] = await Promise.all([luego(i * 5, () => apartadoSoltar(T, n, 'danado', '', [])), apartadoAccionPanel(T, n, { que: 'recogio', codigo: k })]);
      e = await est(n); p = await pago(n); ok(x.ok !== y.ok && (x.ok ? e.st === 'cancelled' && p.st === 'released' : e.st === 'done' && p.st === 'captured' && p.ref === 0), `soltar contra «Lo recogió»: gana ${x.ok ? 'soltar, y no se cobra' : 'la entrega, y se cobra'}`, [x, y, e, p]);
    }
    const n0 = await pagado(); await panel(n0, { que: 'tengo' }); const k0 = (await q1(`select dc.cliente as k from delivery_codes dc join operations o on o.id = dc.operation_id where o.number = $1`, [n0])).k; await panel(n0, { que: 'recogio', codigo: k0 });
    r = await soltar(n0, 'danado'); p = await pago(n0); ok(!r.ok && (await est(n0)).st === 'done' && p.st === 'captured' && p.ref === 0, 'ya entregado no se suelta ni se devuelve', [r, p]);
    for (let i = 0; i < 3; i++) {
      const n = await pedir(CAMISA, { envio: { pm: PM, dir: DIR }, visto: await cuenta(CAMISA, 'envio', DIR) }); await panel(n, { que: 'tengo' }); await P.sesion(duena);
      const [x, y] = await Promise.all([luego(i * 12, () => apartadoSoltar(T, n, 'danado', '', [])), apartadoAccionPanel(T, n, { que: 'enviado', track: null })]); p = await pago(n); e = await est(n);
      ok(x.ok !== y.ok && (x.ok ? p.st === 'released' && e.st === 'cancelled' : p.st === 'captured' && p.ref === 0 && e.st === 'confirmed'), `soltar contra «Enviado»: gana ${x.ok ? 'soltar' : 'el envío'}`, [x, y, p, e]); if (y.ok) await panel(n, { que: 'entregado' });
    }
    s0 = await hay(CAMISA); const n2 = await pagado(); await panel(n2, { que: 'tengo' }); await P.sesion(duena); const T3 = await Promise.all([1, 2, 3].map(() => apartadoSoltar(T, n2, 'cliente_pidio', '', []))); p = await pago(n2);
    ok(T3.filter((z) => z.ok).length === 1 && p.st === 'released' && (await hay(CAMISA)) === s0 && (await aviso(n2, 'merc_cx_neg')).n === 1, 'tres toques: una vez, la unidad vuelve una vez y un aviso', [T3, p]);
    const S = cargarSoltar(), cx = cargarApp('apps/web/lib/apartados.ts', { 'apps/web/lib/db.ts': P.D });
    s0 = await hay(CAMISA); const n3 = await pagado(); await panel(n3, { que: 'tengo' }); const [x3, y3] = await Promise.all([S.soltarApartadoNegocio({ negocio: T, userId: duena, cobros: true, numero: n3, motivo: 'cliente_pidio' }), cx.apartadoCliente(C, n3, { que: 'cancelar' })]);
    ok(x3.ok !== y3.ok && (await hay(CAMISA)) === s0 && (await pago(n3)).st === 'released', 'soltar contra «Cancelar» del cliente: uno solo, y la unidad vuelve una vez', [x3, y3]);
    const L = cargarApp('apps/web/lib/layaway.ts', { 'apps/web/lib/db.ts': P.D });
    for (let i = 0; i < 4; i++) { const n = await conPlan(), q = await cuotaVista(n); const [x, y] = await Promise.all([luego(i * 12, () => S.soltarApartadoNegocio({ negocio: T, userId: duena, cobros: true, numero: n, motivo: 'cliente_pidio' })), L.pagarCuota(C, n, PM, q)]);
      if (!x.ok) { ok(/cobrando un pago/.test(x.msg.es), 'mientras se cobra una cuota, espera', x); r = await soltar(n, 'cliente_pidio'); ok(r.ok, 'y cobrada la cuota, se suelta', r); }
      await APT.repararApartados(T); p = await plan(n); ok(p.st === 'cancelled' && p.queda === 0 && p.ret === 0 && p.dev === (y.ok ? 5400 : 1800), `soltar contra pagar la cuota (${y.ok ? 'la cuota entró' : 'la cuota no entró'}): no queda nada cobrado ni retenido`, [x, y, p]); }

    console.log('6 · El proceso cae después de guardar');
    const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': P.D });
    const real = cargarApp('apps/web/lib/cobros.ts', { 'apps/web/lib/db.ts': P.D }), cae = async () => { throw new Error('el proceso cayó'); };
    const M = cargarSoltar({ 'apps/web/lib/cobros.ts': { ...real, devolverPago: cae, soltarRetencion: cae }, 'apps/web/lib/layaway.ts': { ...L, reembolsarPlan: cae } });
    const DS = cargarApp('apps/web/lib/devolucion-sola.ts', { 'apps/web/lib/db.ts': P.D }), deuda = async (n) => q1(`select d.status as st, d.told_at is not null as dicho from refund_dues d join operations o on o.id = d.operation_id where o.number = $1`, [n]);
    // S-82 · Con su deuda escrita, quien la termina es el barrido de las deudas (uno solo): el de los apartados no la toca.
    const yaToca = (n) => db.query(`update refund_dues d set created_at = now() - interval '5 minutes', next_at = now() from operations o where o.id = d.operation_id and o.number = $1 and d.status <> 'done'`, [n]);
    const m1 = await pagado(); await panel(m1, { que: 'tengo' }); await M.soltarApartadoNegocio({ negocio: T, userId: duena, cobros: true, numero: m1, motivo: 'danado' }).catch(() => 0);
    ok((await est(m1)).st === 'cancelled' && (await pago(m1)).st === 'held', 'quedó soltado con la tarjeta todavía retenida'); await yaToca(m1); await Promise.all([APT.repararApartados(T), DS.barrerDeudas(m1)]); ok((await pago(m1)).st === 'released', 'el barrido la suelta');
    const m2 = await conPlan(); await M.soltarApartadoNegocio({ negocio: T, userId: duena, cobros: true, numero: m2, motivo: 'danado' }).catch(() => 0); ok((await plan(m2)).queda === 1800, 'el plan quedó soltado sin devolver');
    await db.query(`update refund_dues d set created_at = now() - interval '5 minutes', next_at = now() from operations o where o.id = d.operation_id and o.number = any($1::text[])`, [[m1, m2]]);
    await Promise.all([APT.repararApartados(T), DS.barrerDeudas(m2), DS.barrerDeudas(m2)]); await DS.barrerDeudas(m1); await db.query(`update refund_dues set next_at = now() where status <> 'done' and operation_id = (select id from operations where number = $1)`, [m2]); await DS.barrerDeudas(m2);
    p = await plan(m2); ok(p.queda === 0 && p.dev === 1800, 'los barridos (el del plan y el de las deudas, a la vez) devuelven el abono una vez', p); ok((await deuda(m1)).st === 'done' && (await deuda(m2)).st === 'done', 'y las dos deudas quedan cerradas', [await deuda(m1), await deuda(m2)]);

    const mudo = cargarSoltar({ 'apps/web/lib/avisos.ts': { avisar: cae, avisarNegocio: cae } }), callado = async (n) => (await aviso(n, 'merc_cx_neg')).n, viejo = (n) => db.query(`update refund_dues d set created_at = now() - interval '5 minutes', next_at = now() from operations o where o.id = d.operation_id and o.number = $1`, [n]);
    const mc = await pedir(CAMISA, {}); await panel(mc, { que: 'tengo' }); const mp = await conPlan(); await panel(mp, { que: 'pagoTienda', cuota: await cuota(mp) });
    for (const n of [mc, mp]) { r = await mudo.soltarApartadoNegocio({ negocio: T, userId: duena, cobros: true, numero: n, motivo: 'danado' }); ok(r.ok && (await callado(n)) === 0, 'soltado, pero el aviso no salió', r); await viejo(n); await Promise.all([S.barrerSoltados(n), S.barrerSoltados(n)]); await DS.barrerDeudas(n); }
    ok((await callado(mc)) === 1 && /No se le había cobrado|No se cobró/.test((await aviso(mc, 'merc_cx_neg')).b), `el barrido lo manda una vez, aunque no hubiera dinero: «${(await aviso(mc, 'merc_cx_neg')).b}»`);
    ok((await callado(mp)) === 1 && /que pagaste allí/.test((await aviso(mp, 'merc_cx_neg')).b) && (await aviso(mp, 'dev_sola')).n === 0, `y el del plan dice lo pagado en la tienda, sin otro aviso encima: «${(await aviso(mp, 'merc_cx_neg')).b}»`);
    av = await aviso(m1, 'merc_cx_neg'); ok(av.n === 1 && /todavía no se soltó/.test(av.b), `y el cliente lo supo igual: «${av.b}»`, av);
    ok(/va en camino/.test((await aviso(m2, 'merc_cx_neg')).b), 'el del plan también, sin decir que ya volvió');
    // Una cuota que quedó retenida (el banco no dejó cobrarla): al soltar el plan se suelta, nunca se cobra; y la de un plan cancelado por otro camino, en el barrido.
    const noCobra = cargarApp('apps/web/lib/layaway.ts', { 'apps/web/lib/db.ts': P.D, 'apps/web/lib/pagos/pasarela.ts': { ...PAS, pasarela: { ...PAS.pasarela, cobrar: async () => ({ ok: false, codigo: 'card_declined' }) } }, 'apps/web/lib/cobros.ts': real });
    for (const barrido of [false, true]) {
      const n = await conPlan(); r = await noCobra.pagarCuota(C, n, PM, await cuotaVista(n)); p = await plan(n); ok(!r.ok && p.ret === 1, 'el banco no deja cobrar la cuota: queda retenida', [r, p]);
      if (barrido) { r = await L.cancelarPlan({ numero: n, userId: C, visto: 1e6 }, 'user', C); ok(r.ok && (await plan(n)).ret === 1, 'cancelado al momento, sigue retenida (puede estar pagándose)', r); }
      await db.query(`update payments p set held_at = now() - interval '11 minutes' from operations o where o.id = p.operation_id and o.number = $1 and p.status = 'held'`, [n]);
      if (barrido) { await yaToca(n); await Promise.all([APT.repararApartados(T), DS.barrerDeudas(n)]); await yaToca(n); await DS.barrerDeudas(n); /* con cargo, primero se suelta la cuota y a la vuelta siguiente vuelve lo abonado */ } else { r = await soltar(n, 'danado'); ok(r.ok, 'pasados unos minutos se puede soltar', r); }
      p = await plan(n); const cobradas = (await q1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.kind = 'balance' and p.captured_at is not null`, [n])).n;
      ok(p.ret === 0 && cobradas === 0 && p.queda === (barrido ? p.cargo : 0), `${barrido ? 'el barrido' : 'soltar'} suelta la cuota y no la cobra`, [p, cobradas]);
    }

    console.log('7 · D4: con un cambio propuesto, el abono sigue retenido');
    const h = await pedir(VAJILLA, { plan: { pm: PM, acepto: true } }); await db.query(`update operations set status = 'change_proposed' where number = $1`, [h]); await APT.repararApartados(T);
    ok((await plan(h)).ret === 1, 'la reparación no lo suelta'); await P.sesion(C); r = await apartadoAccion(h, 'cancelar', 1e6); ok(r.ok, 'la persona lo cancela', r);

    console.log('8 · El equipo de To\'Latino');
    const eq = async (num, motivo, quien = equipo, texto = '') => { await P.sesion(quien); return pedidoCancelarEquipo(num, motivo, texto); };
    s0 = await hay(CAMISA); const q = await pagado(); await panel(q, { que: 'tengo' });
    r = await eq(q, 'error', otroEquipo); ok(!r.ok && (await pago(q)).st === 'held', 'el equipo de otra ciudad, no', r); r = await eq(q, 'error', C); ok(!r.ok, 'quien no es del equipo, no', r);
    r = await eq(q, 'sin_reparto'); ok(!r.ok && (await est(q)).st === 'confirmed', 'un motivo que no es de apartados, no', r);
    r = await eq(q, 'error'); e = await est(q); ok(r.ok && e.por === 'admin' && (await pago(q)).st === 'released' && (await hay(CAMISA)) === s0, `sí: «${r.mensaje}»`, [r, e]);
    ok((await aviso(q, 'cx_equipo')).n === 1 && (await aviso(q, 'biz_cx_equipo', duena)).n === 1, 'lo saben el cliente y la tienda');
    ok((await q1(`select count(*)::int as n from audit_entries a join operations o on o.id::text = a.target_id where o.number = $1 and a.action = 'apartado.soltar_equipo'`, [q])).n === 1, 'queda en la auditoría');
    const own = await P.persona('Propia'); await db.query(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'finanzas', '{hzl}')`, [own]); await db.query(`insert into staff_mfa_pruebas (phone, note) select phone, 'tie0-soltar' from users where id = $1::uuid on conflict do nothing`, [own]);
    const q2 = await pagado(); await panel(q2, { que: 'tengo' }); await db.query(`update operations set user_id = $2::uuid where number = $1`, [q2, own]); r = await eq(q2, 'error', own); ok(!r.ok && (await est(q2)).st === 'confirmed', 'nadie del equipo suelta lo suyo', r);
    await db.query(`update operations set user_id = $2::uuid where number = $1`, [q2, C]); await db.query(`update staff_members set status = 'removed' where user_id = $1::uuid`, [own]); r = await soltar(q2, 'danado'); ok(r.ok, 'la tienda sí', r);

    console.log('9 · Lo que no le toca');
    await P.sesion(duena); await encargoGuardarItem(T, PLACA, { on: true, lead: 2, pack: 1, min: 1, campos: [] }); await encargoGuardarAjustes(T, { cupoDia: 50, diasMax: 30, efectivo: false });
    const F = await fechasApartado(T, [{ item: PLACA, qty: 1 }]), dia = F.dias.find((x) => x.horas.length), f = await pedir(PLACA, { encargo: { fecha: dia.fecha, hora: dia.horas[0] }, pago: { pm: PM }, visto: await cuenta(PLACA, 'encargo') }); await panel(f, { que: 'tengo' });
    r = await soltar(f, 'danado'); ok(!r.ok && /encargo/.test(r.mensaje.es) && (await pago(f)).st === 'captured' && (await pago(f)).ref === 0, 'un encargo con fecha tiene su propio «Cancelar»', r);
    const otra = await P.persona('Otra'), T2 = (await P.negocio('NEG-TIENDA', otra)).id, z = await pagado(); await panel(z, { que: 'tengo' }); r = await soltar(z, 'danado', { quien: otra, negocio: T2 }); ok(!r.ok && (await est(z)).st === 'confirmed', 'el apartado de otra tienda no existe para ti', r);
    r = await soltar(z, 'danado', { quien: otra }); ok(!r.ok && (await est(z)).st === 'confirmed', 'ni entrando por la suya', r); for (const malo of ["A-1'", 'M-12', '', 'A-']) { r = await soltar(malo, 'danado'); ok(!r.ok, `«${malo}»: no`, r); }
    await soltar(z, 'cliente_pidio'); await db.query(`update businesses set status = 'suspended' where id = $1`, [T2]);
    const N = await cargarApp('apps/web/lib/admin-negocio-oper.ts', { 'apps/web/lib/db.ts': P.D }).cancelacionesNegocio(T);
    ok(N.cancelados > 0 && N.cancelados < N.aceptados && N.filas.some((x) => x.k === 'hold' && x.m.es === 'Se dañó'), `cuentan en su tasa del Super Admin: ${N.cancelados} de ${N.aceptados}`, N);
  } catch (x) { fallas++; console.log('  ✗ excepción:', (x && x.stack) || x); }
  finally {
    await db.query(`delete from staff_mfa_pruebas where note = 'tie0-soltar'`).catch(() => undefined);
    await db.query(`update staff_members set status = 'removed' where user_id = any($1::uuid[])`, [[equipo, otroEquipo].filter(Boolean)]).catch((x) => console.log('  (equipo:', x.message, ')'));
    if (T) await db.query(`update businesses set status = 'suspended' where id = $1`, [T]).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} tie0-soltar: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
