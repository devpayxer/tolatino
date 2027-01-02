// DoorDash recoge y no entrega: el equipo decide (docs/diseno/plan/doordash-culpas.md; migración 0858). Cada regla del plan es una prueba, con los archivos REALES (drive-staff,
// drive-dinero, drive-despacho, cobros, la pasarela simulada) contra la base de la corrida. Crea sus negocios, sus personas y sus pedidos.
// Uso: node pruebas/e2e/c6-culpas-base.cjs   (sin servidor)
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const SIMPROV = require('../../scripts/proveedores-sim/sim.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const hex = () => crypto.randomBytes(6).toString('hex');
const RUN = hex().slice(0, 8), CIU = 'hzl', OTRA = 'alw';
const PUERTO = ENT.P.provDoordash;
process.env.TOLATINO_ENTORNO = 'pruebas';
process.env.DOORDASH_API_BASE = `http://127.0.0.1:${PUERTO}`;
delete process.env.TOLATINO_DRIVE_SIMULADOR;
const DEV = crypto.randomUUID(), KID = crypto.randomUUID(), SEC = crypto.randomBytes(32).toString('base64url'), WH = crypto.randomBytes(36).toString('base64url');
process.env.DOORDASH_DEVELOPER_ID = DEV; process.env.DOORDASH_KEY_ID = KID; process.env.DOORDASH_SIGNING_SECRET = SEC; process.env.DOORDASH_WEBHOOK_AUTH = WH;
process.env.DOORDASH_LLAVES_MODO = 'sandbox';

const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows;
const q1 = async (s, v = []) => (await q(s, v))[0];
const pista = async (f) => { try { await f(); return null; } catch (e) { return e.hint || e.code || String(e.message).slice(0, 80); } };
const enTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };
// La auditoría de verdad (la tabla real), no un doble: lo que las puertas anotan se lee de ahí.
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);

class ErrorStripe extends Error {}
const P = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisados = [];
const avisos = { avisar: async (u, t) => { avisados.push(t); return true; }, avisarMuchos: async () => undefined, avisarNegocio: async (_b, t) => { avisados.push(t); return true; },
  avisarPedido: async (_n, t) => { avisados.push(t); }, avisarEntregado: async () => { avisados.push('entregado'); } };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {} });
const DR = cargar('apps/web/lib/drive-dinero.ts', { './db': D, './cobros': cobros, './dinero-alertas': alertas, './pagos/pasarela': { pasarela: P }, './admin': { auditar } });
const K = cargar('apps/web/lib/drive-dinero-calculo.ts');
const TOP = cargar('apps/web/lib/topes.ts', { './db': D, './cifrado': { huella: (s) => crypto.createHash('sha256').update(String(s)).digest('hex') } });
const DP = cargar('apps/web/lib/drive-proveedor.ts', { './db': D, './topes': TOP, './entorno': { ENTORNO: 'pruebas' } });
const RC = cargar('apps/web/lib/reparto-comun.ts');
const liquidados = [], MERC = { entregadoPorDoorDash: async () => false, devueltoPorDoorDash: async () => false, repararMercado: async (b) => { liquidados.push(b); }, vistaMercado: async () => null };
const depsDD = { './zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }), './pedido-sin-cobro': require('../lib/sin-cobro-real.cjs')(D, P), './db': D, './drive-dinero': DR, './drive-dinero-calculo': K, './drive-proveedor': DP, './reparto-comun': RC, './avisos': avisos,
  './cobros': cobros, './dinero-alertas': alertas, './drive-firmas': { barridoFirmasDrive: async () => 0 }, './mercado': MERC, './correo/recibos': { reciboPedido: async () => undefined } };
const DD = cargar('apps/web/lib/drive-despacho.ts', depsDD);
const ST = cargar('apps/web/lib/drive-staff.ts', { './admin': { auditar }, './db': D, './drive-despacho': DD, './drive-dinero': DR, './mercado': MERC });

const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
async function negocio(sufijo, o = {}) {
  const id = `dculpa-${RUN}-${sufijo}`;
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address, works_from_home) values ($1, $2, $3, $4, 'active', '{pedidos}', '+15705550142', '12 N Wyoming St, Hazleton PA 18201', $5)`,
    [id, o.city ?? CIU, o.cat ?? 'NEG-FOOD', o.nombre ?? `Prueba culpas ${sufijo} ${RUN}`, !!o.casa]);
  const acct = `acct_sim_culpa${RUN}${sufijo}`.replace(/[^A-Za-z0-9_]/g, '');
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, acct]);
  await q(`insert into delivery_settings (business_id, auto_offer) values ($1, false) on conflict (business_id) do nothing`, [id]);
  return { id, acct, city: o.city ?? CIU };
}
async function regla(biz, u, o = {}) {
  const x = await DR.guardarReglaDrive(biz, u, { modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800, ...o }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [biz])).id);
  if (!x.ok) throw new Error('regla: ' + x.msg.es);
}
const SUB = 2119, TAX = 127, TIP = 300, PM = 'pm_sim_visa_4242';
async function pedido(B, u, o = {}) {
  const v = await q1(`select v.regla_id::text as regla, (margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1, true)).* from margen_vigente($2) v`, [SUB, B.city]);
  const R = await DR.reglaDriveDe(db, B.id, B.city);
  const envio = R ? K.cargoDrive(R, SUB) : 300;
  const total = SUB + TAX + envio + TIP + v.servicio + v.pequeno;
  const num = String(1e11 + crypto.randomInt(0, 8e11));
  const addr = (await q1(`insert into user_addresses (user_id, label, street, zip, city_id) values ($1, 'casa', '450 Alter St', $2, $3) returning id::text`, [u, '18201', B.city])).id;
  const op = await enTx(async (c) => {
    const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test,
                                 delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id, details, confirmed_at)
                               values ($1, 'order', $2, $3, $4, 'confirmed', 'accepted', 'delivery', $5, $6, $7, 'app', $8, true, $9, $10, 0, $11, $12, $13::bigint, $14::jsonb, now()) returning id::text`,
      [num, B.city, B.id, u, SUB, TAX, total, crypto.randomUUID(), envio, TIP, v.servicio, v.pequeno, v.regla, JSON.stringify({ to: { label: 'Casa', street: '450 Alter St', apt: null, zip: '18201', mi: 1.2, addressId: addr }, drop: { drop: 'mano', at: [], note: 'Tocar el timbre' } })])).rows[0].id;
    if (R) await DR.congelarDrive(c, id, R);
    return id;
  });
  const ret = await D.tx((c) => cobros.retenerPedido({ negocio: B.id, cuenta: B.acct, clave: crypto.randomUUID(), total, subtotal: SUB, pm: PM, userId: u, numero: num, regla: v.regla, cargos: v.servicio + v.pequeno }, c));
  if (!ret.ok) throw new Error('retener: ' + ret.codigo);
  await D.tx((c) => cobros.registrarRetencion(c, { opId: op, userId: u, negocio: B.id, city: B.city, total, comision: ret.comision, servicio: ret.servicio, r: ret, pm: PM }));
  const cob = await cobros.cobrarOperacion(op);
  if (!cob?.ok) throw new Error('cobrar');
  return { op, num, total };
}
const entrega = async (op) => (await q(`select id::text, status, external_delivery_id as ext, support_at is not null as soporte, support_reason as motivo, attempt from drive_deliveries where operation_id = $1::bigint order by drive_deliveries.id`, [op]));
const auditoria = async (accion, id) => (await q(`select reason, before, after from audit_entries where action = $1 and target_id = $2 order by audit_entries.id desc limit 1`, [accion, String(id)]))[0] ?? null;
const devuelto = async (op) => Number((await q1(`select coalesce(sum(r.amount_cents), 0) as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint and r.status = 'done'`, [op])).n);
const estado = async (op) => q1(`select status, status_detail as det, stage from operations where id = $1::bigint`, [op]);
const cierre = async (e) => q(`select closing, customer_refund_cents as dev, keep_transfer as conserva from drive_closures where delivery_id = $1::bigint`, [e]);
const recobro = async (op) => Number((await q1(`select coalesce(sum(amount_cents), 0) as n from drive_recoveries where operation_id = $1::bigint and kind in ('reverse', 'carry')`, [op])).n);
const absorbido = async (e) => Number((await q1(`select coalesce(sum(amount_cents), 0) as n from drive_ledger where delivery_id = $1::bigint and kind = 'absorbed'`, [e])).n);
let SIM, B, u;
/* Un pedido que DoorDash recogió y canceló: queda en soporte. */
async function recogido(o = {}) {
  const p = await pedido(o.B ?? B, o.u ?? u);
  const m = await DD.mandarDrive(p.op, 'siempre');
  if (!m.ok) throw new Error('mandar: ' + JSON.stringify(m));
  const e = (await entrega(p.op))[0];
  SIM.avanzarDd(e.ext, 'picked_up'); await DD.sincronizarDrive(e.id, 'api');
  if (o.hasta === 'entregado') { SIM.avanzarDd(e.ext, 'delivered'); await DD.sincronizarDrive(e.id, 'api'); }
  else if (o.hasta !== 'recogido') { SIM.avanzarDd(e.ext, 'cancelled', { motivo: 'dasher_cancelled' }); await DD.sincronizarDrive(e.id, 'api'); }
  return { ...p, e: e.id };
}
const abrir = async () => { SIM = await SIMPROV.iniciar({ doordash: PUERTO }); SIM.aceptar('doordash', KID, { secreto: SEC, developer: DEV }); };
async function main() {
  await abrir();
  const f0 = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive'`);
  try {
    await q(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array[$1]::text[])) where key = 'reparto.drive'`, [CIU]);
    const mk = async (rol) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Culpas') returning id::text`, [await telNuevo(), rol])).id;
    u = await mk('Cliente'); const adm = await mk('Equipo'), otra = await mk('Otra');
    const S = { id: adm, role: 'admin', cities: [], ciudadesRol: [], puede: () => true }, S2 = { ...S, id: otra };
    B = await negocio('a'); await regla(B, adm, { modo: 'always' }).catch(async () => regla(B.id, adm, { modo: 'always' }));
    const cerrar = async (s, e, c, m = 'Lo confirmó soporte de DoorDash', visto) => ST.cerrarDriveStaff(s, { entrega: e, cierre: c, visto: visto === undefined ? (await ST.previaCulpaStaff(S, { entrega: e }))[c] ?? null : visto, motivo: m });
    const COSTO = async (e) => { const d = await q1(`select fee_cents + tax_cents + tip_cents as n from drive_deliveries where id = $1::bigint`, [e]); return Number(d.n); };

    console.log('0 · Recogido y cancelado: nunca sale otro viaje solo, aunque se pierda la lectura de «recogió»');
    const caso = async (que, f) => {
      const p = await pedido(B, u), m = await DD.mandarDrive(p.op, 'siempre'); if (!m.ok) throw new Error('mandar: ' + JSON.stringify(m));
      const e = (await entrega(p.op))[0]; await f(e);
      SIM.avanzarDd(e.ext, 'cancelled', { motivo: 'dasher_cancelled', ...(que === 'hora' ? { recogio: new Date().toISOString() } : {}) }); await DD.sincronizarDrive(e.id, 'api');
      const antes = (await entrega(p.op)).length; const otra = await DD.mandarDrive(p.op, 'nadie_acepta');
      const d = await q1(`select support_at is not null as soporte, picked_up_at is not null as rec from drive_deliveries where id = $1::bigint`, [e.id]);
      return { n: antes, otra, d, luego: (await entrega(p.op)).length };
    };
    const firme = (r) => r.n === 1 && r.luego === 1 && !r.otra.ok && r.d.rec && r.d.soporte;
    let r0 = await caso('en camino', async (e) => { SIM.avanzarDd(e.ext, 'enroute_to_dropoff'); await DD.sincronizarDrive(e.id, 'api'); });
    ok(firme(r0), `se leyó «en camino» sin leer «recogió»: al equipo, sin otro viaje (${JSON.stringify(r0.d)})`);
    r0 = await caso('aviso', async (e) => q(`insert into drive_events (city_id, delivery_id, external_delivery_id, event_name, idem_key, source) select city_id, id, external_delivery_id, 'DASHER_PICKED_UP', encode(sha256(convert_to('c6r' || id::text, 'UTF8')), 'hex'), 'webhook' from drive_deliveries where id = $1::bigint`, [e.id]));
    ok(firme(r0), `llegó el aviso de que recogió y al leer ya estaba cancelada: igual (${JSON.stringify(r0.d)})`);
    r0 = await caso('hora', async () => undefined);
    ok(firme(r0), `solo la hora de recogida que da DoorDash: igual (${JSON.stringify(r0.d)})`);
    r0 = await caso('nada', async () => undefined);
    ok(!r0.d.rec && !r0.d.soporte && r0.n === 2, `cancelada antes de recoger: sí se pide otro (${r0.n} viajes)`);

    { // El aviso llega DESPUÉS de leer «cancelada» y de pedir otro viaje: queda recogida, el equipo se entera y nadie más la toma.
      const p = await pedido(B, u); await DD.mandarDrive(p.op, 'siempre'); const e = (await entrega(p.op))[0];
      SIM.avanzarDd(e.ext, 'cancelled', { motivo: 'dasher_cancelled' }); await DD.sincronizarDrive(e.id, 'api');
      await q(`insert into drive_events (city_id, delivery_id, external_delivery_id, event_name, idem_key, source) select city_id, id, external_delivery_id, 'DASHER_PICKED_UP', encode(sha256(convert_to('c6t' || id::text, 'UTF8')), 'hex'), 'webhook' from drive_deliveries where id = $1::bigint`, [e.id]);
      await DD.sincronizarDrive(e.id, 'webhook');
      const d = await q1(`select picked_up_at is not null as rec, exists (select 1 from money_alerts a where a.subject_id = 'drive-recogida-tardia:' || d.id) as alerta from drive_deliveries d where id = $1::bigint`, [e.id]);
      ok(d.rec && d.alerta, `el aviso de recogida que llega tarde cuenta y avisa al equipo (${JSON.stringify(d)})`);
      const R2 = await recogido(), op2 = (await q1(`select operation_id::text as op from drive_deliveries where id = $1::bigint`, [R2.e])).op;
      const drv = (await q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, status, kind) select $1, $2, $3::uuid, 'Propio', phone, 'active', 'fixed' from users where id = $3::uuid returning id::text`, [B.id, B.city, u])).id;
      ok(await pista(() => q(`update operations set driver_id = $2::bigint where id = $1::bigint`, [op2, drv])) === 'drive_vivo' && await DD.driveRecogido(db, op2), 'recogido y cancelado: la base no deja que lo tome el repartidor del negocio');
      await q(`update delivery_drivers set status = 'removed', removed_at = now() where id = $1::bigint`, [drv]);
    }

    console.log('1 · Quién puede');
    const A = await recogido();
    ok(!(await cerrar({ ...S, puede: () => false }, A.e, 'perdido')).ok, 'sin el permiso de dinero, no');
    ok(!(await cerrar({ ...S, ciudadesRol: [OTRA] }, A.e, 'perdido')).ok, 'con la ciudad de otro rol, no');
    ok(/tuyo/.test((await cerrar({ ...S, id: u }, A.e, 'perdido')).msg?.es ?? ''), 'quien hizo el pedido no lo resuelve');
    await q(`insert into business_members (business_id, user_id, display_name, kind, status, panel_access) values ($1, $2, 'Otra', 'owner', 'active', '{all}')`, [B.id, otra]);
    const mio = [await cerrar(S2, A.e, 'perdido'), await ST.creditoDoorDashStaff(S2, { entrega: A.e, centavos: 100, ref: `M-${RUN}`, motivo: 'prueba' }), await ST.devolverCulpaDoorDashStaff(S2, { entrega: A.e, centavos: 100, motivo: 'prueba', idem: `m-${RUN}` })];
    ok(mio.every((r) => !r.ok && /negocio tuyo/.test(r.msg.es)), 'el dueño del negocio no hace ninguna de las tres');
    await q(`update business_members set status = 'removed' where business_id = $1 and user_id = $2`, [B.id, otra]);
    ok(!(await cerrar(S, A.e, 'entregado', 'x prueba', null)).ok && !(await cerrar(S, A.e, 'cancela_tolatino', 'x prueba', null)).ok && !(await cerrar(S, A.e, 'toString', 'x prueba', null)).ok, 'solo dos respuestas: «entregado», «cancelar» u otra cosa no entran');
    ok(!(await cerrar(S, A.e, 'perdido', 'ab')).ok && (await estado(A.op)).status === 'confirmed' && (await cierre(A.e)).length === 0, 'sin motivo, no; y hasta aquí nada cambió');

    console.log('2 · Los montos que vio');
    const v = await ST.previaCulpaStaff(S, { entrega: A.e }), costo = await COSTO(A.e);
    ok(v.ok && v.perdido.cliente === A.total && v.perdido.tolatino === A.total && v.perdido.negocio === costo && v.culpa_cliente.cliente === 0 && v.culpa_cliente.negocio === costo && v.culpa_cliente.tolatino === 0, `antes de confirmar dice quién paga (${JSON.stringify(v)})`);
    const r2 = await cerrar(S, A.e, 'perdido', undefined, { ...v.perdido, cliente: v.perdido.cliente - 1 }), r2b = await cerrar(S, A.e, 'perdido', undefined, null);
    ok(!r2.ok && r2.montos?.cliente === A.total && !r2b.ok && (await estado(A.op)).status === 'confirmed' && (await cierre(A.e)).length === 0, 'con otro monto, o sin él, no se hace nada y enseña el de ahora');

    console.log('3 · DoorDash lo perdió');
    const r3 = await cerrar(S, A.e, 'perdido'), e3 = await estado(A.op), k3 = await cierre(A.e);
    ok(r3.ok && !r3.pendiente && e3.status === 'done' && e3.det === 'dd_perdido' && e3.stage !== 'delivered', `el pedido termina como perdido, nunca «entregado» (${JSON.stringify(e3)})`);
    ok(k3.length === 1 && k3[0].closing === 'lost' && k3[0].conserva && await devuelto(A.op) === A.total && await absorbido(A.e) === A.total && await recobro(A.op) === costo, `el cliente recupera todo, lo pone To'Latino y el negocio paga solo el viaje (${await devuelto(A.op)} de ${A.total}, viaje ${await recobro(A.op)})`);
    ok((await auditoria('drive.decidir', A.e))?.reason === 'Lo confirmó soporte de DoorDash' && (await auditoria('drive.cerrar', A.e)) !== null, 'quedó la auditoría de la decisión y del cierre');
    const r3b = await cerrar(S, A.e, 'perdido', undefined, v.perdido), r3c = await cerrar(S2, A.e, 'culpa_cliente', undefined, v.culpa_cliente);
    ok(r3b.ok && r3b.ya && !r3c.ok && /Otra persona ya lo resolvió/.test(r3c.msg.es) && await devuelto(A.op) === A.total && (await cierre(A.e)).length === 1, 'repetir no devuelve dos veces, y la otra respuesta dice cómo quedó');
    ok(await pista(() => q(`update operations set status_detail = 'dd_cliente' where id = $1::bigint`, [A.op])) === 'dd_decidido', 'la base no deja cambiar lo decidido');

    console.log('4 · Fue por el cliente');
    const C = await recogido(), cC = await COSTO(C.e), r4 = await cerrar(S, C.e, 'culpa_cliente');
    ok(r4.ok && !r4.pendiente && (await estado(C.op)).det === 'dd_cliente' && (await cierre(C.e))[0]?.closing === 'customer_fault' && await devuelto(C.op) === 0 && await recobro(C.op) === cC, `no se devuelve nada y el negocio paga el viaje (${await recobro(C.op)} de ${cC})`);

    console.log('5 · Dos personas a la vez con respuestas distintas');
    for (let i = 0; i < 4; i++) {
      const X = await recogido(), vx = await ST.previaCulpaStaff(S, { entrega: X.e });
      const R = await Promise.all([cerrar(S, X.e, 'perdido', undefined, vx.perdido), cerrar(S2, X.e, 'culpa_cliente', undefined, vx.culpa_cliente)]);
      const g = R[0].ok ? 'perdido' : 'culpa_cliente', kx = await cierre(X.e), ex = await estado(X.op);
      ok(R.filter((r) => r.ok).length === 1 && kx.length === 1 && kx[0].closing === (g === 'perdido' ? 'lost' : 'customer_fault') && ex.det === (g === 'perdido' ? 'dd_perdido' : 'dd_cliente') && await devuelto(X.op) === (g === 'perdido' ? X.total : 0), `gana una sola (${g}) y el dinero es el de esa`);
    }

    console.log('6 · A medias: lo termina el barrido');
    const E = await recogido();
    await q(`update operations set status = 'done', status_detail = 'dd_perdido', done_at = now(), updated_at = now() - interval '2 minutes' where id = $1::bigint`, [E.op]);
    ok((await cierre(E.e)).length === 0, 'el proceso cayó justo después de decidir: sin cierre');
    ok(!(await DR.cerrarDrive({ entrega: E.e, cierre: 'culpa_cliente', actorId: adm, motivo: 'otra respuesta' })).ok && (await cierre(E.e)).length === 0, 'el cierre no acepta otra respuesta que la decidida');
    await DD.barridoDrive(); await DD.barridoDrive();
    ok((await cierre(E.e))[0]?.closing === 'lost' && await devuelto(E.op) === E.total, `el barrido lo cierra y devuelve, una vez (${await devuelto(E.op)} de ${E.total})`);
    const F = await recogido();
    await q(`update operations set status = 'done', status_detail = 'dd_perdido', done_at = now(), updated_at = now() - interval '2 minutes' where id = $1::bigint`, [F.op]);
    await q(`insert into drive_closures (delivery_id, operation_id, city_id, closing, customer_refund_cents, keep_transfer, reason) values ($1::bigint, $2::bigint, $3, 'lost', $4, true, 'cayó antes de devolver')`, [F.e, F.op, CIU, F.total]);
    await q(`insert into drive_recoveries (delivery_id, city_id, business_id, operation_id, kind, amount_cents, idem_key, reason) select id, city_id, business_id, operation_id, 'reverse', drive_cobrado_entrega(id), 'drive-rev-' || operation_id, 'el del cierre' from drive_deliveries where id = $1::bigint`, [F.e]);
    await DD.barridoDrive(); await DD.barridoDrive();
    ok(await devuelto(F.op) === F.total, `cerrado sin su devolución: el barrido la pide, una vez (${await devuelto(F.op)} de ${F.total})`);

    console.log('7 · Lo que no se puede resolver así');
    const G = await recogido({ hasta: 'recogido' }), H = await recogido({ hasta: 'entregado' });
    ok(!(await cerrar(S, G.e, 'perdido')).ok && !(await cerrar(S, H.e, 'perdido')).ok, 'ni una en camino ni una entregada');
    ok(await pista(() => q(`update operations set status = 'done', status_detail = 'dd_perdido' where id = $1::bigint`, [G.op])) === 'dd_no_toca', 'la base tampoco deja');
    const I = await recogido(), pI = await q1(`select id::text, amount_cents as n from payments where operation_id = $1::bigint`, [I.op]);
    const vI = await ST.previaCulpaStaff(S, { entrega: I.e });
    await q(`insert into disputes (payment_id, operation_id, stripe_dispute_id, amount_cents, status, reason) values ($1::bigint, $2::bigint, $3, $4, 'needs_response', 'product_not_received')`, [pI.id, I.op, `dp_sim_${RUN}`, pI.n]);
    const rI = [await cerrar(S, I.e, 'perdido', undefined, vI.perdido), await ST.creditoDoorDashStaff(S, { entrega: I.e, centavos: 100, ref: `D-${RUN}`, motivo: 'prueba' }), await ST.devolverCulpaDoorDashStaff(S, { entrega: I.e, centavos: 100, motivo: 'prueba', idem: `d-${RUN}` })];
    ok(rI.every((r) => !r.ok && /disputa/.test(r.msg.es)) && (await estado(I.op)).status === 'confirmed', 'con una disputa viva, ninguna de las tres');

    console.log('8 · Devolver por culpa de DoorDash, sin perder la nota');
    const J = await ST.devolverCulpaDoorDashStaff(S, { entrega: H.e, centavos: 500, motivo: 'Faltó la bebida', idem: `j-${RUN}` });
    const J2 = await ST.devolverCulpaDoorDashStaff(S, { entrega: H.e, centavos: 500, motivo: 'Faltó la bebida', idem: `j-${RUN}` });
    ok(J.ok && J2.ok && await devuelto(H.op) === 500 && await absorbido(H.e) === 500, 'dos toques devuelven una vez');
    await DD.barridoDrive();
    ok(await absorbido(H.e) === 500, 'el barrido no la anota otra vez');
    ok(!(await ST.devolverCulpaDoorDashStaff(S, { entrega: H.e, centavos: H.total, motivo: 'Todo', idem: `j3-${RUN}` })).ok && await devuelto(H.op) === 500, 'nunca más de lo que queda del cobro');
    // El proceso cae entre la devolución y su nota.
    const dv = await cobros.devolverOperacion({ opId: H.op, centavos: 300, kinds: ['full', 'extra'], por: 'admin', actorId: adm, motivo: 'Faltó el postre', idem: `drive-ayuda-k-${RUN}`, conservar: true });
    ok(dv.ok && await absorbido(H.e) === 500, 'la devolución salió y la nota no');
    await DD.barridoDrive();
    ok(await absorbido(H.e) === 500, 'recién hecha no la anota: puede faltarle otra parte');
    await q(`update refunds set created_at = now() - interval '11 minutes' where idem_key like $1`, [`drive-ayuda-k-${RUN}%`]);
    await DD.barridoDrive(); await DD.barridoDrive();
    ok(await absorbido(H.e) === 800, `el barrido escribe la nota que faltaba, una vez (${await absorbido(H.e)})`);

    const hoja = crypto.randomUUID(), m1 = await ST.devolverCulpaDoorDashStaff(S, { entrega: H.e, centavos: 100, motivo: 'Llegó tarde', idem: `${hoja}-100` });
    const m2 = await ST.devolverCulpaDoorDashStaff(S, { entrega: H.e, centavos: 150, motivo: 'Llegó tarde', idem: `${hoja}-150` }), m3 = await ST.devolverCulpaDoorDashStaff(S, { entrega: H.e, centavos: 100, motivo: 'Llegó tarde', idem: `${hoja}-100` });
    ok(m1.ok && !m2.ok && /\$1\. /.test(m2.msg.es) && m3.ok && await devuelto(H.op) === 900, `con la misma hoja, corregir el monto no devuelve dos veces (${JSON.stringify([m1, m2, m3, await devuelto(H.op)])})`);

    console.log('8b · Lo que encontró la revisión');
    const decidir = async (x, det) => q(`update operations set status = 'done', status_detail = $2, done_at = now() - interval '2 hours', updated_at = now() - interval '2 hours' where id = $1::bigint`, [x.op, det]);
    const alerta = async (x) => (await q(`select 1 from money_alerts where kind = 'refund_stuck' and subject_id = $1`, [`drive-decidido:${x.e}`])).length;
    const Q = await recogido(); await decidir(Q, 'dd_perdido');
    const pq = await q1(`select id::text, stripe_payment_intent as pi from payments where operation_id = $1::bigint and kind = 'full'`, [Q.op]);
    await q(`insert into disputes (payment_id, stripe_dispute_id, amount_cents, reason, status, evidence_due_by) values ($1::bigint, $2, $3, 'fraudulent', 'needs_response', now() + interval '7 days')`, [pq.id, `dp_culpa_${RUN}`, Q.total]);
    await DD.barridoDrive(); await DD.barridoDrive();
    ok(await devuelto(Q.op) === 0 && (await cierre(Q.e)).length === 0 && await alerta(Q) === 1, 'una disputa después de decidir: el barrido no devuelve y avisa al equipo de dinero, una vez');
    await q(`update disputes set status = 'won' where stripe_dispute_id = $1`, [`dp_culpa_${RUN}`]);
    await DD.barridoDrive();
    ok(await devuelto(Q.op) === Q.total && (await cierre(Q.e)).length === 1, 'la ganó el negocio: el barrido termina');
    const W = await recogido(); await decidir(W, 'dd_perdido');
    const wp = await cobros.devolverOperacion({ opId: W.op, centavos: 500, kinds: ['full'], por: 'admin', actorId: adm, motivo: 'Por otro lado', idem: `otra-${RUN}` });
    await DD.barridoDrive();
    ok(wp.ok && await devuelto(W.op) === W.total, 'alguien devolvió una parte por otro lado: sale el resto, ni más ni menos');
    const V = await recogido({ hasta: 'recogido' }), ev = (await entrega(V.op))[0].ext;
    SIM.avanzarDd(ev, 'returned'); await DD.sincronizarDrive(V.e, 'api');
    const ov = await estado(V.op);
    ok(ov.status === 'done' && ov.det === 'dd_cliente' && (await cierre(V.e))[0]?.closing === 'customer_fault' && await devuelto(V.op) === 0, `DoorDash la devolvió al negocio: el pedido termina con su cierre (${JSON.stringify(ov)})`);

    console.log('9 · El crédito de DoorDash: una referencia, una vez');
    const cr = (e, n, ref) => ST.creditoDoorDashStaff(S, { entrega: e, centavos: n, ref, motivo: 'Llegó el crédito' });
    const c1 = await cr(H.e, 200, `Dd-${RUN}`), c2 = await cr(H.e, 200, `dD-${RUN}`), c3 = await cr(H.e, 250, `DD-${RUN}`), c4 = await cr(A.e, 200, `dd-${RUN}`);
    const nC = await q1(`select count(*)::int as n from drive_ledger where kind = 'credit' and lower(idem_key) = lower($1)`, [`drive-dd-credit-DD-${RUN}`]);
    ok(c1.ok && c2.ok && c2.ya && nC.n === 1, 'repetida igual, aunque cambien las mayúsculas: «ya estaba»');
    ok(!c3.ok && !c4.ok && c3.msg.es.includes(H.num) && c4.msg.es.includes(H.num), `con otro monto o en otra entrega se rechaza y dice en qué pedido está (${c4.msg?.es})`);

    console.log('10 · Mercados: lo de más que aceptó también vuelve, y con algo retenido no se cierra');
    const N = await recogido();
    const x = await D.tx((c) => cobros.retenerPedido({ negocio: B.id, cuenta: B.acct, clave: crypto.randomUUID(), total: 700, subtotal: 700, pm: PM, userId: u, numero: `${N.num}x`, regla: null, cargos: 0 }, c));
    await q(`insert into payments (operation_id, business_id, user_id, city_id, kind, method, amount_cents, held_cents, fee_cents, status, stripe_payment_intent, simulated)
               select operation_id, business_id, user_id, city_id, 'extra', 'card', 700, 700, 0, 'held', $2, simulated from payments where operation_id = $1::bigint and kind = 'full'`, [N.op, x.pi]);
    const h1 = await DR.cerrarDrive({ entrega: N.e, cierre: 'perdido', actorId: adm, motivo: 'con algo retenido' });
    ok(!h1.ok && (await cierre(N.e)).length === 0, 'con una retención viva no se cierra');
    await P.cobrar(x.pi, 700, 0); await q(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint and kind = 'extra'`, [N.op]);
    const vN = await ST.previaCulpaStaff(S, { entrega: N.e }), rN = await cerrar(S, N.e, 'perdido');
    ok(vN.perdido.cliente === N.total + 700 && rN.ok && !rN.pendiente && await devuelto(N.op) === N.total + 700 && await absorbido(N.e) === N.total + 700, `vuelve todo, también lo de más (${await devuelto(N.op)} de ${N.total + 700})`);
  } finally {
    await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive'`, [f0?.enabled ?? false, f0?.scope ?? 'all', f0?.cities ?? []]).catch(() => undefined);
    await SIM?.cerrar?.();
    await db.end().catch(() => undefined);
  }
  console.log(fallas ? `✗ c6-culpas-base: ${fallas} de ${checks} fallaron` : `✓ c6-culpas-base: ${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
}
// c6-culpas-ui usa estos mismos pedidos: los pide con require y no corre lo de aquí.
if (require.main === module) main().catch((e) => { console.error('✗ c6-culpas-base:', e); process.exit(1); });
else module.exports = { q, q1, CIU, negocio, regla, recogido, abrir, telNuevo, devuelto, estado, cierre, fin: async () => { await SIM?.cerrar?.(); await db.end().catch(() => undefined); } };
