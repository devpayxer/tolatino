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
//   6. 9dd-6 (cuarta revisión, 0432) · Cancelar el viaje (recobro) y después devolver el pedido: al cliente UNA devolución (una fila, una llave) que paga
//      To'Latino (keep_transfer) y la parte del negocio anotada con ella (drive_recoveries 'refund_share'), revertida aparte cuando la devolución quedó
//      hecha. Por la cancelación, el panel, Transacciones, con el proceso cortado, con Stripe sin respuesta, en parcial (el cobro es mayor que lo
//      devuelto), con el reverso del negocio rechazado (el cliente recibe todo; el negocio, su alerta), el reintento y a la vez. Cobros = Stripe.
//   7. Lo mismo por Colas › Ayuda, Soporte y la Ayuda de la cita (un pedido del mercado): el caso dice el total, una vez; y lo que la base no deja.
// Precondiciones propias (corre dos veces seguidas): sus negocios, su cliente y sus pedidos; enciende «reparto.drive» en hzl solo mientras corre y lo deja
// como estaba. Guardianes driveRecobroUnCamino, drivePropinaIntegra, driveLibroSoloInsercion y drivePrecioDelServidor; al revés: alrevesDriveDinero.
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const REALES = require('../lib/ayuda-reales.cjs');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const hex = () => crypto.randomBytes(6).toString('hex');
let serie = 0; // cada pedido, su número: cuatro cifras al azar se repetían alguna vez dentro de la misma corrida
const RUN = hex().slice(0, 8), CIU = 'hzl';

const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows;
const q1 = async (s, v = []) => (await q(s, v))[0];
// El «no» de la base: su pista (hint), o null si entró.
const pista = async (f) => { try { await f(); return null; } catch (e) { return e.hint || e.code || String(e.message).slice(0, 80); } };
const enTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };

class ErrorStripe extends Error {}
const P = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisos = { avisar: async () => true, avisarMuchos: async () => undefined, avisarNegocio: async () => true };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
const SE = {}; // lib/soporte-equipo (se llena abajo: cobros lo importa al cerrar una devolución de Soporte)
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': SE, './soporte': { avisarCaso: async () => undefined }, './drive-dinero': { anotarParteDevolucion: (...a) => DR.anotarParteDevolucion(...a), mandarPartesDevolucion: (...a) => DR.mandarPartesDevolucion(...a) }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': { preguntarViejas: async () => 0 } });
// 9dd-6 (revisión, A) · Cobros del panel (cobrosPanel) con la base y el simulador reales; sin viajes de repartidores propios ni cobros a medias que reparar.
const COBP = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './drive-dinero': { anotarParteDevolucion: (...a) => DR.anotarParteDevolucion(...a), mandarPartesDevolucion: (...a) => DR.mandarPartesDevolucion(...a) }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {},
  './reparto-paga': { viajesDeLaSemana: async () => ({ n: 0, cubierto: 0, devuelto: 0, neto: 0 }) },
  './mercado': { repararMercado: async () => {} }, './apartados': { repararApartados: async () => {} }, './estimados': { repararEstimados: async () => {} } });
const auditados = [];
// La pasarela que ve drive-dinero: la real (simulador), salvo cuando la prueba pierde la respuesta de un reverso (M1): «perdida» = Stripe lo hizo y la
// respuesta no llegó; «caida» = no salió y no hubo respuesta.
let stripeContesta = 'si';
// M2 · alVolver: lo que pasa justo cuando Stripe contestó el reverso y antes de anotarlo (otra corrida anota el mismo «hecho» en ese momento).
let alVolver = null;
const llamadas = { revertir: 0, buscar: 0 };
// 0432 · Lo que Stripe contesta al reverso de la PARTE DEL NEGOCIO de una devolución: 'si' · 'no' (no deja revertir) · 'red' (no contesta).
let parteContesta = 'si';
const PX = completarPasarela({ buscarRecobroDrive: async (...a) => { llamadas.buscar++; return P.buscarRecobroDrive(...a); }, revertirCobro: async (...a) => { llamadas.revertir++; if (parteContesta !== 'si' && String(a[3]?.tl_drive).startsWith('drive-parte-')) return parteContesta === 'no' ? { ok: false, codigo: 'balance_insufficient', http: 400 } : { ok: false, codigo: 'red', http: 0 }; if (stripeContesta === 'caida') return { ok: false, codigo: 'red', http: 0 }; const r = await P.revertirCobro(...a); if (alVolver) { const f = alVolver; alVolver = null; await f(r); } return stripeContesta === 'perdida' ? { ok: false, codigo: 'red', http: 0 } : r; } }, D);
const DR = cargar('apps/web/lib/drive-dinero.ts', { './db': D, './cobros': cobros, './dinero-alertas': alertas, './pagos/pasarela': { pasarela: PX }, './admin': { auditar: async (_c, a) => { auditados.push(a); } } });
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
  // 7 · o.kind / o.num: el pedido del mercado (M-…) de la Ayuda de la cita; por defecto, el pedido de comida de siempre.
  const sub = o.sub ?? SUB, tip = o.tip ?? TIP;
  const v = await q1(`select v.regla_id::text as regla, (margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1, true)).* from margen_vigente($2) v`, [sub, B.city]);
  const R = o.R ?? await DR.reglaDriveDe(db, B.id, B.city);
  const envio = o.envio ?? K.cargoDrive(R, sub);
  const total = sub + TAX + envio + tip + v.servicio + v.pequeno;
  const num = o.num ?? `D${RUN}${(++serie).toString(16).padStart(4, '0')}`.toUpperCase();
  const op = await enTx(async (c) => {
    const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test,
                                 delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id)
                               values ($1, $14, $2, $3, $4, 'confirmed', 'accepted', 'delivery', $5, $6, $7, 'app', $8, true, $9, $10, 0, $11, $12, $13::bigint) returning id::text`,
      [num, B.city, B.id, u, sub, TAX, total, crypto.randomUUID(), envio, tip, v.servicio, v.pequeno, v.regla, o.kind ?? 'order'])).rows[0].id;
    if (o.sinDrive !== true) await DR.congelarDrive(c, id, o.regla ? { regla: o.regla, limites: R.limites } : R);
    return id;
  });
  const ret = await D.tx((c) => cobros.retenerPedido({ negocio: B.id, cuenta: B.acct, clave: crypto.randomUUID(), total, subtotal: sub, pm: PM, userId: u, numero: num, regla: v.regla, cargos: v.servicio + v.pequeno }, c));
  if (!ret.ok) throw new Error('retener: ' + ret.codigo);
  await D.tx((c) => cobros.registrarRetencion(c, { opId: op, userId: u, negocio: B.id, city: B.city, total, comision: ret.comision, servicio: ret.servicio, r: ret, pm: PM }));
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
    // 9dd-4 · De fábrica DoorDash es solo para Comida y Mercados (BO #10, plan §5): una tienda no lo enciende y se le dice por qué (ES/EN).
    const BT = await negocio('t', 'NEG-TIENDA');
    r = await DR.guardarReglaDrive(BT.id, u, { modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, null);
    ok(!r.ok && /tipo de negocio/.test(r.msg.es) && /kind of business/.test(r.msg.en), '9dd-4: de fábrica una tienda (NEG-TIENDA) no enciende DoorDash: la lista de la ciudad es Comida y Mercados (ES/EN)');
    // BP · Si el Super Admin abre Tiendas en la ciudad (versión nueva con su motivo), una tienda con pedidos en la app sí; la misma sin pedidos encendidos, no.
    const SA = { id: u, puede: () => true, ciudadesRol: [] }, LT = await DR.limitesDrive(db, CIU), CT = await DR.categoriasDrive(db, CIU);
    const rt = await DR.nuevosLimitesDrive(SA, CIU, { ...LT }, 'Prueba dd2: Tiendas con DoorDash', LT.id, { categorias: [...CT.categorias, 'NEG-TIENDA'], bloqueadas: CT.bloqueadas });
    ok(rt.ok, '9dd-4: el Super Admin abre Tiendas en la ciudad con su motivo' + (rt.ok ? '' : ' · ' + rt.msg.es));
    r = await DR.guardarReglaDrive(BT.id, u, { modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, null);
    ok(r.ok, 'BP: con Tiendas en la lista, una tienda o floristería (NEG-TIENDA) con pedidos en la app enciende DoorDash' + (r.ok ? '' : ' · ' + r.msg.es));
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
      if (rt.ok) await DR.nuevosLimitesDrive(SA, CIU, { ...LT }, 'Prueba dd2: lista de vuelta', rt.id, CT);
    }
    ok((await DR.categoriasDrive(db, CIU)).categorias.join() === CT.categorias.join(), '9dd-4: la lista de la ciudad vuelve a la de antes (versión nueva con su motivo)');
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
    // 24 dic · Con una disputa del banco: perdida en parte, el cierre devuelve solo el resto (una vez); abierta, no sale nada y el equipo de dinero lo sabe.
    await caso('2b', 'el negocio cancela y el banco ya devolvió $10', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'cancelled');
      await q(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated) select 'dp_dd2b_${RUN}', p.id, p.operation_id, p.business_id, p.city_id, 1000, 'general', 'lost', true from payments p where p.operation_id = $1::bigint and p.kind = 'full'`, [P0.op]);
      const x = await DR.cerrarDrive({ entrega: d, cierre: 'cancela_negocio', cobroDoorDash: 0, cancelaPedido: true, actorId: null, motivo: 'El negocio canceló' });
      ok(x.ok, 'cierre hecho' + (x.ok ? '' : ' · ' + x.msg.es));
      const n = (await q1(`select coalesce(sum(r.amount_cents), 0)::int as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint and r.status = 'done'`, [P0.op])).n;
      ok(n === P0.total - 1000, `vuelve el resto y nada más (${n} de ${P0.total})`);
    // Los $10 del banco siguen repartidos aquí como se cobraron (su parte cada uno): lo que el banco quita lo cobra el cierre de la disputa, no este.
    }, ({ T, tr }) => ({ negocio: tr - Math.floor((tr * (T - 1000)) / T), doordash: 0, tolatino: 1000 - (tr - Math.floor((tr * (T - 1000)) / T)), cliente: T - 1000, libro: `fee:-${C} tip:-300 credit:1275`, recobro: '' }));
    await caso('2c', 'el negocio cancela con la disputa abierta', async (P0) => {
      const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'cancelled');
      await q(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated) select 'dp_dd2c_${RUN}', p.id, p.operation_id, p.business_id, p.city_id, p.amount_cents, 'general', 'needs_response', true from payments p where p.operation_id = $1::bigint and p.kind = 'full'`, [P0.op]);
      const x = await DR.cerrarDrive({ entrega: d, cierre: 'cancela_negocio', cobroDoorDash: 0, cancelaPedido: true, actorId: null, motivo: 'El negocio canceló' });
      ok(!x.ok && /El banco tiene una disputa/.test(x.msg.es), 'lo dice: ' + (x.msg && x.msg.es));
      ok((await q1(`select count(*)::int as n from money_alerts where kind = 'refund_stuck' and subject_id = $1`, [`disputa:drive-dev-${d}`])).n === 1, 'y el equipo de dinero tiene su alerta');
    }, ({ fee, tr }) => ({ negocio: tr, doordash: 0, tolatino: fee, cliente: 0, libro: `fee:-${C} tip:-300 credit:1275`, recobro: '' }));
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

    // ── 6. Cancelar el viaje y DESPUÉS devolver el pedido (cuarta revisión, 0432): UNA devolución al cliente y la parte del negocio aparte ──
    console.log("6 · El negocio cancela el viaje con Dasher (recobro) y después se devuelve el pedido: una sola devolución, de To'Latino, y la parte del negocio aparte");
    {
      const usd = (n) => `$${(n / 100).toFixed(2)}`, rx = (t) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      // El negocio, su pedido y el viaje cancelado con Dasher: se le recobra lo que DoorDash se quedó ($9.75); el pedido sigue.
      const viaje = async (suf, o = {}) => {
        const B = await negocio(suf, o.cat); await regla(B.id, u);
        const P0 = await pedido(B, u, o), tr = P0.total - P0.fee;
        const d = await entrega(P0.op); await aceptar(d, C); await mover(d, 'confirmed', 'cancelled');
        const x = await DR.cerrarDrive({ entrega: d, cierre: 'cancela_negocio', cobroDoorDash: C, cancelaPedido: false, actorId: null, motivo: 'El negocio canceló el viaje' });
        const pid = (await q1(`select id::text as pid from payments where operation_id = $1::bigint and kind = 'full'`, [P0.op])).pid;
        return { B, P0, tr, x, pid, d, T: P0.total, parte: tr - C };
      };
      const filas = async (pid) => q(`select r.id::text, split_part(r.idem_key, '~fallida-', 1) as k, r.amount_cents as n, r.keep_transfer as kt, r.status as st, r.stripe_refund_id as sid from refunds r where r.payment_id = $1::bigint order by r.id`, [pid]);
      const partes = async (V) => q(`select r.id::text, r.amount_cents as n, r.refund_id::text as rf, r.idem_key as k, (select x.outcome from drive_recovery_results x where x.recovery_id = r.id order by x.id desc limit 1) as res,
                                            (select x.code from drive_recovery_results x where x.recovery_id = r.id order by x.id desc limit 1) as cod
                                       from drive_recoveries r where r.operation_id = $1::bigint and r.kind = 'refund_share' order by r.id`, [V.P0.op]);
      const reversos = async (V) => (await q1(`select count(*)::int as n from sim_charge_transfer_reversals where payment_intent = $1`, [V.P0.pi])).n;
      const alerta = async (kind, sujeto) => q1(`select a.id::text, a.amount_cents::int as n, a.detail->>'es' as es, (select count(*)::int from money_alerts b where b.kind = a.kind and b.subject_id = a.subject_id) as cuantas from money_alerts a where a.kind = $1 and a.subject_id = $2`, [kind, sujeto]);
      const cobrosDe = async (V) => { const c = await cuentas(V.B, V.P0), cp = await COBP.cobrosPanel(V.B.id); return { c, w: cp.semana, llega: cp.semana.neto - cp.semana.pasa }; };
      // El cliente lo recibe todo en UNA fila (la llave de quien la pidió, keep_transfer), la parte del negocio va con ella y ya salió de su transferencia: el
      // negocio queda en cero por este cobro, y Cobros dice lo mismo que Stripe (la devolución no sale en «devuelto»: su parte va en la línea de DoorDash).
      const cuadra = async (V, llave, como) => {
        const R = (await filas(V.pid)).filter((r) => r.st !== 'failed'), S = (await partes(V)).filter((x) => R.some((r) => r.id === x.rf));
        ok(R.length === 1 && R[0].k === llave && R[0].n === V.T && R[0].kt && R[0].st === 'done',
          `${como}: el cliente recibe todo (${V.T}) en UNA devolución, con su llave, que paga To'Latino (keep_transfer) · ${R.map((r) => `${r.k.slice(-8)}:${r.n}:${r.kt ? 'k' : 's'}:${r.st}`).join(' ')}`);
        ok(S.length === 1 && S[0].n === V.parte && S[0].rf === R[0]?.id && S[0].res === 'done' && S[0].k === `drive-parte-${R[0]?.id}` && await reversos(V) === 2,
          `${como}: la parte del negocio (${V.parte} = su transferencia menos el recobro) va anotada con esa devolución y Stripe la revirtió una vez · ${S.map((x) => `${x.n}:${x.res}`).join(' ')}`);
        const { c, w, llega } = await cobrosDe(V);
        ok(c.cliente === V.T && c.negocio === 0 && llega === 0 && w.devuelto === 0 && w.drive === V.tr && w.driveDev === V.parte,
          `${como}: en Stripe el negocio queda en cero (${c.negocio}) y Cobros dice lo mismo (devuelto ${w.devuelto}; DoorDash ${w.drive}, de eso ${w.driveDev} es su parte de la devolución → te llega ${llega}); hoy To'Latino pone lo de DoorDash (${c.tolatino}, LAUNCH)`);
        return c;
      };
      // Stripe (el simulador real) salvo lo que la prueba le hace decir a una devolución: 'no' = la rechaza (queda fallida); 'red' = no contesta (en camino).
      const dev0 = P.devolver.bind(P);
      let stripe = () => null;
      P.devolver = async (pi, n, idem, o) => { const paso = stripe(idem, o ?? {}); return paso === 'no' ? { ok: false, codigo: 'charge_disputed' } : paso === 'red' ? { ok: false, codigo: 'red' } : dev0(pi, n, idem, o); };
      const barrer = async (pid) => {
        await enTx(async (c) => { await c.query(`set local session_replication_role = replica`); await c.query(`update refunds set created_at = now() - interval '5 minutes' where payment_id = $1::bigint and status = 'pending'`, [pid]); });
        await cobros.barrerDevolucionesPago();
      };
      try {
        // (a) La cancelación del pedido (devolverAlCancelar).
        const V = await viaje('kb');
        ok(V.x.ok && V.x.plan.reverso === C && V.x.plan.cliente === 0, 'cancelar el viaje: se le recobra al negocio lo que DoorDash se quedó ($9.75) y el cliente no recibe nada (el pedido sigue)');
        ok((await P.saldoCuenta(V.B.acct)).disponible === V.tr - C, 'al negocio le queda su transferencia menos el recobro');
        const crudo = await dev0(V.P0.pi, V.T, `dd2-tope-${RUN}`);
        ok(!crudo.ok && crudo.codigo === 'amount_too_large', `como Stripe, el simulador rechaza una devolución estándar de todo ($${V.T / 100}): revertiría más de lo que queda de la transferencia (${crudo.codigo})`);
        const pg = await q1(`select status as pst, amount_cents as amt, refunded_cents as ref from payments where id = $1::bigint`, [V.pid]);
        const dv = await cobros.devolverAlCancelar({ id: V.P0.op, pay: pg.pst, pid: V.pid, amount: pg.amt, refunded: pg.ref }, { actorId: null, motivo: 'El negocio canceló el pedido', idem: `dd2-cxb-${RUN}` });
        ok(dv.e === 'hecha' && dv.monto === V.T, `cancelar el pedido después: «${dv.e}» por ${dv.monto}`);
        await cuadra(V, `dd2-cxb-${RUN}`, 'cancelación');
        const pg2 = await q1(`select status as pst, refunded_cents as ref from payments where id = $1::bigint`, [V.pid]);
        const otra = await cobros.devolverAlCancelar({ id: V.P0.op, pay: pg2.pst, pid: V.pid, amount: pg.amt, refunded: pg2.ref }, { actorId: null, motivo: 'El negocio canceló el pedido', idem: `dd2-cxb-${RUN}` });
        ok(otra.e === 'hecha' && otra.monto === V.T && (await filas(V.pid)).length === 1 && (await partes(V)).length === 1, `otra vez con la misma llave: «hecha» por todo (${otra.monto}), sin devolver ni cobrarle al negocio de nuevo`);
        ok((await DR.ejecutarRecobrosDrive(V.P0.op)).hechos === 0 && await DR.reintentarRecobrosDrive() >= 0 && await reversos(V) === 2, 'y el barrido de los recobros no revierte nada más');

        // (b) El panel › Pedidos › Devolver (pedidoDevolver → devolverPago, por el negocio, con su auditoría en la transacción que la anota).
        const Vp = await viaje('kp'), llp = `neg-${crypto.randomUUID()}`, aud = [];
        const rp = await cobros.devolverPago({ paymentId: Vp.pid, centavos: Vp.T, por: 'business', actorId: u, motivo: 'Devolución desde el panel', idem: llp }, async (_c, h) => { aud.push(h.centavos); });
        ok(rp.ok && aud.length === 1 && aud[0] === Vp.T, `panel › Devolver todo tras cancelar el viaje: sale (${rp.ok ? 'ok' : rp.msg.es}) y la auditoría dice el total una vez (${aud.join(',')})`);
        await cuadra(Vp, llp, 'panel');
        const rp2 = await cobros.devolverPago({ paymentId: Vp.pid, centavos: Vp.T, por: 'business', actorId: u, motivo: 'Devolución desde el panel', idem: llp });
        ok(rp2.ok && (await filas(Vp.pid)).length === 1 && (await partes(Vp)).length === 1, 'panel: el mismo toque otra vez no devuelve de nuevo');

        // (c) Super Admin › Transacciones › Devolver (devolverOperacion, por el equipo, repartido por cobro). Con un «no» de Stripe primero: nada sale, la parte
        //     del negocio de esa devolución fallida NO se manda nunca y el mismo toque otra vez la hace (otra fila, con SU parte).
        const Va = await viaje('kd'), lla = `adm-${crypto.randomUUID()}`, auda = [];
        stripe = () => 'no';
        const ra0 = await cobros.devolverOperacion({ opId: Va.P0.op, centavos: Va.T, kinds: ['full'], por: 'admin', actorId: adm, motivo: 'Devolución del equipo', idem: lla });
        stripe = () => null;
        let F = await filas(Va.pid), S = await partes(Va);
        ok(!ra0.ok && F.length === 1 && F[0].st === 'failed' && S.length === 1 && S[0].res === null && (await DR.ejecutarRecobrosDrive(Va.P0.op)).hechos === 0 && await reversos(Va) === 1,
          `Transacciones, Stripe dice que no: nada sale («${ra0.ok ? 'ok' : ra0.msg.es}») y la parte del negocio de esa devolución fallida no se manda (${await reversos(Va)} reverso: solo el de DoorDash)`);
        let k0 = await cobrosDe(Va);
        ok(k0.c.cliente === 0 && k0.c.negocio === Va.tr - C && k0.llega === Va.tr - C && k0.w.driveDev === 0, `y no se le resta al negocio (Stripe ${k0.c.negocio} = Cobros ${k0.llega})`);
        const ra = await cobros.devolverOperacion({ opId: Va.P0.op, centavos: Va.T, kinds: ['full'], por: 'admin', actorId: adm, motivo: 'Devolución del equipo', idem: lla }, async (_c, h) => { auda.push(h.centavos); });
        ok(ra.ok && auda.length === 1 && auda[0] === Va.T, `Transacciones: tocar otra vez la hace (${ra.ok ? 'ok' : ra.msg.es}) con una auditoría por el total (${auda.join(',')})`);
        await cuadra(Va, `${lla}-p${Va.pid}`, 'Transacciones (reintento)');
        ok((await filas(Va.pid)).length === 2 && (await partes(Va)).length === 2 && (await partes(Va))[0].res === null, 'la fila fallida y su parte quedan anotadas (nada se borra) y la parte de la fallida sigue sin mandarse');
        const ra2 = await cobros.devolverOperacion({ opId: Va.P0.op, centavos: Va.T, kinds: ['full'], por: 'admin', actorId: adm, motivo: 'Devolución del equipo', idem: lla });
        ok(ra2.ok && (await filas(Va.pid)).length === 2, `Transacciones: repetir con la misma llave no devuelve de nuevo (${ra2.ok ? 'ok' : ra2.msg.es})`);

        // (d) El proceso se corta entre anotar y mandar: la devolución y la parte del negocio quedaron anotadas JUNTAS; la parte espera a su devolución.
        const Vc = await viaje('kc'), llc = `neg-${crypto.randomUUID()}`;
        const an = await enTx((c) => cobros.anotarDevolucionPago(c, { paymentId: Vc.pid, centavos: Vc.T, por: 'business', actorId: u, motivo: 'Corte', idem: llc }));
        F = await filas(Vc.pid); S = await partes(Vc);
        ok(an.ok && an.monto === Vc.T && F.length === 1 && F[0].st === 'pending' && F[0].kt && F[0].k === llc && S.length === 1 && S[0].rf === F[0].id && S[0].n === Vc.parte && S[0].res === null,
          `anotar (y morir antes de mandar): una devolución pendiente y la parte del negocio con ella, en la misma transacción (${F.map((r) => `${r.n}:${r.st}`).join(' ')} · parte ${S.map((x) => x.n).join(' ')})`);
        ok((await DR.ejecutarRecobrosDrive(Vc.P0.op)).hechos === 0 && await reversos(Vc) === 1 && (await cobrosDe(Vc)).w.driveDev === 0, 'con la devolución todavía en camino, al negocio no se le revierte ni se le resta nada');
        await barrer(Vc.pid);
        await cuadra(Vc, llc, 'proceso cortado + barrido');

        // (e) Stripe no contesta: queda en camino (una fila) y el barrido la termina; la parte del negocio sale después.
        const Ve = await viaje('ke'), lle = `neg-${crypto.randomUUID()}`;
        stripe = () => 'red';
        const re = await cobros.devolverPago({ paymentId: Ve.pid, centavos: Ve.T, por: 'business', actorId: u, motivo: 'Sin respuesta', idem: lle });
        const otraLlave = await cobros.devolverPago({ paymentId: Ve.pid, centavos: Ve.T, por: 'business', actorId: u, motivo: 'Otra llave', idem: `neg-${crypto.randomUUID()}` });
        stripe = () => null;
        F = await filas(Ve.pid);
        ok(!re.ok && re.enCamino && F.length === 1 && F[0].st === 'pending' && await reversos(Ve) === 1, `Stripe sin respuesta: «en camino», una fila pendiente y nada revertido al negocio (${F.map((r) => r.st).join(', ')})`);
        ok(!otraLlave.ok && (await filas(Ve.pid)).length === 1, `y con otra llave mientras tanto no sale otra («${otraLlave.ok ? 'ok' : otraLlave.msg.es}»)`);
        await barrer(Ve.pid);
        await cuadra(Ve, lle, 'en camino + barrido');

        // (f) El cobro es MAYOR que lo devuelto (parcial): la parte del negocio es la proporción (hacia abajo, como Stripe); el resto después, hasta su tope.
        const Vf = await viaje('kf'), p1 = Math.floor((1000 * Vf.tr) / Vf.T);
        const f1 = await cobros.devolverPago({ paymentId: Vf.pid, centavos: 1000, por: 'business', actorId: u, motivo: 'Faltó un plato', idem: `neg-${crypto.randomUUID()}` });
        F = await filas(Vf.pid); S = await partes(Vf); let kf = await cobrosDe(Vf);
        ok(f1.ok && F.length === 1 && F[0].n === 1000 && F[0].kt && S.length === 1 && S[0].n === p1 && S[0].res === 'done' && p1 > 0 && p1 < 1000,
          `devolver $10 de un cobro de ${usd(Vf.T)}: una fila de To'Latino y al negocio su proporción, ${p1} (= 1000 × ${Vf.tr} / ${Vf.T}, hacia abajo)`);
        ok(kf.c.cliente === 1000 && kf.c.negocio === Vf.tr - C - p1 && kf.llega === kf.c.negocio && kf.w.devuelto === 0 && kf.w.driveDev === p1 && kf.w.drive === C + p1,
          `Cobros = Stripe en la parcial: al negocio le quedan ${kf.c.negocio} (te llega ${kf.llega}; DoorDash ${kf.w.drive}, de eso ${kf.w.driveDev} de la devolución)`);
        const f2 = await cobros.devolverPago({ paymentId: Vf.pid, centavos: Vf.T - 1000, por: 'business', actorId: u, motivo: 'El resto', idem: `neg-${crypto.randomUUID()}` });
        S = await partes(Vf); kf = await cobrosDe(Vf);
        ok(f2.ok && S.length === 2 && S[1].n === Vf.tr - C - p1 && S[1].n < Math.floor(((Vf.T - 1000) * Vf.tr) / Vf.T) && kf.c.cliente === Vf.T && kf.c.negocio === 0 && kf.llega === 0,
          `el resto después: la segunda parte se topa en lo que queda de su transferencia (${S[1]?.n}, no ${Math.floor(((Vf.T - 1000) * Vf.tr) / Vf.T)}): el negocio queda en cero, nunca en negativo`);
        const f3 = await cobros.devolverPago({ paymentId: Vf.pid, centavos: 1, por: 'business', actorId: u, motivo: 'De más', idem: `neg-${crypto.randomUUID()}` });
        ok(!f3.ok && (await filas(Vf.pid)).length === 2, `y nada más que devolver («${f3.ok ? 'ok' : f3.msg.es}»)`);

        // (g) Stripe NO deja revertir la parte del negocio: el cliente recibe TODO igual; del lado del negocio queda la alerta del equipo de dinero.
        const Vg = await viaje('kg'), llg = `neg-${crypto.randomUUID()}`;
        parteContesta = 'no';
        const g1 = await cobros.devolverPago({ paymentId: Vg.pid, centavos: Vg.T, por: 'business', actorId: u, motivo: 'Devolución', idem: llg });
        F = await filas(Vg.pid); S = await partes(Vg); let kg = await cobrosDe(Vg);
        ok(g1.ok && F.length === 1 && F[0].st === 'done' && F[0].kt && kg.c.cliente === Vg.T, `el reverso del negocio rechazado: la devolución al cliente sale ENTERA igual (${kg.c.cliente}), «${g1.ok ? 'ok' : g1.msg.es}»`);
        let al = await alerta('transfer_reversal_stuck', `drive-parte:${S[0]?.id}`);
        ok(S.length === 1 && S[0].res === 'failed' && S[0].cod === 'balance_insufficient' && !!al && al.n === Vg.parte && rx(usd(Vg.parte)).test(al.es) && /El cliente ya tiene su dinero/.test(al.es),
          `su parte queda anotada y sin hacer (${S[0]?.cod}) y el equipo de dinero tiene la alerta: «${String(al?.es).slice(0, 150)}…»`);
        ok(kg.c.negocio === Vg.tr - C && kg.llega === Vg.tr - C && kg.w.driveDev === 0 && (await q1(`select pendientes::int as n, parte_cents::int as p from drive_recobro_pedido where operation_id = $1::bigint`, [Vg.P0.op])).n === 1,
          `Cobros = Stripe: lo que Stripe no revirtió no se le resta (${kg.llega}); queda pendiente en lo del negocio (drive_recobro_pedido)`);
        const antes = llamadas.revertir;
        await DR.ejecutarRecobrosDrive(Vg.P0.op); await DR.reintentarRecobrosDrive();
        al = await alerta('transfer_reversal_stuck', `drive-parte:${S[0].id}`);
        ok(llamadas.revertir === antes && al.cuantas === 1 && await reversos(Vg) === 1, 'el barrido no la manda otra vez sola (un «no» definitivo lo decide una persona) ni abre otra alerta');
        parteContesta = 'red';
        const Vh = await viaje('kh'), llh = `neg-${crypto.randomUUID()}`;
        const h1 = await cobros.devolverPago({ paymentId: Vh.pid, centavos: Vh.T, por: 'business', actorId: u, motivo: 'Devolución', idem: llh });
        S = await partes(Vh);
        ok(h1.ok && S[0].res === 'failed' && S[0].cod === 'red' && !(await alerta('transfer_reversal_stuck', `drive-parte:${S[0].id}`)) && (await cobrosDe(Vh)).c.cliente === Vh.T, 'Stripe no contesta al reverso del negocio: el cliente ya tiene todo; sin alerta todavía');
        parteContesta = 'si';
        ok((await DR.ejecutarRecobrosDrive(Vh.P0.op)).hechos === 1, 'el barrido de los recobros lo vuelve a mandar con su llave y sale');
        await cuadra(Vh, llh, 'reverso sin respuesta + barrido');

        // (h) A la vez: la misma llave dos veces y dos llaves distintas → una sola devolución y una sola parte.
        const Vi = await viaje('ki'), lli = `neg-${crypto.randomUUID()}`;
        const dos = await Promise.allSettled([0, 1].map(() => cobros.devolverPago({ paymentId: Vi.pid, centavos: Vi.T, por: 'business', actorId: u, motivo: 'A la vez', idem: lli })));
        ok(dos.every((x) => x.status === 'fulfilled') && dos.some((x) => x.value.ok), `la misma llave dos veces a la vez: ninguna revienta y al menos una dice «hecha» (${dos.map((x) => x.status === 'fulfilled' ? (x.value.ok ? 'ok' : x.value.msg.es) : x.reason?.message).join(' | ')})`);
        ok((await cobros.devolverPago({ paymentId: Vi.pid, centavos: Vi.T, por: 'business', actorId: u, motivo: 'A la vez', idem: lli })).ok, 'y otra vez después: «hecha»');
        await cuadra(Vi, lli, 'la misma llave a la vez');
        const Vj = await viaje('kj'), llj = [`neg-${crypto.randomUUID()}`, `neg-${crypto.randomUUID()}`];
        const dosLl = await Promise.allSettled(llj.map((k) => cobros.devolverPago({ paymentId: Vj.pid, centavos: Vj.T, por: 'business', actorId: u, motivo: 'Dos llaves', idem: k })));
        F = await filas(Vj.pid);
        ok(dosLl.every((x) => x.status === 'fulfilled') && dosLl.filter((x) => x.value.ok).length === 1 && F.length === 1, `dos llaves distintas a la vez por todo: sale UNA (${dosLl.map((x) => x.status === 'fulfilled' ? (x.value.ok ? 'ok' : x.value.msg.es) : x.reason?.message).join(' | ')})`);
        await cuadra(Vj, F[0].k, 'dos llaves a la vez');

        // (i) La cancelación con un «no» de Stripe: «fallida» por todo (nunca «hecha»), con su alerta; repetirla la hace.
        const Vk = await viaje('kk'), llk = `dd2-cxq-${RUN}`, pgk = await q1(`select status as pst, amount_cents as amt, refunded_cents as ref from payments where id = $1::bigint`, [Vk.pid]);
        stripe = () => 'no';
        const c1 = await cobros.devolverAlCancelar({ id: Vk.P0.op, pay: pgk.pst, pid: Vk.pid, amount: pgk.amt, refunded: pgk.ref }, { actorId: null, motivo: 'El negocio canceló el pedido', idem: llk });
        stripe = () => null;
        F = await filas(Vk.pid);
        ok(c1.e === 'fallida' && c1.monto === Vk.T && F.length === 1 && F[0].st === 'failed' && !!(await alerta('refund_stuck', F[0].id)), `cancelación con un «no» de Stripe: «${c1.e}» por ${c1.monto}, y el equipo de dinero tiene su alerta`);
        const c2 = await cobros.devolverAlCancelar({ id: Vk.P0.op, pay: pgk.pst, pid: Vk.pid, amount: pgk.amt, refunded: pgk.ref }, { actorId: null, motivo: 'El negocio canceló el pedido', idem: llk });
        const c3 = await cobros.devDeLaLlave(Vk.pid, llk);
        ok(c2.e === 'hecha' && c3.e === 'hecha' && c3.monto === Vk.T, `repetir la cancelación la hace y su llave dice «hecha» por todo (${c3.monto})`);
        await cuadra(Vk, llk, 'cancelación (reintento)');

        // (j) La base: después del reverso de Drive nadie devuelve por la estándar, y la parte del negocio solo va con SU devolución, en su transacción.
        const Vb = await viaje('kn');
        ok(await pista(() => q(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values ($1::bigint, 100, 'estándar', 'admin', 'pending', $2)`, [Vb.pid, `x-${crypto.randomUUID()}`])) === 'drive_conserva',
          'la base rechaza una devolución estándar de un cobro con reverso de Drive (drive_conserva)');
        const b1 = await cobros.devolverPago({ paymentId: Vb.pid, centavos: 100, por: 'business', actorId: u, motivo: 'Un poco', idem: `neg-${crypto.randomUUID()}` });
        const fb = (await filas(Vb.pid))[0];
        const ins = (c, rf, n, k) => c.query(`insert into drive_recoveries (delivery_id, city_id, business_id, operation_id, kind, amount_cents, idem_key, reason, refund_id) select d.id, d.city_id, d.business_id, d.operation_id, 'refund_share', $2, $3, 'prueba', $4::bigint from drive_deliveries d where d.id = $1::bigint`, [Vb.d, n, k, rf]);
        ok(b1.ok && await pista(() => ins(db, fb.id, 1, `x-${crypto.randomUUID()}`)) === 'drive_parte', 'a una devolución ya hecha nadie le suma otra parte después (drive_parte)');
        const enSuTx = (f) => pista(() => enTx(async (c) => { const id = (await c.query(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, keep_transfer) values ($1::bigint, 100, 'prueba', 'admin', 'pending', $2, true) returning id::text`, [Vb.pid, `x-${crypto.randomUUID()}`])).rows[0].id; await f(c, id); throw Object.assign(new Error('fuera'), { hint: 'entro' }); }));
        const pb = Math.floor((100 * Vb.tr) / Vb.T);
        ok(await enSuTx((c, id) => ins(c, id, pb, `x-${crypto.randomUUID()}`)) === 'entro' && await enSuTx((c, id) => ins(c, id, pb + 1, `x-${crypto.randomUUID()}`)) === 'drive_parte',
          `con su devolución, en su transacción, entra su proporción (${pb}) y nunca más (${pb + 1}: drive_parte)`);
        ok(await enSuTx(async (c, id) => { await ins(c, id, 1, `x-${crypto.randomUUID()}`); await ins(c, id, 1, `x-${crypto.randomUUID()}`); }) === '23505', 'y una sola parte por devolución (índice único)');
        const suelta = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, keep_transfer) values ($1::bigint, 100, 'prueba', 'admin', 'pending', $2, true) returning id::text`, [Vb.pid, `x-${crypto.randomUUID()}`])).id;
        ok(await pista(() => ins(db, suelta, 1, `x-${crypto.randomUUID()}`)) === 'drive_parte', 'fuera de la transacción de su devolución no entra (drive_parte)');
        await enTx(async (c) => { await c.query(`set local session_replication_role = replica`); await c.query(`update refunds set status = 'failed', idem_key = idem_key || '~fallida-' || id where id = $1::bigint`, [suelta]); });
        ok(await pista(() => q(`insert into drive_recovery_results (recovery_id, outcome, stripe_id) select r.id, 'done', 'x-otra' from drive_recoveries r where r.refund_id = $1::bigint`, [fb.id])) === null
          && (await q1(`select count(*)::int as n from drive_recovery_results x join drive_recoveries r on r.id = x.recovery_id where r.refund_id = $1::bigint and x.outcome = 'done'`, [fb.id])).n === 1, 'y un solo «hecho» por parte');

        // ── 7. Colas › Ayuda, Soporte y la Ayuda de la cita: el caso dice el total, una vez, con UNA devolución ──
        console.log('7 · Colas › Ayuda, Soporte y la Ayuda de la cita sobre un pedido con recobro: el caso dice el total, una vez; en camino y con un «no», el caso sigue abierto');
        const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
          [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
        await q(`insert into staff_members (user_id, role, status) values ($1, 'admin', 'active') on conflict (user_id) do update set role = 'admin', status = 'active'`, [adm]);
        const St = { id: adm, role: 'admin', cities: [], first_name: 'Equipo', puede: () => true };
        Object.assign(SE, cargar('apps/web/lib/soporte-equipo.ts', { './sistema/vidrio': { casoAbierto: async () => false, exigirAbierto: async (_c, _s, _k, _i, del) => (del ? { es: 'Es un caso reservado', en: 'Private' } : null) }, './boletos-devolucion-equipo': REALES.equipoBoletos(D, cobros), './devolver-equipo': cargar('apps/web/lib/devolver-equipo.ts'), './reportar': {}, './admin': { auditar }, './compa/tapar': { tapar: (t) => ({ texto: String(t) }) }, './lecturas-equipo': { anotarLectura: async () => undefined, lecturasDe: async () => [] }, './db': D, './panel': { telefonoBonito: (x) => x },
          './soporte': { NUM_TK: /^TK-\d{4,12}$/, avisarCaso: async () => undefined, horario: () => null, prometido: () => null }, './soporte-comun': { TEMAS: {} }, './cobros': cobros }));
        const AC = cargar('apps/web/app/admin/acciones-colas.ts', { '@/lib/visto-colas': cargar('apps/web/lib/visto-colas.ts'), '@/lib/ayuda-plan-txt': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/ayuda-plan-txt.ts', {}), '@/lib/ayuda-plan': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/ayuda-plan.ts', { 'apps/web/lib/db.ts': D }), '@/lib/devolver-equipo': cargar('apps/web/lib/devolver-equipo.ts'), '@/lib/cierre-citas': { avisarPorDecidir: async () => 0 }, '@/lib/fuera-de-horario': { mirandoEn: async (_c, _n, f) => ({ r: await f(), dentro: [] }) }, '@/lib/cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), '@/lib/fiestas-dia': REALES.fiestaDia(), '@/lib/causa-oculto': cargar('apps/web/lib/causa-oculto.ts', {}), '@/lib/nombre-equipo': cargar('apps/web/lib/nombre-equipo.ts'), '@/lib/ayuda-acuerdo': REALES.acuerdo(D, cobros), '@/lib/ayuda-etapa': REALES.etapa(), '@/lib/boletos-devolucion-equipo': REALES.equipoBoletos(D, cobros), '@/lib/citas-no-atendida': REALES.noAtendida(D, cobros), '@/lib/admin-alcohol-comun': cargar('apps/web/lib/admin-alcohol-comun.ts', {}), '@/lib/licencias-comun': cargar('apps/web/lib/licencias-comun.ts', {}), 'next/cache': { revalidatePath: () => undefined }, '@/lib/salud-pro': { recalcularFiltrosSP: async () => undefined }, '@/lib/admin': { auditar, staff: async () => St },
          '@/lib/admin-colas': { colasVisibles: () => ['sop'], casoSoloAdmin: () => false, exigirCola: async () => null }, '@/lib/db': D, '@/lib/avisos': avisos, '@/lib/cobros': cobros, '@/lib/ayuda': { avisarAyuda: async () => undefined }, '@/lib/ayuda-cita': { avisarAyudaCita: async () => undefined } });
  // S-141 · la pantalla manda la versión que enseñó: aquí, la de antes de cada toque.
  const decideSop = async (id, m, monto, clave) => AC.decidirSop(id, m, monto, clave, null, null, (await q1(`select extract(epoch from h.updated_at)::text as v from help_requests h join queue_items q on h.id::text = q.subject_id where q.id = $1::bigint`, [id]))?.v);
        const AYC = cargar('apps/web/lib/ayuda-cita.ts', { './visto-colas': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/visto-colas.ts', {}), './ayuda-plan-txt': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/ayuda-plan-txt.ts', {}), './ayuda-plan': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/ayuda-plan.ts', { 'apps/web/lib/db.ts': D }), './garantia-reclamo': REALES.garantia(D), './cita-razones': cargar('apps/web/lib/cita-razones.ts', {}), './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }), './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './compa/tapar': { tapar: (t) => ({ texto: String(t ?? ''), tapado: false }) }, './vista-equipo': { soloLectura: () => false }, './pro-camino': cargar('apps/web/lib/pro-camino.ts'), './ayuda-acuerdo': REALES.acuerdo(D, cobros), './ayuda-etapa': REALES.etapa(), './devolucion-cancelar': REALES.cancelar(), './config': { cfgSql: () => '24', valor: async () => 24 }, './plazo-txt': { horasTxt: () => '' }, './colas': { COLA_AYUDA_SQL: "'sop'" }, './db': D, './cobros': cobros,
          './ayuda': { escalarVencidas: async () => undefined }, './ayuda-estafa': { esEstafa: () => false, esReservada: () => false, pausarPorAyuda: async () => undefined }, './avisos': avisos,
          './entrega-tarde': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/entrega-tarde.ts', { 'apps/web/lib/db.ts': D }) });
        const cola = async (suf) => {
          const W = await viaje(suf);
          const h = (await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status) values ($1, $2::bigint, $3, $4, $5, 'falta', 'escalated') returning id::text`, [`B-${W.P0.num}`, W.P0.op, W.B.id, CIU, u])).id;
          const qi = (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', $1, $2, $3) returning id::text`, [h, W.B.id, CIU])).id;
          const ayuda = () => q1(`select status as st, refunded_cents::int as dev from help_requests where id = $1::bigint`, [h]);
          return { ...W, h, qi, ayuda, monto: (W.T / 100).toFixed(2) };
        };
        // (a) Colas › Ayuda: sale → el caso dice el TOTAL y queda resuelto; una marca (una devolución). Stripe la da por fallida días después: el caso lo
        //     resta entero y, como al negocio ya se le había revertido su parte, el equipo de dinero lo sabe.
        const Ka = await cola('qa');
        let r = await decideSop(Ka.qi, 'Te devolvemos el pedido entero.', Ka.monto, crypto.randomUUID());
        let h = await Ka.ayuda();
        const marcas = await q(`select z.amount_cents::int as n from help_queue_refunds z where z.help_request_id = $1::bigint order by z.refund_id`, [Ka.h]);
        ok(r.ok && rx(`devueltos ${usd(Ka.T)}`).test(r.mensaje) && h.st === 'resolved' && h.dev === Ka.T && marcas.length === 1 && marcas[0].n === Ka.T,
          `Colas › Ayuda: el caso dice ${usd(Ka.T)} y queda resuelto, con una marca por el total («${r.mensaje}» · ayuda ${h.st} ${h.dev})`);
        await cuadra(Ka, `sop-q${Ka.qi}`, 'Colas › Ayuda');
        ok((await q1(`select count(*)::int as n from audit_entries where action = 'transacciones.devolver' and target_id = $1`, [Ka.P0.op])).n === 1, 'el dinero que sale, auditado una vez (por el total)');
        const fa = (await filas(Ka.pid))[0], sa = (await partes(Ka))[0];
        const wf = await cobros.devolucionFallidaEnStripe(fa.sid, 'failed', fa.n);
        h = await Ka.ayuda(); al = await alerta('transfer_reversal_stuck', `drive-parte-de-fallida:${sa.id}`);
        ok(wf === 'anotada' && h.dev === 0 && !!al && al.n === Ka.parte && /el cliente no la recibió/.test(al.es), `Stripe la da por fallida días después: el caso resta todo (${h.dev}) y el equipo de dinero sabe que al negocio ya se le había revertido su parte: «${String(al?.es).slice(0, 120)}…»`);
        const ka = await cobrosDe(Ka);
        ok(ka.c.negocio === 0 && ka.llega === 0 && ka.w.driveDev === Ka.parte, 'y Cobros sigue diciendo lo que Stripe: esa parte ya salió de su transferencia');

        // (b) Stripe no contesta: en camino, el caso abierto; sin monto no se cierra; con otro monto se rechaza; el mismo toque (o el barrido) la termina.
        const Kb = await cola('qb');
        stripe = () => 'red';
        r = await decideSop(Kb.qi, 'Te devolvemos el pedido entero.', Kb.monto, crypto.randomUUID());
        h = await Kb.ayuda();
        ok(!r.ok && /en camino/.test(r.mensaje) && (await filas(Kb.pid)).length === 1 && h.st === 'escalated' && h.dev === 0, `Colas, Stripe sin respuesta: en camino, el caso sigue abierto y no suma nada («${r.mensaje}»)`);
        const sinMonto = await decideSop(Kb.qi, 'Listo.', '', null); h = await Kb.ayuda();
        ok(!sinMonto.ok && h.st === 'escalated' && h.dev === 0, `resolverlo sin monto con la devolución en camino no cierra el caso: «${sinMonto.mensaje}»`);
        const otroMonto = await decideSop(Kb.qi, 'Listo.', '5.00', crypto.randomUUID());
        ok(!otroMonto.ok && rx(usd(Kb.T)).test(otroMonto.mensaje) && (await filas(Kb.pid)).length === 1, `con otro monto se rechaza y dice el de la devolución del caso («${otroMonto.mensaje}»)`);
        stripe = () => null;
        r = await decideSop(Kb.qi, 'Te devolvemos el pedido entero.', Kb.monto, crypto.randomUUID()); h = await Kb.ayuda();
        ok(r.ok && h.st === 'resolved' && h.dev === Kb.T, `el mismo toque con el mismo monto la termina y el caso dice ${h.dev} («${r.mensaje}»)`);
        await cuadra(Kb, `sop-q${Kb.qi}`, 'Colas (en camino + mismo toque)');

        // (c) Stripe dice que no: nada sale, el caso sigue abierto en cero; el mismo toque otra vez la hace (otra fila, la misma llave del caso).
        const Kc = await cola('qc');
        stripe = () => 'no';
        r = await decideSop(Kc.qi, 'Te devolvemos el pedido entero.', Kc.monto, crypto.randomUUID());
        stripe = () => null;
        h = await Kc.ayuda();
        ok(!r.ok && h.st === 'escalated' && h.dev === 0 && (await cobrosDe(Kc)).c.cliente === 0, `Colas, Stripe dice que no: nada sale y el caso sigue abierto («${r.mensaje}»)`);
        r = await decideSop(Kc.qi, 'Te devolvemos el pedido entero.', Kc.monto, crypto.randomUUID()); h = await Kc.ayuda();
        ok(r.ok && rx(`devueltos ${usd(Kc.T)}`).test(r.mensaje) && h.st === 'resolved' && h.dev === Kc.T, `tocar otra vez la hace: resuelto por ${usd(Kc.T)} («${r.mensaje}»)`);
        await cuadra(Kc, `sop-q${Kc.qi}`, 'Colas (reintento)');

        // (d) Soporte: «Te devolvimos» por el total, una vez, y el caso resuelto. Con Stripe sin respuesta: en camino, el barrido la termina y cierra el caso.
        const soporte = async (suf) => {
          const W = await viaje(suf), num = `TK-${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
          const k = (await q1(`insert into support_cases (number, user_id, city_id, topic, sla_due_at, operation_id, business_id) values ($1, $2, $3, 'pago', now() + interval '1 day', $4::bigint, $5) returning id::text`, [num, u, CIU, W.P0.op, W.B.id])).id;
          const caso = () => q1(`select status as st, refunded_cents::int as dev from support_cases where id = $1::bigint`, [k]);
          const msj = () => q(`select sender, sys_key, body, internal, vars->>'monto' as monto from support_messages where case_id = $1::bigint order by id`, [k]);
          return { ...W, k, num, caso, msj, monto: (W.T / 100).toFixed(2), clave: crypto.randomUUID() };
        };
        const Sf = await soporte('qf');
        let rs = await SE.resolverYDevolver(St, Sf.num, Sf.monto, Sf.clave, 'Te devolvimos el pedido entero.', null);
        let kc = await Sf.caso(), M = await Sf.msj();
        ok(rs.ok && rx(usd(Sf.T)).test(rs.mensaje) && kc.st === 'resolved' && kc.dev === Sf.T && M.filter((m) => m.sys_key === 'devuelto').length === 1 && M.find((m) => m.sys_key === 'devuelto').monto === usd(Sf.T),
          `Soporte: el caso dice ${usd(Sf.T)} y queda resuelto, con UN «Te devolvimos» por el total («${rs.mensaje}» · ${kc.st} ${kc.dev})`);
        await cuadra(Sf, `tk-${Sf.clave}`, 'Soporte');
        const Sg = await soporte('qg');
        stripe = () => 'red';
        rs = await SE.resolverYDevolver(St, Sg.num, Sg.monto, Sg.clave, 'Te devolvimos el pedido entero.', null);
        stripe = () => null;
        kc = await Sg.caso();
        ok(!rs.ok && /en camino/.test(rs.mensaje) && kc.st !== 'resolved' && kc.dev === 0 && (await filas(Sg.pid)).length === 1, `Soporte, Stripe sin respuesta: en camino y el caso abierto («${rs.mensaje}»)`);
        await barrer(Sg.pid);
        kc = await Sg.caso(); M = await Sg.msj();
        ok(kc.st === 'resolved' && kc.dev === Sg.T && M.filter((m) => m.sys_key === 'devuelto').length === 1 && M.filter((m) => m.sender === 'staff' && !m.internal).length === 1 && (await q1(`select status as st from support_refunds where idem_key = $1`, [`tk-${Sg.clave}`])).st === 'done',
          `el barrido la termina: el caso se resuelve solo por ${usd(Sg.T)}, con su respuesta y «Te devolvimos» una vez (${kc.st} ${kc.dev})`);
        await cuadra(Sg, `tk-${Sg.clave}`, 'Soporte (barrido)');
        // Y con un «no» de Stripe AL TERMINARLA en el barrido (nadie mira): el caso no se cierra, su fila queda fallida y el equipo de dinero tiene la alerta.
        const Sh = await soporte('qh');
        stripe = () => 'red';
        rs = await SE.resolverYDevolver(St, Sh.num, Sh.monto, Sh.clave, 'Te devolvimos el pedido entero.', null);
        stripe = () => 'no';
        await barrer(Sh.pid);
        stripe = () => null;
        kc = await Sh.caso(); F = await filas(Sh.pid); M = await Sh.msj();
        ok(F.length === 1 && F[0].st === 'failed' && kc.st !== 'resolved' && kc.dev === 0 && !M.some((m) => m.sys_key === 'devuelto') && (await q1(`select status as st from support_refunds where idem_key = $1`, [`tk-${Sh.clave}`])).st === 'failed' && !!(await alerta('refund_stuck', F[0].id)),
          `Soporte, un «no» en el barrido: el caso NO se cierra (${kc.st} ${kc.dev}), su fila queda fallida y hay una alerta que alguien ve`);
        ok((await partes(Sh))[0].res === null && await reversos(Sh) === 1 && (await cobrosDe(Sh)).c.cliente === 0, 'y al negocio no se le revierte nada de una devolución que no salió');

        // (e) La Ayuda de la cita sobre un pedido del MERCADO con DoorDash (el negocio devuelve desde su panel: responderAyudaCita, «ayb-h<solicitud>»): UNA
        //     devolución por lo que el negocio dijo; la solicitud dice ese monto. Al negocio no se le pide «poner la parte de To'Latino» ni al equipo devolver nada.
        const mercado = async (suf) => {
          const W = await viaje(suf, { kind: 'market_order', num: `M-${String(Date.now()).slice(-7)}${Math.floor(Math.random() * 90 + 10)}`, cat: 'NEG-MERC' });
          const hh = (await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, amount_cents, status) values ($1, $2::bigint, $3, $4, $5, 'cobro', 'devolver', $6, 'open') returning id::text`, [`H-${W.P0.num}`, W.P0.op, W.B.id, CIU, u, W.T])).id;
          const ayuda = () => q1(`select status as st, refunded_cents::int as dev, offer_cents::int as offer from help_requests where id = $1::bigint`, [hh]);
          return { ...W, h: hh, ayuda, monto: (W.T / 100).toFixed(2) };
        };
        const Mi = await mercado('qi');
        let ra3 = await AYC.responderAyudaCita(Mi.B.id, Mi.P0.num, { decision: 'ok', texto: 'Te devolvemos el pedido entero.', monto: Mi.monto, clave: crypto.randomUUID() }, u, true);
        let ha = await Mi.ayuda();
        F = await filas(Mi.pid);
        ok(ra3.ok && ha.st === 'answered' && ha.dev === Mi.T && F.length === 1 && /^ayb-h/.test(F[0].k), `Ayuda de la cita (mercado): la solicitud dice ${usd(Mi.T)}, con una devolución (${ra3.ok ? ra3.mensaje?.es : ra3.msg.es} · ${ha.dev})`);
        await cuadra(Mi, F[0].k, 'Ayuda de la cita');
        ok((await q1(`select count(*)::int as n from money_alerts where business_id = $1`, [Mi.B.id])).n === 0, 'sin alertas: nadie más tiene que devolver nada');
        const Mj = await mercado('qj');
        stripe = () => 'no';
        ra3 = await AYC.responderAyudaCita(Mj.B.id, Mj.P0.num, { decision: 'ok', texto: 'Te devolvemos el pedido entero.', monto: Mj.monto, clave: crypto.randomUUID() }, u, true);
        stripe = () => null;
        ha = await Mj.ayuda();
        ok(!ra3.ok && ha.dev === 0 && (await cobrosDe(Mj)).c.cliente === 0 && !/To'Latino/.test(ra3.msg.es), `Ayuda de la cita, Stripe dice que no: nada sale, la solicitud en cero y el negocio lee un solo mensaje, sin partes («${ra3.ok ? '' : ra3.msg.es}»)`);

        // ── 8. Quinta revisión (menores de 95ff91ae) ──
        {
        console.log('8 · Menores de la revisión: el reintento de la devolución del cierre, la parte huérfana, la carrera con el webhook, la llave del cierre y «Te llega» sin respuesta');
        const creditos = async (V) => q(`select r.amount_cents as n, r.refund_id::text as rf, r.idem_key as k from drive_recoveries r where r.operation_id = $1::bigint and r.kind = 'share_credit' order by r.id`, [V.P0.op]);
        const huerfana = async (V) => (await q1(`select drive_parte_huerfana($1::bigint) as n`, [V.pid])).n;
        // (1) La devolución del propio cierre falla y se hace otra vez: la primera va estándar (su plan la contó); la que se hace otra vez la paga To'Latino con
        //     la parte del negocio hasta lo que quede. Aquí: el negocio canceló un viaje (recobro $9.75, el pedido sigue), pide OTRO viaje y lo cancela con el
        //     pedido: la estándar de todo ya no cabe en su transferencia (Stripe la rechaza) y el cliente NO se queda sin su devolución.
        const V1 = await viaje('m1');
        const d2 = (await q1(`insert into drive_deliveries (operation_id, city_id, business_id, attempt, external_delivery_id, status, action_if_undeliverable)
                              select o.id, o.city_id, o.business_id, 2, 'tl-x-x-2', 'requesting', 'dispose' from operations o where o.id = $1::bigint returning id::text`, [V1.P0.op])).id;
        await aceptar(d2, C); await mover(d2, 'confirmed', 'cancelled');
        const cierre2 = { entrega: d2, cierre: 'cancela_negocio', cobroDoorDash: C, cancelaPedido: true, actorId: null, motivo: 'El negocio canceló el viaje y el pedido' };
        const c1 = await DR.cerrarDrive(cierre2);
        F = await filas(V1.pid);
        ok(!c1.ok && F.length === 1 && F[0].st === 'failed' && !F[0].kt && F[0].k === `drive-dev-${d2}-p${V1.pid}` && (await cobrosDe(V1)).c.cliente === 0,
          `la devolución del cierre, estándar la primera vez, no cabe en la transferencia tras el recobro: Stripe la rechaza y queda fallida (${F.map((r) => `${r.kt ? 'k' : 's'}:${r.st}`).join(' ')})`);
        const c2 = await DR.cerrarDrive(cierre2);
        F = await filas(V1.pid); S = await partes(V1); let k8 = await cobrosDe(V1);
        ok(c2.ok && F.length === 2 && F[1].st === 'done' && F[1].kt && F[1].n === V1.T && F[1].k === `drive-dev-${d2}-p${V1.pid}` && S.length === 1 && S[0].n === V1.parte && S[0].res === 'done',
          `se hace otra vez (el mismo cierre, la misma llave): la paga To'Latino (keep_transfer) con la parte del negocio hasta lo que le queda (${S[0]?.n}) · ${F.map((r) => `${r.kt ? 'k' : 's'}:${r.st}`).join(' ')}`);
        ok(k8.c.cliente === V1.T && (await P.saldoCuenta(V1.B.acct)).disponible === 0, `el cliente tiene todo (${k8.c.cliente}) y la cuenta del negocio queda en cero, nunca en negativo`);
        const c3 = await DR.cerrarDrive(cierre2);
        ok(c3.ok && (await filas(V1.pid)).length === 2 && (await partes(V1)).length === 1, 'y otra vez más no devuelve ni cobra de nuevo');

        // (4) La devolución estándar tras el reverso es la de SU cierre: no basta con que la llave tenga esa forma.
        const V4 = await viaje('m4');
        const std = (k) => pista(() => q(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values ($1::bigint, 100, 'estándar', 'admin', 'pending', $2)`, [V4.pid, k]));
        ok(await std(`drive-dev-999999999-p${V4.pid}`) === 'drive_conserva', 'una llave con forma de cierre de una entrega que no existe: la base la rechaza (drive_conserva)');
        ok(await std(`drive-dev-${V4.d}-p${V4.pid}`) === 'drive_conserva', 'la de una entrega cuyo cierre no devuelve nada al cliente: rechazada');
        ok(await std(`drive-dev-${d2}-p${V4.pid}`) === 'drive_conserva', 'la del cierre de OTRO pedido: rechazada');
        ok(await pista(() => enTx(async (c) => { await c.query(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values ($1::bigint, 100, 'estándar', 'policy', 'pending', $2)`, [V1.pid, `drive-dev-${d2}-p${V1.pid}-x`]); })) === 'drive_conserva',
          'y una llave parecida a la de su cierre (con algo más): rechazada');

        // (2) La parte huérfana: devolución hecha → parte revertida → Stripe la da por fallida → se devuelve otra vez: al negocio NO se le cobra dos veces.
        const V2 = await viaje('m2');
        const h1 = await cobros.devolverPago({ paymentId: V2.pid, centavos: V2.T, por: 'business', actorId: u, motivo: 'Devolución', idem: `neg-${crypto.randomUUID()}` });
        F = await filas(V2.pid);
        const wf2 = await cobros.devolucionFallidaEnStripe(F[0].sid, 'failed', F[0].n);
        // En Stripe, una devolución fallida le devuelve el dinero al saldo de la plataforma: el simulador, igual (la pagó To'Latino).
        await q(`update sim_intents set refunded_cents = refunded_cents - $2, platform_refunded_cents = platform_refunded_cents - $2 where id = $1`, [V2.P0.pi, F[0].n]);
        ok(h1.ok && wf2 === 'anotada' && await huerfana(V2) === V2.parte && await reversos(V2) === 2, `Stripe da por fallida una devolución cuya parte ya se revirtió: quedan ${V2.parte} cobrados al negocio sin devolución (parte huérfana)`);
        const p10 = Math.floor((1000 * V2.tr) / V2.T);
        const h2 = await cobros.devolverPago({ paymentId: V2.pid, centavos: 1000, por: 'business', actorId: u, motivo: 'Primero $10', idem: `neg-${crypto.randomUUID()}` });
        S = await partes(V2); let Cr = await creditos(V2); F = await filas(V2.pid);
        ok(h2.ok && S.length === 1 && Cr.length === 1 && Cr[0].n === p10 && Cr[0].rf === F[1].id && Cr[0].k === `drive-credito-${F[1].id}` && await reversos(V2) === 2 && await huerfana(V2) === V2.parte - p10,
          `se devuelven $10: su parte (${p10}) ya estaba cobrada; se anota como crédito, sin otra parte ni otro reverso (quedan ${await huerfana(V2)} de crédito)`);
        const h3 = await cobros.devolverPago({ paymentId: V2.pid, centavos: V2.T - 1000, por: 'business', actorId: u, motivo: 'El resto', idem: `neg-${crypto.randomUUID()}` });
        S = await partes(V2); Cr = await creditos(V2); k8 = await cobrosDe(V2);
        ok(h3.ok && S.length === 1 && Cr.length === 2 && Cr[1].n === V2.parte - p10 && await reversos(V2) === 2 && await huerfana(V2) === 0,
          `y el resto: también cuenta lo ya cobrado (${Cr[1]?.n}); al negocio se le revirtió UNA vez su parte (${V2.parte}), no dos`);
        ok(k8.c.cliente === V2.T && k8.c.negocio === 0 && k8.llega === 0 && k8.w.driveDev === V2.parte, `Cobros = Stripe: el cliente con todo, el negocio en cero y la línea de DoorDash con su parte una vez (${k8.w.driveDev})`);
        ok(await pista(() => enTx(async (c) => {
          const id = (await c.query(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, keep_transfer) values ($1::bigint, 100, 'x', 'admin', 'pending', $2, true) returning id::text`, [V4.pid, `x-${crypto.randomUUID()}`])).rows[0].id;
          await DR.anotarParteDevolucion(c, { entrega: V4.d, devolucion: id, centavos: 0, credito: 1, actorId: null });
        })) === 'drive_parte', 'la base no cuenta un crédito que no existe (sin parte huérfana: drive_parte)');

        // (3) La carrera: la parte va en vuelo (Stripe la revierte) y en ese momento llega el webhook que da la devolución por fallida.
        const V3 = await viaje('m3');
        parteContesta = 'red';
        const r3 = await cobros.devolverPago({ paymentId: V3.pid, centavos: V3.T, por: 'business', actorId: u, motivo: 'Devolución', idem: `neg-${crypto.randomUUID()}` });
        F = await filas(V3.pid); S = await partes(V3);
        // (5) «Te llega» con la parte sin respuesta de Stripe: ya resta (está por mandar), así la semana no cambia cuando por fin sale.
        k8 = await cobrosDe(V3);
        ok(r3.ok && S[0].res === 'failed' && S[0].cod === 'red' && k8.w.driveDev === V3.parte && k8.llega === 0 && k8.c.negocio === V3.tr - C,
          `la parte sin respuesta de Stripe (${S[0]?.cod}): «Te llega» ya la resta (${k8.w.driveDev} → te llega ${k8.llega}) aunque Stripe todavía no la revirtió (${k8.c.negocio})`);
        parteContesta = 'si';
        let enVuelo = null;
        alVolver = async () => { enVuelo = await cobros.devolucionFallidaEnStripe(F[0].sid, 'failed', F[0].n); };
        const antes3 = await alerta('transfer_reversal_stuck', `drive-parte-de-fallida:${S[0].id}`);
        const e3 = await DR.ejecutarRecobrosDrive(V3.P0.op);
        al = await alerta('transfer_reversal_stuck', `drive-parte-de-fallida:${S[0].id}`);
        ok(enVuelo === 'anotada' && !antes3 && e3.hechos === 1 && !!al && al.n === V3.parte && al.cuantas === 1 && /revisa que la devolución nueva ya la contó/.test(al.es) && /resuelta a mano \(manual_at\)/.test(al.es),
          `el webhook da la devolución por fallida con la parte en vuelo: al quedar hecha la parte se mira otra vez y el equipo de dinero tiene la alerta («${String(al?.es).slice(0, 90)}…»)`);
        await DR.ejecutarRecobrosDrive(V3.P0.op); await DR.reintentarRecobrosDrive();
        ok((await alerta('transfer_reversal_stuck', `drive-parte-de-fallida:${S[0].id}`)).cuantas === 1 && await huerfana(V3) === V3.parte, 'una sola alerta, y esa parte queda de crédito para la devolución que se haga otra vez');

        // (5) Con la parte sin respuesta y después hecha, «Te llega» dice lo mismo antes y después.
        const V5 = await viaje('m5');
        parteContesta = 'red';
        await cobros.devolverPago({ paymentId: V5.pid, centavos: V5.T, por: 'business', actorId: u, motivo: 'Devolución', idem: `neg-${crypto.randomUUID()}` });
        const a5 = await cobrosDe(V5);
        parteContesta = 'si';
        await DR.ejecutarRecobrosDrive(V5.P0.op);
        const b5 = await cobrosDe(V5);
        ok(a5.llega === 0 && a5.w.drive === V5.tr && b5.llega === a5.llega && b5.w.drive === a5.w.drive && b5.c.negocio === 0, `sin respuesta y después hecha: «Te llega» no cambia (${a5.llega} → ${b5.llega}; DoorDash ${a5.w.drive} → ${b5.w.drive})`);

        // (6) Un cobro de $0 no deja «lo que queda de la transferencia» sin valor.
        const n6 = await pista(() => enTx(async (c) => {
          // Solo aquí, en una transacción que se deshace: sin los disparadores ni las reglas que hoy impiden un cobro de $0 (la función no depende de ellas).
          await c.query(`set local session_replication_role = replica`);
          for (const k of await c.query(`select conname from pg_constraint where conrelid = 'payments'::regclass and contype = 'c'`).then((x) => x.rows)) await c.query(`alter table payments drop constraint "${k.conname}"`);
          await c.query(`update payments set amount_cents = 0, fee_cents = 0 where id = $1::bigint`, [V5.pid]);
          const n = (await c.query(`select drive_transferencia_resta($1::bigint) as n`, [V5.pid])).rows[0].n;
          throw Object.assign(new Error('fin'), { hint: n === null ? 'nulo' : `n=${n}` });
        }));
        ok(/^n=-?\d+$/.test(String(n6)), `drive_transferencia_resta con un cobro de $0: un número (${n6}), no nulo`);
        }
      } finally { P.devolver = dev0; parteContesta = 'si'; alVolver = null; }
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
