// 9dd-3 (11 dic; BN, BO, BP y BQ; plan docs/diseno/plan/doordash-drive.md §1, §2.2, §3, §4.7 y §4.8) · El DESPACHO de DoorDash Drive, con los archivos
// REALES (drive-despacho, drive-proveedor, drive-dinero, cobros, la pasarela, repartidor-ofertas, repartidor-auto y la ruta del webhook) transpilados por
// pruebas/lib/ts-servidor.cjs, contra la base de la corrida, el simulador de pagos y el simulador de la API de Drive (scripts/proveedores-sim):
//   0. Quién lleva (quienLleva) y el llavero: las llaves de DoorDash con su modo (sandbox en pruebas; producción solo en producción), sin modo no firman.
//   1. El equipo acepta: la oferta sola sale al equipo en línea y DoorDash no se llama; con el repartidor puesto, la base no deja crear un Drive.
//   2. Nadie en línea → DoorDash (desde la oferta sola: el respaldo; sin aviso «nadie»). Nadie acepta (agotó los intentos) → DoorDash.
//   3. Sin cobertura → panel (aviso «nadie»). Tope superado → panel. Cocina de casa con «reparto.drive_sin_cocinas_casa» → no va (ni la base lo deja).
//      Alcohol → nunca (la base lo rechaza con drive_alcohol). Con Drive vivo el equipo no lo toma (ni ofrecer, ni la base).
//   4. Idempotencia: 50 «Mandar» a la vez → UNA entrega y UNA cotización en DoorDash.
//   5. El webhook (la ruta real): sin llave 401, cuerpo grande 413, estado inventado 400, desconocida 200 sin nada, repetido ×3 una vez, desordenado no
//      retrocede (lo que manda es la lectura de la API); hasta entregado: el pedido entregado y el dinero cerrado (drive_closures «delivered»).
//   6. Cancelar: antes del Dasher se cancela y se cierra («cancela_negocio», con devolución si cancela el pedido); después, 409 y a soporte.
//   7-8. Lo que la base no deja anotar se deshace en DoorDash; si DoorDash no deja (409), en soporte y el pedido NO va al panel.
//   9. (revisión, BLOQUEA) Cancelar desde el panel la que quedó en soporte pidiendo: si DoorDash no deja, sigue viva (ni el equipo la toma ni el barrido la
//      manda otra vez); si deja, cancelada. 10. Soporte atascado más de SOPORTE_HORAS: un aviso al equipo de dinero de SU ciudad (no al de otra), una
//      vez; con lib/avisos.ts real, la marca (notifications ref drive_soporte) se escribe.
//   11. (revisión 4) La carrera «cancelar desde el panel mientras DoorDash acepta»: pidiendo, no se acepta; con el «aceptar» en vuelo, no se cancela aquí;
//      pasado ese tiempo, la cotización se cancela primero en DoorDash, y lo que DoorDash aceptó sobre una ya cancelada es HUÉRFANA: se cancela allá
//      (con rastro) o, si no deja, rastro + marca «huerfana:» + aviso al equipo al momento, y el barrido la vuelve a cancelar.
//   12. (revisión 5, capa 3) Nada se suelta aquí por un «no» de DoorDash que no sea suyo: A un 404 sin unknown_delivery_id al cancelar; B un 400; C aceptada()
//      con su guarda; D la atascada del barrido y el 404 de la lectura; E la huérfana ya cancelada allá y su marca propia; F la que canceló el negocio.
//   13. (revisión 6) La atascada sin respuesta (o con Drive apagado) pasa a soporte con aviso a los SIN_RESPUESTA_MIN; rechazar sin tocar la fila no manda
//      al panel; la cuenta de DoorDash se anota al aceptar y un 404 de otra cuenta va a soporte.
//   14. Liberar a mano la que quedó en soporte y DoorDash nunca resolvió (lib/drive-liberar.ts): dos firmas de personas distintas con permiso y ciudad;
//      la misma dos veces, otra ciudad, sin soporte o viva en DoorDash → no; doble llamada → «ya»; liberada → panel y driveVivo false.
// Precondiciones propias (corre dos veces seguidas): sus negocios, su cliente y sus pedidos; enciende «reparto.drive» en hzl solo mientras corre y lo deja
// como estaba. Guardianes driveWebhookConLlave, driveIdempotente, driveDineroConPermiso, driveLiberarDosFirmas, driveLlaveDelEntorno; al revés: alrevesDriveWebhook, alrevesDriveIdem.
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const SIMPROV = require('../../scripts/proveedores-sim/sim.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const hex = () => crypto.randomBytes(6).toString('hex');
const RUN = hex().slice(0, 8), CIU = 'hzl';
const PUERTO = ENT.P.provDoordash;
process.env.TOLATINO_ENTORNO = 'pruebas';
process.env.DOORDASH_API_BASE = `http://127.0.0.1:${PUERTO}`;
delete process.env.TOLATINO_DRIVE_SIMULADOR;
const DEV = crypto.randomUUID(), KID = crypto.randomUUID(), SEC = crypto.randomBytes(32).toString('base64url'), WH = crypto.randomBytes(36).toString('base64url');
process.env.DOORDASH_DEVELOPER_ID = DEV; process.env.DOORDASH_KEY_ID = KID; process.env.DOORDASH_SIGNING_SECRET = SEC; process.env.DOORDASH_WEBHOOK_AUTH = WH;

const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows;
const q1 = async (s, v = []) => (await q(s, v))[0];
const pista = async (f) => { try { await f(); return null; } catch (e) { return e.hint || e.code || String(e.message).slice(0, 80); } };
const enTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };

class ErrorStripe extends Error {}
const P = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisados = [], muchos = [];
const avisos = { avisar: async (u, t) => { avisados.push(t); return true; }, avisarMuchos: async (ids, t, v, o) => { muchos.push({ ids, t, v, o }); }, avisarNegocio: async (_b, t, v) => { avisados.push(`${t}:${v?.num ?? ''}`); return true; },
  avisarPedido: async (_n, t) => { avisados.push(t); }, avisarEntregado: async () => { avisados.push('entregado'); } };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {} });
const DR = cargar('apps/web/lib/drive-dinero.ts', { './db': D, './cobros': cobros, './dinero-alertas': alertas, './pagos/pasarela': { pasarela: P }, './admin': { auditar: async () => undefined } });
const K = cargar('apps/web/lib/drive-dinero-calculo.ts');
const TOP = cargar('apps/web/lib/topes.ts', { './db': D, './cifrado': { huella: (s) => crypto.createHash('sha256').update(String(s)).digest('hex') } });
const cargarProv = () => cargar('apps/web/lib/drive-proveedor.ts', { './db': D, './topes': TOP, './entorno': { ENTORNO: 'pruebas' } });
const DP = cargarProv();
const RC = cargar('apps/web/lib/reparto-comun.ts');
const MERC = { entregadoPorDoorDash: async () => false };
const depsDD = { './zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }), './pedido-sin-cobro': require('../lib/sin-cobro-real.cjs')(D, P), './db': D, './drive-dinero': DR, './drive-dinero-calculo': K, './drive-proveedor': DP, './reparto-comun': RC, './avisos': avisos,
  './cobros': cobros, './mercado': MERC, './correo/recibos': { reciboPedido: async () => undefined } };
const DD = cargar('apps/web/lib/drive-despacho.ts', depsDD);
// El aviso REAL (lib/avisos.ts; sin push ni SMS) para ver la marca del soporte (notifications ref drive_soporte) escrita de verdad.
const avisosReal = cargar('apps/web/lib/avisos.ts', { './silencio': cargar('apps/web/lib/silencio.ts'), './solicitud-cerrada': cargar('apps/web/lib/solicitud-cerrada.ts', { './fotos-privadas': { DESTINO_VIVO: 'true' } }), './delicado': cargar('apps/web/lib/delicado.ts', { './db': D }), './aviso-neutro': { neutroDe: async () => null }, './db': D, './entorno': { MODO_SMS: 'pruebas' }, './sms': { enviarSms: async () => null },
  './push/cola': { canales: async () => [], destino: (u, app, can) => `t.user_id = ${u} and t.app = ${app} and t.provider = any(${can})`, encolar: async () => 0, estadoPushSql: (_u, _tp, _tz, can) => `(case when ${can} is null then 'no' else 'no' end)` },
  './cifrado': { huella: (t) => crypto.createHash('sha256').update(String(t)).digest('hex'), cifrar: (t) => t }, './devolucion-cancelar': {} });
const DDn = cargar('apps/web/lib/drive-despacho.ts', { ...depsDD, './avisos': avisosReal });
// La carrera (11): el mismo adaptador, con un gancho justo antes de cotizar o de aceptar (y uno después de aceptar) para meter ahí lo que hace el panel.
let carrera = null;
const DPr = { ...DP,
  cotizarDrive: async (p) => { const c = carrera; if (c?.cotizando) { carrera = null; await c.cotizando(p.idEntrega); } return DP.cotizarDrive(p); },
  aceptarDrive: async (id, o) => { const c = carrera; if (!c?.antes) return DP.aceptarDrive(id, o); carrera = null; await c.antes(id); const r = await DP.aceptarDrive(id, o); if (c.despues) await c.despues(id); return r; } };
const DDr = cargar('apps/web/lib/drive-despacho.ts', { ...depsDD, './drive-proveedor': DPr });
const OF = cargar('apps/web/lib/repartidor-ofertas.ts', { './repartidor-pase': require('../lib/pase-real.cjs')(D), './config': { valor: async () => 30 }, './db': D, './reparto-comun': RC, './admin': { auditar: async () => undefined }, './ruta': {}, './ruta-servidor': {},
  './drive-despacho': DD });
const AUTO = cargar('apps/web/lib/repartidor-auto.ts', { './config': { valor: async (k) => (k === 'rep_auto_intentos' ? 2 : 30) }, './db': D, './reparto-comun': RC, './repartidor-ofertas': OF, './avisos': avisos,
  './drive-despacho': DD });
// La ruta del webhook, real, con un NextResponse mínimo.
class NR { constructor(b, i = {}) { this.status = i.status ?? 200; this.cuerpo = b; } static json(b, i = {}) { return new NR(JSON.stringify(b), i); } }
const WEB = cargar('apps/web/app/api/doordash/webhook/route.ts', { 'next/server': { NextResponse: NR }, '@/lib/db': D, '@/lib/drive-proveedor': DP, '@/lib/drive-despacho': DD });
const aviso = (cuerpo, auth = WH) => WEB.POST(new Request('http://x/api/doordash/webhook', { method: 'POST', headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) }, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }));

const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
async function negocio(sufijo, o = {}) {
  const id = `d9dd3-${RUN}-${sufijo}`;
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address, works_from_home) values ($1, $2, $3, $4, 'active', '{pedidos}', '+15705550142', '12 N Wyoming St, Hazleton PA 18201', $5)`,
    [id, CIU, o.cat ?? 'NEG-FOOD', `Prueba dd3 ${sufijo} ${RUN}`, !!o.casa]);
  const acct = `acct_sim_dd3${RUN}${sufijo}`.replace(/[^A-Za-z0-9_]/g, '');
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, acct]);
  await q(`insert into delivery_settings (business_id, auto_offer) values ($1, $2) on conflict (business_id) do update set auto_offer = excluded.auto_offer`, [id, o.autoOffer ?? true]);
  return { id, acct, city: CIU };
}
async function regla(biz, u, o = {}) {
  const x = await DR.guardarReglaDrive(biz, u, { modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800, ...o }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [biz])).id);
  if (!x.ok) throw new Error('regla: ' + x.msg.es);
}
async function repartidor(biz, online) {
  const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Rep', 'Dd3') returning id::text`, [await telNuevo()])).id;
  return (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) values ($1, $2, 'Rep Dd3', $3, 'auto', 'active', $4, now(), now()) returning id::text`,
    [biz, u, await telNuevo(), online])).id;
}
// El pedido como lo deja pedir.ts con Drive: con tarjeta, el reparto congelado en la MISMA transacción, retenido y cobrado (la comida se cobra al aceptar).
const SUB = 2119, TAX = 127, TIP = 300, PM = 'pm_sim_visa_4242';
async function pedido(B, u, o = {}) {
  const v = await q1(`select v.regla_id::text as regla, (margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1, true)).* from margen_vigente($2) v`, [SUB, B.city]);
  const R = await DR.reglaDriveDe(db, B.id, B.city);
  const envio = R ? K.cargoDrive(R, SUB) : 300;
  const total = SUB + TAX + envio + TIP + v.servicio + v.pequeno;
  const num = String(1e11 + crypto.randomInt(0, 8e11));
  const addr = (await q1(`insert into user_addresses (user_id, label, street, zip, city_id) values ($1, 'casa', '450 Alter St', $2, $3) returning id::text`, [u, o.zip ?? '18201', CIU])).id;
  const op = await enTx(async (c) => {
    const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test,
                                 delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id, details, confirmed_at)
                               values ($1, 'order', $2, $3, $4, 'confirmed', 'accepted', 'delivery', $5, $6, $7, 'app', $8, true, $9, $10, 0, $11, $12, $13::bigint, $14::jsonb, now()) returning id::text`,
      [num, B.city, B.id, u, SUB, TAX, total, crypto.randomUUID(), envio, TIP, v.servicio, v.pequeno, v.regla, JSON.stringify({ to: { label: 'Casa', street: '450 Alter St', apt: null, zip: o.zip ?? '18201', mi: 1.2, addressId: addr }, drop: { drop: 'mano', at: [], note: 'Tocar el timbre' } })])).rows[0].id;
    if (R) await DR.congelarDrive(c, id, R);
    for (const it of o.items ?? []) await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct) values ($1, $2, '{"es":"x","en":"x"}', 1, 100, 100, 0)`, [id, it]);
    return id;
  });
  const ret = await D.tx((c) => cobros.retenerPedido({ negocio: B.id, cuenta: B.acct, clave: crypto.randomUUID(), total, subtotal: SUB, pm: PM, userId: u, numero: num, regla: v.regla, cargos: v.servicio + v.pequeno }, c));
  if (!ret.ok) throw new Error('retener: ' + ret.codigo);
  await D.tx((c) => cobros.registrarRetencion(c, { opId: op, userId: u, negocio: B.id, city: B.city, total, comision: ret.comision, servicio: ret.servicio, r: ret, pm: PM }));
  const cob = await cobros.cobrarOperacion(op);
  if (!cob?.ok) throw new Error('cobrar');
  return { op, num, total };
}
const vivas = async (op) => (await q(`select id::text, status, external_delivery_id as ext, dispatch_reason as razon, support_at is not null as soporte from drive_deliveries where operation_id = $1::bigint order by drive_deliveries.id`, [op]));
const nadie = (num) => avisados.includes(`biz_reparto_nadie:${num}`);
const cotizaciones = (ext) => SIM.registro.filter((r) => r.prov === 'doordash' && r.metodo === 'POST' && r.ruta === '/drive/v2/quotes').length;
let SIM;

async function main() {
  const t0 = Date.now();
  SIM = await SIMPROV.iniciar({ doordash: PUERTO });
  SIM.aceptar('doordash', KID, { secreto: SEC, developer: DEV });
  SIM.zonaDd('18299', { cobertura: false }); SIM.zonaDd('18298', { millas: 14 });
  const flag0 = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive'`);
  const fc = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive_sin_cocinas_casa'`);
  await q("delete from rate_counters where scope in ('corte', 'corte_fallas', 'drive_probar') and key_hash = 'doordash' or scope = 'drive_probar'");
  const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'María', 'Dd3') returning id::text`, [await telNuevo()])).id;
  const adm = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Equipo', 'Dd3') returning id::text`, [await telNuevo()])).id;
  const admOtra = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Otra', 'Dd3') returning id::text`, [await telNuevo()])).id;
  try {
    console.log('0 · Quién lleva y el llavero (sandbox / producción)');
    const L = (x) => DD.quienLleva({ modo: 'fallback', drivePuede: true, equipoEnLinea: true, equipoAgoto: false, cotizacion: null, ...x });
    ok(L({}) === 'equipo' && L({ equipoEnLinea: false }) === 'drive' && L({ equipoAgoto: true }) === 'drive' && L({ modo: 'always' }) === 'drive', 'el equipo primero; nadie en línea o nadie acepta → DoorDash; «always» → DoorDash');
    ok(L({ equipoEnLinea: false, cotizacion: { cobertura: false, dentroDelTope: true } }) === 'panel' && L({ equipoEnLinea: false, cotizacion: { cobertura: true, dentroDelTope: false } }) === 'panel', 'sin cobertura o con el tope superado → panel');
    ok(L({ equipoEnLinea: false, drivePuede: false }) === 'panel' && L({ modo: 'off', equipoEnLinea: false }) === 'panel' && L({ modo: 'always', drivePuede: false }) === 'equipo', 'DoorDash no se puede (cocina de casa, alcohol, apagado) → equipo o panel');
    const LV = cargar('apps/web/lib/tiendas/llavero.ts', { '../db': D, '../admin': { auditar: async () => undefined } });
    const dev = crypto.randomUUID();
    const r1 = LV.revisarTexto('doordash_developer_id', dev, 'pruebas'), r2 = LV.revisarTexto('doordash_developer_id', dev, 'pruebas', 'produccion'), r3 = LV.revisarTexto('doordash_developer_id', dev, 'pruebas', 'sandbox');
    const r4 = LV.revisarTexto('doordash_key_id', dev, 'produccion', 'sandbox'), r5 = LV.revisarTexto('doordash_key_id', dev, 'produccion', 'produccion'), r6 = LV.revisarTexto('doordash_webhook_auth', WH, 'pruebas');
    ok(!r1.ok && !r2.ok && r3.ok && r3.meta.modo === 'prueba' && !r4.ok && r5.ok && r5.meta.modo === 'real' && r6.ok && !r6.meta.modo,
      'llavero: sin modo no entra; en pruebas solo la del sandbox («prueba»), en producción solo la de producción («real»); la clave de los avisos no lleva modo');
    process.env.DOORDASH_LLAVES_MODO = 'produccion';
    ok(DP.modoDrive() === 'apagado' && !DP.llavesDelEntorno() && (await DP.probarDoordash()).resultado === 'otro_entorno', 'llaves del entorno declaradas de PRODUCCIÓN en pruebas: apagado, nada firma y «Probar» dice otro_entorno');
    let r = await DP.cotizarDrive({ idEntrega: 'tl-hzl-x-1', numeroPedido: '1', negocio: { nombre: 'x', telefono: '+15705550142', direccion: { calle: '1 A St', apto: null, ciudad: 'Hazleton', estado: 'PA', zip: '18201' }, instrucciones: null },
      cliente: { nombre: 'María', telefono: '+15705550143', direccion: { calle: '2 B St', apto: null, ciudad: 'Hazleton', estado: 'PA', zip: '18201' }, instrucciones: null }, articulos: 1, subtotalCentavos: 100, propinaCentavos: 0, sinContacto: false, siNoSeEntrega: 'dispose', recogerEn: null });
    ok(!r.ok && r.codigo === 'sin_llaves', 'con el modo de producción en pruebas, cotizar no llama a DoorDash (sin_llaves)');
    delete process.env.DOORDASH_LLAVES_MODO;
    ok(DP.modoDrive() === 'apagado', 'sin modo declarado: apagado');
    process.env.DOORDASH_LLAVES_MODO = 'sandbox';
    ok(DP.modoDrive() === 'drive' && DP.llavesDelEntorno(), 'con el modo del sandbox: drive');
    await q("delete from rate_counters where scope = 'drive_probar'");
    const pr = [];
    for (let i = 0; i < 7; i++) pr.push((await DP.probarDoordash()).resultado);
    ok(pr.slice(0, 5).every((x) => x === 'sirve') && pr.slice(5).every((x) => x === 'demasiadas'), `«Probar» con tope propio: 5 por minuto y después «demasiadas» (${pr.join(',')})`);
    await q("delete from rate_counters where scope = 'drive_probar'");

    await q(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array[$1]::text[])) where key = 'reparto.drive'`, [CIU]);

    console.log('1 · El equipo acepta: DoorDash no se llama');
    const B1 = await negocio('eq'); await regla(B1.id, adm); const rep1 = await repartidor(B1.id, true);
    const P1 = await pedido(B1, u);
    const c0 = cotizaciones();
    await AUTO.asignarSolos({ negocio: B1.id, numero: P1.num });
    ok((await q1(`select count(*)::int as n from delivery_offers where operation_id = $1::bigint and status = 'open'`, [P1.op])).n === 1 && (await vivas(P1.op)).length === 0 && cotizaciones() === c0,
      'con alguien en línea sale la oferta al equipo y DoorDash no se llama');
    await q(`update delivery_offers set status = 'expired' where operation_id = $1::bigint and status = 'open'`, [P1.op]);
    await q(`update operations set driver_id = $2::bigint where id = $1::bigint`, [P1.op, rep1]);
    ok(await pista(() => q(`insert into drive_deliveries (operation_id, status) values ($1::bigint, 'requesting')`, [P1.op])) === 'drive_equipo', 'con el repartidor del equipo puesto, la base no deja crear un DoorDash (drive_equipo)');
    const m1 = await DD.mandarDrive(P1.op, 'a_mano');
    ok(!m1.ok && m1.motivo === 'equipo', 'y «Mandar» dice que ya lo lleva el equipo');

    console.log('2 · Nadie en línea → DoorDash; nadie acepta → DoorDash');
    const B2 = await negocio('nl'); await regla(B2.id, adm); await repartidor(B2.id, false);
    const P2 = await pedido(B2, u);
    await AUTO.asignarSolos({ negocio: B2.id, numero: P2.num });
    let V = await vivas(P2.op);
    ok(V.length === 1 && V[0].status === 'created' && V[0].razon === 'nadie_en_linea' && !nadie(P2.num), `nadie en línea: DoorDash lo tomó (created, nadie_en_linea) y no salió el aviso «nadie» (${JSON.stringify(V)})`);
    const ext2 = V[0].ext, cuerpo2 = SIM.entregasDd.get(ext2)?.cuerpo ?? {};
    ok(cuerpo2.action_if_undeliverable === 'dispose' && cuerpo2.dropoff_contact_given_name === 'María' && cuerpo2.tip === TIP && !JSON.stringify(cuerpo2).includes('Dd3'), 'a DoorDash: comida = dispose, nombre de pila, la propina entera, nada del apellido');
    ok((await q1(`select string_agg(kind || ':' || amount_cents, ' ' order by id) as l from drive_ledger where delivery_id = $1::bigint`, [V[0].id])).l === `fee:-975 tip:-${TIP}`, 'al aceptar, el libro anotó el costo y la propina en la misma transacción (anotarAceptada)');
    ok(await pista(() => q(`update operations set driver_id = $2::bigint where id = $1::bigint`, [P2.op, rep1])) === 'drive_vivo', 'con DoorDash vivo, la base no deja poner un repartidor del equipo (drive_vivo)');
    const of2 = await OF.ofrecer(B2.id, P2.num, null, null);
    ok(!of2.ok && /DoorDash/.test(of2.msg.es), 'y la oferta al equipo no sale');
    const B3 = await negocio('na'); await regla(B3.id, adm); await repartidor(B3.id, true);
    const P3 = await pedido(B3, u);
    for (let i = 0; i < 2; i++) { await AUTO.asignarSolos({ negocio: B3.id, numero: P3.num }); await q(`update delivery_offers set status = 'expired' where operation_id = $1::bigint and status = 'open'`, [P3.op]); }
    await AUTO.asignarSolos({ negocio: B3.id, numero: P3.num });
    V = await vivas(P3.op);
    ok(V.length === 1 && V[0].status === 'created' && V[0].razon === 'nadie_acepta' && !nadie(P3.num), 'nadie aceptó las 2 ofertas: DoorDash lo tomó (nadie_acepta)');

    console.log('3 · Al panel: sin cobertura, tope superado, cocina de casa, alcohol');
    const B4 = await negocio('sc'); await regla(B4.id, adm); await repartidor(B4.id, false);
    const P4 = await pedido(B4, u, { zip: '18299' });
    await AUTO.asignarSolos({ negocio: B4.id, numero: P4.num });
    V = await vivas(P4.op);
    ok(V.length === 1 && V[0].status === 'quote_rejected' && nadie(P4.num), 'sin cobertura (422): la entrega queda rechazada y el pedido va al panel con el aviso «nadie»');
    const B5 = await negocio('tp'); await regla(B5.id, adm, { tope: 100 }); await repartidor(B5.id, false);
    const P5 = await pedido(B5, u, { zip: '18298' });
    await AUTO.asignarSolos({ negocio: B5.id, numero: P5.num });
    V = await vivas(P5.op);
    ok(V.length === 1 && V[0].status === 'quote_rejected' && nadie(P5.num) && SIM.entregasDd.get(V[0].ext)?.estado === 'quote', 'tope superado ($16.50 − $3 > $1): no se acepta en DoorDash y va al panel');
    const B6 = await negocio('cc', { casa: true }); await regla(B6.id, adm); await repartidor(B6.id, false);
    const P6 = await pedido(B6, u);
    await q(`update feature_flags set enabled = true, scope = 'city', cities = $1 where key = 'reparto.drive_sin_cocinas_casa'`, [[CIU]]);
    try {
      const c6 = cotizaciones();
      await AUTO.asignarSolos({ negocio: B6.id, numero: P6.num });
      ok((await vivas(P6.op)).length === 0 && nadie(P6.num) && cotizaciones() === c6, 'cocina de casa con la clave de su ciudad: no va a DoorDash (ni se cotiza) y queda en el panel');
      ok(await pista(() => q(`insert into drive_deliveries (operation_id, status) values ($1::bigint, 'requesting')`, [P6.op])) === 'drive_apagado', 'y la base tampoco lo deja (drive_apagado)');
    } finally {
      await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive_sin_cocinas_casa'`, [fc?.enabled ?? false, fc?.scope ?? 'all', fc?.cities ?? []]);
    }
    const B7 = await negocio('al'); await regla(B7.id, adm);
    const it = (await q1(`insert into items (business_id, module, name, price_cents, age_min, in_store_only, status) values ($1, 'menu', '{"es":"Cerveza","en":"Beer"}', 500, 21, true, 'live') returning id::text`, [B7.id])).id;
    const P7 = await pedido(B7, u, { items: [it] });
    ok(await pista(() => q(`insert into drive_deliveries (operation_id, status) values ($1::bigint, 'requesting')`, [P7.op])) === 'drive_alcohol', 'alcohol: la base nunca lo deja ir por DoorDash (drive_alcohol)');
    const m7 = await DD.mandarDrive(P7.op, 'a_mano');
    ok(!m7.ok && m7.motivo === 'articulo' && /Cerveza \(alcohol\)/.test(m7.msg.es) && m7.panel, '«Mandar» lo dice antes de llamar (9dd-4: motivo «articulo», con el artículo y su clase)');

    console.log('4 · 50 «Mandar» a la vez → una entrega');
    const B8 = await negocio('id'); await regla(B8.id, adm);
    const P8 = await pedido(B8, u);
    const c8 = cotizaciones();
    const R8 = await Promise.all(Array.from({ length: 50 }, () => DD.mandarDrive(P8.op, 'a_mano').catch((e) => ({ ok: false, motivo: 'lanzo:' + e.message }))));
    V = await vivas(P8.op);
    ok(V.length === 1 && cotizaciones() === c8 + 1 && R8.every((x) => x.ok) && R8.filter((x) => !x.ya).length === 1, `50 a la vez: UNA fila, UNA cotización en DoorDash, una la creó y 49 devolvieron la misma (${V.length} filas, ${cotizaciones() - c8} cotizaciones)`);

    console.log('5 · El webhook (la ruta real) hasta entregado, y el dinero');
    const d2 = (await vivas(P2.op))[0];
    const base = { created_at: '2026-12-11T18:20:00.123Z', event_name: 'DASHER_CONFIRMED', external_delivery_id: d2.ext };
    ok((await aviso(base, null)).status === 401 && (await aviso(base, WH + 'x')).status === 401 && (await aviso(base, `Basic ${WH}`)).status === 401, 'sin llave, otra o con prefijo: 401');
    ok((await aviso('x'.repeat(70 * 1024))).status === 413, 'un cuerpo de más de 64 KB: 413 (con tope por partes)');
    ok((await aviso({ ...base, external_delivery_id: 'otro id' })).status === 400 && (await aviso('{no json')).status === 400, 'un aviso que no se lee: 400');
    const desc = await aviso({ ...base, external_delivery_id: 'tl-hzl-nadie-1' });
    ok(desc.status === 200 && JSON.parse(desc.cuerpo).desconocida === true, 'una entrega que no es nuestra: 200 y nada');
    const ev0 = (await q1(`select count(*)::int as n from drive_events where delivery_id = $1::bigint and source = 'webhook'`, [d2.id])).n;
    SIM.avanzarDd(d2.ext, 'confirmed');
    const tres = [await aviso(base), await aviso(base), await aviso(base)].map((x) => JSON.parse(x.cuerpo));
    ok((await q1(`select count(*)::int as n from drive_events where delivery_id = $1::bigint and source = 'webhook'`, [d2.id])).n === ev0 + 1 && tres.filter((x) => x.repetido).length === 2, 'el mismo aviso ×3: se anota y se lee UNA vez');
    ok((await vivas(P2.op))[0].status === 'confirmed', 'y la entrega avanzó a confirmed (por la lectura de la API)');
    SIM.avanzarDd(d2.ext, 'picked_up');
    await aviso({ ...base, event_name: 'DASHER_PICKED_UP', created_at: '2026-12-11T18:30:00.000Z' });
    ok((await vivas(P2.op))[0].status === 'picked_up' && (await q1(`select stage from operations where id = $1::bigint`, [P2.op])).stage === 'on_the_way', 'recogido: la entrega en picked_up y el pedido «en camino»');
    await aviso({ ...base, event_name: 'DASHER_CONFIRMED_PICKUP_ARRIVAL', created_at: '2026-12-11T18:25:00.000Z' });
    ok((await vivas(P2.op))[0].status === 'picked_up', 'un aviso viejo que llega después (desordenado) no retrocede nada');
    ok(await pista(() => q(`update drive_deliveries set status = 'confirmed' where id = $1::bigint`, [d2.id])) === 'drive_estado', 'y la base tampoco deja retroceder (drive_estado)');
    SIM.avanzarDd(d2.ext, 'delivered');
    await aviso({ ...base, event_name: 'DASHER_DROPPED_OFF', created_at: '2026-12-11T18:45:00.000Z' });
    const op2 = await q1(`select status, stage from operations where id = $1::bigint`, [P2.op]);
    const k2 = await q1(`select closing from drive_closures where delivery_id = $1::bigint`, [d2.id]);
    ok((await vivas(P2.op))[0].status === 'delivered' && op2.status === 'done' && op2.stage === 'delivered' && k2?.closing === 'delivered' && avisados.includes('entregado'),
      `entregado: el pedido entregado, el aviso al cliente y el dinero cerrado («delivered»: ${JSON.stringify(k2)})`);
    ok((await q1(`select count(*)::int as n from drive_recoveries where operation_id = $1::bigint and kind = 'reverse'`, [P2.op])).n === 1, 'el recobro al negocio por el ÚNICO camino (un reverso)');
    const falso = await aviso({ ...base, event_name: 'DASHER_DROPPED_OFF', created_at: '2026-12-11T18:46:00.000Z', delivery_status: 'perdida' });
    ok(falso.status === 200 && (await vivas(P2.op))[0].status === 'delivered', 'un estado inventado dentro del aviso no se usa (manda la lectura de la API)');

    console.log('5b · DoorDash la cancela DESPUÉS de recogerla (doordash-culpas, regla 7): ni otra entrega ni un cierre solo');
    for (const cae of [false, true]) {
      const que = cae ? 'el proceso cae antes de pasarla a soporte' : 'todo normal';
      const Bq = await negocio(cae ? 'q2' : 'q1'); await regla(Bq.id, adm, { modo: 'always' });
      const Pq = await pedido(Bq, u);
      ok((await DD.mandarDrive(Pq.op, 'siempre')).ok, `${que}: DoorDash lo toma`);
      const dq = (await vivas(Pq.op))[0];
      SIM.avanzarDd(dq.ext, 'picked_up'); await DD.sincronizarDrive(dq.id, 'api');
      if (cae) await q(`update drive_deliveries set status = 'cancelled', cancelled_by = 'doordash', cancel_reason = 'prueba' where id = $1::bigint`, [dq.id]);
      else { SIM.avanzarDd(dq.ext, 'cancelled', { motivo: 'dasher_cancelled' }); await DD.sincronizarDrive(dq.id, 'api'); }
      await DD.barridoDrive(); await DD.barridoDrive();
      const Vq = await vivas(Pq.op), kq = (await q(`select closing from drive_closures where delivery_id = $1::bigint`, [dq.id])).length;
      ok(Vq.length === 1 && Vq[0].status === 'cancelled', `${que}: el barrido no la pide otra vez (${Vq.length} entrega)`);
      ok(kq === 0 && Vq[0].soporte, `${que}: sin cierre y en soporte: la resuelve el equipo (${kq} cierres, soporte ${Vq[0].soporte})`);
      const m = await DD.mandarDrive(Pq.op, 'a_mano', adm);
      ok(!m.ok && m.motivo === 'ya_recogida' && /ya recogió/.test(m.msg?.es ?? '') && /already picked up/.test(m.msg?.en ?? '') && (await vivas(Pq.op)).length === 1, `${que}: tampoco a mano, y dice por qué (${m.motivo})`);
      ok(!nadie(Pq.num), `${que}: no vuelve al panel del negocio como pedido sin repartidor`);
    }

    console.log('6 · Cancelar: antes del Dasher se cancela y se cierra; después, soporte');
    const d3 = (await vivas(P3.op))[0];
    const k3 = await DD.cancelarEntregaDrive({ opId: P3.op, por: 'business', actorId: adm, cancelaPedido: true, motivo: 'El negocio cerró' });
    const cl3 = await q1(`select closing, order_cancelled from drive_closures where delivery_id = $1::bigint`, [d3.id]);
    const dev3 = Number((await q1(`select coalesce(sum(r.amount_cents), 0) as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint and r.status = 'done'`, [P3.op])).n);
    ok(k3.ok && (await vivas(P3.op))[0].status === 'cancelled' && cl3?.closing === 'business_cancel' && cl3.order_cancelled && dev3 === P3.total, `antes del Dasher: cancelada en DoorDash, cerrada (${cl3?.closing}) y el cliente devuelto entero por el cierre (${dev3} de ${P3.total})`);
    const d8 = (await vivas(P8.op))[0];
    SIM.avanzarDd(d8.ext, 'enroute_to_pickup');
    await DD.sincronizarDrive(d8.id, 'api');
    const k8 = await DD.cancelarEntregaDrive({ opId: P8.op, por: 'business', actorId: adm, cancelaPedido: true, motivo: 'El cliente ya no lo quiere' });
    V = await vivas(P8.op);
    ok(!k8.ok && k8.soporte && V[0].status === 'enroute_to_pickup' && V[0].soporte, 'con Dasher asignado: 409 cancel_not_allowed y la entrega queda en SOPORTE (sigue viva)');

    console.log('7 · DoorDash la tiene aceptada y aquí no quedó, y la base no la deja anotar (la propina no es la del pedido)');
    const B9 = await negocio('rc'); await regla(B9.id, adm);
    const P9 = await pedido(B9, u);
    const d9 = await q1(`insert into drive_deliveries (operation_id, status, dispatch_reason) values ($1::bigint, 'requesting', 'a_mano') returning id::text, external_delivery_id as ext`, [P9.op]);
    const dir9 = { calle: '450 Alter St', apto: null, ciudad: 'Hazleton', estado: 'PA', zip: '18201' };
    const q9 = await DP.cotizarDrive({ idEntrega: d9.ext, numeroPedido: P9.num, negocio: { nombre: 'Prueba', telefono: '+15705550142', direccion: { ...dir9, calle: '12 N Wyoming St' }, instrucciones: null },
      cliente: { nombre: 'María', telefono: '+15705550143', direccion: dir9, instrucciones: null }, articulos: 1, subtotalCentavos: SUB, propinaCentavos: TIP, sinContacto: false, siNoSeEntrega: 'dispose', recogerEn: null });
    const a9 = q9.ok ? await DP.aceptarDrive(d9.ext, { propinaCentavos: TIP + 100 }) : q9;
    const s9 = await DD.sincronizarDrive(d9.id, 'api');
    const r9 = await q1(`select status, cancelled_by, cancel_reason from drive_deliveries where id = $1::bigint`, [d9.id]);
    ok(a9.ok && s9 === 'cancelled' && r9.status === 'cancelled' && r9.cancelled_by === 'tolatino' && r9.cancel_reason === 'drive_propina' && SIM.entregasDd.get(d9.ext)?.estado === 'cancelled' && nadie(P9.num)
      && (await q1(`select count(*)::int as n from drive_ledger where delivery_id = $1::bigint`, [d9.id])).n === 0,
      `la lectura no la deja a medias: se cancela en DoorDash, queda cancelada (drive_propina), nada en el libro y el pedido al panel (${JSON.stringify(r9)})`);

    console.log('8 · Lo mismo, pero DoorDash ya asignó un Dasher y no deja cancelar (409): ni «cancelada» aquí ni al panel (sería doble entrega)');
    const B10 = await negocio('rs'); await regla(B10.id, adm);
    const P10 = await pedido(B10, u);
    const d10 = await q1(`insert into drive_deliveries (operation_id, status, dispatch_reason) values ($1::bigint, 'requesting', 'a_mano') returning id::text, external_delivery_id as ext`, [P10.op]);
    const q10 = await DP.cotizarDrive({ idEntrega: d10.ext, numeroPedido: P10.num, negocio: { nombre: 'Prueba', telefono: '+15705550142', direccion: { ...dir9, calle: '12 N Wyoming St' }, instrucciones: null },
      cliente: { nombre: 'María', telefono: '+15705550143', direccion: dir9, instrucciones: null }, articulos: 1, subtotalCentavos: SUB, propinaCentavos: TIP, sinContacto: false, siNoSeEntrega: 'dispose', recogerEn: null });
    const a10 = q10.ok ? await DP.aceptarDrive(d10.ext, { propinaCentavos: TIP + 100 }) : q10;
    SIM.avanzarDd(d10.ext, 'enroute_to_pickup');
    const s10 = await DD.sincronizarDrive(d10.id, 'api');
    const r10 = await q1(`select status, support_at is not null as soporte, support_reason from drive_deliveries where id = $1::bigint`, [d10.id]);
    ok(a10.ok && s10 !== 'cancelled' && r10.status === 'requesting' && r10.soporte && /^drive_propina:cancel_not_allowed/.test(r10.support_reason ?? '') && SIM.entregasDd.get(d10.ext)?.estado === 'enroute_to_pickup' && !nadie(P10.num)
      && (await q1(`select details ? 'rep_nadie' as x from operations where id = $1::bigint`, [P10.op])).x === false,
      `409 al cancelar: la entrega sigue viva aquí (requesting), en SOPORTE, y el pedido NO va al panel (${JSON.stringify(r10)})`);
    const of10 = await OF.ofrecer(B10.id, P10.num, null, null);
    ok(!of10.ok && /DoorDash/.test(of10.msg.es), 'y el equipo no la puede tomar mientras DoorDash la tiene');

    console.log('9 · Cancelar desde el panel la que quedó en SOPORTE pidiendo: si DoorDash no deja, sigue viva (ni el equipo ni el barrido); si deja, cancelada');
    const cot10 = cotizaciones(), cl10 = async () => (await q1(`select count(*)::int as n from drive_closures where delivery_id = $1::bigint`, [d10.id])).n;
    const k10 = await DD.cancelarEntregaDrive({ opId: P10.op, por: 'business', actorId: adm, cancelaPedido: true, motivo: 'El cliente ya no lo quiere' });
    const V10 = await vivas(P10.op);
    ok(!k10.ok && k10.soporte && V10.length === 1 && V10[0].status === 'requesting' && V10[0].soporte && await DD.driveVivo(db, P10.op) && SIM.entregasDd.get(d10.ext)?.estado === 'enroute_to_pickup' && await cl10() === 0,
      `DoorDash no deja cancelar (409): NO queda «cancelada» aquí, sigue viva y en soporte, sin cierre (${JSON.stringify(V10)}, ${JSON.stringify(k10)})`);
    const of10b = await OF.ofrecer(B10.id, P10.num, null, null);
    ok(!of10b.ok && /DoorDash/.test(of10b.msg.es), 'después de intentar cancelar, el equipo sigue sin poder tomarla');
    const m10 = await DD.mandarDrive(P10.op, 'nadie_acepta');
    ok(m10.ok && m10.ya && m10.entrega === d10.id && (await vivas(P10.op)).length === 1 && cotizaciones() === cot10, 'y el paso 4 del barrido (mandarDrive) no la manda otra vez: devuelve la misma, sin cotizar');
    const k10b = await DD.cancelarEntregaDrive({ opId: P10.op, por: 'tolatino', actorId: adm, cancelaPedido: false, motivo: 'Otra vez' });
    ok(!k10b.ok && k10b.soporte && (await vivas(P10.op))[0].status === 'requesting', 'un segundo intento tampoco la suelta');

    const B11 = await negocio('rk'); await regla(B11.id, adm);
    const P11 = await pedido(B11, u);
    const d11 = await q1(`insert into drive_deliveries (operation_id, status, dispatch_reason) values ($1::bigint, 'requesting', 'a_mano') returning id::text, external_delivery_id as ext`, [P11.op]);
    const q11 = await DP.cotizarDrive({ idEntrega: d11.ext, numeroPedido: P11.num, negocio: { nombre: 'Prueba', telefono: '+15705550142', direccion: { ...dir9, calle: '12 N Wyoming St' }, instrucciones: null },
      cliente: { nombre: 'María', telefono: '+15705550143', direccion: dir9, instrucciones: null }, articulos: 1, subtotalCentavos: SUB, propinaCentavos: TIP, sinContacto: false, siNoSeEntrega: 'dispose', recogerEn: null });
    const a11 = q11.ok ? await DP.aceptarDrive(d11.ext, { propinaCentavos: TIP + 100 }) : q11;
    // Lo que deja deshacerAceptada cuando la cancelación en DoorDash no contestó (red): en soporte, pidiendo; DoorDash la tiene «created» (antes del Dasher).
    await q(`update drive_deliveries set support_at = now(), support_reason = 'drive_propina:red' where id = $1::bigint`, [d11.id]);
    const k11 = await DD.cancelarEntregaDrive({ opId: P11.op, por: 'business', actorId: adm, cancelaPedido: false, motivo: 'El negocio cerró' });
    const r11 = await q1(`select status, cancelled_by, cancel_reason from drive_deliveries where id = $1::bigint`, [d11.id]);
    ok(a11.ok && k11.ok && r11.status === 'cancelled' && r11.cancelled_by === 'business' && SIM.entregasDd.get(d11.ext)?.estado === 'cancelled' && !(await DD.driveVivo(db, P11.op))
      && (await q1(`select count(*)::int as n from drive_ledger where delivery_id = $1::bigint`, [d11.id])).n === 0,
      `DoorDash deja cancelar: se cancela allá y solo entonces «cancelada» aquí, nada en el libro (${JSON.stringify(r11)})`);

    console.log('10 · Soporte atascado más de SOPORTE_HORAS: un aviso al equipo de dinero de la ciudad, una vez');
    await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'finanzas', array[$2]::text[]) on conflict (user_id) do update set status = 'active', role = 'finanzas', cities = excluded.cities`, [adm, CIU]);
    // Un Admin de OTRA ciudad: no le toca.
    await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', array['alw']::text[]) on conflict (user_id) do update set status = 'active', role = 'admin', cities = excluded.cities`, [admOtra]);
    await q(`update drive_deliveries set support_at = now() - interval '25 hours' where id = any($1::bigint[])`, [[d10.id, d11.id, d8.id]]);
    muchos.length = 0;
    await DD.avisarSoporteAtascado();
    const de = (id) => muchos.filter((m) => m.t === 'din_aviso' && m.o?.ref?.[0] === 'drive_soporte' && m.o.ref[1] === id);
    const deH = (id) => muchos.filter((m) => m.t === 'din_aviso' && m.o?.ref?.[0] === 'drive_huerfana' && m.o.ref[1] === id);
    ok(de(d10.id).length === 1 && de(d10.id)[0].ids.includes(adm) && de(d10.id)[0].v.es.detalle.includes(P10.num) && de(d10.id)[0].o.href.includes(P10.num), 'la viva en soporte pasado el tope: aviso al equipo (din_aviso, con el número del pedido)');
    ok(de(d10.id).length === 1 && !de(d10.id)[0].ids.includes(admOtra), 'el Admin de otra ciudad (alw) no lo recibe');
    ok(de(d8.id).length === 1, 'también la que pasó a soporte con Dasher asignado (409 al cancelar)');
    ok(de(d11.id).length === 0, 'la que DoorDash ya canceló (resuelta, sin aceptar) no avisa');
    // Sin mock: lib/avisos.ts real escribe el aviso, y ESE es la marca (ref drive_soporte:<entrega>). Las de esta corrida quedan con su marca (la
    // siguiente corrida sobre la misma base no las arrastra).
    const marcas = async (id) => (await q(`select user_id::text as u from notifications where ref_kind = 'drive_soporte' and ref_id = $1 and tpl = 'din_aviso'`, [id])).map((x) => x.u);
    await DDn.avisarSoporteAtascado();
    const m10a = await marcas(d10.id), m8a = await marcas(d8.id);
    ok(m10a.filter((x) => x === adm).length === 1 && !m10a.includes(admOtra) && m8a.filter((x) => x === adm).length === 1 && (await marcas(d11.id)).length === 0,
      `con el aviso real, la marca queda escrita (notifications drive_soporte) para Finanzas de hzl y no para el Admin de alw (${m10a.length} y ${m8a.length} avisos)`);
    muchos.length = 0;
    await DD.avisarSoporteAtascado();
    await DDn.avisarSoporteAtascado();
    ok(de(d10.id).length === 0 && de(d8.id).length === 0 && (await marcas(d10.id)).length === m10a.length, 'con su aviso ya dado, el barrido no la vuelve a avisar');

    console.log('11 · La carrera: cancelar desde el panel mientras DoorDash acepta');
    const ev = async (op, kind) => (await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = $2`, [op, kind])).n;
    const fila = (id) => q1(`select status, cancelled_by, support_at is not null as soporte, support_reason as motivo from drive_deliveries where id = $1::bigint`, [id]);
    const cancelar = (op) => DDr.cancelarEntregaDrive({ opId: op, por: 'business', actorId: adm, cancelaPedido: false, motivo: 'Carrera' });
    // a) Pidiendo (cotizando): el panel la cancela aquí; al volver la cotización, NO se acepta en DoorDash.
    const B12 = await negocio('ka'); await regla(B12.id, adm);
    const P12 = await pedido(B12, u);
    let k12;
    carrera = { cotizando: async () => { k12 = await cancelar(P12.op); } };
    const m12 = await DDr.mandarDrive(P12.op, 'a_mano');
    const d12 = (await vivas(P12.op))[0], f12 = await fila(d12.id);
    ok(k12?.ok && !m12.ok && m12.motivo === 'cancelada' && !m12.panel && f12.status === 'cancelled' && f12.cancelled_by === 'business' && SIM.entregasDd.get(d12.ext)?.estado === 'quote' && !nadie(P12.num),
      `cancelada mientras se cotizaba: DoorDash NO la acepta (queda en «quote» allá), cancelada aquí y sin aviso «nadie» (${JSON.stringify(f12)}, ${SIM.entregasDd.get(d12.ext)?.estado})`);
    // b) Con el «aceptar» en vuelo (cotización de menos de ACEPTANDO_S): la cancelación aquí no se hace; DoorDash la toma y aquí queda viva y anotada.
    const B13 = await negocio('kb'); await regla(B13.id, adm);
    const P13 = await pedido(B13, u);
    let k13;
    carrera = { antes: async () => { k13 = await cancelar(P13.op); } };
    const m13 = await DDr.mandarDrive(P13.op, 'a_mano');
    const d13 = (await vivas(P13.op))[0];
    ok(k13 && !k13.ok && !k13.soporte && /aceptando/.test(k13.msg.es) && m13.ok && d13.status === 'created' && SIM.entregasDd.get(d13.ext)?.estado === 'created'
      && (await q1(`select count(*)::int as n from drive_ledger where delivery_id = $1::bigint`, [d13.id])).n === 2,
      `con el «aceptar» en vuelo, el panel no la cancela aquí («${k13?.msg?.es}»): DoorDash la tiene y aquí está viva y anotada (created, el libro)`);
    // c) El «aceptar» tardó más que ACEPTANDO_S (la cotización ya es vieja): el panel la cancela primero en DoorDash (404: aún no la tenía) y aquí; DoorDash
    //    la acepta después → HUÉRFANA: se cancela allá, con rastro en el pedido, sin «nadie» ni soporte.
    const viejo = (ext) => q(`update drive_deliveries set quoted_at = now() - interval '5 minutes' where external_delivery_id = $1`, [ext]);
    const B14 = await negocio('kc'); await regla(B14.id, adm);
    const P14 = await pedido(B14, u);
    let k14;
    carrera = { antes: async (ext) => { await viejo(ext); k14 = await cancelar(P14.op); } };
    const m14 = await DDr.mandarDrive(P14.op, 'a_mano');
    const d14 = (await vivas(P14.op))[0], f14 = await fila(d14.id);
    ok(k14?.ok && !m14.ok && m14.motivo === 'cancelada' && !m14.panel && f14.status === 'cancelled' && f14.cancelled_by === 'business' && !f14.soporte && SIM.entregasDd.get(d14.ext)?.estado === 'cancelled'
      && await ev(P14.op, 'drive_huerfana_cancelada') === 1 && !nadie(P14.num),
      `DoorDash la aceptó después de cancelarla aquí: se canceló también allá, con rastro (drive_huerfana_cancelada) y sin aviso «nadie» (${JSON.stringify(f14)})`);
    // d) Lo mismo, pero DoorDash asigna el Dasher al momento y no deja cancelar (409): rastro, marca «huerfana:», aviso al equipo de SU ciudad AL MOMENTO;
    //    el barrido la vuelve a intentar cancelar.
    const B15 = await negocio('kd'); await regla(B15.id, adm);
    const P15 = await pedido(B15, u);
    muchos.length = 0;
    carrera = { antes: async (ext) => { await viejo(ext); await cancelar(P15.op); }, despues: async (ext) => { SIM.avanzarDd(ext, 'enroute_to_pickup'); } };
    const m15 = await DDr.mandarDrive(P15.op, 'a_mano');
    const d15 = (await vivas(P15.op))[0], f15 = await fila(d15.id);
    ok(!m15.ok && m15.motivo === 'cancelada' && f15.status === 'cancelled' && f15.soporte && /^huerfana:aceptada_tras_terminar:cancel_not_allowed/.test(f15.motivo ?? '') && SIM.entregasDd.get(d15.ext)?.estado === 'enroute_to_pickup'
      && await ev(P15.op, 'drive_huerfana') === 1 && !nadie(P15.num),
      `DoorDash no deja cancelarla (409): sigue terminada aquí, con rastro (drive_huerfana) y la marca «huerfana:» en soporte (${JSON.stringify(f15)})`);
    ok(deH(d15.id).length === 1 && deH(d15.id)[0].ids.includes(adm) && !deH(d15.id)[0].ids.includes(admOtra) && /cancel/i.test(deH(d15.id)[0].v.es.que) && de(d15.id).length === 0,
      'aviso al equipo de dinero de hzl al momento (sin esperar SOPORTE_HORAS), no al de alw, con SU marca (drive_huerfana, no la de las 24 h)');
    const cancelaciones = (ext) => SIM.registro.filter((r) => r.prov === 'doordash' && r.metodo === 'PUT' && r.ruta === `/drive/v2/deliveries/${ext}/cancel`).length;
    const c15 = cancelaciones(d15.ext);
    await q(`update drive_deliveries set synced_at = now() - interval '6 minutes' where id = $1::bigint`, [d15.id]);
    await DDr.reintentarHuerfanas();
    ok(cancelaciones(d15.ext) === c15 + 1 && /^huerfana:/.test((await fila(d15.id)).motivo ?? ''), 'el barrido la vuelve a cancelar allá; DoorDash sigue sin dejar: sigue marcada');
    // e) DoorDash no contestó al cancelar (500): huérfana; el barrido la cancela allá después y la marca pasa a «huerfana_cancelada» (deja de avisar).
    const B16 = await negocio('ke'); await regla(B16.id, adm);
    const P16 = await pedido(B16, u);
    carrera = { antes: async (ext) => { await viejo(ext); await cancelar(P16.op); }, despues: async () => { SIM.fallarDd(1, 500); } };
    await DDr.mandarDrive(P16.op, 'a_mano');
    const d16 = (await vivas(P16.op))[0];
    const f16a = await fila(d16.id);
    await q(`update drive_deliveries set synced_at = now() - interval '6 minutes' where id = $1::bigint`, [d16.id]);
    await DDr.reintentarHuerfanas();
    const f16 = await fila(d16.id);
    ok(/^huerfana:aceptada_tras_terminar:/.test(f16a.motivo ?? '') && f16.motivo === 'huerfana_cancelada' && f16.status === 'cancelled' && SIM.entregasDd.get(d16.ext)?.estado === 'cancelled'
      && await ev(P16.op, 'drive_huerfana') === 1 && await ev(P16.op, 'drive_huerfana_cancelada') === 1,
      `sin respuesta al cancelar: huérfana (${f16a.motivo}); el barrido la canceló allá después y la marca pasó a huerfana_cancelada`);

    console.log('12 · Revisión 5 (capa 3): nada se suelta aquí por un «no» de DoorDash que no sea suyo');
    const pd = (ext, num) => ({ idEntrega: ext, numeroPedido: num, negocio: { nombre: 'Prueba', telefono: '+15705550142', direccion: { ...dir9, calle: '12 N Wyoming St' }, instrucciones: null },
      cliente: { nombre: 'María', telefono: '+15705550143', direccion: dir9, instrucciones: null }, articulos: 1, subtotalCentavos: SUB, propinaCentavos: TIP, sinContacto: false, siNoSeEntrega: 'dispose', recogerEn: null });
    // Una entrega en «quote» aquí con la cotización vieja (pasado ACEPTANDO_S); con `aceptada`, DoorDash la aceptó y la respuesta se perdió.
    const cotizada = async (suf, o = {}) => {
      const B = await negocio(suf); await regla(B.id, adm, o.modo ? { modo: o.modo } : {});
      const Pq = await pedido(B, o.u ?? u);
      const d = await q1(`insert into drive_deliveries (operation_id, status, dispatch_reason) values ($1::bigint, 'requesting', 'a_mano') returning id::text, external_delivery_id as ext`, [Pq.op]);
      const c = await DP.cotizarDrive(pd(d.ext, Pq.num));
      await q(`update drive_deliveries set status = 'quote', quote_fee_cents = 975, quote_tax_cents = 0, quoted_at = now() - interval '5 minutes' where id = $1::bigint`, [d.id]);
      const a = o.aceptada ? await DP.aceptarDrive(d.ext, { propinaCentavos: TIP }) : { ok: true };
      return { B, P: Pq, d, listo: c.ok && a.ok };
    };
    const cancelarN = (op) => DD.cancelarEntregaDrive({ opId: op, por: 'business', actorId: adm, cancelaPedido: false, motivo: 'Revisión 5' });
    // A) Aceptada allá (respuesta perdida) y el «cancelar» devuelve un 404 que NO es de DoorDash (sin unknown_delivery_id: una pasarela): antes se cancelaba
    //    aquí con DoorDash llevándola (doble entrega). Ahora la lectura dice «created»: soporte, viva aquí.
    const A1 = await cotizada('v5a', { aceptada: true });
    SIM.fallarDd(1, 404);
    const kA1 = await cancelarN(A1.P.op), fA1 = await fila(A1.d.id);
    ok(A1.listo && !kA1.ok && kA1.soporte && fA1.status === 'quote' && fA1.soporte && /^cancelar:/.test(fA1.motivo ?? '') && SIM.entregasDd.get(A1.d.ext)?.estado === 'created' && await DD.driveVivo(db, A1.P.op),
      `A · un 404 sin unknown_delivery_id al cancelar no es «nunca la aceptó»: la lectura dice que DoorDash la tiene → soporte, viva aquí (${JSON.stringify(fA1)})`);
    // A') Si DoorDash contestara 409 a una cotización sin aceptar (lo que hacía el simulador interno), la lectura dice «quote»: se cancela aquí, sin soporte.
    const A2 = await cotizada('v5b');
    SIM.fallarDd(1, 409);
    const kA2 = await cancelarN(A2.P.op), fA2 = await fila(A2.d.id);
    ok(A2.listo && kA2.ok && fA2.status === 'cancelled' && fA2.cancelled_by === 'business' && !fA2.soporte && SIM.entregasDd.get(A2.d.ext)?.estado === 'quote',
      `A' · un 409 sobre una cotización que DoorDash nunca aceptó: la lectura dice «quote» → cancelada aquí, sin soporte (${JSON.stringify(fA2)})`);
    // B) Un 400 (u otro 4xx) al cancelar una cotización vieja: si la lectura tampoco contesta, nada (que se intente otra vez); si contesta «quote», cancelada.
    const B1c = await cotizada('v5c');
    SIM.fallarDd(2, 400);
    const kB1 = await cancelarN(B1c.P.op), fB1 = await fila(B1c.d.id);
    ok(B1c.listo && !kB1.ok && !kB1.soporte && /no contestó/.test(kB1.msg.es) && fB1.status === 'quote' && !fB1.soporte, `B · 400 al cancelar y 400 al leer: no se sabe → «no contestó», sigue pidiendo (${JSON.stringify(fB1)})`);
    SIM.fallarDd(1, 400);
    const kB2 = await cancelarN(B1c.P.op), fB2 = await fila(B1c.d.id);
    ok(kB2.ok && fB2.status === 'cancelled' && !fB2.soporte, `B · 400 al cancelar y la lectura dice «quote»: cancelada aquí, sin esperar los 10 min del barrido (${JSON.stringify(fB2)})`);
    // C) aceptada() solo anota sobre una que sigue pidiendo: (1) cancelada aquí entre el «sí» de DoorDash y la anotación → huérfana, se cancela allá;
    //    (2) otra lectura ya la anotó → la misma, sin anotarla dos veces.
    const B17 = await negocio('v5d'); await regla(B17.id, adm);
    const P17 = await pedido(B17, u);
    carrera = { antes: async () => undefined, despues: async (ext) => { await q(`update drive_deliveries set status = 'cancelled', cancelled_by = 'business', cancel_reason = 'carrera' where external_delivery_id = $1`, [ext]); } };
    const m17 = await DDr.mandarDrive(P17.op, 'a_mano');
    const d17 = (await vivas(P17.op))[0], f17 = await fila(d17.id);
    ok(!m17.ok && m17.motivo === 'cancelada' && f17.status === 'cancelled' && SIM.entregasDd.get(d17.ext)?.estado === 'cancelled' && await ev(P17.op, 'drive_huerfana_cancelada') === 1
      && (await q1(`select count(*)::int as n from drive_ledger where delivery_id = $1::bigint`, [d17.id])).n === 0 && !nadie(P17.num),
      `C · cancelada aquí después del «sí» de DoorDash: no se anota (cancelled→created no pasa), es huérfana y se cancela allá (${JSON.stringify(f17)})`);
    const B18 = await negocio('v5e'); await regla(B18.id, adm);
    const P18 = await pedido(B18, u);
    carrera = { antes: async () => undefined, despues: async (ext) => { const x = await q1(`select id::text from drive_deliveries where external_delivery_id = $1`, [ext]); await DD.sincronizarDrive(x.id, 'api'); } };
    const m18 = await DDr.mandarDrive(P18.op, 'a_mano');
    const d18 = (await vivas(P18.op))[0];
    ok(m18.ok && m18.ya && d18.status === 'created' && (await q1(`select count(*)::int as n from drive_ledger where delivery_id = $1::bigint`, [d18.id])).n === 2,
      `C · otra lectura ya la anotó: es la misma (ya), el libro con UN costo y UNA propina (${d18.status})`);
    // D) El barrido con una atascada pidiendo más de 10 min: se LEE en DoorDash antes de soltarla. Aceptada allá → se anota (created), sin «nadie»;
    //    nunca aceptada → rechazada y al panel. Y la lectura con un 404 sin unknown_delivery_id no rechaza nada.
    const atrasar = (id, min = 11) => enTx(async (c) => { await c.query(`set local session_replication_role = replica`);
      await c.query(`update drive_deliveries set created_at = now() - make_interval(mins => $2::int), updated_at = now() - interval '2 minutes' where id = $1::bigint`, [id, min]); });
    const D1 = await cotizada('v5f', { aceptada: true }), D2 = await cotizada('v5g');
    await atrasar(D1.d.id); await atrasar(D2.d.id);
    await DD.barridoDrive();
    const fD1 = await fila(D1.d.id), fD2 = await fila(D2.d.id);
    ok(D1.listo && fD1.status === 'created' && !fD1.soporte && !nadie(D1.P.num) && SIM.entregasDd.get(D1.d.ext)?.estado === 'created'
      && (await q1(`select count(*)::int as n from drive_ledger where delivery_id = $1::bigint`, [D1.d.id])).n === 2,
      `D · atascada más de 10 min y DoorDash la tiene: se anota por la lectura (created, el libro) y el pedido NO va al panel (${JSON.stringify(fD1)})`);
    ok(D2.listo && fD2.status === 'quote_rejected' && nadie(D2.P.num), `D · atascada y DoorDash nunca la aceptó (la lectura dice «quote»): rechazada y al panel (${fD2.status})`);
    const D3 = await cotizada('v5h', { aceptada: true });
    SIM.fallarDd(1, 404);
    await DD.sincronizarDrive(D3.d.id, 'api');
    const fD3 = await fila(D3.d.id);
    const D4 = await negocio('v5i'); await regla(D4.id, adm);
    const P19 = await pedido(D4, u);
    const d19 = await q1(`insert into drive_deliveries (operation_id, status, dispatch_reason) values ($1::bigint, 'requesting', 'a_mano') returning id::text`, [P19.op]);
    await DD.sincronizarDrive(d19.id, 'api');
    ok(D3.listo && fD3.status === 'quote' && (await fila(d19.id)).status === 'quote_rejected',
      `D · la lectura con un 404 sin unknown_delivery_id no rechaza (${fD3.status}); con unknown_delivery_id (nunca cotizada), sí`);
    // D') 9dd-8 · La PAUSA del equipo (0430) corta lo que está en vuelo y no se aceptó: el barrido (paso 1) no la cotiza ni la acepta; se rechaza
    //     (negocio_no_puede) y el pedido vuelve al panel. Si ya se le pudo mandar el «aceptar» (cuenta anotada) y DoorDash la tiene, sigue su curso.
    const pausar = (b) => q(`insert into drive_business_pauses (business_id, paused, reason, created_by) values ($1, true, 'Prueba de la pausa', $2::uuid)`, [b, adm]);
    const H1 = await negocio('v8a'); await regla(H1.id, adm);
    const PH1 = await pedido(H1, u);
    const dH1 = await q1(`insert into drive_deliveries (operation_id, status, dispatch_reason) values ($1::bigint, 'requesting', 'a_mano') returning id::text, external_delivery_id as ext`, [PH1.op]);
    await pausar(H1.id); await atrasar(dH1.id, 2);
    await DD.barridoDrive();
    const fH1 = await q1(`select status, cancel_reason, accepted_at is not null as aceptada from drive_deliveries where id = $1::bigint`, [dH1.id]);
    ok(fH1.status === 'quote_rejected' && fH1.cancel_reason === 'negocio_no_puede' && !fH1.aceptada && nadie(PH1.num) && !SIM.entregasDd.has(dH1.ext) && !(await DD.driveVivo(db, PH1.op)),
      `D' · pausado con una entrega pidiendo: el barrido no la cotiza ni la acepta; rechazada y el pedido al panel (${JSON.stringify(fH1)})`);
    const H2 = await cotizada('v8b', { aceptada: true });
    await q(`insert into drive_events (city_id, delivery_id, external_delivery_id, event_name, idem_key, source, body) values ($1, $2::bigint, $3, 'API_CUENTA', $4, 'api', $5::jsonb)`,
      [CIU, H2.d.id, H2.d.ext, crypto.randomBytes(32).toString('hex'), JSON.stringify({ cuenta: await DP.cuentaDrive() })]);
    await pausar(H2.B.id); await atrasar(H2.d.id, 2);
    await DD.barridoDrive();
    const fH2 = await fila(H2.d.id);
    ok(H2.listo && fH2.status === 'created' && !fH2.soporte && !nadie(H2.P.num) && SIM.entregasDd.get(H2.d.ext)?.estado === 'created' && await DD.driveVivo(db, H2.P.op),
      `D' · pausado pero DoorDash ya la aceptó (respuesta perdida): sigue su curso, se anota por la lectura y el pedido NO va al panel (${JSON.stringify(fH2)})`);
    const H3 = await cotizada('v8c');
    await q(`insert into drive_events (city_id, delivery_id, external_delivery_id, event_name, idem_key, source, body) values ($1, $2::bigint, $3, 'API_CUENTA', $4, 'api', $5::jsonb)`,
      [CIU, H3.d.id, H3.d.ext, crypto.randomBytes(32).toString('hex'), JSON.stringify({ cuenta: await DP.cuentaDrive() })]);
    await pausar(H3.B.id); await atrasar(H3.d.id, 2);
    await DD.barridoDrive();
    const fH3 = await fila(H3.d.id);
    ok(H3.listo && fH3.status === 'quote_rejected' && nadie(H3.P.num) && SIM.entregasDd.get(H3.d.ext)?.estado === 'quote',
      `D' · pausado, con el «aceptar» posible pero DoorDash dice «quote» (nunca la aceptó): rechazada y al panel, sin aceptarla (${fH3.status})`);
    // D'') 25 dic (dinero) · El banco soltó lo retenido entre pedirla y el rescate: el barrido no la cotiza ni la acepta. Pagado con otra tarjeta, sí. Si ya se pudo mandar el «aceptar», sigue su curso.
    { const suelta = (op, si) => enTx(async (c) => { await c.query('set local session_replication_role = replica'); await c.query(`update payments set status = $2, failure_code = $3 where operation_id = $1::bigint`, [op, si ? 'released' : 'captured', si ? 'canceled' : null]); });
      const H4 = await negocio('v8d'); await regla(H4.id, adm); const PH4 = await pedido(H4, u), d4 = await q1(`insert into drive_deliveries (operation_id, status, dispatch_reason) values ($1::bigint, 'requesting', 'a_mano') returning id::text, external_delivery_id as ext`, [PH4.op]);
      await suelta(PH4.op, true); await atrasar(d4.id, 2); await DD.barridoDrive(); const a = await fila(d4.id), pidio = SIM.entregasDd.has(d4.ext);
      ok(a.status === 'requesting' && !pidio && !nadie(PH4.num), `D'' · sin cobro: el barrido no la cotiza ni la acepta, y todavía no va al panel (${JSON.stringify(a)})`);
      await suelta(PH4.op, false); await atrasar(d4.id, 2); await DD.barridoDrive(); const b = await fila(d4.id); ok(b.status === 'created' && SIM.entregasDd.has(d4.ext), `D'' · pagado con otra: el barrido la manda (${b.status})`);
      const H5 = await cotizada('v8e', { aceptada: true }); await q(`insert into drive_events (city_id, delivery_id, external_delivery_id, event_name, idem_key, source, body) values ($1, $2::bigint, $3, 'API_CUENTA', $4, 'api', $5::jsonb)`,
        [CIU, H5.d.id, H5.d.ext, crypto.randomBytes(32).toString('hex'), JSON.stringify({ cuenta: await DP.cuentaDrive() })]);
      await suelta(H5.P.op, true); await atrasar(H5.d.id, 2); await DD.barridoDrive(); const e = await fila(H5.d.id); ok(e.status === 'created', `D'' · ya aceptada allá: sigue su curso (${e.status})`); }
    // Las pausas no se borran (solo inserción): se REANUDAN, para no dejar negocios pausados en la ciudad a las pruebas que corren después en esta base.
    for (const b of [H1.id, H2.B.id, H3.B.id]) await q(`insert into drive_business_pauses (business_id, paused, reason, created_by) values ($1, false, 'Fin de la prueba', $2::uuid)`, [b, adm]);
    ok((await q1(`select count(*)::int as n from unnest($1::text[]) b where drive_pausado(b)`, [[H1.id, H2.B.id, H3.B.id]])).n === 0, "D' · al terminar, los tres negocios reanudados");
    // E) Una huérfana que DoorDash ya canceló: el 409 «ya cancelada» no es un fallo (la lectura dice «cancelled») → huerfana_cancelada. Y su aviso va
    //    con SU marca (drive_huerfana:<id>), no con la de las 24 h.
    const E1 = await cotizada('v5j', { aceptada: true });
    await q(`update drive_deliveries set status = 'cancelled', cancelled_by = 'business', cancel_reason = 'carrera', support_at = now(), support_reason = 'huerfana:prueba:cancel_not_allowed' where id = $1::bigint`, [E1.d.id]);
    muchos.length = 0;
    await DD.avisarSoporteAtascado(E1.d.id);
    ok(deH(E1.d.id).length === 1 && de(E1.d.id).length === 0, 'E · el aviso de la huérfana lleva su propia marca (drive_huerfana)');
    SIM.avanzarDd(E1.d.ext, 'cancelled', { motivo: 'cancelled_by_creator' });
    await q(`update drive_deliveries set synced_at = now() - interval '6 minutes' where id = $1::bigint`, [E1.d.id]);
    await DD.reintentarHuerfanas();
    ok((await fila(E1.d.id)).motivo === 'huerfana_cancelada' && await ev(E1.P.op, 'drive_huerfana_cancelada') === 1, 'E · DoorDash ya la había cancelado (409): no es un fallo, la marca pasa a huerfana_cancelada');
    // F) La entrega que canceló el NEGOCIO (sin cancelar el pedido) no se vuelve a mandar sola: ni el barrido («always») ni el respaldo; a mano, sí.
    const B20 = await negocio('v5k'); await regla(B20.id, adm, { modo: 'always' });
    const P20 = await pedido(B20, u);
    const m20 = await DD.mandarDrive(P20.op, 'a_mano');
    const k20 = await DD.cancelarEntregaDrive({ opId: P20.op, por: 'business', actorId: adm, cancelaPedido: false, motivo: 'Lo llevo yo' });
    await DD.barridoDrive();
    const V20 = await vivas(P20.op), r20 = await DD.mandarDrive(P20.op, 'nadie_acepta');
    ok(m20.ok && k20.ok && V20.length === 1 && V20[0].status === 'cancelled' && !r20.ok && r20.motivo === 'negocio_cancelo' && (await vivas(P20.op)).length === 1,
      `F · cancelada por el negocio: el barrido no la vuelve a mandar y el respaldo tampoco (${V20.length} entrega, ${r20.ok ? 'mandada' : r20.motivo})`);
    const a20 = await DD.mandarDrive(P20.op, 'a_mano');
    ok(a20.ok && (await vivas(P20.op)).length === 2, 'F · a mano («Mandar»), sí');

    console.log('13 · Revisión 6: la atascada sin respuesta va a soporte con aviso; rechazar sin tocar no manda al panel; el 404 de otra cuenta no suelta');
    const ledger = async (id) => (await q1(`select count(*)::int as n from drive_ledger where delivery_id = $1::bigint`, [id])).n;
    // 3) DoorDash no contesta (400 al leer): antes de SIN_RESPUESTA_MIN, nada (se reintenta); pasado, SOPORTE «sin_respuesta» sin soltarla y aviso al momento.
    const S1 = await cotizada('v6a');
    await atrasar(S1.d.id, 11);
    SIM.fallarDd(1, 400); muchos.length = 0;
    await DD.soltarAtascada(S1.d.id, S1.P.op, S1.d.ext);
    const fS1a = await fila(S1.d.id);
    ok(S1.listo && fS1a.status === 'quote' && !fS1a.soporte && !nadie(S1.P.num) && de(S1.d.id).length === 0, `3 · sin respuesta a los 11 min: sigue pidiendo y se vuelve a preguntar (${JSON.stringify(fS1a)})`);
    await atrasar(S1.d.id, DD.SIN_RESPUESTA_MIN + 1);
    SIM.fallarDd(1, 400);
    await DD.soltarAtascada(S1.d.id, S1.P.op, S1.d.ext);
    const fS1b = await fila(S1.d.id);
    ok(fS1b.status === 'quote' && fS1b.soporte && fS1b.motivo === 'sin_respuesta' && !nadie(S1.P.num) && await DD.driveVivo(db, S1.P.op) && de(S1.d.id).length === 1 && /sin respuesta/.test(de(S1.d.id)[0].v.es.que) && de(S1.d.id)[0].ids.includes(adm),
      `3 · sin respuesta pasados ${DD.SIN_RESPUESTA_MIN} min: SOPORTE «sin_respuesta» (sin soltarla) y aviso al equipo de dinero al momento (${JSON.stringify(fS1b)})`);
    await DD.soltarAtascada(S1.d.id, S1.P.op, S1.d.ext);
    ok((await fila(S1.d.id)).status === 'quote_rejected' && nadie(S1.P.num), '3 · DoorDash vuelve y dice que no la tiene («quote»): se suelta y va al panel');
    const S2 = await cotizada('v6b', { aceptada: true });
    await atrasar(S2.d.id, DD.SIN_RESPUESTA_MIN + 1);
    SIM.fallarDd(1, 400);
    await DD.soltarAtascada(S2.d.id, S2.P.op, S2.d.ext);
    const fS2a = await fila(S2.d.id);
    await DD.soltarAtascada(S2.d.id, S2.P.op, S2.d.ext);
    const fS2b = await fila(S2.d.id);
    ok(S2.listo && fS2a.soporte && fS2a.motivo === 'sin_respuesta' && fS2b.status === 'created' && !fS2b.soporte && await ledger(S2.d.id) === 2 && !nadie(S2.P.num),
      `3 · DoorDash vuelve y la tiene: se anota (created, el libro) y sale de soporte (${JSON.stringify(fS2b)})`);
    // 3) Sin llaves (el barrido apagado): las atascadas pasan igual a soporte con aviso.
    const S3 = await cotizada('v6c');
    await atrasar(S3.d.id, DD.SIN_RESPUESTA_MIN + 1);
    muchos.length = 0;
    process.env.DOORDASH_LLAVES_MODO = 'produccion';
    try { ok(DP.modoDrive() === 'apagado', '3 · (con las llaves de otro modo, Drive apagado)'); await DD.barridoDrive(); } finally { process.env.DOORDASH_LLAVES_MODO = 'sandbox'; }
    const fS3 = await fila(S3.d.id);
    ok(fS3.status === 'quote' && fS3.soporte && fS3.motivo === 'sin_respuesta' && de(S3.d.id).length === 1 && !nadie(S3.P.num),
      `3 · Drive apagado (sin llaves): la atascada pasa a soporte con aviso, sin soltarla (${JSON.stringify(fS3)})`);
    // 2) Sin cobertura (422) con la entrega cancelada desde el panel mientras se cotizaba: rechazar no la toca → ni panel ni «nadie».
    const B21 = await negocio('v6d'); await regla(B21.id, adm);
    const P21 = await pedido(B21, u, { zip: '18299' });
    let k21;
    carrera = { cotizando: async () => { k21 = await cancelar(P21.op); } };
    const m21 = await DDr.mandarDrive(P21.op, 'a_mano');
    ok(k21?.ok && !m21.ok && m21.motivo === 'cancelada' && !m21.panel && !nadie(P21.num) && (await vivas(P21.op))[0].status === 'cancelled',
      `2 · 422 sobre una ya cancelada aquí: rechazar no la toca y el pedido no va al panel ni avisa «nadie» (${m21.motivo})`);
    // 1) La cuenta de DoorDash queda anotada al aceptar; un 404 unknown_delivery_id de OTRA cuenta no suelta nada: soporte con aviso.
    const cta = await DP.cuentaDrive();
    const an18 = await q(`select body->>'cuenta' as c from drive_events where delivery_id = $1::bigint and event_name = 'API_CUENTA'`, [d18.id]);
    ok(cta && an18.length === 1 && an18[0].c === cta, '1 · al aceptar se anota la cuenta de DoorDash (huella, drive_events API_CUENTA)');
    const otra = async (d) => q(`insert into drive_events (city_id, delivery_id, external_delivery_id, event_name, idem_key, source, body) values ($1, $2::bigint, $3, 'API_CUENTA', $4, 'api', $5::jsonb)`,
      [CIU, d.id, d.ext, crypto.randomBytes(32).toString('hex'), JSON.stringify({ cuenta: crypto.randomBytes(32).toString('hex') })]);
    const O1 = await cotizada('v6e', { aceptada: true });
    await otra(O1.d);
    SIM.entregasDd.delete(O1.d.ext); // la cuenta de ahora no la conoce (404 unknown_delivery_id)
    muchos.length = 0;
    const kO1 = await cancelarN(O1.P.op), fO1 = await fila(O1.d.id);
    ok(O1.listo && !kO1.ok && kO1.soporte && fO1.status === 'quote' && fO1.soporte && await DD.driveVivo(db, O1.P.op) && de(O1.d.id).length === 1 && /otra cuenta/.test(de(O1.d.id)[0].v.es.que),
      `1 · aceptada con otra cuenta y la de ahora da 404: no se cancela aquí, soporte y aviso (${JSON.stringify(fO1)})`);
    const B22 = await negocio('v6f'); await regla(B22.id, adm);
    const P22 = await pedido(B22, u);
    const d22 = await q1(`insert into drive_deliveries (operation_id, status, dispatch_reason) values ($1::bigint, 'requesting', 'a_mano') returning id::text, external_delivery_id as ext`, [P22.op]);
    await otra(d22);
    await DD.sincronizarDrive(d22.id, 'api');
    const f22 = await fila(d22.id);
    ok(f22.status === 'requesting' && f22.soporte && f22.motivo === 'otra_cuenta', `1 · la lectura con 404 de otra cuenta tampoco la rechaza: soporte «otra_cuenta» (${JSON.stringify(f22)})`);
    console.log('14 · Liberar a mano una entrega en soporte que DoorDash nunca resolvió (dos firmas)');
    // La auditoría REAL (la misma consulta de lib/admin.ts › auditar): la primera firma vive ahí.
    const auditarReal = async (c, x) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
      [x.actor, x.action, x.targetKind, x.targetId ?? null, x.city ?? null, x.before === undefined ? null : JSON.stringify(x.before), x.after === undefined ? null : JSON.stringify(x.after), x.reason ?? null]);
    // 9dd-10 · «Por firmar»: la cola y su aviso con lib/avisos.ts REAL (la marca, notifications ref drive_firma, se escribe de verdad).
    const FIR = cargar('apps/web/lib/drive-firmas.ts', { './db': D, './avisos': avisosReal });
    const LIB = cargar('apps/web/lib/drive-liberar.ts', { './db': D, './admin': { auditar: auditarReal }, './drive-firmas': FIR, './drive-despacho': DD, './drive-dinero': DR, './drive-proveedor': DP });
    const adm2 = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Segunda', 'Dd3') returning id::text`, [await telNuevo()])).id;
    await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'finanzas', array[$2]::text[]) on conflict (user_id) do update set status = 'active', role = 'finanzas', cities = excluded.cities`, [adm2, CIU]);
    const MOT = 'DoorDash confirmó por teléfono que no la tiene';
    const lib = (d, a, b, motivo = MOT) => LIB.liberarSoporteDrive({ entrega: d.id, actorId: a, segundaFirmaId: b, motivo });
    const enSoporte = async (suf, aceptada, razon, o = {}) => {
      const Q = await cotizada(suf, { aceptada, ...o });
      if (aceptada) await DD.sincronizarDrive(Q.d.id, 'api');
      await q(`update drive_deliveries set support_at = now() - make_interval(hours => $3::int), support_reason = $2 where id = $1::bigint`, [Q.d.id, razon, o.horas ?? 1]);
      if (o.sinDoordash !== false) SIM.entregasDd.delete(Q.d.ext);
      return Q;
    };
    const firmasDe = async (id, accion) => (await q1(`select count(*)::int as n from audit_entries where target_kind = 'drive_delivery' and target_id = $1 and action = $2`, [id, accion])).n;
    const cierres = async (id) => (await q(`select closing from drive_closures where delivery_id = $1::bigint`, [id])).map((x) => x.closing);
    // 9dd-10 · «Por firmar»: la primera firma abre UN caso en Colas (queue_items «firmar») y avisa al equipo de dinero una vez (din_aviso, ref drive_firma), nunca a quien la pidió.
    const casosFirmar = (id, st = 'open') => q(`select id::text as id, city_id, business_id, status, decision, decided_by::text as por, reason from queue_items where queue = 'firmar' and subject_kind = 'drive_delivery' and subject_id = $1 and status = $2`, [id, st]);
    const avisadosA = async (qid) => (await q(`select user_id::text as u from notifications where ref_kind = 'drive_firma' and ref_id like $1 || ':%' and tpl = 'din_aviso'`, [qid])).map((x) => x.u);
    // Aceptada (el 409 de cancelar con Dasher la dejó en soporte) y DoorDash ya no la tiene: su lectura da 404.
    const L1 = await enSoporte('v7a', true, 'cancel_not_allowed');
    SIM.entregasDd.delete(L1.d.ext);
    const f0 = await fila(L1.d.id);
    ok(L1.listo && f0.status === 'created' && f0.soporte && await ledger(L1.d.id) === 2 && await DD.driveVivo(db, L1.P.op), `preparada: aceptada, en soporte y VIVA (el equipo no la puede tomar) (${JSON.stringify(f0)})`);
    const n1 = await lib(L1.d, adm, adm), n1b = await lib(L1.d, adm, adm.toUpperCase());
    ok(!n1.ok && !n1b.ok && /otra persona/.test(n1.msg.es) && await firmasDe(L1.d.id, 'drive.soltar_soporte_firma') === 0, 'la misma persona firma dos veces (también con otra forma del id) → no, sin anotar nada');
    const n2 = await lib(L1.d, adm, adm2, 'no');
    ok(!n2.ok && /motivo/i.test(n2.msg.es), 'sin motivo (menos de 10 letras) → no');
    const n3 = await lib(L1.d, adm, admOtra), n3b = await lib(L1.d, admOtra, adm);
    ok(!n3.ok && /segunda firma/.test(n3.msg.es) && !n3b.ok && /permiso/.test(n3b.msg.es) && await firmasDe(L1.d.id, 'drive.soltar_soporte_firma') === 0, 'una firma de OTRA ciudad (Admin de alw) → no, sea la primera o la segunda');
    ok((await casosFirmar(L1.d.id)).length === 0, '9dd-10 · una firma que no pasó (misma persona, sin motivo, otra ciudad) no abre ningún caso en «Por firmar»');
    const p1 = await lib(L1.d, adm, adm2), p1b = await lib(L1.d, adm, adm2);
    const fp = await fila(L1.d.id);
    ok(p1.ok && p1.estado === 'espera_firma' && p1b.ok && p1b.estado === 'espera_firma' && fp.status === 'created' && fp.soporte && await DD.driveVivo(db, L1.P.op) && await firmasDe(L1.d.id, 'drive.soltar_soporte_firma') === 1,
      `la primera firma (dos veces) solo se anota UNA vez y espera: sigue en soporte y viva (${JSON.stringify(fp)})`);
    const cF = await casosFirmar(L1.d.id), aF = cF[0] ? await avisadosA(cF[0].id) : [];
    ok(cF.length === 1 && cF[0].city_id === CIU && cF[0].business_id === L1.B.id, `9dd-10 · la primera firma (dos veces) abre UN caso «firmar» de la entrega, en su ciudad y su negocio (${JSON.stringify(cF)})`);
    ok(aF.length > 0 && new Set(aF).size === aF.length && aF.includes(adm2) && !aF.includes(adm), `9dd-10 · el aviso llega UNA vez a cada quien del equipo de dinero, a la persona nombrada y NUNCA a quien pidió la firma (${aF.length} avisados)`);
    ok((await FIR.avisarFirmaPendiente(24, L1.d.id)) === 0 && (await avisadosA(cF[0].id)).length === aF.length, '9dd-10 · volver a pedir el aviso (el barrido) no avisa otra vez: una vez por caso');
    const tpl = await q1(`select n.title, n.body, n.href from notifications n where n.ref_kind = 'drive_firma' and n.ref_id like $1 || ':%' and n.user_id = $2::uuid`, [cF[0].id, adm2]);
    ok(tpl && /Dinero/.test(tpl.title) && /Por firmar/.test(tpl.body) && tpl.href === `/admin/colas?caso=${cF[0].id}`, `9dd-10 · el aviso (din_aviso) dice qué falta y lleva al caso en Colas (${tpl && tpl.title})`);
    const p2 = await lib(L1.d, adm2, adm);
    const fL = await q1(`select status, cancelled_by, cancel_reason, support_at is not null as soporte from drive_deliveries where id = $1::bigint`, [L1.d.id]);
    const audL = await q1(`select actor_id, after, reason from audit_entries where target_kind = 'drive_delivery' and target_id = $1 and action = 'drive.soltar_soporte'`, [L1.d.id]);
    const credito = (await q1(`select count(*)::int as n from drive_ledger where delivery_id = $1::bigint and kind = 'credit'`, [L1.d.id])).n;
    ok(p2.ok && p2.estado === 'liberada' && fL.status === 'cancelled' && fL.cancelled_by === 'doordash' && fL.cancel_reason === 'liberada_soporte' && !fL.soporte && !(await DD.driveVivo(db, L1.P.op)) && nadie(L1.P.num),
      `la segunda firma de OTRA persona libera: «cancelled» por DoorDash, fuera de soporte, driveVivo false y el pedido al panel (${JSON.stringify(fL)})`);
    const cD = await casosFirmar(L1.d.id, 'decided');
    ok((await casosFirmar(L1.d.id)).length === 0 && cD.length === 1 && cD[0].decision === 'liberada' && cD[0].por === adm2 && cD[0].reason === MOT, `9dd-10 · la segunda firma decide el caso en la misma transacción que libera: «liberada», por quien firmó y con su motivo (${JSON.stringify(cD)})`);
    ok(JSON.stringify(await cierres(L1.d.id)) === '["doordash_cancel"]' && credito === 1, 'el cierre es el de DoorDash cancela antes de recoger (doordash_cancel, crédito de lo anotado), sin devolución al cliente');
    ok(audL && audL.actor_id === adm2 && audL.after.firmas.includes(adm) && audL.after.firmas.includes(adm2) && audL.reason === MOT && audL.after.primera.motivo === MOT && await ev(L1.P.op, 'drive_liberada') === 1,
      'la auditoría con las dos personas y los dos motivos, y el rastro en el pedido (drive_liberada)');
    const p3 = await lib(L1.d, adm2, adm), p4 = await lib(L1.d, adm, adm2);
    ok(p3.ok && p3.estado === 'ya' && p4.ok && p4.estado === 'ya' && (await cierres(L1.d.id)).length === 1 && await firmasDe(L1.d.id, 'drive.soltar_soporte') === 1 && await ev(L1.P.op, 'drive_liberada') === 1,
      'otra llamada (la misma o la de la otra persona) → «ya», idempotente: un cierre, un asiento, un rastro');
    // Sin aceptar (sin respuesta): «quote_rejected», nada en el libro ni cierre.
    const L2 = await enSoporte('v7b', false, 'sin_respuesta');
    SIM.entregasDd.delete(L2.d.ext);
    const q1a = await lib(L2.d, adm2, adm), q1b = await lib(L2.d, adm, adm2), fL2 = await fila(L2.d.id);
    ok(q1a.ok && q1a.estado === 'espera_firma' && q1b.ok && q1b.estado === 'liberada' && fL2.status === 'quote_rejected' && !fL2.soporte && await ledger(L2.d.id) === 0 && (await cierres(L2.d.id)).length === 0
      && !(await DD.driveVivo(db, L2.P.op)) && nadie(L2.P.num), `sin aceptar: «quote_rejected», sin libro ni cierre, y el pedido al panel (${JSON.stringify(fL2)})`);
    const cL2 = await casosFirmar(L2.d.id, 'decided');
    ok(cL2.length === 1 && cL2[0].decision === 'liberada', '9dd-10 · también la liberada sin aceptar decide su caso');
    // Fuera de soporte → no; DoorDash la muestra viva → no.
    const L3 = await cotizada('v7c');
    const rL3 = await lib(L3.d, adm, adm2);
    ok(!rL3.ok && /no está en soporte/.test(rL3.msg.es) && (await fila(L3.d.id)).status === 'quote' && await firmasDe(L3.d.id, 'drive.soltar_soporte_firma') === 0, 'una fila que no está en soporte → no (ni firma anotada)');
    const L4 = await enSoporte('v7d', true, 'cancel_not_allowed', { sinDoordash: false });
    const rL4 = await lib(L4.d, adm, adm2);
    ok(L4.listo && !rL4.ok && /viva/.test(rL4.msg.es) && (await fila(L4.d.id)).soporte && await DD.driveVivo(db, L4.P.op), 'la lectura de DoorDash la muestra viva → no se libera (sigue en soporte)');
    // Revisión de 91c762ea · Los huecos: firma vencida, anterior al soporte, de otra entrega; cliente, negocio o la misma persona con otra cuenta; recogida;
    // dos segundas firmas a la vez; y la marca del panel dentro de la transacción (el barrido no la vuelve a mandar sola aunque el aviso no salga).
    const firmaVieja = (d, quien, segunda, horas) => q(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason, at)
      values ('staff', $1, 'drive.soltar_soporte_firma', 'drive_delivery', $2, $3, jsonb_build_object('segunda', $4::text), $5, now() - make_interval(hours => $6::int))`, [quien, d.id, CIU, segunda, MOT, horas]);
    const L5 = await enSoporte('v7e', false, 'sin_respuesta', { horas: 30 });
    await firmaVieja(L5.d, adm, adm2, 25);
    const rL5 = await lib(L5.d, adm2, adm);
    ok(rL5.ok && rL5.estado === 'espera_firma' && (await fila(L5.d.id)).soporte, 'una primera firma de hace más de 24 h no vale: la segunda queda esperando y la entrega sigue en soporte');
    const L6 = await enSoporte('v7f', false, 'sin_respuesta', { horas: 1 });
    await firmaVieja(L6.d, adm, adm2, 2);
    const rL6 = await lib(L6.d, adm2, adm);
    ok(rL6.ok && rL6.estado === 'espera_firma' && (await fila(L6.d.id)).soporte, 'una primera firma ANTERIOR a la entrada en soporte no vale');
    const L7 = await enSoporte('v7g', false, 'sin_respuesta'), L8 = await enSoporte('v7h', false, 'sin_respuesta');
    const rL8 = await lib(L8.d, adm, adm2), rL7 = await lib(L7.d, adm2, adm);
    ok(rL8.ok && rL8.estado === 'espera_firma' && rL7.ok && rL7.estado === 'espera_firma' && (await fila(L7.d.id)).soporte && (await fila(L8.d.id)).soporte, 'la firma de OTRA entrega no libera esta');
    // El barrido cierra, sin persona, lo que ya no se puede firmar: la entrega que salió de soporte («sin_soporte») y la firma que pasó de 24 h («caducada»).
    ok((await casosFirmar(L8.d.id)).length === 1 && (await casosFirmar(L7.d.id)).length === 1, '9dd-10 · cada primera firma abrió su caso (una por entrega)');
    const aq = await avisadosA((await casosFirmar(L7.d.id))[0].id);
    ok(aq.length > 0 && aq.includes(adm) && !aq.includes(adm2), '9dd-10 · si pide la firma otra persona (adm2), el aviso llega a adm y no a adm2');
    await q(`update drive_deliveries set support_at = null, support_reason = null where id = $1::bigint`, [L8.d.id]);
    await enTx(async (c) => { await c.query(`set local session_replication_role = replica`); await c.query(`update audit_entries set at = now() - interval '25 hours' where target_kind = 'drive_delivery' and target_id = $1 and action = 'drive.soltar_soporte_firma'`, [L7.d.id]); });
    await FIR.barridoFirmasDrive(24);
    const cF8 = await casosFirmar(L8.d.id, 'decided'), cF7 = await casosFirmar(L7.d.id, 'decided');
    ok(cF8.length === 1 && cF8[0].decision === 'sin_soporte' && cF8[0].por === null && cF7.length === 1 && cF7[0].decision === 'caducada' && cF7[0].por === null && !(await casosFirmar(L7.d.id)).length && !(await casosFirmar(L8.d.id)).length,
      `9dd-10 · el barrido cierra sin persona la que salió de soporte («sin_soporte») y la firma vencida («caducada») (${JSON.stringify([cF8, cF7])})`);
    const rL7b = await lib(L7.d, adm2, adm);
    ok(rL7b.ok && rL7b.estado === 'espera_firma' && (await casosFirmar(L7.d.id)).length === 1, '9dd-10 · vencida la firma, una firma nueva abre otro caso (el anterior quedó decidido)');
    // 9dd-10 · Revisión (13 dic) m2/m3: dos primeras firmas vivas en el mismo caso. adm2 pidió la firma a adm; luego admC (otra persona) la pide a adm2 con el caso ya abierto.
    // El aviso es por FIRMA (adm2, nombrada por la nueva, lo recibe aunque el caso ya tenía marca) y la vista de adm usa la regla del servidor: la firma viva que lo nombra, no solo la más reciente.
    const admC = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Tercera', 'Dd3') returning id::text`, [await telNuevo()])).id;
    await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'finanzas', array[$2]::text[]) on conflict (user_id) do update set status = 'active', role = 'finanzas', cities = excluded.cities`, [admC, CIU]);
    const qL7 = (await casosFirmar(L7.d.id))[0], marcasAntes = (await q(`select distinct ref_id from notifications where ref_kind = 'drive_firma' and ref_id like $1 || ':%'`, [qL7.id])).length;
    const pC = await lib(L7.d, admC, adm2), qL7b = await casosFirmar(L7.d.id);
    const marcasDespues = (await q(`select distinct ref_id from notifications where ref_kind = 'drive_firma' and ref_id like $1 || ':%'`, [qL7.id])).length;
    const aAdm2 = (await q(`select count(*)::int as n from notifications where ref_kind = 'drive_firma' and ref_id like $1 || ':%' and user_id = $2::uuid`, [qL7.id, adm2])).map((x) => x.n)[0];
    const aC = (await q(`select count(*)::int as n from notifications where ref_kind = 'drive_firma' and ref_id like $1 || ':%' and user_id = $2::uuid`, [qL7.id, admC])).map((x) => x.n)[0];
    ok(pC.ok && pC.estado === 'espera_firma' && qL7b.length === 1 && qL7b[0].id === qL7.id && marcasAntes === 1 && marcasDespues === 2 && aAdm2 === 1 && aC === 0,
      `9dd-10 · una NUEVA primera firma sobre el caso abierto reusa el caso y avisa otra vez, una vez: la persona nombrada (adm2) lo recibe y quien la pidió (admC) no (marcas ${marcasAntes} → ${marcasDespues}, adm2 ${aAdm2}, admC ${aC})`);
    ok((await FIR.avisarFirmaPendiente(24, L7.d.id)) === 0 && (await q(`select distinct ref_id from notifications where ref_kind = 'drive_firma' and ref_id like $1 || ':%'`, [qL7.id])).length === 2, '9dd-10 · y pedirlo otra vez no avisa de nuevo');
    const vAdm = await FIR.firmaDeCola(adm, L7.d.id, 24), vAdm2 = await FIR.firmaDeCola(adm2, L7.d.id, 24), vC = await FIR.firmaDeCola(admC, L7.d.id, 24);
    ok(vAdm && vAdm.mia && !vAdm.suya && vAdm.quienId === adm2 && vAdm2 && vAdm2.mia && vAdm2.quienId === admC && vC && !vC.mia && vC.suya,
      `9dd-10 · la vista usa la regla del servidor: adm (nombrado por la firma ANTERIOR) conserva el botón y firma nombrando a adm2; adm2 nombrada por la nueva; admC no (${JSON.stringify([vAdm && [vAdm.mia, vAdm.quienId === adm2], vAdm2 && [vAdm2.mia, vAdm2.quienId === admC], vC && [vC.mia, vC.suya]])})`);
    const rL7c = await lib(L7.d, adm, adm2);
    ok(rL7c.ok && rL7c.estado === 'liberada' && (await casosFirmar(L7.d.id)).length === 0 && (await casosFirmar(L7.d.id, 'decided')).some((x) => x.decision === 'liberada' && x.por === adm),
      '9dd-10 · el servidor acepta esa firma anterior: adm completa y libera, y el caso queda «liberada» por adm');
    // m1 · El barrido toma el candado de la entrega: una segunda firma que está terminando de liberar (fila de la entrega tomada) se espera, y el caso no se cierra «caducada».
    const LW = await enSoporte('v7z', false, 'sin_respuesta');
    await lib(LW.d, adm, adm2);
    const qLW = (await casosFirmar(LW.d.id))[0];
    await enTx(async (c) => { await c.query(`set local session_replication_role = replica`); await c.query(`update audit_entries set at = now() - interval '25 hours' where target_kind = 'drive_delivery' and target_id = $1 and action = 'drive.soltar_soporte_firma'`, [LW.d.id]); });
    const cx = await db.connect(); let corrio = false, barr;
    try {
      await cx.query('begin'); await cx.query(`select id from drive_deliveries where id = $1::bigint for update`, [LW.d.id]);
      barr = FIR.cerrarFirmasVencidas(24).then((n) => { corrio = true; return n; });
      await new Promise((r) => setTimeout(r, 800));
      const espero = !corrio;
      await cx.query(`update queue_items set status = 'decided', decision = 'liberada', decided_by = $2::uuid, decided_at = now(), reason = 'x' where id = $1::bigint`, [qLW.id, adm2]);
      await cx.query('commit'); await barr;
      const fin = await q1(`select decision from queue_items where id = $1::bigint`, [qLW.id]);
      ok(espero && corrio && fin.decision === 'liberada', `9dd-10 · el barrido espera el candado de la entrega y, al volver a mirar, no cierra «caducada» el caso que la segunda firma ya decidió (${fin.decision})`);
    } finally { await cx.query('rollback').catch(() => undefined); cx.release(); }
    const L9 = await enSoporte('v7i', true, 'cancel_not_allowed', { u: adm2 });
    const rL9 = await lib(L9.d, adm, adm2);
    ok(!rL9.ok && /cuenta de quien firma/.test(rL9.msg.es) && (await fila(L9.d.id)).soporte, 'quien firma es el cliente del pedido → no');
    const L10 = await enSoporte('v7j', true, 'cancel_not_allowed');
    await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [L10.B.id, adm2]);
    const rL10 = await lib(L10.d, adm, adm2);
    ok(!rL10.ok && /negocio de quien firma/.test(rL10.msg.es) && (await fila(L10.d.id)).soporte, 'quien firma es dueño del negocio del pedido → no');
    const adm3 = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Tercera', 'Dd3') returning id::text`, [await telNuevo()])).id;
    await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'finanzas', array[$2]::text[]) on conflict (user_id) do update set status = 'active', role = 'finanzas', cities = excluded.cities`, [adm3, CIU]);
    await enTx(async (c) => { await c.query(`set local session_replication_role = replica`); await c.query(`update users set merged_into = $1::uuid where id = $2::uuid`, [adm2, adm3]); });
    const L11 = await enSoporte('v7k', false, 'sin_respuesta');
    const rL11a = await lib(L11.d, adm3, adm2), rL11b = await lib(L11.d, adm2, adm3);
    ok(!rL11a.ok && /misma persona/.test(rL11a.msg.es) && !rL11b.ok && /misma persona/.test(rL11b.msg.es) && await firmasDe(L11.d.id, 'drive.soltar_soporte_firma') === 0 && (await fila(L11.d.id)).soporte,
      'dos cuentas de la MISMA persona (una fusionada en la otra) no son dos firmas → no, sin anotar nada');
    await enTx(async (c) => { await c.query(`set local session_replication_role = replica`); await c.query(`update users set merged_into = null where id = $1::uuid`, [adm3]); });
    const L12 = await enSoporte('v7l', true, 'cancel_not_allowed');
    await q(`update drive_deliveries set status = 'picked_up' where id = $1::bigint`, [L12.d.id]);
    const rL12 = await lib(L12.d, adm, adm2);
    ok(!rL12.ok && /recogió/.test(rL12.msg.es) && (await fila(L12.d.id)).soporte, 'una entrega ya recogida → no (se cierra como perdida o culpa del cliente)');
    const L13 = await enSoporte('v7m', true, 'cancel_not_allowed');
    await lib(L13.d, adm, adm2);
    const rL13 = await Promise.all([lib(L13.d, adm2, adm), lib(L13.d, adm2, adm)]);
    ok(rL13.every((x) => x.ok) && rL13.map((x) => x.estado).sort().join(',') === 'liberada,ya' && (await cierres(L13.d.id)).length === 1 && await firmasDe(L13.d.id, 'drive.soltar_soporte') === 1 && await ev(L13.P.op, 'drive_liberada') === 1,
      `dos segundas firmas a la vez: una libera y la otra dice «ya»; un cierre, un asiento, un rastro (${rL13.map((x) => x.estado ?? x.msg?.es).join(', ')})`);
    const evL = await q1(`select actor, actor_id, note from operation_events where operation_id = $1::bigint and kind = 'drive_liberada'`, [L13.P.op]);
    ok(evL.actor === 'system' && !evL.actor_id && !JSON.stringify(evL.note).includes(adm) && !JSON.stringify(evL.note).includes(adm2), 'el rastro del pedido no lleva a las personas del equipo (están en la auditoría)');
    // Revisión de 634cdd1c · «ya» con el cierre pendiente (el que se cayó al liberar): solo las MISMAS dos personas que liberaron lo completan; un tercero con
    // tx:aprobar que no firmó lee «ya» y no dispara cerrarDrive con su actorId (lo completa el barrido o las dos de verdad).
    const L15 = await enSoporte('v7o', true, 'cancel_not_allowed');
    await q(`update drive_deliveries set status = 'cancelled', cancelled_by = 'doordash', cancel_reason = 'liberada_soporte', support_at = null, support_reason = null where id = $1::bigint`, [L15.d.id]);
    await q(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, 'drive.soltar_soporte', 'drive_delivery', $2, $3, $4::jsonb, $5)`,
      [adm2, L15.d.id, CIU, JSON.stringify({ firmas: [adm, adm2], resultado: 'cancelada por DoorDash' }), MOT]);
    const y3 = await lib(L15.d, adm3, adm), y3b = await lib(L15.d, adm, adm3);
    ok(y3.ok && y3.estado === 'ya' && y3b.ok && y3b.estado === 'ya' && (await cierres(L15.d.id)).length === 0, '«ya» con un tercero que no firmó: no cierra nada (ni con él primero ni segundo)');
    const y2 = await lib(L15.d, adm2, adm);
    ok(y2.ok && y2.estado === 'ya' && JSON.stringify(await cierres(L15.d.id)) === '["doordash_cancel"]', '«ya» con las dos personas que liberaron: completa el cierre pendiente (doordash_cancel)');
    // La marca del panel dentro de la transacción: con «always» y el aviso que se cae después del commit (el proceso muere), el barrido no la manda sola.
    const L14 = await enSoporte('v7n', true, 'cancel_not_allowed', { modo: 'always' });
    await lib(L14.d, adm, adm2);
    const LIBc = cargar('apps/web/lib/drive-liberar.ts', { './db': D, './admin': { auditar: auditarReal }, './drive-firmas': FIR, './drive-despacho': { ...DD, avisarAlPanel: async () => { throw new Error('el proceso murió'); } }, './drive-dinero': DR, './drive-proveedor': DP });
    const rL14 = await LIBc.liberarSoporteDrive({ entrega: L14.d.id, actorId: adm2, segundaFirmaId: adm, motivo: MOT }).then(() => 'sin error', (e) => e.message);
    const marca = (await q1(`select details ? 'rep_nadie' as m from operations where id = $1::bigint`, [L14.P.op])).m;
    await DD.barridoDrive();
    const V14 = await vivas(L14.P.op);
    ok(rL14 === 'el proceso murió' && marca && V14.length === 1 && V14[0].status === 'cancelled' && !(await DD.driveVivo(db, L14.P.op)),
      `liberada y el proceso muere antes del aviso: la marca del panel ya está (misma transacción) y el barrido NO la vuelve a mandar a DoorDash con «always» (${JSON.stringify(V14.map((x) => x.status))})`);
    // Las de esta corrida quedan con su aviso real (la siguiente corrida no las arrastra).
    await DDn.avisarSoporteAtascado();
    await q(`update staff_members set status = 'removed' where user_id = any($1::uuid[])`, [[adm, admOtra, adm2, adm3]]);

    console.log(`   · ${checks} comprobaciones en ${Math.round((Date.now() - t0) / 1000)} s`);
  } finally {
    await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive'`, [flag0?.enabled ?? false, flag0?.scope ?? 'all', flag0?.cities ?? []]).catch((e) => console.log('  ✗ no pude dejar reparto.drive como estaba: ' + e.message));
    await q("delete from rate_counters where scope in ('corte', 'corte_fallas', 'drive_probar')").catch(() => undefined);
    await SIM?.cerrar?.();
    await db.end().catch(() => undefined);
  }
  console.log(fallas ? `✗ dlv9dd3: ${fallas} de ${checks} fallaron` : `✓ dlv9dd3: ${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
}
main().catch((e) => { console.error('✗ dlv9dd3:', e); process.exit(1); });
