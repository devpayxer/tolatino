// 9dd-2 (11 dic; BN y BO; plan docs/diseno/plan/doordash-drive.md §4.2–§4.9) · El DINERO de DoorDash Drive, contra la base de pruebas y el simulador de
// pagos, con los archivos REALES (drive-dinero, drive-dinero-calculo, cobros, la pasarela) transpilados por pruebas/lib/ts-servidor.cjs (sin servidor):
//   0. LA cuenta de lo que paga el cliente (drive-dinero-calculo › cargoClienteDrive) es la de la base (drive_cargo_cliente) en un barrido; la vuelta (60 %).
//   1. Reglas: con «reparto.drive» apagado no se congela nada; solo comida y mercado; el tope del negocio dentro del máximo de la ciudad; los límites de la
//      ciudad con el permiso de dinero, motivo y auditoría; el negocio no pisa a otro.
//   2. Precio congelado: el pedido cobra exactamente la regla (otro cargo no entra); la regla nueva no mueve el pedido de antes (ni su cargo ni su propina).
//   3. Los 9 casos de §4.7–§4.8 con un pedido de $21.19 (impuesto $1.27, entrega $3, propina $3, cargo de servicio de la ciudad) y DoorDash a $9.75:
//      lo que le queda al negocio, lo que se le pagó a DoorDash y lo que le queda a To'Latino, al centavo, desde el simulador y el libro.
//   4. La base: sin recobro sin entrega aceptada ni antes del cierre; un solo reverso por pedido; nunca más de lo que DoorDash cobró; la propina entera (al
//      aceptar, en el libro y sin propina después); el tope del negocio (y «Mandar igual»); cerrar dos veces no hace nada dos veces; keep_transfer solo
//      después del reverso; todo solo de inserción.
//   5. 9dd-6 (revisión A) · «Te llega» con lo que paga To'Latino (keep_transfer): $50 + $40 + perdido $30 (recobro $8) → $100, igual que Stripe.
//   6. 9dd-6 (revisión B y de cc21957a) · Cancelar el viaje (recobro) y después devolver el pedido por la cancelación, el panel (devolverPago),
//      Transacciones (devolverOperacion), con el proceso cortado entre anotar y mandar y con Stripe sin respuesta: el simulador topa como Stripe; la
//      devolución va partida (las dos filas en la misma transacción), el barrido termina las dos y Cobros = Stripe.
// Precondiciones propias (corre dos veces seguidas): sus negocios, su cliente y sus pedidos; enciende «reparto.drive» en hzl solo mientras corre y lo deja
// como estaba. Guardianes driveRecobroUnCamino, drivePropinaIntegra, driveLibroSoloInsercion y drivePrecioDelServidor; al revés: alrevesDriveDinero.
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const hex = () => crypto.randomBytes(6).toString('hex');
const RUN = hex().slice(0, 8), CIU = 'hzl';

const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows;
const q1 = async (s, v = []) => (await q(s, v))[0];
// El «no» de la base: su pista (hint), o null si entró.
const pista = async (f) => { try { await f(); return null; } catch (e) { return e.hint || e.code || String(e.message).slice(0, 80); } };
const enTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };

class ErrorStripe extends Error {}
const P = cargar('apps/web/lib/pagos/pasarela.ts', { '../db': D, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisos = { avisar: async () => true, avisarMuchos: async () => undefined, avisarNegocio: async () => true };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': { preguntarViejas: async () => 0 } });
// 9dd-6 (revisión, A) · Cobros del panel (cobrosPanel) con la base y el simulador reales; sin viajes de repartidores propios ni cobros a medias que reparar.
const COBP = cargar('apps/web/lib/cobros.ts', { './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {},
  './reparto-paga': { viajesDeLaSemana: async () => ({ n: 0, cubierto: 0, devuelto: 0, neto: 0 }) },
  './mercado': { repararMercado: async () => {} }, './apartados': { repararApartados: async () => {} }, './estimados': { repararEstimados: async () => {} } });
const auditados = [];
// La pasarela que ve drive-dinero: la real (simulador), salvo cuando la prueba pierde la respuesta de un reverso (M1): «perdida» = Stripe lo hizo y la
// respuesta no llegó; «caida» = no salió y no hubo respuesta.
let stripeContesta = 'si';
// M2 · alVolver: lo que pasa justo cuando Stripe contestó el reverso y antes de anotarlo (otra corrida anota el mismo «hecho» en ese momento).
let alVolver = null;
const llamadas = { revertir: 0, buscar: 0 };
const PX = completarPasarela({ buscarRecobroDrive: async (...a) => { llamadas.buscar++; return P.buscarRecobroDrive(...a); }, revertirCobro: async (...a) => { llamadas.revertir++; if (stripeContesta === 'caida') return { ok: false, codigo: 'red', http: 0 }; const r = await P.revertirCobro(...a); if (alVolver) { const f = alVolver; alVolver = null; await f(r); } return stripeContesta === 'perdida' ? { ok: false, codigo: 'red', http: 0 } : r; } }, D);
const DR = cargar('apps/web/lib/drive-dinero.ts', { './db': D, './cobros': cobros, './pagos/pasarela': { pasarela: PX }, './admin': { auditar: async (_c, a) => { auditados.push(a); } } });
const K = cargar('apps/web/lib/drive-dinero-calculo.ts');

const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
async function negocio(sufijo, cat = 'NEG-FOOD', city = CIU) {
  const id = `d9dd2-${RUN}-${sufijo}`;
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, $2, $3, $4, 'active', '{pedidos}')`, [id, city, cat, `Prueba dd2 ${sufijo} ${RUN}`]);
  const acct = `acct_sim_dd2${RUN}${sufijo}`.replace(/[^A-Za-z0-9_]/g, '');
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, acct]);
  return { id, acct, city };
}
async function regla(biz, u, o = {}) {
  const r = { modo: 'always', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800, ...o };
  const x = await DR.guardarReglaDrive(biz, u, r, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [biz])).id);
  if (!x.ok) throw new Error('regla: ' + x.msg.es);
  return x.id;
}
// El pedido como lo deja pedir.ts con Drive: subtotal $21.19, impuesto $1.27, entrega (la regla), propina $3 y el cargo de servicio de la ciudad, con
// tarjeta; el reparto congelado en la MISMA transacción; luego la retención y el cobro reales (simulador) con la comisión de la regla de la ciudad.
const SUB = 2119, TAX = 127, TIP = 300, PM = 'pm_sim_visa_4242';
async function pedido(B, u, o = {}) {
  const sub = o.sub ?? SUB, tip = o.tip ?? TIP;
  const v = await q1(`select v.regla_id::text as regla, (margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1, true)).* from margen_vigente($2) v`, [sub, B.city]);
  const R = o.R ?? await DR.reglaDriveDe(db, B.id, B.city);
  const envio = o.envio ?? K.cargoDrive(R, sub);
  const total = sub + TAX + envio + tip + v.servicio + v.pequeno;
  const num = `D${RUN}${hex().slice(0, 4)}`.toUpperCase();
  const op = await enTx(async (c) => {
    const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test,
                                 delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id)
                               values ($1, 'order', $2, $3, $4, 'confirmed', 'accepted', 'delivery', $5, $6, $7, 'app', $8, true, $9, $10, 0, $11, $12, $13::bigint) returning id::text`,
      [num, B.city, B.id, u, sub, TAX, total, crypto.randomUUID(), envio, tip, v.servicio, v.pequeno, v.regla])).rows[0].id;
    if (o.sinDrive !== true) await DR.congelarDrive(c, id, o.regla ? { regla: o.regla, limites: R.limites } : R);
    return id;
  });
  const ret = await cobros.retenerPedido({ negocio: B.id, cuenta: B.acct, clave: crypto.randomUUID(), total, subtotal: sub, pm: PM, userId: u, numero: num, regla: v.regla, cargos: v.servicio + v.pequeno }, db);
  if (!ret.ok) throw new Error('retener: ' + ret.codigo);
  await cobros.registrarRetencion(db, { opId: op, userId: u, negocio: B.id, city: B.city, total, comision: ret.comision, servicio: ret.servicio, r: ret, pm: PM });
  const cob = await cobros.cobrarOperacion(op);
  if (!cob?.ok) throw new Error('cobrar');
  return { op, num, total, fee: ret.comision, envio, tip, servicio: v.servicio, pi: ret.pi };
}
// 9dd-6 (revisión, A) · Un pedido con el total y la comisión exactos de un caso: el subtotal sale de la cuenta de cargos de la ciudad (la misma de pedido());
// la comisión se fija después del cobro en el pago y en el simulador a la vez (solo en la base de pruebas, sin disparadores), así el caso es el de la revisión.
async function pedidoDe(B, u, total, fee, o = {}) {
  const R = await DR.reglaDriveDe(db, B.id, B.city), tip = o.tip ?? TIP;
  const envioDe = (s) => (o.sinDrive ? 0 : K.cargoDrive(R, s));
  const est = Math.round((total - TAX - tip - envioDe(1000)) / 1.08);
  let sub = null;
  for (let s = est + 80; s > est - 80 && sub === null; s--) {
    const v = await q1(`select (margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1, true)).* from margen_vigente($2) v`, [s, B.city]);
    if (s + TAX + envioDe(s) + tip + v.servicio + v.pequeno === total) sub = s;
  }
  if (sub === null) throw new Error(`pedidoDe: no hay subtotal que dé ${total}`);
  const P0 = await pedido(B, u, { sub, tip, envio: envioDe(sub), sinDrive: !!o.sinDrive, R });
  await enTx(async (c) => {
    await c.query(`set local session_replication_role = replica`);
    await c.query(`update payments set fee_cents = $2, service_cents = least(service_cents, $2) where operation_id = $1::bigint and kind = 'full'`, [P0.op, fee]);
    await c.query(`update sim_intents set fee_cents = $2 where id = $1`, [P0.pi, fee]);
  });
  if (P0.total !== total) throw new Error(`pedidoDe: total ${P0.total} ≠ ${total}`);
  return { ...P0, fee };
}
// Una entrega: nace pidiendo; se acepta con su precio (y el libro anota costo y propina en esa transacción); luego avanza por los estados dados.
async function entrega(op, o = {}) {
  return (await q1(`insert into drive_deliveries (operation_id, city_id, business_id, attempt, external_delivery_id, status, action_if_undeliverable)
                    select o.id, o.city_id, o.business_id, 1, 'tl-x-x-1', 'requesting', $2 from operations o where o.id = $1::bigint returning id::text`, [op, o.vuelta ? 'return_to_pickup' : 'dispose'])).id;
}
async function aceptar(d, fee, o = {}) {
  await enTx(async (c) => {
    await c.query(`update drive_deliveries set status = 'created', fee_cents = $2, tax_cents = $3, tip_cents = $4, cap_override_by = $5::uuid where id = $1::bigint`, [d, fee, o.tax ?? 0, o.tip ?? TIP, o.mandarIgual ?? null]);
    await DR.anotarAceptada(c, d);
  });
}
const mover = async (d, ...estados) => { for (const s of estados) await q(`update drive_deliveries set status = $2 where id = $1::bigint`, [d, s]); };
// Lo de cada lado de un pedido: el negocio (su cuenta en el simulador, menos lo que debe), DoorDash (el libro sin «absorbed») y To'Latino (lo que quedó).
async function cuentas(B, P0) {
  const sim = (await P.saldoCuenta(B.acct)).disponible;
  const deuda = Number((await q1(`select coalesce(sum(deuda_cents), 0) as n from drive_recobro_pedido where operation_id = $1::bigint`, [P0.op])).n);
  const dd = -Number((await q1(`select coalesce(sum(amount_cents) filter (where kind <> 'absorbed'), 0) as n from drive_ledger where operation_id = $1::bigint`, [P0.op])).n);
  const dev = Number((await q1(`select coalesce(sum(r.amount_cents), 0) as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint and r.status = 'done'`, [P0.op])).n);
  const negocio = sim - deuda;
  return { negocio, doordash: dd, cliente: dev, tolatino: P0.total - dev - sim - dd + deuda, deuda };
}
const libro = async (op) => (await q(`select kind, amount_cents as n from drive_ledger where operation_id = $1::bigint order by id`, [op])).map((r) => `${r.kind}:${r.n}`).join(' ');
const recobro = async (op) => (await q(`select r.kind, r.amount_cents as n, (select x.outcome from drive_recovery_results x where x.recovery_id = r.id order by x.id desc limit 1) as res
                                          from drive_recoveries r where r.operation_id = $1::bigint order by r.id`, [op])).map((r) => `${r.kind}:${r.n}${r.res ? ':' + r.res : ''}`).join(' ');

async function main() {
  const t0 = Date.now();
  const flag0 = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive'`);
  ok(!!flag0, 'reparto.drive existe (0421) y nace apagado de fábrica: ' + JSON.stringify(flag0 && { enabled: flag0.enabled }));
  const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Cliente', 'Dd2') returning id::text`, [await telNuevo()])).id;
  const adm = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Equipo', 'Dd2') returning id::text`, [await telNuevo()])).id;
  const tabla = [];
  try {
    // ── 0. LA cuenta ──
    console.log('0 · La cuenta del cliente (app = base) y la vuelta');
    const modos = ['fixed', 'free_over', 'reduced_over', 'full'];
    const casos = [];
    for (let i = 0; i < 200; i++) {
      const m = modos[i % 4], cargo = Math.floor(Math.random() * 900), desde = m.endsWith('_over') ? 1 + Math.floor(Math.random() * 5000) : 0;
      casos.push([m, cargo, desde, m === 'reduced_over' ? Math.floor(Math.random() * cargo) : 0, [0, 0, 199][i % 3], Math.floor(Math.random() * 8000), i % 5 === 0 ? Math.floor(Math.random() * 1500) : null]);
    }
    const S = await q(`select x.i, drive_cargo_cliente(x.m, x.c, x.d, x.r, x.mi, x.b, x.co) as n from jsonb_to_recordset($1::jsonb) as x(i int, m text, c int, d int, r int, mi int, b int, co int)`,
      [JSON.stringify(casos.map((c, i) => ({ i, m: c[0], c: c[1], d: c[2], r: c[3], mi: c[4], b: c[5], co: c[6] })))]);
    ok(S.every((r) => r.n === K.cargoClienteDrive({ cliente: casos[r.i][0], cargo: casos[r.i][1], desde: casos[r.i][2], rebajado: casos[r.i][3], minimo: casos[r.i][4] }, casos[r.i][5], casos[r.i][6])),
      `drive_cargo_cliente (base) = cargoClienteDrive (app) en ${S.length} casos de los cuatro modos, con y sin mínimo de la ciudad`);
    ok(K.cargoVuelta(975) === 585 && K.cargoVuelta(1) === 1 && K.cargoVuelta(0) === 0 && K.recobroDe(975, 300) === 1275, 'la vuelta es el 60 % de la tarifa (975 → 585) y el recobro es costo + propina entera (975 + 300 = 1275)');
    ok(K.reglaDriveVistaVale(undefined, null) && !K.reglaDriveVistaVale(undefined, '7') && !K.reglaDriveVistaVale('6', '7') && K.reglaDriveVistaVale('7', '7') && !K.reglaDriveVistaVale(7, '7') && !K.reglaDriveVistaVale('7', null),
      'la regla que vio el cliente: sin ella solo si no hay Drive; otra regla, un número o una vista vieja no valen');

    // ── 1. Reglas ──
    console.log('1 · Reglas del negocio y límites de la ciudad');
    const B0 = await negocio('r');
    const BX = await negocio('x', 'NEG-AUTO');
    let r = await DR.guardarReglaDrive(BX.id, u, { modo: 'always', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, null);
    ok(!r.ok && /venden productos con pedidos/.test(r.msg.es) && /sell products with in-app orders/.test(r.msg.en), 'BP: un negocio de servicios (Auto) no enciende DoorDash aunque tenga «pedidos» marcado: su categoría no vende con pedido (ES/EN)');
    // BP · Una tienda (floristería, regalos) con pedidos en la app sí; la misma sin pedidos encendidos, no (por capacidad, no por lista de familias).
    const BT = await negocio('t', 'NEG-TIENDA');
    r = await DR.guardarReglaDrive(BT.id, u, { modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, null);
    ok(r.ok, 'BP: una tienda o floristería (NEG-TIENDA) con pedidos en la app enciende DoorDash' + (r.ok ? '' : ' · ' + r.msg.es));
    const BT2 = await negocio('t2', 'NEG-TIENDA');
    await q(`update businesses set modules_on = '{shop}' where id = $1`, [BT2.id]);
    r = await DR.guardarReglaDrive(BT2.id, u, { modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, null);
    ok(!r.ok && /Pedidos/.test(r.msg.es), 'BP: la misma tienda sin pedidos encendidos, no (no tiene qué entregar por la app)');
    const BS = await negocio('s', 'NEG-BELL');
    await q(`update businesses set modules_on = '{svc,citas}' where id = $1`, [BS.id]);
    ok(!(await DR.guardarReglaDrive(BS.id, u, { modo: 'always', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, null)).ok, 'BP: un negocio de solo servicios (Belleza) no enciende DoorDash');
    const fc = await q1(`select enabled, scopable, scope, cities from feature_flags where key = 'reparto.drive_sin_cocinas_casa'`);
    ok(fc && fc.scopable === true && fc.enabled === false, 'BP: reparto.drive_sin_cocinas_casa existe, por ciudad y nace apagado');
    const BK = await negocio('k');
    await q(`update businesses set works_from_home = true where id = $1`, [BK.id]);
    ok((await q1(`select drive_cocina_casa($1) as a, drive_cocina_casa($2) as b`, [BK.id, BT.id])).a === true && (await q1(`select drive_cocina_casa($1) as b`, [BT.id])).b === false, 'BP: la cocina de casa sale del dato del alta (Comida que trabaja desde casa); una tienda no lo es');
    const rk = (cargo) => DR.guardarReglaDrive(BK.id, u, { modo: 'fallback', cliente: 'fixed', cargo, desde: 0, rebajado: 0, tope: 800 }, null);
    r = await rk(300);
    ok(r.ok, 'BP: con reparto.drive_sin_cocinas_casa apagado (de fábrica), la cocina de casa enciende DoorDash como los demás' + (r.ok ? '' : ' · ' + r.msg.es));
    try {
      await q(`update feature_flags set enabled = true, scope = 'city', cities = $1 where key = 'reparto.drive_sin_cocinas_casa'`, [[CIU]]);
      const r2 = await DR.guardarReglaDrive(BK.id, u, { modo: 'always', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, r.ok ? r.id : null);
      const r3 = await DR.guardarReglaDrive(BT.id, u, { modo: 'always', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [BT.id])).id);
      ok(!r2.ok && /cocinas de casa/.test(r2.msg.es) && /home kitchens/.test(r2.msg.en) && r3.ok && (await q1(`select flag_en_ciudad('reparto.drive_sin_cocinas_casa', $1) as f`, [CIU])).f === true,
        'BP: reparto.drive_sin_cocinas_casa encendido en la ciudad: la cocina de casa ya no enciende DoorDash; la tienda sí');
    } finally {
      await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive_sin_cocinas_casa'`, [fc?.enabled ?? false, fc?.scope ?? 'all', fc?.cities ?? []]);
    }
    r = await DR.guardarReglaDrive(B0.id, u, { modo: 'always', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 1600 }, null);
    ok(!r.ok && /\$15/.test(r.msg.es), 'el tope del negocio va de $0 a $15');
    const R1 = await regla(B0.id, u);
    r = await DR.guardarReglaDrive(B0.id, u, { modo: 'always', cliente: 'fixed', cargo: 400, desde: 0, rebajado: 0, tope: 800 }, null);
    ok(!r.ok && /Alguien cambió/.test(r.msg.es), 'con otra regla en pantalla no se pisa la de otro');
    const S1 = { id: u, puede: () => true, ciudadesRol: [] };
    const L0 = await DR.limitesDrive(db, CIU);
    r = await DR.nuevosLimitesDrive({ ...S1, puede: (a) => a === 'plan' }, CIU, { ...L0, topeMax: 500 }, 'Prueba de límites', L0.id);
    ok(!r.ok && /permiso de dinero/.test(r.msg.es), 'los límites de la ciudad piden el permiso de dinero');
    r = await DR.nuevosLimitesDrive(S1, CIU, { ...L0, topeMax: 500 }, '  ', L0.id);
    ok(!r.ok && /motivo|por qué/.test(r.msg.es), 'y un motivo');
    r = await DR.nuevosLimitesDrive(S1, CIU, { ...L0, topeMax: 500 }, 'Prueba dd2: tope más bajo', L0.id);
    ok(r.ok && auditados.some((a) => a.action === 'drive.limites' && a.reason === 'Prueba dd2: tope más bajo'), 'los límites nuevos entran con su auditoría y su motivo');
    const RB = await DR.reglaDriveDe(db, B0.id, CIU);
    ok(RB === null, 'con reparto.drive apagado en la ciudad, el negocio no lleva DoorDash (reglaDriveDe → null)');
    const h0 = await pista(() => enTx(async (c) => { const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test, delivery_cents, tip_cents, service_fee_cents, small_order_fee_cents)
      values ($1, 'order', $2, $3, $4, 'pending', 'delivery', 1000, 0, 1300, 'local', $5, true, 300, 0, 0, 0) returning id::text`, [`X${RUN}`, CIU, B0.id, u, crypto.randomUUID()])).rows[0].id; await DR.congelarDrive(c, id, { regla: R1, limites: null }); }));
    ok(h0 === 'drive_apagado', `reparto.drive apagado: la base no congela un reparto de DoorDash (flag_en_ciudad; ${h0})`);
    // Se enciende en hzl mientras corre la prueba.
    await q(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array[$1]::text[])) where key = 'reparto.drive'`, [CIU]);
    const RB2 = await DR.reglaDriveDe(db, B0.id, CIU);
    ok(RB2 && RB2.tope === 500 && RB2.cargo === 300, 'con reparto.drive encendido, la regla rige; el tope del negocio (800) se recorta al máximo nuevo de la ciudad (500)');
    await DR.nuevosLimitesDrive(S1, CIU, { ...L0 }, 'Prueba dd2: de vuelta a lo de antes', r.id);
    ok((await DR.reglaDriveDe(db, B0.id, CIU)).tope === 800, 'límites de vuelta: el tope del negocio vuelve a 800');
    // BP (2.ª revisión) · Al USAR Drive, no solo al guardar: la cocina de casa con su regla ya guardada deja de ir por Drive al encenderse la clave de su
    // ciudad (reglaDriveDe → null: pedir.ts usa la entrega de siempre) y la base no congela un reparto viejo; una tienda que apaga «pedidos», igual.
    const RK = await DR.reglaDriveDe(db, BK.id, CIU);
    ok(RK && RK.modo === 'fallback', 'BP: la cocina de casa con su regla guardada lleva DoorDash con la clave apagada');
    try {
      await q(`update feature_flags set enabled = true, scope = 'city', cities = $1 where key = 'reparto.drive_sin_cocinas_casa'`, [[CIU]]);
      ok((await DR.reglaDriveDe(db, BK.id, CIU)) === null, 'BP: clave encendida con la regla vieja guardada: reglaDriveDe ya no la da (el pedido va con la entrega de siempre)');
      const hk = await pista(() => pedido(BK, u, { R: RK }));
      ok(hk === 'drive_apagado', `BP: y la base no congela un reparto de DoorDash para ella (${hk})`);
    } finally {
      await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive_sin_cocinas_casa'`, [fc?.enabled ?? false, fc?.scope ?? 'all', fc?.cities ?? []]);
    }
    const RT = await DR.reglaDriveDe(db, BT.id, CIU);
    await q(`update businesses set modules_on = '{shop}' where id = $1`, [BT.id]);
    ok(RT && (await DR.reglaDriveDe(db, BT.id, CIU)) === null, 'BP: la tienda que apaga «pedidos» deja de ir por DoorDash aunque su regla siga guardada');
    await q(`update businesses set modules_on = '{shop,pedidos}' where id = $1`, [BT.id]);
    ok(K.pedidoParaDrive(RB2, 2119, 3, true) && !K.pedidoParaDrive(RB2, 2119, 3, false) && !K.pedidoParaDrive(RB2, 2119, 99, true) && !K.pedidoParaDrive(RB2, 900000, 3, true),
      'un pedido va por Drive solo con tarjeta y dentro de la distancia y el monto de la ciudad');

    // ── 2. Precio congelado ──
    console.log('2 · El precio congelado al pedir');
    let hx = await pista(() => pedido(B0, u, { envio: 250 }));
    ok(hx === 'drive_cargo', `un pedido que cobra otro cargo de entrega que la regla no se congela (${hx})`);
    const P2 = await pedido(B0, u);
    const sp2 = await q1(`select rule_id::text as r, customer_cents as c, tip_cents as t, business_cap_cents as k, base_cents as b from operation_drive_splits where operation_id = $1::bigint`, [P2.op]);
    ok(sp2.r === R1 && sp2.c === 300 && sp2.t === 300 && sp2.k === 800 && sp2.b === SUB, 'el reparto congelado: la regla que rigió, $3 de entrega, $3 de propina, tope $8, sobre $21.19');
    await regla(B0.id, u, { cargo: 500, tope: 200 });
    hx = await pista(() => pedido(B0, u, { regla: R1 }));
    ok(hx === 'drive_cargo' || hx === 'drive_regla', `una pantalla con la regla vieja no congela un pedido nuevo (${hx})`);
    const sp2b = await q1(`select rule_id::text as r, customer_cents as c, business_cap_cents as k from operation_drive_splits where operation_id = $1::bigint`, [P2.op]);
    ok(sp2b.r === R1 && sp2b.c === 300 && sp2b.k === 800, 'la regla nueva no mueve el pedido de antes (sigue con su regla, su cargo y su tope)');
    hx = await pista(() => q(`update operations set delivery_cents = 500 where id = $1::bigint`, [P2.op]));
    const hy = await pista(() => q(`update operations set tip_cents = 0 where id = $1::bigint`, [P2.op]));
    ok(hx === 'drive_cargo' && hy === 'drive_cargo', 'con el reparto puesto, el cargo de entrega y la propina del pedido no cambian');
    hx = await pista(() => q(`update operation_drive_splits set customer_cents = 0 where operation_id = $1::bigint`, [P2.op]));
    ok(hx !== null, 'el reparto congelado es solo de inserción');
    await regla(B0.id, u); // de vuelta a $3 y $8
    // B2: lo que vio el cliente es la regla del negocio Y los límites de la ciudad. Un mínimo nuevo de la ciudad entre la pantalla y el pago cambia el cargo:
    // la vista vieja ya no vale (pedir.ts no envía) y la base no congela con los límites viejos.
    const Rv = await DR.reglaDriveDe(db, B0.id, CIU), Lv = await DR.limitesDrive(db, CIU);
    ok(K.claveDrive(Rv) === `${Rv.regla}:${Rv.limites ?? '0'}` && K.reglaDriveVistaVale(K.claveDrive(Rv), K.claveDrive(Rv)), 'la clave que ve el cliente: regla del negocio y límites de la ciudad');
    const rl = await DR.nuevosLimitesDrive(S1, CIU, { ...Lv, clienteMin: 350 }, 'Prueba dd2: mínimo del cliente', Lv.id);
    const Rn = await DR.reglaDriveDe(db, B0.id, CIU);
    ok(rl.ok && Rn.regla === Rv.regla && Rn.limites !== Rv.limites && !K.reglaDriveVistaVale(K.claveDrive(Rv), K.claveDrive(Rn)) && K.cargoDrive(Rn, SUB) === 350,
      `con la misma regla del negocio y un mínimo nuevo de la ciudad ($3.50), la vista vieja ya no vale (${K.claveDrive(Rv)} ≠ ${K.claveDrive(Rn)})`);
    hx = await pista(() => pedido(B0, u, { R: Rv, envio: 350 }));
    ok(hx === 'drive_regla', `la base no congela con los límites viejos aunque el cargo cuadre (${hx})`);
    const Pn = await pedido(B0, u);
    ok((await q1(`select limits_rule_id::text as l, customer_cents as c from operation_drive_splits where operation_id = $1::bigint`, [Pn.op])).l === Rn.limites, 'con los límites que rigen, el pedido se congela con ellos');
    await DR.nuevosLimitesDrive(S1, CIU, { ...Lv }, 'Prueba dd2: mínimo de vuelta', rl.id);

    // ── 3. Los casos ──
    console.log('3 · Los casos de §4.7–§4.8 (DoorDash cobra $9.75; el negocio cubre $6.75 de su tope de $8)');
    const C = 975;
    const caso = async (n, nombre, f, esperado, ciudad = CIU) => {
      const B = await negocio(`c${n}`, 'NEG-FOOD', ciudad); await regla(B.id, u);
      const P0 = await pedido(B, u);
      const extra = await f(P0, B);
      const c = await cuentas(B, P0);
      const L = await libro(P0.op), RC = await recobro(P0.op);
      tabla.push({ n, nombre, T: P0.total, fee: P0.fee, ...c, libro: L, recobro: RC });
      const tr = P0.total - P0.fee;
      const e = esperado({ T: P0.total, fee: P0.fee, tr });
      ok(c.negocio === e.negocio && c.doordash === e.doordash && c.tolatino === e.tolatino && c.cliente === e.cliente,
        `caso ${n} · ${nombre}: negocio ${c.negocio} (≡ ${e.negocio}), DoorDash ${c.doordash} (≡ ${e.doordash}), To'Latino ${c.tolatino} (≡ ${e.tolatino}), devuelto al cliente ${c.cliente} (≡ ${e.cliente})`);
      if (e.libro) ok(L === e.libro, `caso ${n}: el libro dice ${L || '(nada)'}`);
      if (e.recobro !== undefined) ok(RC === e.recobro, `caso ${n}: el recobro dice ${RC || '(nada)'}`);
      return { P0, B, extra };
    };
    // 0 · Entregado.
    await caso(0, 'entregado', async (P0, B) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'enroute_to_pickup', 'picked_up', 'enroute_to_dropoff', 'delivered');
      for (const mal of ['perdido', 'culpa_cliente']) {
        const z = await DR.cerrarDrive({ entrega: d, cierre: mal, actorId: null, motivo: 'Mal cierre' });
        ok(!z.ok && /no cuadra/.test(z.msg.es), `una entrega ENTREGADA no se cierra como ${mal} (M5: la base pide cancelada o devuelta)`);
      }
      const x = await DR.cerrarDrive({ entrega: d, cierre: 'entregado', actorId: null, motivo: 'DoorDash la entregó' });
      const y = await DR.cerrarDrive({ entrega: d, cierre: 'entregado', actorId: null, motivo: 'DoorDash la entregó' });
      ok(x.ok && y.ok && y.plan === null, 'cerrar dos veces: la segunda lee el cierre y no hace nada otra vez');
      const h = await pista(() => q(`insert into drive_recoveries (delivery_id, city_id, business_id, operation_id, kind, amount_cents, idem_key, reason) select id, city_id, business_id, operation_id, 'reverse', 1, 'dd2-doble-${RUN}', 'otro reverso' from drive_deliveries where id = $1::bigint`, [d]));
      ok(h === 'drive_recobro', `con todo recobrado, otro reverso no entra (${h})`);
      const h2 = await pista(() => q(`insert into drive_recoveries (delivery_id, city_id, business_id, operation_id, kind, amount_cents, idem_key, reason) select id, city_id, business_id, operation_id, 'carry', 1, 'dd2-mas-${RUN}', 'de más' from drive_deliveries where id = $1::bigint`, [d]));
      ok(h2 === 'drive_recobro', `nunca se recobra más de lo que DoorDash cobró (${h2})`);
      const h3 = await pista(() => q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, amount_cents, status) values ($1::bigint, $2, $3, $4, 'tip', 'card', 100, 'held')`, [P0.op, u, B.id, CIU]));
      ok(h3 === 'drive_propina', `con DoorDash no hay propina después (${h3})`);
      for (const tb of ['drive_ledger', 'drive_recoveries', 'drive_closures']) {
        const h4 = await pista(() => q(`delete from ${tb} where operation_id = $1::bigint`, [P0.op]));
        ok(h4 !== null, `${tb} es solo de inserción (borrar no entra)`);
      }
    }, ({ T, fee, tr }) => ({ negocio: tr - 1275, doordash: 1275, tolatino: fee, cliente: 0, libro: `fee:-${C} tip:-300`, recobro: 'reverse:1275:done' }));
    // 1 · El cliente cancela antes de aceptar: sin Drive, sin libro, sin recobro; devolución de siempre.
    await caso(1, 'el cliente cancela antes de aceptar', async (P0) => {
      const d = await entrega(P0.op); await mover(d, 'cancelled');
      const x = await DR.cerrarDrive({ entrega: d, cierre: 'cancela_negocio', cancelaPedido: true, actorId: null, motivo: 'no se aceptó' });
      ok(!x.ok, 'una entrega sin aceptar no se cierra con dinero (ES: ' + (x.msg && x.msg.es) + ')');
      const h = await pista(() => q(`insert into drive_recoveries (delivery_id, city_id, business_id, operation_id, kind, amount_cents, idem_key, reason) select id, city_id, business_id, operation_id, 'reverse', 100, 'dd2-sin-${RUN}', 'sin entrega' from drive_deliveries where id = $1::bigint`, [d]));
      ok(h === 'drive_recobro', `sin entrega aceptada no hay recobro (${h})`);
      const dv = await cobros.devolverOperacion({ opId: P0.op, centavos: P0.total, kinds: ['full'], por: 'policy', actorId: null, motivo: 'El cliente canceló', idem: `dd2-c1-${RUN}` });
      ok(dv.ok, 'la devolución de siempre');
    }, ({ T }) => ({ negocio: 0, doordash: 0, tolatino: 0, cliente: T, libro: '', recobro: '' }));
    // 2 · El negocio cancela antes del Dasher: DoorDash no cobra [verificar la Refunds Matrix].
    await caso(2, 'el negocio cancela antes del Dasher', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'cancelled');
      const x = await DR.cerrarDrive({ entrega: d, cierre: 'cancela_negocio', cobroDoorDash: 0, cancelaPedido: true, actorId: null, motivo: 'El negocio canceló' });
      ok(x.ok, 'cierre hecho');
    }, ({ T }) => ({ negocio: 0, doordash: 0, tolatino: 0, cliente: T, libro: `fee:-${C} tip:-300 credit:1275`, recobro: '' }));
    // 3 · El negocio cancela con Dasher: DoorDash se queda la tarifa; el negocio la paga (no le queda transferencia: deuda).
    await caso(3, 'el negocio cancela con Dasher', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'cancelled');
      const x = await DR.cerrarDrive({ entrega: d, cierre: 'cancela_negocio', cobroDoorDash: C, cancelaPedido: true, actorId: null, motivo: 'El negocio canceló con Dasher' });
      ok(x.ok && x.plan.deuda === C, 'cierre hecho: lo que DoorDash cobró queda como deuda del negocio');
    }, ({ T }) => ({ negocio: -C, doordash: C, tolatino: 0, cliente: T, libro: `fee:-${C} tip:-300 credit:300`, recobro: `carry:${C}` }));
    // 4 · To'Latino cancela con Dasher: lo pone To'Latino.
    await caso(4, "To'Latino cancela con Dasher", async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'cancelled');
      ok((await DR.cerrarDrive({ entrega: d, cierre: 'cancela_tolatino', cobroDoorDash: C, cancelaPedido: true, actorId: null, motivo: 'Fraude' })).ok, 'cierre hecho');
    }, ({ T }) => ({ negocio: 0, doordash: C, tolatino: -C, cliente: T, libro: `fee:-${C} tip:-300 credit:300 absorbed:${C}`, recobro: '' }));
    // 5 · DoorDash cancela y se reintenta: el primer intento no cuesta; el segundo, a $10.50 (cubre $7.50 ≤ $8), entregado.
    await caso(5, 'DoorDash cancela y se reintenta', async (P0) => {
      const d1 = await entrega(P0.op); await aceptar(d1, C); await mover(d1, 'cancelled');
      ok((await DR.cerrarDrive({ entrega: d1, cierre: 'cancela_doordash', cobroDoorDash: 0, cancelaPedido: false, actorId: null, motivo: 'DoorDash canceló' })).ok, 'el primer intento se cierra sin costo');
      const d2 = await entrega(P0.op);
      ok((await q1(`select attempt, external_delivery_id as x from drive_deliveries where id = $1::bigint`, [d2])).attempt === 2, 'el reintento es el intento 2 (la base lo numera)');
      let h = await pista(() => aceptar(d2, 1200));
      ok(h === 'drive_tope', `a $12 (cubre $9 > $8) no se acepta sin «Mandar igual» (${h})`);
      h = await pista(() => aceptar(d2, 1050, { tip: 200 }));
      ok(h === 'drive_propina', `la propina que va a DoorDash es la del pedido, entera ($2 ≠ $3: ${h})`);
      await aceptar(d2, 1050); await mover(d2, 'confirmed', 'picked_up', 'delivered');
      ok((await DR.cerrarDrive({ entrega: d2, cierre: 'entregado', actorId: null, motivo: 'Entregado al segundo intento' })).ok, 'el segundo se cierra entregado');
    }, ({ fee, tr }) => ({ negocio: tr - 1350, doordash: 1350, tolatino: fee, cliente: 0, libro: `fee:-${C} tip:-300 credit:1275 fee:-1050 tip:-300`, recobro: 'reverse:1350:done' }));
    // 6 · DoorDash cancela sin reintento y el pedido se cancela: devolución completa; nada cuesta.
    await caso(6, 'DoorDash cancela sin reintento', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'cancelled');
      ok((await DR.cerrarDrive({ entrega: d, cierre: 'cancela_doordash', cobroDoorDash: 0, cancelaPedido: true, actorId: null, motivo: 'Sin Dasher' })).ok, 'cierre hecho');
    }, ({ T }) => ({ negocio: 0, doordash: 0, tolatino: 0, cliente: T, libro: `fee:-${C} tip:-300 credit:1275`, recobro: '' }));
    // 7 · Culpa del cliente con vuelta: el negocio paga la entrega; la vuelta (60 %) la pone To'Latino (BO #4).
    await caso(7, 'culpa del cliente, con vuelta', async (P0) => {
      const d = await entrega(P0.op, { vuelta: true }); await aceptar(d, C);
      const h = await pista(() => mover(d, 'enroute_to_return'));
      ok(h === 'drive_estado', `la vuelta solo después de recoger (${h})`);
      await mover(d, 'confirmed', 'picked_up', 'enroute_to_dropoff', 'enroute_to_return', 'returned');
      ok((await DR.cerrarDrive({ entrega: d, cierre: 'culpa_cliente', actorId: null, motivo: 'No contestó' })).ok, 'cierre hecho');
      // DoorDash cobró 1860 (con la vuelta) y se recobraron 1275: cabe más, pero un segundo REVERSO del mismo pedido no existe (índice único).
      const h2 = await pista(() => q(`insert into drive_recoveries (delivery_id, city_id, business_id, operation_id, kind, amount_cents, idem_key, reason) select id, city_id, business_id, operation_id, 'reverse', 1, 'dd2-doble-${RUN}', 'otro reverso' from drive_deliveries where id = $1::bigint`, [d]));
      ok(h2 === '23505', `un segundo reverso del mismo pedido no existe (índice único drive_recoveries_un_reverso; ${h2})`);
    }, ({ fee, tr }) => ({ negocio: tr - 1275, doordash: 1275 + 585, tolatino: fee - 585, cliente: 0, libro: `fee:-${C} tip:-300 return_fee:-585 absorbed:585`, recobro: 'reverse:1275:done' }));
    // 8 · Culpa del Dasher (entregado, faltó algo): Ayuda devuelve $15 que pone To'Latino; DoorDash acredita la entrega; al negocio vuelve lo que cubrió.
    await caso(8, 'culpa del Dasher (entregado incompleto)', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'picked_up', 'delivered');
      const h = await pista(() => q(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, keep_transfer) select p.id, 100, 'x', 'admin', 'pending', 'dd2-k-${RUN}', true from payments p where p.operation_id = $1::bigint`, [P0.op]));
      ok(h === 'drive_conserva', `una devolución que no toca lo del negocio solo va después del recobro (${h})`);
      ok((await DR.cerrarDrive({ entrega: d, cierre: 'entregado', actorId: null, motivo: 'Entregado' })).ok, 'cierre hecho');
      const a0 = await DR.devolverCulpaDoorDash({ entrega: d, centavos: 1500, actorId: u, motivo: 'Faltó un plato', idem: `c8-${RUN}` });
      ok(!a0.ok && /es tuyo/.test(a0.msg.es) && /is yours/.test(a0.msg.en), 'nadie del equipo se devuelve a sí mismo (su propio pedido; ES/EN)');
      const a = await DR.devolverCulpaDoorDash({ entrega: d, centavos: 1500, actorId: adm, motivo: 'Faltó un plato', idem: `c8-${RUN}` });
      ok(a.ok, 'Ayuda devuelve $15 al cliente sin tocar lo del negocio' + (a.ok ? '' : ' · ' + a.msg.es));
      const k = await DR.creditoDoorDash({ entrega: d, centavos: 1275, ref: `DD-${RUN}`, actorId: adm });
      ok(k.ok && k.alNegocio === 675, `DoorDash acredita $12.75 y al negocio vuelve lo que cubrió ($6.75: ${k.alNegocio})`);
      const k2 = await DR.creditoDoorDash({ entrega: d, centavos: 1275, ref: `DD-${RUN}`, actorId: adm });
      ok(k2.ok && (await q1(`select count(*)::int as n from drive_recoveries where operation_id = $1::bigint and kind = 'return'`, [P0.op])).n === 1, 'el mismo crédito otra vez no devuelve dos veces');
    }, ({ fee, tr }) => ({ negocio: tr - 1275 + 675, doordash: 0, tolatino: fee - 1500 + 1275 - 675, cliente: 1500, libro: `fee:-${C} tip:-300 absorbed:1500 credit:1275`, recobro: 'reverse:1275:done return:675:done' }));
    // 9 · Perdido (BO #5): el cliente recibe todo de To'Latino; el negocio cobra su comida sin esperar a DoorDash.
    await caso(9, 'pedido perdido', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'picked_up', 'cancelled');
      ok((await DR.cerrarDrive({ entrega: d, cierre: 'perdido', actorId: null, motivo: 'El Dasher lo perdió' })).ok, 'cierre hecho');
      ok((await q1(`select bool_and(r.keep_transfer) as k from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint`, [P0.op])).k === true, 'la devolución la paga To\'Latino (keep_transfer)');
      // M7 (§4.8): DoorDash acredita la entrega perdida: al negocio vuelve lo que cubrió ($6.75), como en la culpa del Dasher; lo demás queda con To'Latino.
      const k = await DR.creditoDoorDash({ entrega: d, centavos: 1275, ref: `DD9-${RUN}`, actorId: adm });
      ok(k.ok && k.alNegocio === 675, `DoorDash acredita la entrega perdida ($12.75): al negocio vuelve lo que cubrió ($6.75: ${k.alNegocio})`);
      const k2 = await DR.creditoDoorDash({ entrega: d, centavos: 500, ref: `DD9b-${RUN}`, actorId: adm });
      ok(k2.ok && k2.alNegocio === 0, `otro crédito después: ya se le devolvió todo lo que cubrió (${k2.alNegocio})`);
    }, ({ T, fee, tr }) => ({ negocio: tr - 1275 + 675, doordash: 1275 - 1775, tolatino: fee - T + 1775 - 675, cliente: T, libro: `fee:-${C} tip:-300 absorbed:${T} credit:1275 credit:500`, recobro: 'reverse:1275:done return:675:done' }));
    // 10 · Varios créditos de DoorDash con referencia distinta (B1): sumados, al negocio vuelve como mucho lo que cubrió ($6.75), nunca $6.75 por crédito.
    await caso(10, 'tres créditos con referencia distinta', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'picked_up', 'delivered');
      ok((await DR.cerrarDrive({ entrega: d, cierre: 'entregado', actorId: null, motivo: 'Entregado' })).ok, 'cierre hecho');
      ok((await DR.devolverCulpaDoorDash({ entrega: d, centavos: 1500, actorId: adm, motivo: 'Faltó un plato', idem: `c10-${RUN}` })).ok, 'Ayuda devuelve $15');
      const k1 = await DR.creditoDoorDash({ entrega: d, centavos: 400, ref: `DDA-${RUN}`, actorId: adm });
      const k2 = await DR.creditoDoorDash({ entrega: d, centavos: 400, ref: `DDB-${RUN}`, actorId: adm });
      const k3 = await DR.creditoDoorDash({ entrega: d, centavos: 1275, ref: `DDC-${RUN}`, actorId: adm });
      ok(k1.ok && k2.ok && k3.ok && k1.alNegocio === 400 && k2.alNegocio === 275 && k3.alNegocio === 0,
        `créditos de $4, $4 y $12.75: al negocio vuelven $4, $2.75 y $0 (${k1.alNegocio}, ${k2.alNegocio}, ${k3.alNegocio}): en total lo que cubrió, $6.75`);
      const h = await pista(() => q(`insert into drive_recoveries (delivery_id, city_id, business_id, operation_id, kind, amount_cents, idem_key, reason) select id, city_id, business_id, operation_id, 'return', 1, 'dd2-ret-${RUN}', 'de más' from drive_deliveries where id = $1::bigint`, [d]));
      ok(h === 'drive_recobro', `la base no devuelve al negocio ni un centavo más de lo que cubrió (${h})`);
    }, ({ fee, tr }) => ({ negocio: tr - 1275 + 675, doordash: 1275 - 2075, tolatino: fee - 1500 + 2075 - 675, cliente: 1500, libro: `fee:-${C} tip:-300 absorbed:1500 credit:400 credit:400 credit:1275`, recobro: 'reverse:1275:done return:400:done return:275:done' }));
    // 11 · M1: el reverso salió pero la respuesta se perdió; pasadas las horas de la llave (aquí 0), se pregunta a Stripe por tl_drive y queda hecho con
    // SU id, sin un segundo reverso.
    await caso(11, 'reverso sin respuesta que sí salió', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'picked_up', 'delivered');
      stripeContesta = 'perdida';
      const x = await DR.cerrarDrive({ entrega: d, cierre: 'entregado', actorId: null, motivo: 'Entregado' }).finally(() => { stripeContesta = 'si'; });
      ok(x.ok && x.pendientes === 1, 'sin respuesta de Stripe, el reverso queda pendiente');
      const e1 = await DR.ejecutarRecobrosDrive(P0.op);
      ok(e1.hechos === 1, 'dentro de la ventana de la llave, se repite con la misma llave y Stripe devuelve el mismo reverso');
      const n = await q1(`select count(*)::int as n, min(id) as id from sim_charge_transfer_reversals where payment_intent = $1`, [P0.pi]);
      const st = await q1(`select x.stripe_id from drive_recovery_results x join drive_recoveries r on r.id = x.recovery_id where r.operation_id = $1::bigint and x.outcome = 'done'`, [P0.op]);
      ok(n.n === 1 && st.stripe_id === n.id, `un solo reverso en el simulador, el mismo que quedó hecho (${n.n}, ${st.stripe_id})`);
    }, ({ fee, tr }) => ({ negocio: tr - 1275, doordash: 1275, tolatino: fee, cliente: 0, recobro: 'reverse:1275:done' }));
    await caso(12, 'reverso sin respuesta, pasada la llave', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'picked_up', 'delivered');
      stripeContesta = 'perdida';
      await DR.cerrarDrive({ entrega: d, cierre: 'entregado', actorId: null, motivo: 'Entregado' }).finally(() => { stripeContesta = 'si'; });
      llamadas.revertir = 0; llamadas.buscar = 0;
      const e1 = await DR.ejecutarRecobrosDrive(P0.op, { horasLlave: 0 });
      ok(llamadas.buscar === 1 && llamadas.revertir === 0, `pasada la llave no se repite a ciegas: primero se pregunta y, hallado, no se manda (consultas ${llamadas.buscar}, envíos ${llamadas.revertir})`);
      const n = await q1(`select count(*)::int as n, min(id) as id from sim_charge_transfer_reversals where payment_intent = $1`, [P0.pi]);
      const st = await q1(`select x.stripe_id from drive_recovery_results x join drive_recoveries r on r.id = x.recovery_id where r.operation_id = $1::bigint and x.outcome = 'done'`, [P0.op]);
      ok(e1.hechos === 1 && n.n === 1 && st.stripe_id === n.id, `pasada la llave, se pregunta por tl_drive: lo halla y queda hecho con su id, sin otro reverso (${n.n} en el simulador)`);
    }, ({ fee, tr }) => ({ negocio: tr - 1275, doordash: 1275, tolatino: fee, cliente: 0, recobro: 'reverse:1275:done' }));
    await caso(13, 'reverso que no salió, pasada la llave', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'picked_up', 'delivered');
      stripeContesta = 'caida';
      await DR.cerrarDrive({ entrega: d, cierre: 'entregado', actorId: null, motivo: 'Entregado' }).finally(() => { stripeContesta = 'si'; });
      ok((await q1(`select count(*)::int as n from sim_charge_transfer_reversals where payment_intent = $1`, [P0.pi])).n === 0, 'no salió nada');
      process.env.TOLATINO_SIM_CONSULTA = 'caida';
      const e0 = await DR.ejecutarRecobrosDrive(P0.op, { horasLlave: 0 }).finally(() => { delete process.env.TOLATINO_SIM_CONSULTA; });
      ok(e0.hechos === 0 && (await q1(`select count(*)::int as n from sim_charge_transfer_reversals where payment_intent = $1`, [P0.pi])).n === 0, 'pasada la llave, si la consulta no contesta no se manda nada');
      const e1 = await DR.ejecutarRecobrosDrive(P0.op, { horasLlave: 0 });
      const L = await q(`select id from sim_charge_transfer_reversals where payment_intent = $1`, [P0.pi]);
      ok(e1.hechos === 1 && L.length === 1 && /-v1$/.test(L[0].id), `no estaba en Stripe: sale con la llave de la ventana nueva (${L.map((x) => x.id).join(', ')})`);
      const e2 = await DR.ejecutarRecobrosDrive(P0.op, { horasLlave: 0 });
      ok(e2.hechos === 0 && (await q1(`select count(*)::int as n from sim_charge_transfer_reversals where payment_intent = $1`, [P0.pi])).n === 1, 'hecho una vez, no se repite');
    }, ({ fee, tr }) => ({ negocio: tr - 1275, doordash: 1275, tolatino: fee, cliente: 0, recobro: 'reverse:1275:done' }));
    // 14 · M2: dos corridas a la vez (el cierre y el barrido; dos personas de Ayuda con la misma llave): una sola vez el dinero y ningún error.
    await caso(14, 'dos corridas a la vez', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'picked_up', 'delivered');
      stripeContesta = 'perdida';
      await DR.cerrarDrive({ entrega: d, cierre: 'entregado', actorId: null, motivo: 'Entregado' }).finally(() => { stripeContesta = 'si'; });
      // La otra corrida (A) movió el mismo dinero con la misma llave y anota su «hecho» justo cuando esta (B) recibe la respuesta de Stripe: B choca con el
      // índice único al anotar (23505) cuando A confirma.
      const cA = await db.connect();
      let confirmaA = null;
      alVolver = async (res) => {
        await cA.query('begin');
        const rid = (await cA.query(`select id from drive_recoveries where operation_id = $1::bigint and kind = 'reverse'`, [P0.op])).rows[0].id;
        await cA.query(`insert into drive_recovery_results (recovery_id, outcome, stripe_id) values ($1, 'done', $2)`, [rid, res.id]);
        confirmaA = new Promise((r) => setTimeout(r, 400)).then(() => cA.query('commit'));
      };
      let rB;
      try {
        rB = await DR.ejecutarRecobrosDrive(P0.op).then((v) => ({ ok: true, v }), (e) => ({ ok: false, e }));
        await confirmaA;
      } finally { alVolver = null; cA.release(); }
      ok(rB.ok, 'dos corridas del recobro a la vez: la que choca con el índice al anotar (23505) lo toma como «ya hecho» · ' + (rB.ok ? JSON.stringify(rB.v) : rB.e?.code ?? rB.e?.message));
      const par = await Promise.allSettled([DR.ejecutarRecobrosDrive(P0.op), DR.ejecutarRecobrosDrive(P0.op), DR.ejecutarRecobrosDrive(P0.op)]);
      ok(par.every((x) => x.status === 'fulfilled' && x.value.hechos === 0), 'y otras tres corridas después: nada que hacer');
      ok((await q1(`select count(*)::int as n from drive_recovery_results x join drive_recoveries r on r.id = x.recovery_id where r.operation_id = $1::bigint and x.outcome = 'done'`, [P0.op])).n === 1, 'un solo «hecho» anotado');
      ok((await q1(`select count(*)::int as n from sim_charge_transfer_reversals where payment_intent = $1`, [P0.pi])).n === 1, 'un solo reverso en el simulador');
      const ayuda = () => DR.devolverCulpaDoorDash({ entrega: d, centavos: 500, actorId: adm, motivo: 'Faltó la bebida', idem: `c14-${RUN}` });
      const ay = await Promise.allSettled([ayuda(), ayuda()]);
      // Ninguna revienta (la nota del libro que choca con la otra es «ya hecho»). La devolución a la vez con la misma llave es de cobros › devolverOperacion:
      // la que pierde puede contestar «Stripe no pudo» sin mover dinero; tocar otra vez con la misma llave la termina (no devuelve dos veces).
      ok(ay.every((x) => x.status === 'fulfilled') && ay.some((x) => x.value.ok), 'dos personas de Ayuda con la misma llave a la vez: ninguna revienta y al menos una ve «hecho» · ' + ay.map((x) => x.status === 'fulfilled' ? (x.value.ok ? 'ok' : x.value.msg.es) : x.reason?.code ?? x.reason?.message).join(' | '));
      const otra = await ayuda();
      ok(otra.ok, 'otra vez con la misma llave: «hecho», sin devolver de nuevo');
      ok((await q1(`select count(*)::int as n from drive_ledger where operation_id = $1::bigint and kind = 'absorbed'`, [P0.op])).n === 1, 'una sola nota en el libro');
      const k1 = await DR.creditoDoorDash({ entrega: d, centavos: 300, ref: `DD14-${RUN}`, actorId: adm });
      const k2 = await DR.creditoDoorDash({ entrega: d, centavos: 300, ref: `DD14-${RUN}`, actorId: adm });
      ok(k1.ok && k2.ok && k1.alNegocio === 300 && k2.alNegocio === 0, `el mismo crédito otra vez no devuelve ni dice que devolvió (${k1.alNegocio}, ${k2.alNegocio})`);
    }, ({ fee, tr }) => ({ negocio: tr - 1275 + 300, doordash: 1275 - 300, tolatino: fee - 500 + 300 - 300, cliente: 500, recobro: 'reverse:1275:done return:300:done' }));
    // 15 · M5: el crédito de DoorDash con su referencia igual al id de la entrega no choca con el crédito del cierre (drive-credit-<entrega>).
    await caso(15, 'crédito con la referencia del id de la entrega', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'cancelled');
      ok((await DR.cerrarDrive({ entrega: d, cierre: 'cancela_negocio', cobroDoorDash: 0, cancelaPedido: true, actorId: null, motivo: 'El negocio canceló' })).ok, 'cierre hecho (crédito del cierre)');
      const k = await DR.creditoDoorDash({ entrega: d, centavos: 100, ref: String(d).padStart(3, '0'), actorId: adm });
      ok(k.ok && (await q1(`select count(*)::int as n from drive_ledger where delivery_id = $1::bigint and kind = 'credit'`, [d])).n === 2, 'el crédito de DoorDash con la referencia igual al id de la entrega entra aparte (no se pierde contra el del cierre)');
    }, ({ T }) => ({ negocio: 0, doordash: -100, tolatino: 100, cliente: T, libro: `fee:-${C} tip:-300 credit:1275 credit:100`, recobro: '' }));
    // 16 · M5: DoorDash cancela con el pedido vivo y aun así se queda $3: lo pone To'Latino (nunca sin dueño); el reintento se entrega.
    await caso(16, 'DoorDash cancela, se queda algo y se reintenta', async (P0) => {
      const d1 = await entrega(P0.op); await aceptar(d1, C); await mover(d1, 'cancelled');
      const x = await DR.cerrarDrive({ entrega: d1, cierre: 'cancela_doordash', cobroDoorDash: 300, cancelaPedido: false, actorId: null, motivo: 'DoorDash canceló' });
      ok(x.ok && x.plan.absorbe === 300 && x.plan.cliente === 0 && x.plan.reverso === 0 && x.plan.deuda === 0, 'lo que DoorDash se quedó lo pone To\'Latino (absorbed), sin tocar al cliente ni al negocio');
      const d2 = await entrega(P0.op); await aceptar(d2, C); await mover(d2, 'confirmed', 'picked_up', 'delivered');
      ok((await DR.cerrarDrive({ entrega: d2, cierre: 'entregado', actorId: null, motivo: 'Entregado al segundo intento' })).ok, 'el reintento se cierra entregado');
      ok((await q1(`select count(*)::int as n, bool_and(x.city_id = $2) as c from drive_recovery_results x join drive_recoveries r on r.id = x.recovery_id where r.operation_id = $1::bigint`, [P0.op, CIU])).c === true, 'el resultado del recobro lleva la ciudad');
    }, ({ fee, tr }) => ({ negocio: tr - 1275, doordash: 300 + 1275, tolatino: fee - 300, cliente: 0, libro: `fee:-${C} tip:-300 credit:975 absorbed:300 fee:-${C} tip:-300`, recobro: 'reverse:1275:done' }));
    // 17 · M6 (BO #4): la vuelta la pone To'Latino solo los primeros 60 días desde que se encendió DoorDash en la ciudad (drive_city_starts, de la base).
    const s0 = await q1(`select started_at > now() - interval '1 hour' as reciente from drive_city_starts where city_id = $1`, [CIU]);
    ok(s0 && (await q1(`select drive_vuelta_absorbe($1, now()) as a`, [CIU])).a === true, `encender reparto.drive en ${CIU} anota su día de inicio; dentro de los 60 días la vuelta la pone To'Latino (caso 7)`);
    {
      const cx = await db.connect();
      try {
        await cx.query('begin');
        const ya = (await cx.query(`select city_id from drive_city_starts`)).rows.map((r) => r.city_id);
        const libre = (await cx.query(`select id from cities where not (id = any($1::text[])) limit 1`, [ya])).rows[0];
        if (libre) {
          const r0 = (await cx.query(`insert into drive_city_starts (city_id, started_at, created_at) values ($1, now() - interval '400 days', now() - interval '400 days') returning started_at > now() - interval '1 minute' as hoy`, [libre.id])).rows[0];
          ok(r0.hoy === true, 'el día de inicio lo pone la base (nadie lo atrasa al escribirlo)');
        }
      } finally { await cx.query('rollback').catch(() => {}); cx.release(); }
    }
    // Otra ciudad con DoorDash desde hace más de 60 días: su inicio se siembra con los disparadores apagados (solo en pruebas), antes de encenderla.
    const otras = await q(`select c.id, s.started_at is null as sin, s.started_at < now() - interval '60 days' as vieja from cities c left join drive_city_starts s on s.city_id = c.id where c.id <> $1 order by c.id`, [CIU]);
    const C2 = otras.find((x) => x.vieja) ?? otras.find((x) => x.sin);
    if (!C2) ok(false, 'no hay otra ciudad sin inicio de DoorDash ni con uno de hace más de 60 días para probar la vuelta pasado el plazo');
    else {
      if (!C2.vieja) await enTx(async (c) => { await c.query(`set local session_replication_role = replica`); await c.query(`insert into drive_city_starts (city_id, started_at, created_at) values ($1, now() - interval '61 days', now() - interval '61 days') on conflict (city_id) do nothing`, [C2.id]); });
      await q(`update feature_flags set cities = array(select distinct unnest(cities || array[$1]::text[])) where key = 'reparto.drive'`, [C2.id]);
      ok((await q1(`select drive_vuelta_absorbe($1, now()) as a, (select started_at < now() - interval '60 days' from drive_city_starts where city_id = $1) as v`, [C2.id])).a === false, `encenderla otra vez no reinicia su cuenta; en ${C2.id}, pasados los 60 días, la vuelta ya no la pone To'Latino`);
      await caso(17, `culpa del cliente con vuelta, pasados 60 días (${C2.id})`, async (P0) => {
        const d = await entrega(P0.op, { vuelta: true }); await aceptar(d, C);
        await mover(d, 'confirmed', 'picked_up', 'enroute_to_dropoff', 'enroute_to_return', 'returned');
        const x = await DR.cerrarDrive({ entrega: d, cierre: 'culpa_cliente', actorId: null, motivo: 'No contestó' });
        ok(x.ok && x.plan.absorbe === 0 && x.plan.reverso === 1275 + 585, 'pasados los 60 días, el negocio paga la entrega y la vuelta ($12.75 + $5.85)');
      }, ({ fee, tr }) => ({ negocio: tr - 1275 - 585, doordash: 1275 + 585, tolatino: fee, cliente: 0, libro: `fee:-${C} tip:-300 return_fee:-585`, recobro: `reverse:${1275 + 585}:done` }), C2.id);
    }
    // 18 · El crédito con la entrega hecha corresponde al reembolso de Ayuda: Ayuda devolvió $2, DoorDash acredita $12.75: al negocio vuelven $2, no $6.75.
    await caso(18, 'crédito mayor que lo que devolvió Ayuda', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'picked_up', 'delivered');
      ok((await DR.cerrarDrive({ entrega: d, cierre: 'entregado', actorId: null, motivo: 'Entregado' })).ok, 'cierre hecho');
      ok((await DR.devolverCulpaDoorDash({ entrega: d, centavos: 200, actorId: adm, motivo: 'Faltó una salsa', idem: `c18-${RUN}` })).ok, 'Ayuda devuelve $2');
      const k = await DR.creditoDoorDash({ entrega: d, centavos: 1275, ref: `DD18-${RUN}`, actorId: adm });
      ok(k.ok && k.alNegocio === 200, `al negocio no vuelve más de lo que Ayuda devolvió al cliente ($2: ${k.alNegocio})`);
    }, ({ fee, tr }) => ({ negocio: tr - 1275 + 200, doordash: 0, tolatino: fee - 200 + 1275 - 200, cliente: 200, recobro: 'reverse:1275:done return:200:done' }));

    // ── 5. «Te llega» con lo que paga To'Latino (revisión de 2186245e, A) ──
    console.log("5 · «Te llega» con lo que paga To'Latino: pedidos de $50 (comisión $5) y $40 ($4) y uno perdido de $30 ($3; DoorDash $5 + propina $3)");
    {
      const B = await negocio('ka'); await regla(B.id, u);
      await pedidoDe(B, u, 5000, 500, { sinDrive: true });
      await pedidoDe(B, u, 4000, 400, { sinDrive: true });
      const P3 = await pedidoDe(B, u, 3000, 300);
      const d = await entrega(P3.op); await aceptar(d, 500); await mover(d, 'confirmed', 'picked_up', 'cancelled');
      const x = await DR.cerrarDrive({ entrega: d, cierre: 'perdido', actorId: null, motivo: 'El Dasher lo perdió' });
      ok(x.ok && x.plan.reverso === 800 && x.plan.conserva && x.plan.cliente === 3000, "perdido: el cliente recibe sus $30 de To'Latino (keep_transfer) y al negocio se le recobran $8");
      const sim = (await P.saldoCuenta(B.acct)).disponible;
      ok(sim === 10000, `Stripe (simulador) le deja al negocio $100.00: 45 + 36 + 27 − 8 (${sim})`);
      const cp = await COBP.cobrosPanel(B.id);
      const w = cp.semana;
      ok(w.cobrado === 12000 && w.devuelto === 0 && w.comision + w.servicio === 1200 && w.drive === 800 && w.neto === 10000 && w.pasa === 0,
        `Cobros dice lo mismo: cobrado ${w.cobrado}, devuelto ${w.devuelto} (lo de To'Latino no cuenta), comisión ${w.comision + w.servicio} (entera), DoorDash ${w.drive}, te llega ${w.neto} (antes: 12000 − 3000 − 900 − 800 = 7300)`);
      ok((await COBP.arrastreDeViajes(B.id)) === 0, 'y el arrastre no inventa una semana negativa');
    }

    // ── 6. Cancelar el viaje y DESPUÉS devolver el pedido (revisión de 2186245e, B, y de cc21957a): por TODOS los caminos que devuelven ──
    console.log('6 · El negocio cancela el viaje con Dasher (recobro) y después se devuelve el pedido: cancelación, panel, Transacciones, proceso cortado, Stripe sin respuesta');
    {
      // El negocio, su pedido y el viaje cancelado con Dasher: se le recobra lo que DoorDash se quedó ($9.75); el pedido sigue.
      const viaje = async (suf) => {
        const B = await negocio(suf); await regla(B.id, u);
        const P0 = await pedido(B, u), tr = P0.total - P0.fee;
        const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'cancelled');
        const x = await DR.cerrarDrive({ entrega: d, cierre: 'cancela_negocio', cobroDoorDash: C, cancelaPedido: false, actorId: null, motivo: 'El negocio canceló el viaje' });
        const pid = (await q1(`select id::text as pid from payments where operation_id = $1::bigint and kind = 'full'`, [P0.op])).pid;
        return { B, P0, tr, x, pid, std: Math.floor(((tr - C) * P0.total) / tr) };
      };
      // El cliente recibe todo, en dos filas (la estándar, lo que cabe; la de To'Latino, keep_transfer, «<llave>-dd»), y Cobros = Stripe sin doble resta.
      const cuadra = async (V, llave, como) => {
        const R = await q(`select idem_key as k, amount_cents as n, keep_transfer as kt, status as st from refunds where payment_id = $1::bigint order by id`, [V.pid]);
        const est = R.find((r) => r.k === llave), dd = R.find((r) => r.k === `${llave}-dd`);
        ok(R.length === 2 && est && dd && est.n === V.std && !est.kt && dd.n === V.P0.total - V.std && dd.kt && R.every((r) => r.st === 'done'),
          `${como}: el cliente recibe todo (${V.P0.total}): ${V.std} por la estándar (lo que cabe) y ${V.P0.total - V.std} de To'Latino (keep_transfer, «-dd») · ${R.map((r) => `${r.k.slice(-6)}:${r.n}:${r.kt ? 'k' : 's'}:${r.st}`).join(' ')}`);
        const c = await cuentas(V.B, V.P0), cp = await COBP.cobrosPanel(V.B.id);
        ok(c.cliente === V.P0.total && c.negocio >= 0 && c.negocio <= 2 && cp.semana.neto - cp.semana.pasa === c.negocio && cp.semana.drive === C,
          `${como}: en Stripe el negocio queda en cero (${c.negocio} c de redondeo) y Cobros dice lo mismo, sin restar dos veces (devuelto ${cp.semana.devuelto} + DoorDash ${cp.semana.drive} → te llega ${cp.semana.neto}, pasa ${cp.semana.pasa}); hoy To'Latino pone lo de DoorDash (${c.tolatino}, LAUNCH)`);
        return c;
      };
      // (a) La cancelación del pedido (devolverAlCancelar).
      const V = await viaje('kb');
      ok(V.x.ok && V.x.plan.reverso === C && V.x.plan.cliente === 0, 'cancelar el viaje: se le recobra al negocio lo que DoorDash se quedó ($9.75) y el cliente no recibe nada (el pedido sigue)');
      ok((await P.saldoCuenta(V.B.acct)).disponible === V.tr - C, 'al negocio le queda su transferencia menos el recobro');
      const crudo = await P.devolver(V.P0.pi, V.P0.total, `dd2-tope-${RUN}`);
      ok(!crudo.ok && crudo.codigo === 'amount_too_large', `como Stripe, el simulador rechaza una devolución estándar de todo ($${V.P0.total / 100}): revertiría más de lo que queda de la transferencia (${crudo.codigo})`);
      const pg = await q1(`select status as pst, amount_cents as amt, refunded_cents as ref from payments where id = $1::bigint`, [V.pid]);
      const dv = await cobros.devolverAlCancelar({ id: V.P0.op, pay: pg.pst, pid: V.pid, amount: pg.amt, refunded: pg.ref }, { actorId: null, motivo: 'El negocio canceló el pedido', idem: `dd2-cxb-${RUN}` });
      ok(dv.e === 'hecha' && dv.monto === V.P0.total, `cancelar el pedido después: «${dv.e}» por ${dv.monto}`);
      await cuadra(V, `dd2-cxb-${RUN}`, 'cancelación');
      const pg2 = await q1(`select status as pst, refunded_cents as ref from payments where id = $1::bigint`, [V.pid]);
      const otra = await cobros.devolverAlCancelar({ id: V.P0.op, pay: pg2.pst, pid: V.pid, amount: pg.amt, refunded: pg2.ref }, { actorId: null, motivo: 'El negocio canceló el pedido', idem: `dd2-cxb-${RUN}` });
      ok(otra.e === 'hecha' && otra.monto === V.P0.total && (await q1(`select count(*)::int as n from refunds where payment_id = $1::bigint`, [V.pid])).n === 2, `otra vez con la misma llave: «hecha» por todo (${otra.monto}), sin devolver de nuevo`);

      // (b) El panel › Pedidos › Devolver (pedidoDevolver → devolverPago, por el negocio, con su auditoría en la transacción que la anota).
      const Vp = await viaje('kp'), llp = `neg-${crypto.randomUUID()}`, aud = [];
      const rp = await cobros.devolverPago({ paymentId: Vp.pid, centavos: Vp.P0.total, por: 'business', actorId: u, motivo: 'Devolución desde el panel', idem: llp }, async (_c, h) => { aud.push(h.centavos); });
      ok(rp.ok && aud.length === 1 && aud[0] === Vp.P0.total, `panel › Devolver todo tras cancelar el viaje: sale (${rp.ok ? 'ok' : rp.msg.es}) y la auditoría dice el total una vez (${aud.join(',')})`);
      await cuadra(Vp, llp, 'panel');
      const rp2 = await cobros.devolverPago({ paymentId: Vp.pid, centavos: Vp.P0.total, por: 'business', actorId: u, motivo: 'Devolución desde el panel', idem: llp });
      ok(rp2.ok && (await q1(`select count(*)::int as n from refunds where payment_id = $1::bigint`, [Vp.pid])).n === 2, 'panel: el mismo toque otra vez no devuelve de nuevo');

      // (c) Super Admin › Transacciones › Devolver (devolverOperacion, por el equipo, repartido por cobro).
      const Va = await viaje('kd'), lla = `adm-${crypto.randomUUID()}`, auda = [];
      const ra = await cobros.devolverOperacion({ opId: Va.P0.op, centavos: Va.P0.total, kinds: ['full'], por: 'admin', actorId: adm, motivo: 'Devolución del equipo', idem: lla }, async (_c, h) => { auda.push(h.centavos); });
      ok(ra.ok && auda.length === 1 && auda[0] === Va.P0.total, `Transacciones › Devolver todo tras cancelar el viaje: sale (${ra.ok ? 'ok' : ra.msg.es}) con una auditoría por el total (${auda.join(',')})`);
      await cuadra(Va, `${lla}-p${Va.pid}`, 'Transacciones');
      const ra2 = await cobros.devolverOperacion({ opId: Va.P0.op, centavos: Va.P0.total, kinds: ['full'], por: 'admin', actorId: adm, motivo: 'Devolución del equipo', idem: lla });
      ok(ra2.ok && (await q1(`select count(*)::int as n from refunds where payment_id = $1::bigint`, [Va.pid])).n === 2, `Transacciones: repetir con la misma llave cuenta las dos partes como hechas y no devuelve de nuevo (${ra2.ok ? 'ok' : ra2.msg.es})`);

      // (d) El proceso se corta entre anotar y mandar: las DOS filas quedaron anotadas juntas y el barrido termina las dos.
      const Vc = await viaje('kc'), llc = `neg-${crypto.randomUUID()}`;
      const an = await enTx((c) => cobros.anotarDevolucionPago(c, { paymentId: Vc.pid, centavos: Vc.P0.total, por: 'business', actorId: u, motivo: 'Corte', idem: llc }));
      const pend = await q(`select idem_key as k, amount_cents as n, keep_transfer as kt from refunds where payment_id = $1::bigint and status = 'pending' order by id`, [Vc.pid]);
      ok(an.ok && an.monto === Vc.P0.total && pend.length === 2 && pend.some((r) => r.k === `${llc}-dd` && r.kt) && pend.some((r) => r.k === llc && !r.kt),
        `anotar (y morir antes de mandar): las dos partes quedan pendientes, juntas, en la misma transacción (${pend.map((r) => `${r.k.slice(-6)}:${r.n}`).join(' ')})`);
      const barrer = async (pid) => {
        await enTx(async (c) => { await c.query(`set local session_replication_role = replica`); await c.query(`update refunds set created_at = now() - interval '5 minutes' where payment_id = $1::bigint and status = 'pending'`, [pid]); });
        await cobros.barrerDevolucionesPago();
      };
      await barrer(Vc.pid);
      await cuadra(Vc, llc, 'proceso cortado + barrido');

      // (e) Stripe no contesta a ninguna de las dos: las dos quedan en camino (ninguna se pierde) y el barrido las termina.
      const Ve = await viaje('ke'), lle = `neg-${crypto.randomUUID()}`;
      process.env.TOLATINO_SIM_DEVOLVER = 'caida';
      let re;
      try { re = await cobros.devolverPago({ paymentId: Ve.pid, centavos: Ve.P0.total, por: 'business', actorId: u, motivo: 'Sin respuesta', idem: lle }); } finally { process.env.TOLATINO_SIM_DEVOLVER = ''; }
      const pe = await q(`select idem_key as k, status as st from refunds where payment_id = $1::bigint order by id`, [Ve.pid]);
      ok(!re.ok && re.enCamino && pe.length === 2 && pe.every((r) => r.st === 'pending'), `Stripe sin respuesta: «en camino» y las dos partes siguen pendientes (${pe.map((r) => r.st).join(', ')})`);
      await barrer(Ve.pid);
      await cuadra(Ve, lle, 'en camino + barrido');
    }

    console.log('\n  La tabla (centavos; T = lo que pagó el cliente, fee = comisión + cargo de servicio):');
    for (const t of tabla) console.log(`  ${t.n} · ${t.nombre.padEnd(40)} T ${t.T} fee ${t.fee} · cliente ${t.cliente} · negocio ${t.negocio} · DoorDash ${t.doordash} · To'Latino ${t.tolatino}${t.deuda ? ` (deuda ${t.deuda})` : ''}`);
  } finally {
    await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive'`, [flag0?.enabled ?? false, flag0?.scope ?? 'all', flag0?.cities ?? []]).catch((e) => console.log('  ✗ no pude dejar reparto.drive como estaba: ' + e.message));
    ok((await q1(`select flag_en_ciudad('reparto.drive', $1) as f`, [CIU])).f === (flag0?.enabled === true), 'reparto.drive queda como estaba');
  }
  console.log(`\n${fallas ? '✗' : '✓'} din9dd2: ${checks - fallas}/${checks} en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await D.cerrar?.().catch?.(() => {});
  process.exit(fallas ? 1 : 0);
}
main().catch((e) => { console.error('✗ din9dd2:', e); process.exit(1); });
