// 9dd-9 (13 dic; BN; plan docs/diseno/plan/doordash-drive.md §4.9 y §2.6; migración 0425) · LA CONCILIACIÓN DIARIA con DoorDash Drive, de punta a punta,
// con los archivos REALES (drive-conciliacion, drive-conciliacion-calculo, drive-proveedor, drive-dinero, cobros, dinero-alertas) transpilados por
// pruebas/lib/ts-servidor.cjs, el simulador de la API de DoorDash (la Reporting API: POST/GET /dataexchange/v1/reports y el CSV) con llaves del entorno
// como dlv9dd3/dlv9dd4 (nunca TOLATINO_DRIVE_SIMULADOR) y el Super Admin servido:
//   1. Una SEMANA simulada (en una semana vieja al azar, propia de esta corrida): 200 entregas con el camino real (pedido cobrado con el reparto congelado,
//      entrega aceptada con su costo y su propina en el libro, entregada y cerrada con su recobro) y las mismas 200 en DoorDash. El reporte por la API, cargado
//      (200 filas; otra vez = 0 nuevas), y cada día concilia A CERO: ninguna diferencia, ninguna alerta, libro = reporte al centavo.
//   2. Un día con diferencias: costo distinto, entrega en el reporte sin libro, libro sin reporte, reembolso de DoorDash y entregada sin su recobro. Cada una
//      es UNA fila abierta y UNA alerta del dinero (drive_recon) por clase y entrega; repetir la corrida no duplica nada. Al corregir el libro (el crédito de
//      DoorDash anotado, el cierre hecho) la corrida siguiente ya no las ve y sus alertas se cierran solas.
//   3. Explicar, cerrar y reabrir con motivo; una diferencia grande (más del tope) la cierra OTRA persona (la base lo exige: segunda firma); sin permiso de
//      dinero o fuera de su rol, no. La auditoría y la alerta siguen al estado.
//   4. El CSV del portal (Super Admin): columnas, montos, tamaño, ciudades y motivo validados (una fila mala rechaza todo, con su línea); el bueno se carga sin
//      duplicar y concilia los días que trae.
//   6. (Revisión de Fable) Lo que no se pierde: una diferencia cerrada que cambia de monto se reabre sola (y su alerta) y se firma el monto vigente; una
//      diferencia por componente (su suma es el neto); un reporte corregido no se descarta y el CSV no tapa a la API; un CSV que hace desaparecer una
//      grande no la cierra (se arrastra, dos firmas) y se anula con dos firmas; cargar una fila vuelve a correr el día de aceptación de su entrega; el barrido
//      vuelve a correr un día viejo con un asiento nuevo; el ajuste del libro cuenta; un CSV cubre solo sus ciudades; un día con 55 diferencias por páginas;
//      la Reporting API un día por pedido, anotado aunque falle, con espera creciente, retomando su report_id y con su propio corte. Re-revisión: un CSV que
//      ENCOGE una grande la arrastra con su monto anterior (y avisa); con la API cubriendo el día, lo solo-CSV no cuenta; otro día con los mismos montos no
//      es una corrección; la API a ±1 día; el día listo se pide una vez más a las 48 h. H1: lo solo-CSV en un día de la API es «solo en el CSV» (también
//      fuera del libro; grande = dos firmas) y la grande abierta que la API tapa se arrastra.
//   5. Super Admin › Transacciones › DoorDash › Conciliación en teléfono (iPhone 13) y computadora (1440×900): la lista, el día, la diferencia y «Explicar»
//      con su motivo desde la pantalla. Capturas en $PRUEBAS_CAPTURAS (o <salida>/cap).
// Precondiciones propias (corre dos veces seguidas): su semana y su día al azar, sus negocios, su cliente y sus dos personas del equipo; enciende
// «reparto.drive» en hzl solo mientras corre y lo deja como estaba. Guardián driveConciliado; al revés alrevesDriveConciliacion.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const { cargar } = require('../lib/ts-servidor.cjs');
const SIMPROV = require('../../scripts/proveedores-sim/sim.cjs');
const { entrarComo } = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const crypto = require('crypto'), fs = require('fs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

const B = ENT.B, CIU = 'hzl', ADM = '5705550199';
const CAP = process.env.PRUEBAS_CAPTURAS || ENT.OUT;
fs.mkdirSync(CAP, { recursive: true });
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(3).toString('hex');
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) { await hidratado(x); return x.click(); } await dormir(250); } throw new Error('no visible: ' + l); };
const hay = async (p, re, veces = 60) => { for (let i = 0; i < veces; i++) { if (await vis(p.getByText(re))) return true; await dormir(250); } return false; };
const capEn = async (p, nom, re) => { const x = re ? await vis(p.getByText(re)) : null; if (x) await x.evaluate((e) => e.scrollIntoView({ block: 'center' })); await dormir(300); await p.screenshot({ path: `${CAP}/${nom}.png` }); };
const sinScroll = async (p, m) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sin scroll de lado · ' + m);

// ── DoorDash como en dlv9dd3/dlv9dd4: el simulador de la API (aquí) y las llaves del sandbox en el proceso ──
const PUERTO = ENT.P.provDoordash;
process.env.TOLATINO_ENTORNO = 'pruebas';
process.env.DOORDASH_API_BASE = `http://127.0.0.1:${PUERTO}`;
delete process.env.TOLATINO_DRIVE_SIMULADOR;
const DEV = crypto.randomUUID(), KID = crypto.randomUUID(), SEC = crypto.randomBytes(32).toString('base64url');
process.env.DOORDASH_DEVELOPER_ID = DEV; process.env.DOORDASH_KEY_ID = KID; process.env.DOORDASH_SIGNING_SECRET = SEC; process.env.DOORDASH_LLAVES_MODO = 'sandbox';

const D = cargar('apps/web/lib/db.ts'); const db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows; const q1 = async (s, v = []) => (await q(s, v))[0];
const pista = async (f) => { try { await f(); return null; } catch (e) { return e.hint || e.code || String(e.message).slice(0, 80); } };
const enTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };
class ErrorStripe extends Error {}
const PAS = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisados = [];
const avisos = { avisar: async () => true, avisarMuchos: async (ids, plantilla, _v, o) => { avisados.push({ ids, plantilla, href: o?.href }); }, avisarNegocio: async () => true };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: PAS }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {} });
const DR = cargar('apps/web/lib/drive-dinero.ts', { './db': D, './cobros': cobros, './dinero-alertas': alertas, './pagos/pasarela': { pasarela: PAS }, './admin': { auditar: async () => undefined } });
const K = cargar('apps/web/lib/drive-dinero-calculo.ts');
const TOP = cargar('apps/web/lib/topes.ts', { './db': D, './cifrado': { huella: (s) => crypto.createHash('sha256').update(String(s)).digest('hex') } });
const DP = cargar('apps/web/lib/drive-proveedor.ts', { './db': D, './topes': TOP, './entorno': { ENTORNO: 'pruebas' } });
const KC = cargar('apps/web/lib/drive-conciliacion-calculo.ts');
const auditados = [];
const CC = cargar('apps/web/lib/drive-conciliacion.ts', { './db': D, './admin': { auditar: async (_c, a) => { auditados.push(a); } }, './drive-conciliacion-calculo': KC, './drive-proveedor': DP, './dinero-alertas': alertas });

const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
async function negocio(suf) {
  const id = `d9dd9-${RUN}-${suf}`;
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, $2, 'NEG-FOOD', $3, 'active', '{pedidos}')`, [id, CIU, `Prueba dd9 ${suf} ${RUN}`]);
  const acct = `acct_sim_dd9${RUN}${suf}`.replace(/[^A-Za-z0-9_]/g, '');
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, acct]);
  return { id, acct, city: CIU };
}
async function regla(biz, u) {
  const x = await DR.guardarReglaDrive(biz, u, { modo: 'always', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [biz])).id);
  if (!x.ok) throw new Error('regla: ' + x.msg.es);
}
// El pedido como lo deja pedir.ts con Drive (como din9dd2): tarjeta, reparto congelado en la misma transacción, retenido y cobrado en el simulador de pagos.
const SUB = 2119, TAX = 127, PM = 'pm_sim_visa_4242';
async function pedido(Bz, u, tip) {
  const v = await q1(`select v.regla_id::text as regla, (margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1, true)).* from margen_vigente($2) v`, [SUB, Bz.city]);
  const R = await DR.reglaDriveDe(db, Bz.id, Bz.city);
  const envio = K.cargoDrive(R, SUB), total = SUB + TAX + envio + tip + v.servicio + v.pequeno, num = `C${RUN}${crypto.randomBytes(3).toString('hex')}`.toUpperCase();
  const op = await enTx(async (c) => {
    const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test,
                                 delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id)
                               values ($1, 'order', $2, $3, $4, 'confirmed', 'accepted', 'delivery', $5, $6, $7, 'app', $8, true, $9, $10, 0, $11, $12, $13::bigint) returning id::text`,
      [num, Bz.city, Bz.id, u, SUB, TAX, total, crypto.randomUUID(), envio, tip, v.servicio, v.pequeno, v.regla])).rows[0].id;
    await DR.congelarDrive(c, id, R);
    return id;
  });
  const ret = await D.tx((c) => cobros.retenerPedido({ negocio: Bz.id, cuenta: Bz.acct, clave: crypto.randomUUID(), total, subtotal: SUB, pm: PM, userId: u, numero: num, regla: v.regla, cargos: v.servicio + v.pequeno }, c));
  if (!ret.ok) throw new Error('retener: ' + ret.codigo);
  await D.tx((c) => cobros.registrarRetencion(c, { opId: op, userId: u, negocio: Bz.id, city: Bz.city, total, comision: ret.comision, servicio: ret.servicio, r: ret, pm: PM }));
  const cob = await cobros.cobrarOperacion(op);
  if (!cob?.ok) throw new Error('cobrar');
  return op;
}
// Una entrega con el camino real: nace pidiendo; aceptada con su precio (el libro anota costo y propina en esa transacción); entregada; cerrada (recobro).
// dia: el día (hora del Este) en que DoorDash la aceptó (se fecha hacia atrás en la base de pruebas, sin disparadores). sim: también existe en DoorDash.
async function entregaCompleta(Bz, u, { fee, tax, tip, dia, cerrar = true, sim = true, minuto = 0 }) {
  const op = await pedido(Bz, u, tip);
  const d = (await q1(`insert into drive_deliveries (operation_id, city_id, business_id, attempt, external_delivery_id, status, action_if_undeliverable)
                       select o.id, o.city_id, o.business_id, 1, 'tl-x-x-1', 'requesting', 'dispose' from operations o where o.id = $1::bigint returning id::text, external_delivery_id as ext`, [op]));
  await enTx(async (c) => {
    await c.query(`update drive_deliveries set status = 'created', fee_cents = $2, tax_cents = $3, tip_cents = $4 where id = $1::bigint`, [d.id, fee, tax, tip]);
    await DR.anotarAceptada(c, d.id);
  });
  for (const s of ['confirmed', 'enroute_to_pickup', 'picked_up', 'enroute_to_dropoff', 'delivered']) await q(`update drive_deliveries set status = $2 where id = $1::bigint`, [d.id, s]);
  if (cerrar) { const x = await DR.cerrarDrive({ entrega: d.id, cierre: 'entregado', actorId: null, motivo: 'Entregado por DoorDash' }); if (!x.ok) throw new Error('cerrar: ' + x.msg.es); }
  await enTx(async (c) => {
    await c.query(`set local session_replication_role = replica`);
    await c.query(`update drive_deliveries set accepted_at = (($2::date)::timestamp + interval '11 hours' + make_interval(mins => $3)) at time zone 'America/New_York' where id = $1::bigint`, [d.id, dia, minuto]);
  });
  if (sim) SIM.entregaDd(d.ext, { fee, tax, tip, estado: 'delivered', dia });
  return { id: d.id, ext: d.ext, op, fee, tax, tip };
}
const diaMas = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const alerta = (sujeto) => q1(`select a.id::text, a.amount_cents as monto, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult
                                 from money_alerts a where a.kind = 'drive_recon' and a.subject_id = $1`, [sujeto]);

let SIM = null;
(async () => {
  const t0 = Date.now();
  const flag0 = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive'`);
  const ctxs = [], errs = [];
  let b = null, tope0 = null;
  // Su semana: una semana vieja al azar (2015–2022), propia de esta corrida (nada de otra prueba cae en esos días); el día de las diferencias, el siguiente.
  const W0 = diaMas('2015-01-05', crypto.randomInt(0, 2900)), DIAS = Array.from({ length: 7 }, (_, i) => diaMas(W0, i)), X = diaMas(W0, 7);
  try {
    SIM = await SIMPROV.iniciar({ doordash: PUERTO });
    SIM.aceptar('doordash', KID, { secreto: SEC, developer: DEV });
    await q(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array[$1]::text[])) where key = 'reparto.drive'`, [CIU]);
    const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Cliente', 'Dd9') returning id::text`, [await telNuevo()])).id;
    const a1 = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Ana', 'Dd9') returning id::text`, [await telNuevo()])).id;
    const a2 = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Beto', 'Dd9') returning id::text`, [await telNuevo()])).id;
    const S1 = { id: a1, cities: [], ciudadesRol: [], puede: () => true }, S2 = { id: a2, cities: [], ciudadesRol: [], puede: () => true };
    const B1 = await negocio('a'), B2 = await negocio('b');
    await regla(B1.id, u); await regla(B2.id, u);

    // ── 1 · La semana ──
    console.log(`1 · La semana simulada (${W0} → ${DIAS[6]}): 200 entregas, el reporte de la API y cada día a cero`);
    const t1 = Date.now(), semana = [];
    const tips = [0, 200, 300, 450], fees = [600, 725, 850, 975];
    for (let i = 0; i < 200; i += 10) {
      semana.push(...(await Promise.all(Array.from({ length: 10 }, (_, j) => {
        const n = i + j;
        return entregaCompleta(n % 2 ? B2 : B1, u, { fee: fees[n % 4], tax: n % 3 ? 0 : 58, tip: tips[(n >> 2) % 4], dia: DIAS[n % 7], minuto: n });
      }))));
    }
    ok(semana.length === 200, `200 entregas con el camino real (${Math.round((Date.now() - t1) / 1000)} s)`);
    const libro = await q1(`select count(*) filter (where kind = 'fee')::int as fees, count(*) filter (where kind = 'tip')::int as tips, -sum(amount_cents)::int as total
                              from drive_ledger where delivery_id = any($1::bigint[])`, [semana.map((x) => x.id)]);
    const esperado = semana.reduce((a, x) => a + x.fee + x.tax + x.tip, 0);
    ok(libro.fees === 200 && libro.tips === semana.filter((x) => x.tip > 0).length && libro.total === esperado, `el libro: 200 costos, ${libro.tips} propinas, $${(libro.total / 100).toFixed(2)} (= DoorDash)`);
    const rec = await q1(`select count(*)::int as n, sum(amount_cents)::int as c from drive_recoveries where delivery_id = any($1::bigint[]) and kind in ('reverse', 'carry')`, [semana.map((x) => x.id)]);
    ok(rec.c === esperado, `cada entregada con su recobro al negocio (R = C + P): ${rec.n} movimientos, $${(rec.c / 100).toFixed(2)}`);
    // Sin acceso a la Reporting API: el adaptador lo dice (403) y no se carga nada.
    SIM.accesoReportesDd(false);
    const sin = await DP.reporteDrive(W0, DIAS[6]);
    ok(!sin.ok && sin.estado === 403, `sin acceso a la Reporting API: ${sin.codigo ?? ''} (${sin.estado})`);
    SIM.accesoReportesDd(true);
    ok(!(await DP.reporteDrive(DIAS[6], W0)).ok && !(await DP.reporteDrive('2015-01-01', '2015-04-01')).ok, 'fechas al revés o más de 62 días: el adaptador no pide nada');
    const rp = await DP.reporteDrive(W0, DIAS[6]);
    ok(rp.ok && SIM.registro.some((r) => r.prov === 'doordash' && r.metodo === 'POST' && r.ruta === '/dataexchange/v1/reports'), 'el reporte DRIVE_INVOICE_TRANSACTIONS por la API (POST, GET y el enlace)');
    const k1 = await CC.cargarReporteDrive(rp.csv, { source: 'api' });
    ok(k1.ok && k1.nuevas === 200 && k1.desde === W0 && k1.hasta === DIAS[6] && k1.ciudades.join() === CIU, `cargado: ${k1.nuevas} filas del ${k1.desde} al ${k1.hasta}`);
    const k2 = await CC.cargarReporteDrive(rp.csv, { source: 'api' });
    ok(k2.ok && k2.nuevas === 0 && k2.repetidas === 200, 'el mismo reporte otra vez: 0 nuevas, 200 que ya estaban (idempotente por el id de DoorDash)');
    const filas = await q1(`select count(*)::int as n, count(*) filter (where r.delivery_id is not null and r.business_id is not null and r.city_id = $2)::int as atadas
                              from drive_report_rows r where r.external_delivery_id = any($1::text[])`, [semana.map((x) => x.ext), CIU]);
    ok(filas.n === 200 && filas.atadas === 200, 'cada fila del reporte atada por la base a su entrega, su negocio y su ciudad');
    const t2 = Date.now();
    let total = 0, alertasAntes = Number((await q1(`select count(*)::int as n from money_alerts where kind = 'drive_recon'`)).n);
    for (const dia of DIAS) {
      const r = await CC.conciliarDriveDia(dia, CIU);
      const e = await q1(`select * from drive_conciliacion_del_dia($1::date, $2)`, [dia, CIU]);
      total += e.libro_n;
      ok(r.estado === 'cuadra' && r.diferencias === 0 && e.estado === 'cuadra' && e.libro_n === e.reporte_n && Number(e.libro_cents) === Number(e.reporte_cents),
        `${dia}: cuadra a cero (${e.libro_n} entregas, libro $${(e.libro_cents / 100).toFixed(2)} = reporte $${(e.reporte_cents / 100).toFixed(2)})`);
    }
    ok(total === 200, `la semana entera: ${total} entregas conciliadas, ninguna diferencia (${Math.round((Date.now() - t2) / 1000)} s)`);
    ok(Number((await q1(`select count(*)::int as n from money_alerts where kind = 'drive_recon'`)).n) === alertasAntes, 'ninguna alerta del dinero');

    // ── 2 · Un día con diferencias ──
    console.log(`2 · ${X}: costo distinto, reporte sin libro, libro sin reporte, reembolso de DoorDash y sin recobro`);
    const nA = await entregaCompleta(B1, u, { fee: 850, tax: 0, tip: 300, dia: X, minuto: 1 });                 // DoorDash cobra $1.50 más
    SIM.reporteDd(nA.ext, { fee: 1000 });
    const extB = `tl-${CIU}-zz${RUN}-1`;                                                                       // en el reporte, no en el libro (grande)
    SIM.filaDd({ external_delivery_id: extB, delivery_date: X, fee: 3100, tip: 0 });
    const nC = await entregaCompleta(B2, u, { fee: 725, tax: 0, tip: 200, dia: X, minuto: 2, sim: false });     // en el libro, no en el reporte
    const nD = await entregaCompleta(B1, u, { fee: 975, tax: 58, tip: 300, dia: X, minuto: 3 });                // DoorDash devolvió $5 (no está en el libro)
    SIM.filaDd({ external_delivery_id: nD.ext, delivery_date: X, transaction_type: 'REFUND', refund: 500 });
    const nE = await entregaCompleta(B2, u, { fee: 600, tax: 0, tip: 0, dia: X, minuto: 4, cerrar: false });   // entregada sin su cierre ni su recobro
    const nF = await entregaCompleta(B1, u, { fee: 725, tax: 0, tip: 300, dia: X, minuto: 5 });                 // cuadra
    const rx = await DP.reporteDrive(X, X);
    const kx = await CC.cargarReporteDrive(rx.csv, { source: 'api' });
    ok(rx.ok && kx.ok && kx.nuevas === 6, `el reporte del día: ${kx.ok ? kx.nuevas : kx.msg.es} filas (5 entregas y un reembolso)`);
    const avisos0 = avisados.length;
    const r1 = await CC.conciliarDriveDia(X, CIU);
    const difs = await q(`select clase, external_delivery_id as ext, ledger_cents::int as l, report_cents::int as r, diff_cents::int as d from drive_reconciliation_diffs where run_id = $1::bigint order by clase`, [r1.id]);
    const de = (c, e) => difs.find((x) => x.clase === c && x.ext === e);
    ok(r1.estado === 'diferencias' && difs.length === 5, `5 diferencias: ${difs.map((x) => `${x.clase} ${x.d}`).join(' · ')}`);
    ok(de('fee', nA.ext)?.l === 850 && de('fee', nA.ext)?.r === 1000 && de('fee', nA.ext)?.d === 150, 'costo distinto: libro $8.50, DoorDash $10.00 (+$1.50)');
    ok(de('falta_en_libro', extB)?.r === 3100, 'entrega en el reporte sin libro: $31.00');
    ok(de('falta_en_reporte', nC.ext)?.l === 925, 'libro sin reporte: $9.25 en el libro, nada en DoorDash');
    ok(de('credit', nD.ext)?.l === 0 && de('credit', nD.ext)?.r === 500, 'reembolso de DoorDash: $5.00 que el libro no tiene');
    ok(de('recobro', nE.ext)?.l === 0 && de('recobro', nE.ext)?.r === 600, 'entregada sin su recobro al negocio: debía $6.00');
    ok(!difs.some((x) => x.ext === nF.ext), 'la que cuadra no aparece');
    const subj = difs.map((x) => `drive:${x.clase}:${x.ext}`);
    const A = await Promise.all(subj.map(alerta));
    ok(A.every((a) => a && !a.ult) && r1.nuevas === 5, `una alerta del dinero por clase y entrega, abiertas (${A.filter(Boolean).length})`);
    ok(avisados.some((x) => x.plantilla === 'din_aviso' && x.href === '/admin/transacciones/doordash?tab=conciliacion'), 'el aviso al equipo lleva a Transacciones › DoorDash › Conciliación (plantilla din_aviso)');
    ok(avisados.length - avisos0 === 1, `UN aviso al equipo por corrida, no uno por diferencia (${avisados.length - avisos0})`);
    const ab = await q1(`select * from drive_conciliacion_del_dia($1::date, $2)`, [X, CIU]);
    ok(ab.estado === 'open' && ab.abiertas === 5, `el día queda con diferencias abiertas (${ab.estado}, ${ab.abiertas})`);
    const r2 = await CC.conciliarDriveDia(X, CIU);
    ok(r2.diferencias === 5 && r2.nuevas === 0 && Number((await q1(`select count(*)::int as n from money_alerts where kind = 'drive_recon' and subject_id = any($1::text[])`, [subj])).n) === 5,
      'otra corrida del mismo día: las mismas 5, ninguna alerta nueva');
    ok(await pista(() => q(`update drive_reconciliation_diffs set diff_cents = 0 where run_id = $1::bigint`, [r1.id])) !== null
      && await pista(() => q(`delete from drive_report_rows where external_delivery_id = $1`, [nA.ext])) !== null
      && await pista(() => q(`update drive_reconciliations set status = 'cuadra' where id = $1::bigint`, [r1.id])) !== null, 'la base no deja cambiar ni borrar corridas, diferencias ni filas del reporte');
    ok(await pista(() => enTx(async (c) => { await c.query(`insert into drive_reconciliations (day, city_id, status, por, ledger_n, report_n, ledger_cents, report_cents, diffs, diff_cents, started_at) values ($1::date, $2, 'diferencias', 'barrido', 0, 0, 0, 0, 2, 0, now())`, [X, CIU]); })) === 'drive_conciliacion',
      'una corrida que dice 2 diferencias sin escribirlas: la base no la deja (drive_conciliacion)');

    // ── 3 · Explicar, cerrar, reabrir y la segunda firma ──
    console.log('3 · Explicar, cerrar y reabrir con motivo; la grande la cierra otra persona');
    const kA = `fee:${nA.ext}`, kB = `falta_en_libro:${extB}`, dA = 150, dB = 3100;
    ok(!(await CC.notaDriveDif({ ...S1, puede: (s, a) => a === 'ver' }, { dia: X, ciudad: CIU, key: kA, accion: 'explicar', dif: dA, motivo: 'Sin permiso' })).ok, 'sin «Transacciones › aprobar»: no');
    ok(!(await CC.notaDriveDif({ ...S1, ciudadesRol: ['abe'] }, { dia: X, ciudad: CIU, key: kA, accion: 'explicar', dif: dA, motivo: 'Otra ciudad' })).ok, 'una ciudad que no es de su rol: no');
    ok(!(await CC.notaDriveDif(S1, { dia: X, ciudad: CIU, key: kA, accion: 'explicar', dif: dA, motivo: 'x' })).ok, 'sin motivo: no');
    ok(!(await CC.notaDriveDif(S1, { dia: X, ciudad: CIU, key: kA, accion: 'reabrir', dif: dA, motivo: 'Aún no' })).ok, 'reabrir una abierta: la base no deja (drive_nota)');
    const e1 = await CC.notaDriveDif(S1, { dia: X, ciudad: CIU, key: kA, accion: 'explicar', dif: dA, motivo: `DoorDash subió la tarifa ese día ${RUN}` });
    ok(e1.ok && (await q1(`select drive_dif_estado($1::date, $2, $3) as e`, [X, CIU, kA])).e === 'explained', 'explicada con su motivo');
    ok(auditados.some((a) => a.action === 'drive.conciliacion_explained' && a.reason.includes(RUN)), 'en la auditoría, con el motivo');
    const c1 = await CC.notaDriveDif(S1, { dia: X, ciudad: CIU, key: kA, accion: 'cerrar', dif: dA, motivo: 'Se anotó el ajuste en el libro' });
    ok(c1.ok && (await q1(`select drive_dif_estado($1::date, $2, $3) as e`, [X, CIU, kA])).e === 'closed' && (await alerta(`drive:${kA}`)).ult === 'resuelta', 'pequeña ($1.50): la cierra una persona y su alerta queda resuelta');
    const o1 = await CC.notaDriveDif(S2, { dia: X, ciudad: CIU, key: kA, accion: 'reabrir', dif: dA, motivo: 'Volvió a aparecer en la factura' });
    ok(o1.ok && (await q1(`select drive_dif_estado($1::date, $2, $3) as e`, [X, CIU, kA])).e === 'open' && (await alerta(`drive:${kA}`)).ult === 'reabierta', 'reabierta: la diferencia y su alerta otra vez abiertas');
    const g1 = await CC.notaDriveDif(S1, { dia: X, ciudad: CIU, key: kB, accion: 'cerrar', dif: dB, motivo: 'Entrega de otra cuenta de DoorDash' });
    ok(g1.ok && /otra persona/.test(g1.msg.es) && (await q1(`select n.action from drive_reconciliation_notes n where n.day = $1::date and n.city_id = $2 and n.diff_key = $3 order by n.id desc limit 1`, [X, CIU, kB])).action === 'close_requested',
      'grande ($31.00): la primera persona pide el cierre');
    const g2 = await CC.notaDriveDif(S1, { dia: X, ciudad: CIU, key: kB, accion: 'cerrar', dif: dB, motivo: 'La cierro yo también' });
    ok(!g2.ok && /otra persona/.test(g2.msg.es), 'la misma persona no la cierra');
    ok(await pista(() => q(`insert into drive_reconciliation_notes (day, city_id, diff_key, action, staff_id, reason, diff_cents) values ($1::date, $2, $3, 'closed', $4::uuid, 'Directo en la base', 3100)`, [X, CIU, kB, a1])) === 'drive_firma',
      'ni escribiendo en la base: la segunda firma la exige 0425 (drive_firma)');
    const g3 = await CC.notaDriveDif(S2, { dia: X, ciudad: CIU, key: kB, accion: 'cerrar', dif: dB, motivo: 'Revisé la factura: no es nuestra' });
    ok(g3.ok && (await q1(`select drive_dif_estado($1::date, $2, $3) as e`, [X, CIU, kB])).e === 'closed' && (await alerta(`drive:${kB}`)).ult === 'resuelta', 'otra persona la cierra: cerrada, con su alerta resuelta');
    ok(await pista(() => q(`insert into drive_reconciliation_notes (day, city_id, diff_key, action, staff_id, reason, diff_cents) values ($1::date, $2, 'fee:tl-hzl-nada-1', 'explained', $3::uuid, 'No existe', 0)`, [X, CIU, a1])) === 'drive_nota',
      'una nota de una diferencia que no existe: la base no la deja');

    // Corregir el libro: el crédito de DoorDash anotado (del reporte) y el cierre hecho → la corrida siguiente ya no las ve y sus alertas se cierran solas.
    await q(`insert into drive_ledger (delivery_id, city_id, kind, amount_cents, idem_key, source) values ($1::bigint, $2, 'credit', 500, $3, 'report')`, [nD.id, CIU, `drive-credit-rep-${nD.id}`]);
    const xE = await DR.cerrarDrive({ entrega: nE.id, cierre: 'entregado', actorId: null, motivo: 'Entregado por DoorDash' });
    ok(xE.ok, 'el cierre que faltaba, hecho');
    const r3 = await CC.conciliarDriveDia(X, CIU);
    const d3 = (await q(`select clase from drive_reconciliation_diffs where run_id = $1::bigint order by clase`, [r3.id])).map((x) => x.clase);
    ok(r3.diferencias === 3 && d3.join() === 'falta_en_libro,falta_en_reporte,fee', `la corrida siguiente: ${d3.join(', ')}`);
    ok((await alerta(`drive:credit:${nD.ext}`)).ult === 'resuelta_sola' && (await alerta(`drive:recobro:${nE.ext}`)).ult === 'resuelta_sola', 'las alertas del reembolso y del recobro se cerraron solas');
    ok((await q1(`select drive_dif_estado($1::date, $2, $3) as e`, [X, CIU, kB])).e === 'closed', 'lo cerrado sigue cerrado en la corrida nueva');

    // ── 4 · El CSV del portal ──
    console.log('4 · El CSV del portal: validado entero, sin duplicar, y concilia');
    const buena = SIM.csvDd(X, X);
    const m = (t) => CC.subirReporteDrive(S1, t, `Factura semanal ${RUN}`);
    const v1 = await m('transaction_id,delivery_date\nabc,2020-01-01\n');
    ok(!v1.ok && /Faltan columnas/.test(v1.msg.es), `columnas que faltan: «${v1.msg?.es.slice(0, 70)}»`);
    const malas = buena.split('\n'); malas[2] = malas[2].replace(/,(\d+\.\d\d),/, ',diez,');
    const v2 = await m(malas.join('\n'));
    ok(!v2.ok && /línea 3/.test(v2.msg.es), `un monto malo: se rechaza todo, con su línea («${v2.msg?.es.slice(0, 70)}»)`);
    const v3 = await m(buena + 'x'.repeat(600 * 1024));
    ok(!v3.ok && /KB/.test(v3.msg.es), 'más de 512 KB: no');
    const v4 = await m(buena.replace(nF.ext, 'tl-zzz-otra-1'));
    ok(!v4.ok && /ciudad/.test(v4.msg.es), 'una entrega que no es de una ciudad de To\'Latino: no');
    ok(!(await CC.subirReporteDrive({ ...S1, ciudadesRol: ['abe'] }, buena, 'Factura')).ok, 'entregas de una ciudad fuera de su rol: no');
    ok(!(await CC.subirReporteDrive(S1, buena, 'x')).ok, 'sin motivo: no');
    const antes = Number((await q1(`select count(*)::int as n from drive_report_rows`)).n);
    const v5 = await m(buena);
    ok(v5.ok && /0 filas nuevas/.test(v5.msg.es) && Number((await q1(`select count(*)::int as n from drive_report_rows`)).n) === antes, `el bueno, ya cargado por la API: «${v5.msg?.es}»`);
    ok(auditados.some((a) => a.action === 'drive.reporte_subir' && a.reason === `Factura semanal ${RUN}`) && auditados.some((a) => a.action === 'drive.conciliar'), 'la subida y la corrida en la auditoría, con su motivo');
    const up = await q1(`select u.source, u.created_by::text as by, u.reason from drive_report_uploads u order by u.id desc limit 1`);
    ok(up.source === 'csv' && up.by === a1 && up.reason === `Factura semanal ${RUN}`, 'la carga del CSV dice quién y por qué');
    ok(await pista(() => q(`insert into drive_report_uploads (source, day_from, day_to, file_sha256, rows_total) values ('csv', $1::date, $1::date, $2, 1)`, [X, 'a'.repeat(64)])) !== null, 'un CSV sin quién ni motivo: la base no lo deja');

    // El barrido (a la hora de la conciliación de Stripe): no revienta y dice qué hizo.
    const bar = await CC.conciliarDriveAyer();
    ok(typeof bar === 'string' && bar.length > 0, `el barrido: «${bar.slice(0, 90)}»`);

    // ── 6 · La revisión de Fable: lo que no se pierde ──
    console.log('6 · Montos que cambian, componentes, reportes corregidos, CSV que tapan, días que vuelven a correr y la Reporting API');
    // V y Z, en rangos de fechas propios (ninguna semana de otra corrida los cubre): V para lo que cubre un CSV; Z para el pedido de un día a la API.
    const Y = diaMas(W0, 8), Y1 = diaMas(W0, 9), V = diaMas('1985-01-01', crypto.randomInt(0, 9000)), Z = diaMas('1960-01-01', crypto.randomInt(0, 9000));
    // El tope de la segunda firma, más bajo mientras corre esta parte (una entrega no cuesta $25: el negocio tiene su tope); se deja como estaba.
    tope0 = (await q1(`select value::text as v from platform_config where key = 'drive_conciliacion_firma_cents'`))?.v ?? '2500';
    await q(`insert into platform_config (key, value) values ('drive_conciliacion_firma_cents', '900'::jsonb) on conflict (key) do update set value = excluded.value`);
    const tope = Number((await q1(`select cfg_int('drive_conciliacion_firma_cents') as v`)).v);
    const ref = (ext) => `tx-${SIM.entregasDd.get(ext).ref}`;
    const csvDe = (F) => ['transaction_id,external_delivery_id,transaction_type,delivery_date,drive_fee,drive_fee_tax,dasher_tip,refund_amount,adjustments',
      ...F.map((f) => [f.id, f.ext, f.tipo ?? 'DELIVERY', f.dia, (f.fee / 100).toFixed(2), '0.00', ((f.tip ?? 0) / 100).toFixed(2), '0.00', '0.00'].join(','))].join('\n') + '\n';
    const difsDe = async (run) => q(`select diff_key as k, clase, external_delivery_id as ext, ledger_cents::int as l, report_cents::int as r, diff_cents::int as d, carried from drive_reconciliation_diffs d where d.run_id = $1::bigint order by d.id`, [run]);
    const estadoDe = async (dia, k) => (await q1(`select drive_dif_estado($1::date, $2, $3) as e`, [dia, CIU, k])).e;
    const nG = await entregaCompleta(B1, u, { fee: 850, tax: 0, tip: 300, dia: Y, minuto: 1 });      // DoorDash cobra $0.50 más; después corrige a $1.00 más
    SIM.reporteDd(nG.ext, { fee: 900 });
    const nH = await entregaCompleta(B2, u, { fee: 700, tax: 0, tip: 0, dia: Y, minuto: 2 });        // el CSV dice $7.00, la API después $7.50
    SIM.reporteDd(nH.ext, { fee: 750 });
    const nI = await entregaCompleta(B1, u, { fee: 600, tax: 0, tip: 200, dia: Y, minuto: 3 });      // propina y costo distintos a la vez
    SIM.reporteDd(nI.ext, { fee: 650 }); SIM.entregasDd.get(nI.ext).tip = 250;
    const nJ = await entregaCompleta(B2, u, { fee: 725, tax: 0, tip: 0, dia: Y, minuto: 4 });        // DoorDash la reporta al día siguiente
    SIM.reporteDd(nJ.ext, { dia: Y1 });
    // La grande va en su propio día (YK), que solo cubren CSV del equipo: con la API cubriendo el día, un CSV ya no cuenta (N1).
    const YK = diaMas(W0, 13);
    const nK = await entregaCompleta(B1, u, { fee: 1000, tax: 0, tip: 0, dia: YK, minuto: 5, sim: false }); // grande (más del tope), en el libro y no en DoorDash
    const nK2 = await entregaCompleta(B2, u, { fee: 500, tax: 0, tip: 0, dia: YK, minuto: 6, sim: false }); // la que trae el primer CSV de ese día
    // A3 · el CSV primero (con el mismo id de transacción que la API y otro monto); después la API: vale la API y el cambio es su diferencia.
    const s0 = await CC.subirReporteDrive(S1, csvDe([{ id: ref(nH.ext), ext: nH.ext, dia: Y, fee: 700 }]), `CSV de prueba ${RUN}`);
    ok(s0.ok, `un CSV con una fila (${s0.ok ? s0.msg.es.slice(0, 60) : s0.msg.es})`);
    const ky = await CC.cargarReporteDrive((await DP.reporteDrive(Y, Y)).csv, { source: 'api' });
    ok(ky.ok && ky.corregidas === 1, `la API trae la misma transacción con otro monto: ${ky.ok ? ky.corregidas : '?'} corregida, no se descarta`);
    const avY = avisados.length;
    const y1 = await CC.conciliarDriveDia(Y, CIU);
    const D1 = await difsDe(y1.id), dd = (c, e) => D1.find((x) => x.clase === c && x.ext === e);
    ok(dd('fee', nH.ext)?.r === 750 && dd('reporte_corregido', nH.ext)?.l === 700 && dd('reporte_corregido', nH.ext)?.r === 750,
      'la fila del CSV no tapa la de la API: vale la API ($7.50, costo distinto) y «DoorDash corrigió su reporte» ($7.00 → $7.50)');
    // A2 · una diferencia por componente; su suma es el neto real.
    const nIs = D1.filter((x) => x.ext === nI.ext && x.clase !== 'reporte_corregido');
    ok(nIs.map((x) => x.clase).sort().join() === 'fee,tip' && nIs.reduce((a, x) => a + x.d, 0) === 100, `propina y costo distintos a la vez: dos diferencias (${nIs.map((x) => `${x.clase} ${x.d}`).join(', ')}) que suman el neto (+$1.00)`);
    ok(D1.every((x) => x.ext !== nJ.ext || x.clase === 'falta_en_reporte'), 'la que DoorDash reporta al día siguiente: por ahora «falta en el reporte»');
    ok(avisados.length - avY === 1, 'un solo aviso por la corrida del día');
    // A1 · cerrada con un monto; DoorDash corrige el monto: se reabre sola, con su alerta.
    const kG = `fee:${nG.ext}`;
    ok(dd('fee', nG.ext)?.d === 50, 'costo distinto: +$0.50');
    const cG = await CC.notaDriveDif(S1, { dia: Y, ciudad: CIU, key: kG, accion: 'cerrar', dif: 50, motivo: 'DoorDash cobró la lluvia' });
    ok(cG.ok && await estadoDe(Y, kG) === 'closed' && (await alerta(`drive:${kG}`)).ult === 'resuelta', 'cerrada por una persona ($0.50) y su alerta resuelta');
    SIM.reporteDd(nG.ext, { fee: 950 });
    const ky2 = await CC.cargarReporteDrive((await DP.reporteDrive(Y, Y)).csv, { source: 'api' });
    ok(ky2.ok && ky2.corregidas >= 1, 'DoorDash corrige el monto en su reporte');
    const y2 = await CC.conciliarDriveDia(Y, CIU);
    const D2 = await difsDe(y2.id);
    ok(D2.find((x) => x.k === kG)?.d === 100 && y2.reabiertas >= 1 && await estadoDe(Y, kG) === 'open', `la cerrada cambió de monto ($0.50 → $1.00): se reabrió sola (${y2.reabiertas})`);
    const nr = await q1(`select n.action, n.staff_id, n.diff_cents::int as d from drive_reconciliation_notes n where n.day = $1::date and n.city_id = $2 and n.diff_key = $3 order by n.id desc limit 1`, [Y, CIU, kG]);
    ok(nr.action === 'reopened_auto' && nr.staff_id === null && nr.d === 100, 'la nota «reabierta sola» la deja el sistema, sin persona, con el monto nuevo');
    ok((await alerta(`drive:${kG}`)).ult === 'reabierta_sola', 'su alerta del dinero, reabierta');
    const vieja = await CC.notaDriveDif(S1, { dia: Y, ciudad: CIU, key: kG, accion: 'cerrar', dif: 50, motivo: 'Cierro lo que vi' });
    ok(!vieja.ok && /cambió de monto/.test(vieja.msg.es), 'cerrar con el monto viejo: no (se firma el monto vigente)');
    ok(await pista(() => q(`insert into drive_reconciliation_notes (day, city_id, diff_key, action, staff_id, reason, diff_cents) values ($1::date, $2, $3, 'closed', $4::uuid, 'Con el monto viejo', 50)`, [Y, CIU, kG, a1])) === 'drive_nota',
      'ni en la base: la nota lleva el monto vigente (drive_nota)');
    ok(await pista(() => q(`insert into drive_reconciliation_notes (day, city_id, diff_key, action, staff_id, reason, diff_cents) values ($1::date, $2, $3, 'reopened_auto', $4::uuid, 'Con persona', 100)`, [Y, CIU, kG, a1])) !== null,
      'la nota sin persona es solo del sistema');
    // A1 · la segunda firma se mide contra el monto vigente: pedido el cierre de una grande y luego cambia, la otra persona ya no la cierra con ese pedido.
    const kK = `falta_en_reporte:${nK.ext}`;
    const s1a = await CC.subirReporteDrive(S1, csvDe([{ id: `tx-k2${RUN}`, ext: nK2.ext, dia: YK, fee: 500 }]), `Factura chica ${RUN}`);
    const ykA = (await q1(`select r.id::text from drive_reconciliations r where r.day = $1::date and r.city_id = $2 order by r.id desc limit 1`, [YK, CIU])).id;
    ok(s1a.ok && (await difsDe(ykA)).find((x) => x.k === kK)?.l === 1000 && 1000 > tope, `la grande: $10.00 en el libro y nada en DoorDash (tope $${(tope / 100).toFixed(2)})`);
    // A4 · un CSV la hace desaparecer: no se cierra sola, se arrastra y espera dos firmas; el aviso lo dice.
    const avK = avisados.length;
    const s1 = await CC.subirReporteDrive(S1, csvDe([{ id: `tx-k${RUN}`, ext: nK.ext, dia: YK, fee: 1000 }]), `Factura del portal ${RUN}`);
    const yk = (await q1(`select r.id::text from drive_reconciliations r where r.day = $1::date and r.city_id = $2 order by r.id desc limit 1`, [YK, CIU])).id;
    const DK = (await difsDe(yk)).find((x) => x.k === kK);
    ok(s1.ok && DK?.carried === true && DK.d === -1000 && await estadoDe(YK, kK) === 'open', 'un CSV del equipo la hace desaparecer: no se cierra sola (se arrastra, abierta, con su monto)');
    ok((await alerta(`drive:${kK}`)).ult !== 'resuelta_sola', 'su alerta sigue abierta');
    ok(avisados.slice(avK).some((x) => x.plantilla === 'din_aviso'), 'el equipo de dinero recibe el aviso');
    // Anular ese CSV: lo pide una persona, la misma no lo confirma, otra sí; lo que trajo deja de contar.
    const upK = (await q1(`select id::text from drive_report_uploads where reason = $1`, [`Factura del portal ${RUN}`])).id;
    ok((await CC.anularCargaDrive(S1, { carga: upK, accion: 'pedir', motivo: 'Era de otra cuenta' })).ok, 'una persona pide anular el CSV');
    const an1 = await CC.anularCargaDrive(S1, { carga: upK, accion: 'anular', motivo: 'Lo anulo yo' });
    ok(!an1.ok && /otra persona/.test(an1.msg.es), 'la misma persona no lo confirma (drive_firma)');
    const an2 = await CC.anularCargaDrive(S2, { carga: upK, accion: 'anular', motivo: 'Confirmo: otra cuenta' });
    const yk2 = (await q1(`select r.id::text from drive_reconciliations r where r.day = $1::date and r.city_id = $2 order by r.id desc limit 1`, [YK, CIU])).id;
    const DK2 = (await difsDe(yk2)).find((x) => x.k === kK);
    ok(an2.ok && DK2 && DK2.carried === false && DK2.d === -1000, 'otra persona lo anula: el día se concilia otra vez y la diferencia vuelve, ya no arrastrada');
    ok(await pista(() => q(`insert into drive_report_upload_notes (upload_id, action, staff_id, reason) values ($1::bigint, 'kept', $2::uuid, 'Otra vez')`, [upK, a1])) === 'drive_carga', 'una carga anulada no se toca más');
    // A5 · la fila que DoorDash fecha al día siguiente: al cargarla se vuelve a correr el día de aceptación de su entrega.
    const kJ = `falta_en_reporte:${nJ.ext}`;
    const s2 = await CC.subirReporteDrive(S1, SIM.csvDd(Y1, Y1), `Factura del ${Y1} ${RUN}`);
    const yj = (await q1(`select r.id::text from drive_reconciliations r where r.day = $1::date and r.city_id = $2 order by r.id desc limit 1`, [Y, CIU])).id;
    ok(s2.ok && !(await difsDe(yj)).some((x) => x.k === kJ), `cargar el reporte del ${Y1} vuelve a correr el ${Y} (su día de aceptación): ya no falta`);
    // A5 · el barrido: un asiento del libro posterior a la última corrida de un día viejo vuelve a correr ese día.
    const ultY = (await q1(`select max(id)::text as id from drive_reconciliations where day = $1::date and city_id = $2`, [Y, CIU])).id;
    await q(`insert into drive_ledger (delivery_id, city_id, kind, amount_cents, idem_key, source, created_by, note) values ($1::bigint, $2, 'adjustment', -100, $3, 'staff', $4::uuid, 'Ajuste de prueba')`, [nI.id, CIU, `drive-adj-${nI.id}-${RUN}`, a1]);
    const brr = await CC.conciliarDriveAyer({ sinHora: true, reportes: false });
    const yb = await q1(`select r.id::text, r.ledger_cents::int as l from drive_reconciliations r where r.day = $1::date and r.city_id = $2 order by r.id desc limit 1`, [Y, CIU]);
    ok(yb.id !== ultY, `el barrido vuelve a correr un día viejo con un asiento nuevo del libro («${brr.slice(0, 60)}»)`);
    // M2 · el ajuste del libro cuenta en el neto y en su componente.
    const aj = (await difsDe(yb.id)).find((x) => x.k === `ajuste:${nI.ext}`);
    ok(aj?.l === 100 && aj.r === 0 && aj.d === -100, 'el ajuste del libro cuenta: «Ajuste de DoorDash» libro $1.00, DoorDash $0.00');
    // M1 · un CSV cubre solo sus ciudades. M6 · un día con más de 50 diferencias se ve por páginas.
    const fal = Array.from({ length: 55 }, (_, i) => ({ id: `tx-v${RUN}${i}`, ext: `tl-${CIU}-zv${RUN}${i}-1`, dia: V, fee: 100 + i }));
    const s3 = await CC.subirReporteDrive(S1, csvDe(fal), `Cincuenta y cinco ${RUN}`);
    ok(s3.ok && (await q1(`select drive_dia_cubierto($1::date, $2) as a, drive_dia_cubierto($1::date, 'zzz') as b`, [V, CIU])).a === true
      && (await q1(`select drive_dia_cubierto($1::date, 'zzz') as b`, [V])).b === false, 'un CSV cubre el día solo en sus ciudades');
    const p1 = await CC.diaConciliacion(S1, V, CIU), p2 = p1?.mas ? await CC.diaConciliacion(S1, V, CIU, p1.mas) : null;
    ok(p1?.difs.length === 50 && !!p1.mas && p2?.difs.length === 5 && !p2.mas && p1.diferencias === 55
      && new Set([...p1.difs, ...p2.difs].map((x) => x.key)).size === 55, 'un día con 55 diferencias: 50 y «Ver más» con las 5 que faltan, sin repetir ni cortar');
    // A3 · el id de la ENTREGA no vale como id de la transacción.
    const sinTx = await CC.subirReporteDrive(S1, 'delivery_uuid,external_delivery_id,delivery_date,drive_fee,dasher_tip\nabc,' + nH.ext + ',' + Y + ',7.00,0.00\n', `Sin id ${RUN}`);
    ok(!sinTx.ok && /transaction_id/.test(sinTx.msg.es), 'un CSV con el id de la entrega (delivery_uuid) y sin el de la transacción: no');
    // A6 · la Reporting API: el pedido del día queda anotado aunque falle, espera más cada vez y se retoma su report_id.
    SIM.accesoReportesDd(false);
    const z1 = await CC.reporteDelDiaDrive(Z);
    const rq1 = await q1(`select attempts, report_id, last_error, next_at > now() as espera, status from drive_report_requests where report_day = $1::date`, [Z]);
    ok(z1 === 'forbidden' && rq1.attempts === 1 && rq1.espera && rq1.status === 'pendiente', `sin acceso: el intento queda anotado (${rq1.attempts}, ${rq1.last_error}) y espera`);
    ok(await CC.reporteDelDiaDrive(Z) === 'no toca', 'antes de su espera no se vuelve a pedir');
    SIM.accesoReportesDd(true); SIM.reportesTardanDd(1);
    await q(`update drive_report_requests set next_at = now() - interval '1 second' where report_day = $1::date`, [Z]);
    const z2 = await CC.reporteDelDiaDrive(Z);
    const rq2 = await q1(`select attempts, report_id, next_at - now() > interval '20 minutes' as mas from drive_report_requests where report_day = $1::date`, [Z]);
    ok(z2 === 'en_curso' && rq2.report_id && rq2.attempts === 2 && rq2.mas, `pedido y todavía en curso: guarda su report_id y espera más que la vez anterior`);
    const posts = SIM.registro.filter((r) => r.prov === 'doordash' && r.metodo === 'POST' && r.ruta === '/dataexchange/v1/reports').length;
    await q(`update drive_report_requests set next_at = now() - interval '1 second' where report_day = $1::date`, [Z]);
    const z3 = await CC.reporteDelDiaDrive(Z);
    const rq3 = await q1(`select status, upload_id from drive_report_requests where report_day = $1::date`, [Z]);
    ok(rq3.status === 'lista' && rq3.upload_id && SIM.registro.filter((r) => r.prov === 'doordash' && r.metodo === 'POST' && r.ruta === '/dataexchange/v1/reports').length === posts
      && SIM.registro.some((r) => r.prov === 'doordash' && r.metodo === 'GET' && r.ruta === `/dataexchange/v1/reports/${rq2.report_id}`), `la vuelta siguiente retoma el mismo report_id (sin pedir otro) y lo carga («${z3}»)`);
    SIM.reportesTardanDd(0);
    // N5 · un día ya listo se pide UNA vez más pasadas 48 h (filas que DoorDash anota tarde); después, no.
    const nPost = () => SIM.registro.filter((r) => r.prov === 'doordash' && r.metodo === 'POST' && r.ruta === '/dataexchange/v1/reports').length;
    const posts2 = nPost();
    await q(`update drive_report_requests set updated_at = now() - interval '49 hours' where report_day = $1::date`, [Z]);
    const z4 = await CC.reporteDelDiaDrive(Z);
    const rq4 = await q1(`select status, rounds from drive_report_requests where report_day = $1::date`, [Z]);
    ok(rq4.status === 'lista' && rq4.rounds === 2 && nPost() === posts2 + 1, `pasadas 48 h, el día listo se pide una vez más («${z4}»)`);
    await q(`update drive_report_requests set updated_at = now() - interval '49 hours' where report_day = $1::date`, [Z]);
    ok(await CC.reporteDelDiaDrive(Z) === 'no toca' && nPost() === posts2 + 1, 'y solo una vez');
    // A6 · su propio corte: tres 5xx de la Reporting API cortan los reportes, no el despacho.
    const corteDd = async () => (await q1(`select coalesce((select window_start::text from rate_counters where scope = 'corte' and key_hash = 'doordash'), '-') ||
                                                   coalesce((select n::text from rate_counters where scope = 'corte_fallas' and key_hash = 'doordash'), '-') as v`)).v;
    const dd0 = await corteDd();
    SIM.fallarDd(3, 500);
    const zc = await DP.crearReporteDrive(Z, Z);
    const cr = await q1(`select exists (select 1 from rate_counters where scope = 'corte' and key_hash = 'doordash_reportes' and window_start > clock_timestamp() - interval '60 seconds') as r`);
    ok(!zc.ok && cr.r && await corteDd() === dd0, 'tres fallos de la Reporting API abren SU corte; el del despacho no se mueve');
    await TOP.resultadoCorte('doordash_reportes', true, 3); SIM.sinFallosDd();

    // ── Re-revisión de Fable: N1, N2 y N4 ──
    const Y2 = diaMas(W0, 10), Y3 = diaMas(W0, 11);
    const ultRun = async (dia) => (await q1(`select r.id::text from drive_reconciliations r where r.day = $1::date and r.city_id = $2 order by r.id desc limit 1`, [dia, CIU])).id;
    // N1 · un CSV que ENCOGE una grande (otra fila, con otro id y monto negativo) no la achica sola: se arrastra con su monto anterior y avisa.
    const nL = await entregaCompleta(B1, u, { fee: 1000, tax: 0, tip: 0, dia: Y2, minuto: 6, sim: false });
    const kL = `fee:${nL.ext}`;
    const sL1 = await CC.subirReporteDrive(S1, csvDe([{ id: `tx-l1${RUN}`, ext: nL.ext, dia: Y2, fee: 2200 }]), `Factura L1 ${RUN}`);
    const L1 = (await difsDe(await ultRun(Y2))).find((x) => x.k === kL);
    ok(sL1.ok && L1?.d === 1200 && L1.carried === false, `una grande: DoorDash cobra $22.00 y el libro $10.00 (${L1?.d})`);
    const avL = avisados.length;
    const sL2 = await CC.subirReporteDrive(S1, csvDe([{ id: `tx-l2${RUN}`, ext: nL.ext, dia: Y2, fee: -1100 }]), `Factura L2 ${RUN}`);
    const L2 = (await difsDe(await ultRun(Y2))).filter((x) => x.k === kL);
    ok(sL2.ok && L2.length === 1 && L2[0].carried === true && L2[0].d === 1200 && await estadoDe(Y2, kL) === 'open',
      `un CSV la encoge a +$1.00: no se achica sola, se arrastra con sus +$12.00 hasta las dos firmas (${L2.map((x) => `${x.d}${x.carried ? ' arrastrada' : ''}`).join(', ')})`);
    ok(avisados.slice(avL).some((x) => x.plantilla === 'din_aviso'), 'y el equipo de dinero recibe el aviso');
    // N1 · con la API cubriendo el día, una fila que solo trajo un CSV no cuenta.
    const nM = await entregaCompleta(B2, u, { fee: 600, tax: 0, tip: 0, dia: Y3, minuto: 7 });
    const kM = `fee:${nM.ext}`;
    const sM = await CC.subirReporteDrive(S1, csvDe([{ id: `tx-m${RUN}`, ext: nM.ext, dia: Y3, fee: 650 }]), `Factura M ${RUN}`);
    ok(sM.ok && (await difsDe(await ultRun(Y3))).find((x) => x.k === kM)?.d === 50, 'solo con el CSV: DoorDash $6.50, el libro $6.00');
    const kM2 = await CC.cargarReporteDrive((await DP.reporteDrive(Y3, Y3)).csv, { source: 'api', rango: { desde: Y3, hasta: Y3 } });
    await CC.conciliarDriveDia(Y3, CIU);
    const M2 = await difsDe(await ultRun(Y3));
    const M2m = M2.filter((x) => x.ext === nM.ext);
    ok(kM2.ok && M2m.length === 1 && M2m[0].clase === 'solo_en_csv' && M2m[0].d === 650,
      `llega la API ($6.00) y cubre el día: la fila que solo trajo el CSV no cuenta en el costo, pero no se pierde: «solo en el CSV» $6.50 (${M2m.map((x) => `${x.clase} ${x.d}`).join(', ') || 'nada'})`);
    // N2 · el mismo id con otro día y los mismos montos: se guarda, pero no es una corrección.
    const sN = await CC.subirReporteDrive(S1, csvDe([{ id: ref(nM.ext), ext: nM.ext, dia: diaMas(Y3, 1), fee: 600 }]), `Factura N ${RUN}`);
    ok(sN.ok && !/corrige/.test(sN.msg.es) && !(await difsDe(await ultRun(Y3))).some((x) => x.ext === nM.ext && x.clase !== 'solo_en_csv'), 'el mismo id con otro día y los mismos montos: no es «DoorDash corrigió su reporte»');
    // H1 · (a) una entrega que no está en el libro y solo la trae el CSV en un día de la API: su diferencia «solo en el CSV», grande = dos firmas.
    const extS = `tl-${CIU}-zs${RUN}-1`;
    const sS = await CC.subirReporteDrive(S1, csvDe([{ id: `tx-s${RUN}`, ext: extS, dia: Y3, fee: 1500 }]), `Factura S ${RUN}`);
    const DS = (await difsDe(await ultRun(Y3))).filter((x) => x.ext === extS);
    ok(sS.ok && DS.length === 1 && DS[0].clase === 'solo_en_csv' && DS[0].d === 1500 && await estadoDe(Y3, DS[0].k) === 'open',
      `fuera del libro y solo en el CSV, con la API cubriendo el día: no se descarta («solo en el CSV» ${DS.map((x) => x.d).join(', ')})`);
    const cS1 = DS[0] ? await CC.notaDriveDif(S1, { dia: Y3, ciudad: CIU, key: DS[0].k, accion: 'cerrar', dif: 1500, motivo: 'La cierro yo sola' }) : { ok: false, msg: { es: '' } };
    const cS2 = DS[0] ? await CC.notaDriveDif(S1, { dia: Y3, ciudad: CIU, key: DS[0].k, accion: 'cerrar', dif: 1500, motivo: 'Otra vez yo' }) : { ok: true };
    ok(cS1.ok && /otra persona/.test(cS1.msg.es) && !cS2.ok && await estadoDe(Y3, DS[0]?.k ?? '') !== 'closed', 'es grande: cerrarla queda en pedido y la misma persona no la cierra (dos firmas)');
    // H1 · (b) una grande ya abierta por un CSV; llega la API y la tapa: no se cierra sola, se arrastra (y lo del CSV queda como «solo en el CSV»).
    const Y5 = diaMas(W0, 14);
    const nP = await entregaCompleta(B1, u, { fee: 1000, tax: 0, tip: 0, dia: Y5, minuto: 8 });
    const kP = `fee:${nP.ext}`;
    const sP = await CC.subirReporteDrive(S1, csvDe([{ id: `tx-p${RUN}`, ext: nP.ext, dia: Y5, fee: 2200 }]), `Factura P ${RUN}`);
    ok(sP.ok && (await difsDe(await ultRun(Y5))).find((x) => x.k === kP)?.d === 1200, 'una grande abierta por un CSV: +$12.00');
    const kP2 = await CC.cargarReporteDrive((await DP.reporteDrive(Y5, Y5)).csv, { source: 'api', rango: { desde: Y5, hasta: Y5 } });
    await CC.conciliarDriveDia(Y5, CIU);
    const DP5 = (await difsDe(await ultRun(Y5))).filter((x) => x.ext === nP.ext);
    const pP = DP5.find((x) => x.k === kP);
    ok(kP2.ok && pP?.carried === true && pP.d === 1200 && await estadoDe(Y5, kP) === 'open' && (await alerta(`drive:${kP}`)).ult !== 'resuelta_sola',
      `llega la API y la tapa: no se cierra sola, se arrastra con su +$12.00 y su alerta sigue abierta (${DP5.map((x) => `${x.clase} ${x.d}${x.carried ? ' arrastrada' : ''}`).join(', ')})`);
    ok(DP5.some((x) => x.clase === 'solo_en_csv' && x.d === 2200), 'y lo que trajo el CSV queda como «solo en el CSV» ($22.00)');
    // N4 · la API: una fila a un día de lo pedido entra (zona horaria de DoorDash); a dos días, no.
    const filaQ = (d) => `transaction_id,external_delivery_id,transaction_type,delivery_date,drive_fee,drive_fee_tax,dasher_tip,refund_amount,adjustments\ntx-q${RUN},${nM.ext},DELIVERY,${d},6.00,0.00,0.00,0.00,0.00\n`;
    ok(KC.leerReporteDrive(filaQ(diaMas(Y3, 1)), { rango: { desde: Y3, hasta: Y3 } }).ok && !KC.leerReporteDrive(filaQ(diaMas(Y3, 2)), { rango: { desde: Y3, hasta: Y3 } }).ok,
      'la API: una fila a un día de lo pedido entra; a dos días, no');

    // ── 5 · Super Admin ──
    console.log('5 · Super Admin › Transacciones › DoorDash › Conciliación (teléfono y computadora)');
    b = await chromium.launch();
    const TEL = { ...devices['iPhone 13'] }, ESC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
    const nuevo = async (cfg) => { const c = await b.newContext(cfg); ctxs.push(c); await c.addCookies([{ name: 'tl_lang', value: 'es', url: B }]).catch(() => {}); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(p.url().replace(B, '') + ' ' + e.message.slice(0, 60))); return p; };
    const ad = await nuevo(TEL); await entrarComo(ad, ADM);
    await ad.goto(B + '/admin/transacciones/doordash?tab=conciliacion&ciudad=' + CIU);
    ok(await hay(ad, 'DIFERENCIAS ABIERTAS') && await hay(ad, 'Subir el reporte (CSV)'), 'la lista: lo abierto, el último reporte y «Subir el reporte (CSV)»');
    await capEn(ad, '01-conciliacion-lista-telefono');
    await sinScroll(ad, 'la lista (teléfono)');
    await ad.goto(B + `/admin/transacciones/doordash?tab=conciliacion&ciudad=${CIU}&dia=${X}&dc=${CIU}`);
    ok(await hay(ad, 'Costo distinto al del libro') && await hay(ad, 'DoorDash la cobró y no está en el libro') && await hay(ad, 'EL REPORTE DE DOORDASH'), 'el día: libro, reporte y sus diferencias con su estado');
    await capEn(ad, '02-conciliacion-dia-telefono');
    await sinScroll(ad, 'el día (teléfono)');
    await clic(ad.getByText(/Costo distinto al del libro ·/));
    ok(await hay(ad, 'HISTORIAL') && await hay(ad, 'Volvió a aparecer en la factura'), 'la diferencia: montos, estado e historial con quién y su motivo');
    await capEn(ad, '03-conciliacion-diferencia-telefono');
    await clic(ad.getByRole('button', { name: 'Explicar', exact: true }));
    const motivo = `din9dd9 ${RUN}: DoorDash cobró la tarifa de lluvia`;
    await (await vis(ad.locator('textarea'))).fill(motivo);
    await capEn(ad, '04-conciliacion-explicar-telefono');
    await clic(ad.getByRole('button', { name: 'Explicar', exact: true }));
    let nota = null; for (let i = 0; i < 40 && !nota; i++) { nota = await q1(`select n.action, n.staff_id::text as st from drive_reconciliation_notes n where n.reason = $1`, [motivo]); if (!nota) await dormir(250); }
    const admId = (await q1(`select id::text from users where phone = $1`, ['+1' + ADM])).id;
    ok(nota?.action === 'explained' && nota.st === admId, 'desde la pantalla: explicada por quien entró, con su motivo');
    ok(!!(await q1(`select 1 as x from audit_entries where action = 'drive.conciliacion_explained' and reason = $1`, [motivo])), 'en la auditoría del servidor');
    ok(await hay(ad, motivo), 'el historial la muestra');
    const ade = await nuevo(ESC); await entrarComo(ade, ADM);
    await ade.goto(B + '/admin/transacciones/doordash?tab=conciliacion&ciudad=' + CIU);
    ok(await hay(ade, 'DIFERENCIAS ABIERTAS'), 'en la computadora, la lista');
    await capEn(ade, '05-conciliacion-lista-computadora');
    await ade.goto(B + `/admin/transacciones/doordash?tab=conciliacion&ciudad=${CIU}&dia=${X}&dc=${CIU}`);
    ok(await hay(ade, 'Costo distinto al del libro'), 'en la computadora, el día');
    await capEn(ade, '06-conciliacion-dia-computadora');
    const ing = await nuevo(TEL); await ing.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await entrarComo(ing, ADM);
    await ing.goto(B + `/admin/transacciones/doordash?tab=conciliacion&ciudad=${CIU}&dia=${X}&dc=${CIU}`);
    ok(await hay(ing, 'Cost differs from the ledger') && await hay(ing, "DOORDASH'S REPORT"), 'en inglés');
  } catch (e) {
    fallas++; console.log('  ✗ ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | '));
  } finally {
    for (const c of ctxs) await c.close().catch(() => {});
    if (b) await b.close().catch(() => {});
    if (SIM) await SIM.cerrar().catch(() => {});
    if (tope0 !== null) await q(`update platform_config set value = $1::jsonb where key = 'drive_conciliacion_firma_cents'`, [tope0]).catch((e) => { fallas++; console.log('  ✗ tope: ' + e.message); });
    await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive'`, [flag0.enabled, flag0.scope, flag0.cities]).catch((e) => { fallas++; console.log('  ✗ flag: ' + e.message); });
  }
  if (errs.length) { fallas++; console.log('  ✗ errores en el navegador: ' + errs.slice(0, 3).join(' | ')); }
  console.log(`\ndin9dd9: ${checks} comprobaciones, ${fallas} fallo(s) · ${Math.round((Date.now() - t0) / 1000)} s · capturas en ${CAP}`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
