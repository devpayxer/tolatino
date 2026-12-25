// TIE-0 (docs/diseno/plan/tiendas-completa.md, decisión FL) · Super Admin › Transacciones › «Devolver» en un apartado, con la acción REAL (devolverTx), su sesión y
// sus permisos de verdad (pruebas/lib/panel-acciones.cjs) contra la base y el simulador de pagos. Antes contestaba «Ese pedido no existe» a todo A-. Cada camino con dinero:
//   retenido (no se devuelve lo que no se ha cobrado) · pagado y recogido · enviado · encargo cobrado y después cancelado por la tienda (vuelve el resto, nunca más) ·
//   plan de pagos (no por monto: lo dice) · sin cobro en la app · parte y luego de más · dos a la vez y el mismo toque dos veces · quién no puede.
// Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/tie0-devolver.cjs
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
  const P = panelAcciones(); let T = null, equipo = null, otroEquipo = null;
  try {
    const APT = cargarApp('apps/web/lib/apartados.ts', { 'apps/web/lib/db.ts': P.D });
    const { devolverTx } = P.accion('app/admin/acciones-tx'), { mandarApartado, verCuenta, fechasApartado } = P.accion('app/(app)/n/[id]/apartar/acciones');
    const { apartadoAccionPanel } = P.accion('app/panel/acciones-apartados'), { encargoGuardarItem, encargoGuardarAjustes } = P.accion('app/panel/acciones-encargos'), { apartadoAccion } = P.accion('app/(app)/apartado/[num]/acciones');
    ok((await P.q1(`select current_user as u`)).u === 'tolatino_app', 'corre con el rol de la app');
    // ── Su tienda, su gente y su equipo ──
    const duena = await P.persona('Dueña'); T = (await P.negocio('NEG-TIENDA', duena)).id;
    await db.query(`update businesses set modules_on = '{shop,pedidos}' where id = $1`, [T]);
    await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d on conflict do nothing`, [T]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [T, `acct_sim_${T}`]);
    await db.query(`insert into delivery_settings (business_id, pickup, delivery, ship, ship_fee_cents, ship_free_over_cents, ship_days, pay_card) values ($1, true, false, true, 500, 0, '3-5', true) on conflict (business_id) do update set ship = true, ship_fee_cents = 500, pay_card = true`, [T]);
    await db.query(`insert into retail_settings (business_id, layaway, lay_down_pct, lay_payments, lay_every_days, lay_cancel_pct) values ($1, true, 20, 2, 14, 10)`, [T]);
    const art = async (es, cents, k = null) => (await q1(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, stock_left, shop_kind) values ($1, 'shop', $2::jsonb, '{"es":"","en":""}', $3, 0, true, 'live', 'none', 0, $4) returning id::text`, [T, JSON.stringify({ es, en: es }), cents, k])).id;
    const CAMISA = await art('Camisa', 2000), PLACA = await art('Placa', 3000), VAJILLA = await art('Vajilla', 9000, 'plan');
    const C = await P.persona('Clara'), PM = `pm_sim_visa_4242_${crypto.randomBytes(4).toString('hex')}`;
    await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', true, true, 'active')`, [C, PM]);
    const DIR = (await q1(`insert into user_addresses (user_id, label, street, zip, city_id, state) values ($1, 'casa', '12 W Broad St', '18201', 'hzl', 'PA') returning id::text`, [C])).id;
    const deEquipo = async (rol, ciudades) => { const u = await P.persona('Equipo'); await db.query(`insert into staff_members (user_id, role, cities) values ($1::uuid, $2, $3::text[])`, [u, rol, ciudades]);
      await db.query(`insert into staff_mfa_pruebas (phone, note) select phone, 'tie0-devolver' from users where id = $1::uuid on conflict do nothing`, [u]); return u; }; // el segundo paso, como el equipo de pruebas
    equipo = await deEquipo('finanzas', ['hzl']); otroEquipo = await deEquipo('finanzas', ['alw']);

    const cuando = async () => { const d = [...(await APT.opcionesApartar(T, C)).dias].reverse().find((x) => x.horas.length); return { dia: d.f, hora: d.horas[0] }; };
    const cuenta = async (item, como, dir) => { await P.sesion(C); const v = await verCuenta({ negocio: T, lineas: [{ item, qty: 1, v: null }], como, dir }); return v.total; };
    const pedir = async (item, x) => { await P.sesion(C); const r = await mandarApartado({ negocio: T, lineas: [{ item, qty: 1, v: null }], ...(await cuando()), clave: crypto.randomUUID(), ...x }); if (!r.ok) throw new Error('no se pudo apartar: ' + JSON.stringify(r)); return r.numero; };
    const cuota = async (num) => (await q1(`select min(z.seq)::int as s from layaway_payments z join layaway_plans y on y.id = z.plan_id join operations o on o.id = y.operation_id where o.number = $1 and z.seq >= 1 and z.status in ('due', 'late')`, [num]))?.s; // S-65 · la que se ve en la pantalla
    const panel = async (num, a) => { await P.sesion(duena); const r = await apartadoAccionPanel(T, num, a); if (!r.ok) throw new Error(`panel ${a.que}: ` + JSON.stringify(r)); return r; };
    // Transacciones manda lo ya devuelto que enseña (S-65). Al rehusar, la acción refresca la página: fuera de Next eso no existe.
    const NC = require(require.resolve('next/cache', { paths: [`${process.cwd()}/apps/web`] })); NC.revalidatePath = () => undefined;
    const seVe = async (num) => (await q1(`select coalesce(sum(p.refunded_cents), 0)::int as n from payments p join operations o on o.id = p.operation_id where o.number = $1`, [num])).n;
    const devolver = async (num, monto, clave = crypto.randomUUID(), quien = equipo, visto) => { const v = visto === undefined ? await seVe(num) : visto; await P.sesion(quien); return devolverTx(num, monto, 'La tienda no lo entregó.', clave, v); };
    const pago = (num) => q1(`select p.status as st, p.amount_cents as amt, p.refunded_cents as ref, (select count(*)::int from refunds r where r.payment_id = p.id and r.status = 'done') as devs, (select coalesce(sum(r.amount_cents), 0)::int from refunds r where r.payment_id = p.id and r.status = 'done') as salio
      from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.kind = 'full' order by p.id desc limit 1`, [num]);
    const auditadas = async (num) => (await q1(`select count(*)::int as n from audit_entries a join operations o on o.id::text = a.target_id where o.number = $1 and a.action = 'transacciones.devolver' and a.after ? 'apartado'`, [num])).n;
    // Un pagado en línea ya recogido y cobrado (se entrega con su código).
    await db.query(`update retail_settings set pay_pickup = true where business_id = $1`, [T]);
    const pagado = async () => pedir(CAMISA, { pago: { pm: PM }, visto: await cuenta(CAMISA, 'pagado') });
    const recogido = async () => { const n = await pagado(); await panel(n, { que: 'tengo' }); const k = (await q1(`select dc.cliente as k from delivery_codes dc join operations o on o.id = dc.operation_id where o.number = $1`, [n])).k; await panel(n, { que: 'recogio', codigo: k }); return n; };

    console.log('1 · Lo retenido no se devuelve; lo cobrado, sí');
    const a = await pagado(); let r = await devolver(a, '5');
    ok(!r.ok && /no se pagó con tarjeta/.test(r.mensaje) && (await pago(a)).st === 'held' && (await auditadas(a)) === 0, `retenido: «${r.mensaje}», y su retención sigue`, r);
    const b = await recogido(); r = await devolver(b, '5.00'); let p = await pago(b);
    ok(r.ok && p.st === 'partially_refunded' && p.salio === 500 && p.ref === 500 && (await auditadas(b)) === 1, `pagado y recogido: «${r.mensaje}», en el libro y en la auditoría`, [r, p]);
    ok((await q1(`select count(*)::int as n from notifications where ref_id = $1 and user_id = $2::uuid and href = $3`, [b, C, `/apartado/${b}`])).n > 0, 'el cliente lo sabe, con su enlace al apartado');
    { const m = [await devolver(b, '5', undefined, equipo, null), await devolver(b, '4', undefined, equipo, 0)]; ok(m.every((y) => !y.ok && /Actualiza la pantalla antes de devolver|Ya hay una devolución de \$5/.test(y.mensaje)) && (await pago(b)).salio === 500, 'sin lo ya devuelto que se veía, o con el de antes: no sale nada', m); }
    r = await devolver(b, '15.01'); ok(!r.ok && /hasta \$15/.test(r.mensaje) && (await pago(b)).salio === 500, `de más: «${r.mensaje}»`, r);
    r = await devolver(b, '15'); p = await pago(b); ok(r.ok && p.st === 'refunded' && p.salio === 2000, 'el resto: devuelto entero', [r, p]);
    r = await devolver(b, '1'); ok(!r.ok && (await pago(b)).salio === 2000, 'y ya no hay nada más que devolver', r);

    console.log('2 · Dos a la vez');
    const c = await recogido(), dos = await Promise.all([1, 2].map(() => devolver(c, '20'))); p = await pago(c);
    ok(dos.filter((x) => x.ok).length === 1 && p.salio === 2000 && p.devs === 1, 'dos personas devuelven todo a la vez: sale una vez', [dos, p]);
    const d = await recogido(), k = crypto.randomUUID(), mismo = await Promise.all([1, 2, 3].map(() => devolver(d, '5', k))); p = await pago(d);
    ok(mismo.some((x) => x.ok) && p.salio === 500 && p.devs === 1, 'tres toques del mismo botón: $5 una vez', [mismo, p]);

    console.log('3 · Enviado');
    const e = await pedir(CAMISA, { envio: { pm: PM, dir: DIR }, visto: await cuenta(CAMISA, 'envio', DIR) }); await panel(e, { que: 'tengo' });
    r = await devolver(e, '5'); ok(!r.ok && (await pago(e)).st === 'held', 'antes de enviarlo está retenido: no', r);
    await panel(e, { que: 'enviado', track: null }); r = await devolver(e, '7.50'); p = await pago(e);
    ok(r.ok && p.amt === 2500 && p.salio === 750, 'enviado y cobrado, con su envío: sí', [r, p]);

    console.log('4 · Encargo');
    await P.sesion(duena); await encargoGuardarItem(T, PLACA, { on: true, lead: 2, pack: 1, min: 1, campos: [] }); await encargoGuardarAjustes(T, { cupoDia: 50, diasMax: 30, efectivo: false });
    const F = await fechasApartado(T, [{ item: PLACA, qty: 1 }]), dia = F.dias.find((x) => x.horas.length), enc = { encargo: { fecha: dia.fecha, hora: dia.horas[0] }, pago: { pm: PM }, visto: await cuenta(PLACA, 'encargo') };
    const f = await pedir(PLACA, enc); await panel(f, { que: 'tengo' }); r = await devolver(f, '10'); p = await pago(f);
    ok(r.ok && p.salio === 1000, 'confirmado y cobrado, antes de su día: una parte', [r, p]);
    await panel(f, { que: 'cancelarEncargo', motivo: 'otro', texto: 'Se rompió' }); p = await pago(f);
    ok(p.st === 'refunded' && p.salio === p.amt && p.devs === 2, 'si después la tienda lo cancela, vuelve solo lo que faltaba', p);
    r = await devolver(f, '1'); ok(!r.ok && (await pago(f)).salio === p.amt, 'y nada más', r);

    console.log('5 · Plan de pagos y sin cobro');
    const g = await pedir(VAJILLA, { plan: { pm: PM, acepto: true, visto: { abono: 1800, cuota: 3600, regla: { pct: 20, n: 2, cada: 14, cargo: 10 } } }, visto: 9000 }); await panel(g, { que: 'tengo' });
    const dep = () => q1(`select sum(p.amount_cents)::int as amt, sum(p.refunded_cents)::int as ref, count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.status = 'captured'`, [g]);
    r = await devolver(g, '5'); let dp = await dep(); ok(!r.ok && /plan de pagos/.test(r.mensaje) && dp.amt === 1800 && dp.ref === 0, `con su abono cobrado: «${r.mensaje}»`, [r, dp]);
    await panel(g, { que: 'pagoTienda', cuota: await cuota(g) }); r = await devolver(g, '5'); ok(!r.ok && /plan de pagos/.test(r.mensaje) && (await dep()).ref === 0, 'con una cuota más, igual', r);
    await P.sesion(C); ok((await apartadoAccion(a, 'cancelar')).ok && (await pago(a)).st === 'released', 'el retenido del principio, al cancelarlo, se suelta entero');
    const h = await pedir(CAMISA, { visto: 2000 }); r = await devolver(h, '5'); ok(!r.ok && /no se pagó con tarjeta/.test(r.mensaje), 'uno que se paga en la caja no tiene nada que devolver', r);

    await P.sesion(C); await apartadoAccion(h, 'cancelar'); // solo caben 3 abiertos por tienda
    console.log('6 · Con una disputa del banco');
    const j = await recogido(), dp1 = await q1(`select p.id::text, p.amount_cents as amt from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.kind = 'full'`, [j]);
    const { simularDisputa } = cargarApp('apps/web/lib/disputas.ts', { 'apps/web/lib/db.ts': P.D }); const sd = await simularDisputa(dp1.id, 'product_not_received');
    r = await devolver(j, '5'); ok(sd.ok && !r.ok && /disputa/.test(r.mensaje) && (await pago(j)).salio === 0, `abierta: «${r.mensaje}»`, [sd, r]);
    await db.query(`update disputes set status = 'won' where payment_id = $1::bigint`, [dp1.id]); r = await devolver(j, '5'); ok(r.ok && (await pago(j)).salio === 500, 'ganada: ya se puede', r);

    console.log('7 · Quién');
    r = await devolver(c, '1', undefined, otroEquipo); ok(!r.ok && (await pago(c)).salio === 2000, 'el equipo de otra ciudad, no', r);
    r = await devolver(d, '1', undefined, C); ok(!r.ok && (await pago(d)).salio === 500, 'quien no es del equipo, no', r);
    for (const malo of ['a-9510', 'AA-9510', 'A-', "A-1'", 'Z-9510']) { r = await devolver(malo, '1'); ok(!r.ok && r.mensaje === 'Ese pedido no existe.', `«${malo}»: no existe`, r); }
  } catch (x) { fallas++; console.log('  ✗ excepción:', (x && x.stack) || x); }
  finally {
    await db.query(`delete from staff_mfa_pruebas where note = 'tie0-devolver'`).catch(() => undefined);
    await db.query(`update staff_members set status = 'removed' where user_id = any($1::uuid[])`, [[equipo, otroEquipo].filter(Boolean)]).catch((x) => console.log('  (equipo:', x.message, ')'));
    if (T) await db.query(`update businesses set status = 'suspended' where id = $1`, [T]).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} tie0-devolver: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
