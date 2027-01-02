// 9dd-10 (13 dic; LAUNCH «revisión del triángulo») · Lo que el despacho de DoorDash Drive no tenía probado de punta a punta, con los archivos REALES
// (drive-despacho, drive-proveedor, drive-dinero, cobros, la pasarela, mercado, pedido-cancelar y drive-staff) transpilados por pruebas/lib/ts-servidor.cjs,
// contra la base de la corrida, el simulador de pagos y el simulador de la API de Drive (scripts/proveedores-sim):
//   1. Pedido PROGRAMADO (comida, «Lo lleva DoorDash siempre»): el barrido no lo manda antes de tiempo (ni a 21 min de estar listo); a 20 min, sí, con su
//      hora de recogida; cancelarlo antes de despachar (Panel › Cancelar pedido) no le cobra nada a DoorDash ni al negocio (sin entrega, sin libro, sin
//      recobro; al cliente, todo) y cuando llega su hora no sale; un fallo al despacharlo (sin cobertura, tope superado) va al panel con el aviso «Nadie
//      tomó el pedido», igual que uno inmediato.
//   2. Pedido del MERCADO con envío: «Está listo» (pasoMercado real) lo manda a DoorDash cuando su franja empieza dentro de 20 min, con
//      return_to_pickup; si lo pesaron temprano, espera a su franja (como el repartidor del mercado: repartidor-auto) y el barrido lo manda a su hora.
//   3. DoorDash lo DEVUELVE a la tienda (return_to_pickup → returned): el pedido se cierra (sin «Entregado»), se cobra lo real como en la culpa del
//      cliente (§4.8, BO #4) y el dinero se cierra una vez: «customer_fault» con el recobro al negocio (fee + propina) y la vuelta (60 %) que pone
//      To'Latino los primeros 60 días; leerlo otra vez no hace nada dos veces.
//   4. (revisión) El proceso cae entre anotar «returned» y cerrar el pedido (devueltoPorDoorDash falla una vez): el pedido queda «en camino», la tienda NO
//      puede marcarlo «Entregado» y el barrido (paso 3, cerrarSiFalta) lo cierra como devuelto, lo cobra y cierra el dinero.
//   5. (revisión) El tercer camino: «Ofrecer solo» (auto_offer) con la regla «Si mi equipo no puede» ofrece el programado a rep_programado_min (30): sin
//      nadie en línea, respaldoDrive NO lo manda antes de 20 min (ni avisa «nadie»); a 20, sí, con su pickup_time.
// Precondiciones propias (corre dos veces seguidas): sus negocios, su cliente y sus pedidos; enciende «reparto.drive» en hzl solo mientras corre y lo deja
// como estaba. Guardianes driveProgramadoASuHora y driveMercadoDevuelto; al revés: alrevesDriveProgramado.
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const SIMPROV = require('../../scripts/proveedores-sim/sim.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), CIU = 'hzl';
const PUERTO = ENT.P.provDoordash;
process.env.TOLATINO_ENTORNO = 'pruebas';
process.env.DOORDASH_API_BASE = `http://127.0.0.1:${PUERTO}`;
delete process.env.TOLATINO_DRIVE_SIMULADOR;
const DEV = crypto.randomUUID(), KID = crypto.randomUUID(), SEC = crypto.randomBytes(32).toString('base64url');
process.env.DOORDASH_DEVELOPER_ID = DEV; process.env.DOORDASH_KEY_ID = KID; process.env.DOORDASH_SIGNING_SECRET = SEC; process.env.DOORDASH_LLAVES_MODO = 'sandbox';

const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows;
const q1 = async (s, v = []) => (await q(s, v))[0];
const enTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };

class ErrorStripe extends Error {}
const P = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisados = [];
const avisos = { avisar: async (_u, t, v) => { avisados.push(`${t}:${v?.num ?? ''}`); return true; }, avisarMuchos: async () => undefined, avisarNegocio: async (_b, t, v) => { avisados.push(`${t}:${v?.num ?? ''}`); return true; },
  avisarPedido: async (n, t) => { avisados.push(`${t}:${n}`); }, avisarEntregado: async () => undefined };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {} });
const DR = cargar('apps/web/lib/drive-dinero.ts', { './db': D, './cobros': cobros, './dinero-alertas': alertas, './pagos/pasarela': { pasarela: P }, './admin': { auditar: async () => undefined } });
const K = cargar('apps/web/lib/drive-dinero-calculo.ts');
const TOP = cargar('apps/web/lib/topes.ts', { './db': D, './cifrado': { huella: (s) => crypto.createHash('sha256').update(String(s)).digest('hex') } });
const DPR = cargar('apps/web/lib/drive-proveedor.ts', { './db': D, './topes': TOP, './entorno': { ENTORNO: 'pruebas' } });
// Solo las cotizaciones de los negocios de ESTA corrida: el barrido es de todos y también despacha los pedidos vivos que dejaron otras pruebas (din9dd2, adm9dd8).
let COT = 0;
const DP = { ...DPR, cotizarDrive: async (p) => { if (p.negocio.nombre.startsWith('Prueba dd10 ') && !p.negocio.nombre.includes(' ajeno ') && p.negocio.nombre.endsWith(` ${RUN}`)) COT++; return DPR.cotizarDrive(p); } };
const RC = cargar('apps/web/lib/reparto-comun.ts');
// El despacho y el mercado se llaman el uno al otro (el despacho cierra el pedido del mercado; «Está listo» llama al despacho): el mercado entra por su nombre.
let MER = null, caeUnaVez = false;
const merc = { entregadoPorDoorDash: (...a) => MER.entregadoPorDoorDash(...a),
  devueltoPorDoorDash: async (...a) => { if (caeUnaVez) { caeUnaVez = false; throw new Error('el proceso cayó'); } return MER.devueltoPorDoorDash(...a); } };
// 25 dic · La puerta de verdad: con la tarjeta muerta no sale (pedido-sin-cobro › noSaleSinCobro), con la pasarela simulada de aquí.
const SINC = require('../lib/sin-cobro-real.cjs')(D, P);
const DD = cargar('apps/web/lib/drive-despacho.ts', { './zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }), './pedido-sin-cobro': SINC, './db': D, './drive-dinero': DR, './drive-dinero-calculo': K, './drive-proveedor': DP, './reparto-comun': RC, './avisos': avisos,
  './cobros': cobros, './mercado': merc, './correo/recibos': { reciboPedido: async () => undefined }, './drive-firmas': { barridoFirmasDrive: async () => 0, FIRMA_HORAS: 24 } });
const MG = cargar('apps/web/lib/margenes.ts', { './db': D, './admin': { auditar: async () => undefined }, './pagos/pasarela': { pasarela: P } });
MER = cargar('apps/web/lib/mercado.ts', { './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './merc-opciones': cargar('apps/web/lib/merc-opciones.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './alcohol-venta': cargar('apps/web/lib/alcohol-venta.ts', { './db': D, './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'), './alcohol-edad': { declararEdad: async () => ({ ok: false, error: 'sin-edad' }) } }), './dias-especiales': {}, './cobros': cobros, './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './db': D, './menu': { AGOTADO_SQL: 'false' },
  './pagos/pasarela': { pasarela: P }, './pagos/verificacion': { bancoPide: () => null, pideVerificar: () => null }, './pedir': {}, './avisos': avisos, './dinero-alertas': alertas, './margenes': MG,
  './drive-dinero': DR, './drive-dinero-calculo': K, './drive-despacho': DD });
const STAFF = cargar('apps/web/lib/drive-staff.ts', { './admin': { auditar: async () => undefined }, './db': D, './drive-despacho': DD, './drive-dinero': DR });
const CX = cargar('apps/web/lib/pedido-cancelar.ts', { './devuelto-total': cargar('apps/web/lib/devuelto-total.ts', { './acceso-db': { qAcceso: (_a, t, v) => db.query(t, v) } }), './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './pedido-tarde-comun': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/pedido-tarde-comun.ts'), './entrega-tarde-comun': cargar('apps/web/lib/entrega-tarde-comun.ts', { './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts') }), './db': D, './cobros': cobros, './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './pedido-cancelar-comun': cargar('apps/web/lib/pedido-cancelar-comun.ts', { './apartado-soltar-comun': cargar('apps/web/lib/apartado-soltar-comun.ts'), './pedido-tarde-comun': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/pedido-tarde-comun.ts'), './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts') }),
  './drive-staff': STAFF, './pedidos': { devolver: async () => undefined }, './dinero-alertas': alertas, './avisos': avisos, './mercado': MER, './admin': {}, './su-persona': cargar('apps/web/lib/su-persona.ts') });

// La oferta sola (repartidor-auto real) con rep_programado_min = 30 y nadie del equipo en línea (la respuesta de ofrecer sin repartidores en línea).
const RA = cargar('apps/web/lib/repartidor-auto.ts', { './config': { valor: async (k) => (k === 'rep_programado_min' ? 30 : 2) }, './db': D, './reparto-comun': RC, './avisos': avisos,
  './barrido-uno': cargar('apps/web/lib/barrido-uno.ts'), './drive-despacho': DD,
  './repartidor-ofertas': { ofrecer: async () => ({ ok: false, msg: { es: 'Ningún repartidor está en línea ahora.', en: 'No driver is online now.' } }) } });

const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
async function negocio(suf, o = {}) {
  const id = `d9dd10-${RUN}-${suf}`;
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address) values ($1, $2, $3, $4, 'active', '{pedidos}', '+15705550142', '12 N Wyoming St, Hazleton PA 18201')`,
    [id, CIU, o.cat ?? 'NEG-FOOD', `Prueba dd10 ${suf} ${RUN}`]);
  const acct = `acct_sim_dd10${RUN}${suf}`.replace(/[^A-Za-z0-9_]/g, '');
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, acct]);
  await q(`insert into delivery_settings (business_id, auto_offer) values ($1, false) on conflict (business_id) do update set auto_offer = false`, [id]);
  return { id, acct, city: CIU };
}
async function regla(biz, u, o = {}) {
  const x = await DR.guardarReglaDrive(biz, u, { modo: 'always', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800, ...o }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [biz])).id);
  if (!x.ok) throw new Error('regla: ' + x.msg.es);
}
const SUB = 2119, TAX = 127, TIP = 300, PM = 'pm_sim_visa_4242';
const num12 = () => String(1e11 + crypto.randomInt(0, 8e11));
// La comida como la deja pedir.ts con Drive (tarjeta, reparto congelado en la MISMA transacción, retenido y cobrado al aceptar). `listo`/`prog`: minutos
// desde ahora a ready_at / scheduled_at (programado); sin ellos, inmediato.
async function comida(B, u, o = {}) {
  const v = await q1(`select v.regla_id::text as regla, (margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1, true)).* from margen_vigente($2) v`, [SUB, B.city]);
  const R = await DR.reglaDriveDe(db, B.id, B.city);
  const envio = K.cargoDrive(R, SUB), total = SUB + TAX + envio + TIP + v.servicio + v.pequeno, num = num12();
  const op = await enTx(async (c) => {
    const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test,
                                 delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id, details, confirmed_at)
                               values ($1, 'order', $2, $3, $4, 'confirmed', 'accepted', 'delivery', now() + make_interval(mins => $15::int), now() + make_interval(mins => $16::int), $5, $6, $7, 'app', $8, true,
                                       $9, $10, 0, $11, $12, $13::bigint, $14::jsonb, now()) returning id::text`,
      [num, B.city, B.id, u, SUB, TAX, total, crypto.randomUUID(), envio, TIP, v.servicio, v.pequeno, v.regla,
        JSON.stringify({ to: { label: 'Casa', street: '450 Alter St', apt: null, zip: o.zip ?? '18201', mi: 1.2, addressId: null }, drop: { drop: 'mano', at: [], note: null } }),
        o.prog ?? null, o.listo ?? 20])).rows[0].id;
    await DR.congelarDrive(c, id, R);
    return id;
  });
  const ret = await D.tx((c) => cobros.retenerPedido({ negocio: B.id, cuenta: B.acct, clave: crypto.randomUUID(), total, subtotal: SUB, pm: PM, userId: u, numero: num, regla: v.regla, cargos: v.servicio + v.pequeno }, c));
  if (!ret.ok) throw new Error('retener: ' + ret.codigo);
  await D.tx((c) => cobros.registrarRetencion(c, { opId: op, userId: u, negocio: B.id, city: B.city, total, comision: ret.comision, servicio: ret.servicio, r: ret, pm: PM }));
  if (!(await cobros.cobrarOperacion(op))?.ok) throw new Error('cobrar');
  return { op, num, total };
}
// El mercado como lo deja crearPedidoMercado + aceptar + «Mandar peso» (sin nada por peso: el total real es el estimado): tarjeta RETENIDA (se cobra al
// entregar), reparto congelado, «pesado». `franja`: minutos desde ahora al inicio de la franja que eligió el cliente (scheduled_at).
async function mercado(B, u, franja) {
  const v = await q1(`select v.regla_id::text as regla, (margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1, true)).* from margen_vigente($2) v`, [SUB, B.city]);
  const R = await DR.reglaDriveDe(db, B.id, B.city);
  const envio = K.cargoDrive(R, SUB), est = SUB + TAX + envio + v.servicio + v.pequeno, num = `M-${crypto.randomInt(1e8, 2e9)}`;
  const ret = await D.tx((c) => cobros.retenerPedido({ negocio: B.id, cuenta: B.acct, clave: crypto.randomUUID(), total: est, subtotal: SUB, pm: PM, userId: u, numero: num, tipo: 'merc', regla: v.regla, cargos: v.servicio + v.pequeno }, c));
  if (!ret.ok) throw new Error('retener: ' + ret.codigo);
  const op = await enTx(async (c) => {
    const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, scheduled_at, ready_at, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test,
                                 delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id, details, confirmed_at)
                               values ($1, 'market_order', $2, $3, $4, 'confirmed', 'pesado', 'accepted', 'delivery', now() + make_interval(mins => $14::int), now() + make_interval(mins => $14::int), $5, $6, $7, 'app', $8, true,
                                       $9, 0, 0, $10, $11, $12::bigint, $13::jsonb, now()) returning id::text`,
      [num, B.city, B.id, u, SUB, TAX, est, crypto.randomUUID(), envio, v.servicio, v.pequeno, v.regla,
        JSON.stringify({ sub: 'call', est_cents: est, hold_est_cents: est, weighed_at: new Date().toISOString(), to: { label: 'Casa', street: '450 Alter St', apt: null, zip: '18201', mi: 1.2, addressId: null }, avisosDrive: { aceptoEn: new Date().toISOString() } }),
        franja])).rows[0].id;
    await DR.congelarDrive(c, id, R);
    await c.query(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct) values ($1, '{"es":"Arroz","en":"Rice"}', 1, $2, $2, 6)`, [id, SUB]);
    return id;
  });
  await D.tx((c) => cobros.registrarRetencion(c, { opId: op, userId: u, negocio: B.id, city: B.city, total: est, comision: ret.comision, servicio: ret.servicio, r: ret, pm: PM }));
  return { op, num, est };
}
const entregas = async (op) => q(`select id::text, status, external_delivery_id as ext, dispatch_reason as razon, cancel_reason as motivo from drive_deliveries where operation_id = $1::bigint order by drive_deliveries.id`, [op]);
const nadie = (num) => avisados.includes(`biz_reparto_nadie:${num}`);
let SIM;
const cotizaciones = () => COT;
const libro = async (op) => (await q1(`select coalesce(string_agg(l.kind || ':' || l.amount_cents, ' ' order by l.id), '') as l from drive_ledger l join drive_deliveries d on d.id = l.delivery_id where d.operation_id = $1::bigint`, [op])).l;
const recobros = async (op) => (await q1(`select count(*)::int as n from drive_recoveries where operation_id = $1::bigint`, [op])).n;
// «Pasa el tiempo»: el pedido queda a `min` minutos de estar listo (la hora la manda la base; aquí solo se acerca).
const aMinutos = (op, min, col = 'ready_at') => q(`update operations set ${col} = now() + make_interval(mins => $2::int) where id = $1::bigint`, [op, min]);

async function main() {
  const t0 = Date.now();
  SIM = await SIMPROV.iniciar({ doordash: PUERTO });
  SIM.aceptar('doordash', KID, { secreto: SEC, developer: DEV });
  SIM.zonaDd('18299', { cobertura: false }); SIM.zonaDd('18298', { millas: 14 });
  const flag0 = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive'`);
  await q("delete from rate_counters where scope in ('corte', 'corte_fallas') and key_hash = 'doordash'");
  const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Lucía', 'Dd10') returning id::text`, [await telNuevo()])).id;
  const dueno = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Dueña', 'Dd10') returning id::text`, [await telNuevo()])).id;
  try {
    await q(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array[$1]::text[])) where key = 'reparto.drive'`, [CIU]);

    console.log('1 · Pedido programado con DoorDash: a su hora, ni antes ni sin dinero');
    const B1 = await negocio('pr'); await regla(B1.id, dueno);
    const A = await comida(B1, u, { prog: 75, listo: 60 });
    // Uno de otro negocio, ya a su hora, en el mismo barrido (lo que dejan otras pruebas): sale a DoorDash y no cambia la cuenta de aquí.
    const BX = await negocio('ajeno'); await regla(BX.id, dueno); const X = await comida(BX, u, { prog: 25, listo: 10 });
    const c0 = cotizaciones();
    await DD.barridoDrive();
    ok((await entregas(A.op)).length === 0 && cotizaciones() === c0, 'programado a 60 min de estar listo: el barrido no lo manda ni lo cotiza');
    ok((await entregas(X.op)).length === 1, 'el de otro negocio, a su hora, sí sale en ese barrido');
    await aMinutos(A.op, 21);
    await DD.barridoDrive();
    ok((await entregas(A.op)).length === 0 && cotizaciones() === c0, 'a 21 min: todavía no');
    await aMinutos(A.op, 20);
    await DD.barridoDrive();
    let V = await entregas(A.op);
    const cuerpoA = V[0] ? SIM.entregasDd.get(V[0].ext)?.cuerpo ?? {} : {};
    const listoA = new Date((await q1(`select ready_at from operations where id = $1::bigint`, [A.op])).ready_at).getTime();
    ok(V.length === 1 && V[0].status === 'created' && V[0].razon === 'siempre' && cotizaciones() === c0 + 1, `a 20 min de estar listo: DoorDash lo tomó (created, «siempre», una cotización) (${JSON.stringify(V.map((x) => x.status))})`);
    ok(!!cuerpoA.pickup_time && Math.abs(new Date(cuerpoA.pickup_time).getTime() - listoA) < 2000 && cuerpoA.action_if_undeliverable === 'dispose', `con su hora de recogida (pickup_time = la hora de listo: ${cuerpoA.pickup_time}) y comida = dispose`);
    ok((await libro(A.op)) === `fee:-975 tip:-${TIP}`, 'y el libro anotó el costo y la propina al aceptar, como uno inmediato');
    await DD.barridoDrive();
    ok((await entregas(A.op)).length === 1, 'el barrido siguiente no lo manda otra vez');

    // 25 dic (dinero) · A su hora, pero la tarjeta ya no se deja cobrar: no se cotiza ni se pide. En cuanto queda cobrado con otra, el mismo barrido lo manda.
    const Bm = await negocio('mu'); await regla(Bm.id, dueno); const Mu = await comida(Bm, u, { prog: 25, listo: 10 });
    const antesMu = await q1(`select status, failure_code as f from payments where operation_id = $1::bigint and kind = 'full'`, [Mu.op]); await q(`update payments set status = 'held', failure_code = 'canceled' where operation_id = $1::bigint and kind = 'full'`, [Mu.op]);
    const cMu = cotizaciones(); await DD.barridoDrive(); await DD.barridoDrive();
    ok((await entregas(Mu.op)).length === 0 && cotizaciones() === cMu && !(await q1(`select details ? 'rep_nadie' as x from operations where id = $1::bigint`, [Mu.op])).x, 'con la tarjeta muerta DoorDash no recibe el pedido, y no se dice «nadie lo tomó»');
    await q(`update payments set status = $2, failure_code = $3 where operation_id = $1::bigint and kind = 'full'`, [Mu.op, antesMu.status, antesMu.f]); await DD.barridoDrive();
    ok(antesMu.status === 'captured' && (await entregas(Mu.op)).length === 1, 'cobrado, el barrido lo manda solo');

    // Cancelar ANTES de despachar (Panel › Cancelar pedido, el dueño): sin entrega, nada a DoorDash ni al negocio; al cliente, todo.
    const Bc = await negocio('cx'); await regla(Bc.id, dueno);
    const Cx = await comida(Bc, u, { prog: 120, listo: 105 });
    await DD.barridoDrive();
    const c1 = cotizaciones();
    const r = await CX.cancelarAceptadoNegocio({ negocio: Bc.id, numero: Cx.num, userId: dueno, motivo: 'cierre', texto: null, puedeDrive: true });
    const pg = await q1(`select status, amount_cents as cobrado, refunded_cents as devuelto from payments where operation_id = $1::bigint and kind = 'full'`, [Cx.op]);
    ok(r.ok && (await q1(`select status from operations where id = $1::bigint`, [Cx.op])).status === 'cancelled', `cancelado por el negocio antes de su hora (${r.ok ? 'ok' : r.msg.es})`);
    ok((await entregas(Cx.op)).length === 0 && cotizaciones() === c1 && (await libro(Cx.op)) === '' && (await recobros(Cx.op)) === 0,
      'sin entrega de DoorDash, sin cotizar, sin libro y sin recobro: DoorDash no cobra nada y al negocio no se le carga nada de DoorDash');
    ok(pg.devuelto === pg.cobrado && pg.cobrado === Cx.total && pg.status === 'refunded', `al cliente, todo de vuelta (${pg.devuelto} de ${pg.cobrado}, ${pg.status})`);
    await aMinutos(Cx.op, 5);
    await DD.barridoDrive();
    ok((await entregas(Cx.op)).length === 0 && cotizaciones() === c1, 'llegada su hora, el pedido cancelado no sale a DoorDash');

    // Un fallo al despacharlo: al panel, como uno inmediato.
    for (const [zip, que] of [['18299', 'sin cobertura'], ['18298', 'tope superado']]) {
      const Bf = await negocio(`f${zip.slice(-1)}`); await regla(Bf.id, dueno, zip === '18298' ? { tope: 100 } : {});
      const Pg = await comida(Bf, u, { prog: 60, listo: 45, zip }), Im = await comida(Bf, u, { zip });
      await DD.barridoDrive();
      const VPg0 = await entregas(Pg.op), VIm = await entregas(Im.op);
      ok(VPg0.length === 0 && VIm.length === 1 && VIm[0].status === 'quote_rejected' && nadie(Im.num), `${que}, inmediato: rechazado y al panel con «Nadie tomó el pedido»; el programado sigue esperando su hora`);
      await aMinutos(Pg.op, 15);
      await DD.barridoDrive();
      const VPg = await entregas(Pg.op);
      ok(VPg.length === 1 && VPg[0].status === 'quote_rejected' && VPg[0].motivo === VIm[0].motivo && nadie(Pg.num) && (await libro(Pg.op)) === '' && (await recobros(Pg.op)) === 0,
        `${que}, programado a su hora: lo mismo (rechazado «${VPg[0]?.motivo}», al panel con el aviso, sin libro ni recobro)`);
      await DD.barridoDrive();
      ok((await entregas(Pg.op)).length === 1, `${que}: ya en el panel, el barrido no lo vuelve a mandar`);
    }

    console.log('2 · Mercado por DoorDash: «Está listo» y su franja');
    const BM = await negocio('mk', { cat: 'NEG-MERC' }); await regla(BM.id, dueno);
    const M1 = await mercado(BM, u, 10);
    const c2 = cotizaciones();
    const l1 = await MER.pasoMercado(BM.id, M1.num, 'listo', dueno);
    V = await entregas(M1.op);
    const cuerpoM = V[0] ? SIM.entregasDd.get(V[0].ext)?.cuerpo ?? {} : {};
    ok(l1.ok && V.length === 1 && V[0].status === 'created' && cotizaciones() === c2 + 1, `«Está listo» con la franja a 10 min: DoorDash lo tomó al momento (${l1.ok ? 'ok' : l1.msg.es}; ${JSON.stringify(V.map((x) => x.status))})`);
    ok(cuerpoM.action_if_undeliverable === 'return_to_pickup' && cuerpoM.tip === 0,
      `al mercado: return_to_pickup (lo que no se entrega vuelve a la tienda), sin propina (${cuerpoM.action_if_undeliverable}, ${cuerpoM.tip})`);
    ok((await q1(`select status_detail from operations where id = $1::bigint`, [M1.op])).status_detail === 'listo' && !avisados.includes(`merc_listo:${M1.num}`),
      'el pedido queda «listo» y al cliente no le llega «listo para recoger» (lo lleva DoorDash)');
    const M2 = await mercado(BM, u, 150);
    const c3 = cotizaciones();
    const l2 = await MER.pasoMercado(BM.id, M2.num, 'listo', dueno);
    await DD.barridoDrive();
    ok(l2.ok && (await entregas(M2.op)).length === 0 && cotizaciones() === c3 && (await q1(`select status_detail from operations where id = $1::bigint`, [M2.op])).status_detail === 'listo',
      'pesado temprano (franja a 2 h 30): queda «listo» y DoorDash espera a su franja (ni al marcarlo ni en el barrido)');
    await aMinutos(M2.op, 15, 'scheduled_at');
    await DD.barridoDrive();
    V = await entregas(M2.op);
    ok(V.length === 1 && V[0].status === 'created' && cotizaciones() === c3 + 1, `a 15 min de su franja, el barrido lo manda (${JSON.stringify(V.map((x) => x.status))})`);
    const cuerpoM2 = V[0] ? SIM.entregasDd.get(V[0].ext)?.cuerpo ?? {} : {}, franjaM2 = new Date((await q1(`select scheduled_at from operations where id = $1::bigint`, [M2.op])).scheduled_at).getTime();
    ok(!!cuerpoM2.pickup_time && Math.abs(new Date(cuerpoM2.pickup_time).getTime() - franjaM2) < 2000, `con la hora de su franja como pickup_time (no la de «Está listo»: ${cuerpoM2.pickup_time})`);

    console.log('3 · DoorDash lo devuelve a la tienda (return_to_pickup): el pedido y el dinero se cierran');
    const d1 = (await entregas(M1.op))[0];
    const pre = await q1(`select status, held_cents as retenido from payments where operation_id = $1::bigint and kind = 'full'`, [M1.op]);
    ok(pre.status === 'held' && pre.retenido === M1.est, 'antes de terminar, el mercado sigue retenido (se cobra al terminar)');
    for (const e of ['confirmed', 'picked_up', 'enroute_to_dropoff', 'enroute_to_return', 'arrived_at_return', 'returned']) { SIM.avanzarDd(d1.ext, e); await DD.sincronizarDrive(d1.id, 'webhook'); }
    const o1 = await q1(`select status, stage, status_detail as det from operations where id = $1::bigint`, [M1.op]);
    const p1 = await q1(`select status, amount_cents as cobrado from payments where operation_id = $1::bigint and kind = 'full'`, [M1.op]);
    const k1 = await q1(`select k.closing, k.customer_refund_cents as cliente from drive_closures k where k.operation_id = $1::bigint`, [M1.op]);
    const s1 = await q1(`select fee_cents as fee, tip_cents as tip from drive_deliveries where id = $1::bigint`, [d1.id]);
    const R1 = K.recobroDe(s1.fee, s1.tip), F1 = K.cargoVuelta(s1.fee);
    ok((await entregas(M1.op))[0].status === 'returned', 'la entrega quedó devuelta');
    ok(o1.status === 'done' && o1.stage !== 'delivered' && o1.det === 'devuelto', `el pedido se cierra como devuelto a la tienda, nunca «Entregado» (${o1.status}/${o1.stage}/${o1.det})`);
    ok(await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'drive_returned'`, [M1.op]).then((x) => x.n === 1)
      && !(await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'delivered'`, [M1.op])).n, 'su rastro: «DoorDash lo devolvió a la tienda», sin «Entregado»');
    ok(p1.status === 'captured' && p1.cobrado === M1.est, `culpa del cliente (§4.8, BO #4): se cobra lo real, como al entregar (${p1.status}, ${p1.cobrado} de ${M1.est})`);
    ok(k1?.closing === 'customer_fault' && k1.cliente === 0, `el dinero de DoorDash se cierra UNA vez como culpa del cliente, sin devolución (${k1?.closing})`);
    ok((await libro(M1.op)) === `fee:-${s1.fee} return_fee:-${F1} absorbed:${F1}`, `el libro: el costo, la vuelta (60 %, ${F1}) y que la pone To'Latino los primeros 60 días (${await libro(M1.op)})`);
    const rv = await q1(`select coalesce(sum(amount_cents) filter (where kind = 'reverse'), 0)::int as rev, coalesce(sum(amount_cents) filter (where kind = 'carry'), 0)::int as deuda from drive_recoveries where operation_id = $1::bigint`, [M1.op]);
    ok(rv.rev + rv.deuda === R1, `al negocio se le recobra la entrega (fee ${s1.fee} + propina ${s1.tip} = ${R1}; reverso ${rv.rev} + deuda ${rv.deuda})`);
    await DD.sincronizarDrive(d1.id, 'sweep'); await DD.barridoDrive(); await MER.repararMercado(BM.id);
    ok((await q1(`select count(*)::int as n from drive_closures where operation_id = $1::bigint`, [M1.op])).n === 1 && (await recobros(M1.op)) === (await q1(`select count(*)::int as n from drive_recoveries where operation_id = $1::bigint`, [M1.op])).n
      && (await q1(`select count(*)::int as n from payments where operation_id = $1::bigint and status = 'captured'`, [M1.op])).n === 1 && rv.rev + rv.deuda === (await q1(`select coalesce(sum(amount_cents), 0)::int as n from drive_recoveries where operation_id = $1::bigint and kind in ('reverse', 'carry')`, [M1.op])).n,
      'leerlo otra vez (aviso, barrido, reparar el mercado) no cierra, no cobra ni recobra dos veces');
    const mk = await MER.pasoMercado(BM.id, M1.num, 'entregado', dueno);
    ok(!mk.ok, `y el mercado ya no lo puede marcar «Entregado» (${mk.ok ? 'ok' : mk.msg.es})`);
    ok(avisados.filter((x) => x === `merc_devuelto:${M1.num}`).length === 1 && avisados.filter((x) => x === `biz_merc_devuelto:${M1.num}`).length === 1,
      'avisos una vez: al cliente («no se pudo entregar», se cobra lo preparado) y al negocio («vuelve a tu tienda»)');

    console.log('4 · El proceso cae entre «returned» y cerrar el pedido: el barrido lo termina');
    const M3 = await mercado(BM, u, 10);
    await MER.pasoMercado(BM.id, M3.num, 'listo', dueno);
    const d3 = (await entregas(M3.op))[0];
    caeUnaVez = true;
    for (const e of ['confirmed', 'picked_up', 'enroute_to_dropoff', 'enroute_to_return', 'arrived_at_return', 'returned']) { SIM.avanzarDd(d3.ext, e); await DD.sincronizarDrive(d3.id, 'webhook').catch(() => undefined); }
    const o3a = await q1(`select status, status_detail as det from operations where id = $1::bigint`, [M3.op]);
    ok(!caeUnaVez && (await entregas(M3.op))[0].status === 'returned' && o3a.status === 'confirmed' && (await q1(`select count(*)::int as n from drive_closures where operation_id = $1::bigint`, [M3.op])).n === 0
      && (await q1(`select status from payments where operation_id = $1::bigint and kind = 'full'`, [M3.op])).status === 'held',
      `cayó: la entrega quedó «returned» y el pedido sin cerrar ni cobrar (${o3a.status}/${o3a.det})`);
    const mk3 = await MER.pasoMercado(BM.id, M3.num, 'entregado', dueno);
    ok(!mk3.ok && /devolvió/.test(mk3.msg?.es ?? ''), `mientras tanto la tienda no lo puede marcar «Entregado» (${mk3.ok ? 'ok' : mk3.msg.es})`);
    await DD.barridoDrive();
    const o3 = await q1(`select status, stage, status_detail as det from operations where id = $1::bigint`, [M3.op]);
    const p3 = await q1(`select status, amount_cents as cobrado from payments where operation_id = $1::bigint and kind = 'full'`, [M3.op]);
    const k3 = await q1(`select k.closing from drive_closures k where k.operation_id = $1::bigint`, [M3.op]);
    ok(o3.status === 'done' && o3.det === 'devuelto' && o3.stage !== 'delivered' && p3.status === 'captured' && p3.cobrado === M3.est && k3?.closing === 'customer_fault',
      `el barrido (paso 3) lo cierra como devuelto, lo cobra y cierra el dinero una vez (${o3.status}/${o3.det}, ${p3.status} ${p3.cobrado}, ${k3?.closing})`);
    await DD.barridoDrive();
    ok((await q1(`select count(*)::int as n from drive_closures where operation_id = $1::bigint`, [M3.op])).n === 1 && avisados.filter((x) => x === `merc_devuelto:${M3.num}`).length === 1, 'otra vuelta del barrido no hace nada dos veces');

    console.log('5 · «Ofrecer solo» con «Si mi equipo no puede»: el programado no sale a DoorDash antes de su hora');
    const B5 = await negocio('ao'); await regla(B5.id, dueno, { modo: 'fallback' });
    await q(`update delivery_settings set auto_offer = true where business_id = $1`, [B5.id]);
    const F5 = await comida(B5, u, { prog: 40, listo: 25 });
    const c5 = cotizaciones();
    await RA.asignarSolos({ negocio: B5.id, numero: F5.num });
    await DD.barridoDrive();
    ok((await entregas(F5.op)).length === 0 && cotizaciones() === c5 && !nadie(F5.num) && !(await q1(`select details ? 'rep_nadie' as x from operations where id = $1::bigint`, [F5.op])).x,
      'a 25 min (dentro de los 30 de la oferta sola), nadie en línea: ni DoorDash ni «Nadie tomó el pedido»; espera su hora');
    await aMinutos(F5.op, 20);
    await RA.asignarSolos({ negocio: B5.id, numero: F5.num });
    V = await entregas(F5.op);
    const cuerpo5 = V[0] ? SIM.entregasDd.get(V[0].ext)?.cuerpo ?? {} : {}, listo5 = new Date((await q1(`select ready_at from operations where id = $1::bigint`, [F5.op])).ready_at).getTime();
    ok(V.length === 1 && V[0].status === 'created' && V[0].razon === 'nadie_en_linea' && !nadie(F5.num) && Math.abs(new Date(cuerpo5.pickup_time ?? 0).getTime() - listo5) < 2000,
      `a 20 min, la oferta sola lo manda a DoorDash (${JSON.stringify(V.map((x) => x.status + '/' + x.razon))}) con su pickup_time`);

    console.log(`   · ${checks} comprobaciones en ${Math.round((Date.now() - t0) / 1000)} s`);
  } finally {
    await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive'`, [flag0?.enabled ?? false, flag0?.scope ?? 'all', flag0?.cities ?? []]).catch((e) => console.log('  ✗ no pude dejar reparto.drive como estaba: ' + e.message));
    await q("delete from rate_counters where scope in ('corte', 'corte_fallas')").catch(() => undefined);
    await SIM?.cerrar?.();
    await db.end().catch(() => undefined);
  }
  console.log(fallas ? `✗ dlv9dd10: ${fallas} de ${checks} fallaron` : `✓ dlv9dd10: ${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
}
main().catch((e) => { console.error('✗ dlv9dd10:', e); process.exit(1); });
