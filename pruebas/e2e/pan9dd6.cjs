// 9dd-6 (11 dic; BP y BS; plan docs/diseno/plan/doordash-drive.md §1.7, §4.7 y §9) · DoorDash de respaldo en el PANEL DEL NEGOCIO, de punta a punta, a 390 y a 1440, en ES y EN:
//   0. Con «reparto.drive» APAGADO el panel queda como siempre: Entrega sin el bloque, Pedidos sin etiqueta ni «Lo lleva DoorDash» (aunque el pedido tenga una entrega),
//      Cobros sin la línea. (Y con la ciudad encendida pero SIN regla, nada cambia para el negocio.)
//   1. Entrega › «DoorDash de respaldo»: apagado · si mi equipo no puede · siempre; lo que paga el cliente; el tope; la fila EJEMPLO la calcula el SERVIDOR (cambia al
//      mover el tope, lleva el costo de la tarifa pública y «pasa tu tope» cuando pasa); Guardar deja la regla y la auditoría («drive.regla»).
//   2. Pedidos: etiqueta «DOORDASH» en la lista; detalle «Lo lleva DoorDash» en cada estado (buscando, Dasher asignado, camino al cliente, entregado, cancelado, en
//      soporte) con su hora, enlace, costo, lo que paga el cliente y lo que cubre el negocio; nota «antes de aceptar»; sin los botones del equipo con DoorDash vivo.
//   3. «Cancelar DoorDash» (decisión BV, 11 dic): solo el dueño; antes del Dasher cancela SOLO la entrega: el pedido sigue aceptado con el equipo, el cliente no
//      recibe devolución, el cierre es «cancela_negocio» sin cancelar el pedido, queda la auditoría y el rastro, y el botón ya no sale (no se cancela dos veces);
//      con Dasher asignado (409) queda en soporte, sin cancelar el pedido; un miembro del equipo sin ser el dueño no ve el botón.
//   4. Cobros: la línea «Entregas DoorDash · esta semana» y «Te llega» con lo recobrado de DoorDash (reverso) restado: VIAJES DOORDASH = recobrado − devuelto.
//   5. El alta y las leyes de comida: Comida + «Cocino en mi casa» pide aceptar «Cumplo las leyes de comida de mi estado» (alta y Entrega); queda en la auditoría.
// Precondiciones propias (corre dos veces seguidas): el negocio de siempre (Sabor Dominicano, dueño +1 570 555 0133); sus pedidos (con la etiqueta de esta corrida) y su
// cliente son de aquí; enciende «reparto.drive» en hzl y lo deja como estaba. El servidor va tal como lo sirve pruebas/servir/servir.sh (también en el CI): sin
// TOLATINO_DRIVE_SIMULADOR, con DOORDASH_API_BASE en el simulador de la API de Drive (scripts/proveedores-sim), que levanta ESTA prueba; las tres llaves de
// DoorDash van al llavero con su modo de pruebas (el servidor las carga al instante por el aviso de la base) y se retiran al final. Las entregas existen
// en ese simulador de la API (no en sim_drive, que solo lee el servidor con TOLATINO_DRIVE_SIMULADOR=1).
// Guardianes: driveDineroConPermiso (el cancelar del negocio vive en lib/drive-staff.ts). Capturas: PAN9DD6_CAP=<carpeta> (por defecto la salida de la corrida).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { cargar } = require('../lib/ts-servidor.cjs');
const SIMPROV = require('../../scripts/proveedores-sim/sim.cjs');
const { execSync } = require('child_process');
const crypto = require('crypto');
const { configLista } = require('../lib/config-lista.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const fs = require('fs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const B = ENT.B, BIZ = 'sabor-dominicano', P = '/panel/' + BIZ, DUENO = '5705550133', CIU = 'hzl';
const CAP = process.env.PAN9DD6_CAP || ENT.OUT;
if (!fs.existsSync(CAP)) fs.mkdirSync(CAP, { recursive: true });
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = () => crypto.randomBytes(6).toString('hex');
const RUN = hex().slice(0, 6);
const M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, D = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
// El toque cae en una página conectada: el elemento visible tiene que estar hidratado (React lo marca con __reactProps); si no, el clic cae en el HTML del servidor y se pierde (lib/hidratado.cjs).
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) { await hidratado(x); return x.click(); } await dormir(250); } throw new Error('no visible: ' + l); };
// Sondea una condición (síncrona o async) hasta que se cumple; devuelve su último valor. Lo que se mide es la condición, no un reloj.
const espera = async (f, ms = 15000) => { let v; for (const t0 = Date.now(); Date.now() - t0 < ms;) { v = await f(); if (v) return v; await dormir(200); } return v; };
const hay = async (p, re, veces = 40) => { for (let i = 0; i < veces; i++) { if (await vis(p.getByText(re))) return true; await dormir(250); } return false; };
const cuerpo = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const sinScroll = async (p, m) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sin scroll de lado · ' + m);
const lang = async (c, l) => { await c.addCookies([{ name: 'tl_lang', value: l, url: B }]).catch(() => undefined); };
const cap = async (p, n) => { await p.screenshot({ path: `${CAP}/${n}.png`, fullPage: false }); };
const capEn = async (p, n, re) => { const x = await vis(p.getByText(re)); if (x) await x.evaluate((e) => e.scrollIntoView({ block: 'center' })); await dormir(300); await cap(p, n); };
const capLarga = async (p, n) => { await p.screenshot({ path: `${CAP}/${n}.png`, fullPage: true }); };

// ── La base y el dinero REALES (el cobro y la devolución del simulador de pagos), como en din9dd2 ──
const D0 = cargar('apps/web/lib/db.ts'); const db = D0.db();
const q = async (s, v = []) => (await db.query(s, v)).rows; const q1 = async (s, v = []) => (await q(s, v))[0];
const enTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };
class ErrorStripe extends Error {}
const PAS = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D0, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisos = { avisar: async () => true, avisarMuchos: async () => undefined, avisarNegocio: async () => true };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D0, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D0, './pagos/pasarela': { pasarela: PAS }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {} });
const DR = cargar('apps/web/lib/drive-dinero.ts', { './db': D0, './cobros': cobros, './pagos/pasarela': { pasarela: PAS }, './admin': { auditar: async () => undefined } });
const K = cargar('apps/web/lib/drive-dinero-calculo.ts');
const PC = cargar('apps/web/lib/drive-panel-calculo.ts');
const LOG = cargar('apps/web/app/(app)/publica/logica.ts', { '@/lib/onb/datos': cargar('apps/web/lib/onb/datos.ts'), '@/lib/dos-idiomas': cargar('apps/web/lib/dos-idiomas.ts'), '@/lib/dinero-comun': cargar('apps/web/lib/dinero-comun.ts'),
  '@/lib/onb/alta-auto-comun': cargar('apps/web/lib/onb/alta-auto-comun.ts'), '@/lib/onb/sugerencias-comun': cargar('apps/web/lib/onb/sugerencias-comun.ts') });

const SUB = 2119, TAX = 127, TIP = 300, PM = 'pm_sim_visa_4242';
const ACCT = () => q1(`select stripe_account_id as a from stripe_accounts where business_id = $1`, [BIZ]).then((r) => r.a);
const exts = [];
// ── DoorDash como lo ve el servidor servido: el simulador de la API (aquí) y las llaves en el llavero, con el modo de pruebas ──
let SIM = null;
const LLAVES_DD = ['doordash_developer_id', 'doordash_key_id', 'doordash_signing_secret'], puestas = [];
const LL = cargar('apps/web/lib/tiendas/llavero.ts', { '../db': D0, '../admin': { auditar: async () => undefined } });
async function ponerDoorDash(actor) {
  if (!process.env.DATOS_SECRET) throw new Error('faltan los secretos de la corrida (DATOS_SECRET): corre con «node pruebas/correr.mjs --servir pan9dd6»');
  const vivas = Number((await q1(`select count(*)::int as n from store_secrets where kind = any($1::text[]) and retired_at is null`, [LLAVES_DD])).n);
  if (vivas) throw new Error(`el llavero ya tiene ${vivas} llave(s) de DoorDash vivas (de otra prueba): no se pisan`);
  const DEV = crypto.randomUUID(), KID = crypto.randomUUID(), SEC = crypto.randomBytes(32).toString('base64url');
  SIM = await SIMPROV.iniciar({ doordash: ENT.P.provDoordash });
  SIM.aceptar('doordash', KID, { secreto: SEC, developer: DEV });
  for (const [tipo, valor] of [['doordash_developer_id', DEV], ['doordash_key_id', KID], ['doordash_signing_secret', SEC]]) {
    const rv = LL.revisarTexto(tipo, valor, 'pruebas', 'sandbox');
    if (!rv.ok) throw new Error(`llavero ${tipo}: ${rv.msg.es}`);
    puestas.push((await enTx((c) => LL.guardarTexto(c, { tipo, valor: rv.valor, meta: rv.meta, actor, motivo: 'pan9dd6: DoorDash del servidor de pruebas' }))).id);
  }
}
async function quitarDoorDash(actor) {
  for (const id of puestas.splice(0)) await LL.retirar(id, actor, 'pan9dd6: fin de la prueba').catch((e) => console.log('  (retirar llave) ' + e.message));
  if (SIM) { await SIM.cerrar().catch(() => {}); SIM = null; }
}
// La entrega en el simulador de la API de Drive, como si el despacho la hubiera cotizado y aceptado ahí.
const enDoorDash = (ext, estado) => SIM.entregasDd.set(ext, { id: ext, estado, fee: 975, tip: TIP, order_value: SUB, creada: Date.now(), cotizada: Date.now(), ref: crypto.randomBytes(8).toString('hex'),
  soporte: String(100000000 + SIM.entregasDd.size), pickup_address: '1 W Broad St, Hazleton, PA 18201', dropoff_address: '450 Alter St, Hazleton, PA 18201', cuerpo: {} });
// El pedido como lo deja pedir.ts con Drive. o.pagado = false: pendiente, sin cobrar (la nota «antes de aceptar»).
async function pedido(u, o = {}) {
  const R = await DR.reglaDriveDe(db, BIZ, CIU);
  const v = await q1(`select v.regla_id::text as regla, (margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1, true)).* from margen_vigente($2) v`, [SUB, CIU]);
  const envio = K.cargoDrive(R, SUB), total = SUB + TAX + envio + TIP + v.servicio + v.pequeno, num = String(1e11 + crypto.randomInt(0, 8e11));
  const pend = o.pagado === false;
  const op = await enTx(async (c) => {
    const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test,
                                 delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id, details, confirmed_at)
                               values ($1, 'order', $2, $3, $4, $5, $6, 'delivery', $7, $8, $9, 'app', $10, true, $11, $12, 0, $13, $14, $15::bigint, $16::jsonb, $17) returning id::text`,
      [num, CIU, BIZ, u, pend ? 'pending' : 'confirmed', pend ? 'sent' : 'accepted', SUB, TAX, total, crypto.randomUUID(), envio, TIP, v.servicio, v.pequeno, v.regla,
        JSON.stringify({ to: { label: 'Casa', street: '450 Alter St', apt: null, zip: '18201', mi: 2, addressId: null }, drop: { drop: 'mano', at: [], note: null } }), pend ? null : new Date()])).rows[0].id;
    if (o.sinDrive !== true) await DR.congelarDrive(c, id, R);
    return id;
  });
  {
    const ACC = await ACCT();
    const ret = await D0.tx((c) => cobros.retenerPedido({ negocio: BIZ, cuenta: ACC, clave: crypto.randomUUID(), total, subtotal: SUB, pm: PM, userId: u, numero: num, regla: v.regla, cargos: v.servicio + v.pequeno }, c));
    if (!ret.ok) throw new Error('retener: ' + ret.codigo);
    await D0.tx((c) => cobros.registrarRetencion(c, { opId: op, userId: u, negocio: BIZ, city: CIU, total, comision: ret.comision, servicio: ret.servicio, r: ret, pm: PM }));
    if (!pend) { const cob = await cobros.cobrarOperacion(op); if (!cob?.ok) throw new Error('cobrar'); } // pendiente: la tarjeta queda retenida; se cobra al aceptar
  }
  return { op, num, total, envio };
}
// La entrega de DoorDash en el estado dado (como la dejaría el despacho), con su entrega en el simulador de la API de Drive.
async function entrega(P0, estado, o = {}) {
  const d0 = (await q1(`insert into drive_deliveries (operation_id, city_id, business_id, attempt, external_delivery_id, status, action_if_undeliverable, dispatch_reason)
                       select o.id, o.city_id, o.business_id, 1, $2, 'requesting', 'dispose', $3 from operations o where o.id = $1::bigint returning id::text, external_delivery_id as ext`, [P0.op, 'tl-p6-x-1', o.razon ?? 'nadie_en_linea']));
  const d = d0.id, ext = d0.ext; exts.push(ext); // la base pone el identificador de verdad (tl-…): el simulador de la API usa ese
  if (estado === 'requesting') return d;
  await enTx(async (c) => {
    await c.query(`update drive_deliveries set status = 'created', fee_cents = 975, tax_cents = 0, tip_cents = $2, accepted_at = now(), quote_fee_cents = 975, quote_tax_cents = 0, quoted_at = now(),
                     tracking_url = 'https://track.example.test/' || external_delivery_id where id = $1::bigint`, [d, TIP]);
    await DR.anotarAceptada(c, d);
  });
  const simSt = estado === 'soporte' ? 'confirmed' : estado;
  enDoorDash(ext, simSt);
  if (estado === 'created') return d;
  const dash = `dasher_at = now(), dasher_name = 'Carlos M.', dasher_vehicle = 'Honda Civic gris', pickup_eta = now() + interval '6 minutes', dropoff_eta = now() + interval '24 minutes'`;
  if (estado === 'confirmed' || estado === 'enroute_to_pickup') { await q(`update drive_deliveries set status = $2, ${dash} where id = $1::bigint`, [d, estado]); return d; }
  if (estado === 'enroute_to_dropoff') { await q(`update drive_deliveries set status = 'confirmed', ${dash} where id = $1::bigint`, [d]);
    await q(`update drive_deliveries set status = 'picked_up', picked_up_at = now() where id = $1::bigint`, [d]); await q(`update drive_deliveries set status = 'enroute_to_dropoff' where id = $1::bigint`, [d]); return d; }
  if (estado === 'delivered') { await q(`update drive_deliveries set status = 'confirmed', ${dash} where id = $1::bigint`, [d]);
    await q(`update drive_deliveries set status = 'picked_up', picked_up_at = now() where id = $1::bigint`, [d]); await q(`update drive_deliveries set status = 'delivered', delivered_at = now() where id = $1::bigint`, [d]); return d; }
  if (estado === 'soporte') { await q(`update drive_deliveries set status = 'confirmed', ${dash}, support_at = now(), support_reason = 'cancel_not_allowed' where id = $1::bigint`, [d]); return d; }
  throw new Error('estado ' + estado);
}

(async () => {
  const t0 = Date.now();
  const b = await chromium.launch();
  const err = [];
  const watch = (p, tag) => { p.on('pageerror', (e) => err.push(tag + ' ' + p.url().replace(B, '') + ' ' + e.message.slice(0, 80))); };
  const f0 = sql(`select enabled::text || '|' || scope || '|' || coalesce(cities::text, '{}') from feature_flags where key = 'reparto.drive'`).split('|');
  const regla0 = sql(`select count(*) from business_drive_rules where business_id = '${BIZ}'`);
  const casa0 = sql(`select works_from_home::text from businesses where id = '${BIZ}'`);
  const quien0 = sql(`select who from delivery_settings where business_id = '${BIZ}'`);
  const cli = `+1${require('../lib/telefono-libre.cjs').telefonoLibre('5705557')}`;
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('${cli}', now(), 'Marta', 'Cli${RUN}', 'hzl', 'es', true) on conflict (phone) do nothing`);
  const CU = sql(`select id from users where phone = '${cli}'`), DU = sql(`select id from users where phone = '+1${DUENO}'`);
  const eq = `+1${require('../lib/telefono-libre.cjs').telefonoLibre('5705556')}`;
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('${eq}', now(), 'Rosa', 'Eq${RUN}', 'hzl', 'es', true) on conflict (phone) do nothing`);
  const EU = sql(`select id from users where phone = '${eq}'`);
  sql(`insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, panel_access) select '${BIZ}', '${EU}', 'staff', 'Rosa Equipo', 'active', false, '{ord}'
       where not exists (select 1 from business_members where business_id = '${BIZ}' and user_id = '${EU}')`);
  sql(`update business_members set panel_access = '{ord}', status = 'active' where business_id = '${BIZ}' and user_id = '${EU}'`);
  sql(`update delivery_settings set who = 'team', delivery = true where business_id = '${BIZ}'`);
  sql(`delete from rate_counters where scope like 'drive%'`);
  try {
    await ponerDoorDash(DU);
    // ═════════ 0 · Con «reparto.drive» apagado, el panel queda como siempre ═════════
    console.log('0 · Con reparto.drive apagado todo queda como siempre');
    // El pedido y su regla se arman con la ciudad encendida; después se apaga y se mira el panel.
    sql(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array['${CIU}']::text[])) where key = 'reparto.drive'`); await configLista();
    const rx = await DR.guardarReglaDrive(BIZ, DU, { modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [BIZ])).id);
    if (!rx.ok) throw new Error('regla: ' + rx.msg.es);
    const Poff = await pedido(CU); await entrega(Poff, 'confirmed');
    sql(`update feature_flags set enabled = false, scope = 'all', cities = '{}' where key = 'reparto.drive'`); await configLista();
    const o = await b.newContext(M); await lang(o, 'es'); const m = await o.newPage(); watch(m, 'dueño-tel'); await entrar(m, DUENO);
    await m.goto(B + P + '/entrega'); await m.waitForLoadState('networkidle').catch(() => {});
    ok(await hay(m, /Cómo entregas|Quién entrega/i), 'Entrega abre');
    let t = await cuerpo(m);
    ok(!/DOORDASH DE RESPALDO|DoorDash de respaldo/i.test(t), 'apagado: Entrega no muestra el bloque «DoorDash de respaldo»');
    await capEn(m, '00-entrega-apagado-telefono', /QUIÉN ENTREGA/);
    // La lista se mira en «En cocina», donde vive el pedido aceptado con su entrega (Poff): la pestaña por defecto es «Por aceptar» si hay algún pendiente en el negocio (de otra prueba
    // que corrió antes en la misma base) y entonces la fila ni se veía, así que la ausencia de la etiqueta se «cumplía» o no según lo que dejaran otras. Se exige ver la fila de Poff.
    await m.goto(B + P + `/hoy?h=cocina&q=${Poff.num}`); await m.waitForLoadState('networkidle').catch(() => {});
    ok(await hay(m, `#${Poff.num}`), 'apagado: la lista de «En cocina» trae el pedido que tiene una entrega de DoorDash (sin eso la ausencia de la etiqueta no prueba nada)');
    t = await cuerpo(m);
    ok(!/DOORDASH/.test(t), 'apagado: la lista de pedidos no lleva la etiqueta DoorDash');
    await m.goto(B + P + `/hoy?det=ped:${Poff.num}`); await hay(m, `#${Poff.num}`);
    t = await cuerpo(m);
    ok(!/LO LLEVA DOORDASH|Cancelar DoorDash/.test(t), 'apagado: el detalle del pedido no muestra «Lo lleva DoorDash» (aunque el pedido tenga una entrega)');
    await m.goto(B + P + '/cobros'); await m.waitForLoadState('networkidle').catch(() => {});
    t = await cuerpo(m);
    ok(!/ENTREGAS DOORDASH/.test(t), 'apagado: Cobros no muestra la línea de DoorDash');

    // ═════════ 1 · Entrega › DoorDash de respaldo ═════════
    console.log('1 · Entrega › DoorDash de respaldo');
    sql(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array['${CIU}']::text[])) where key = 'reparto.drive'`); await configLista();
    sql(`update businesses set works_from_home = false where id = '${BIZ}'`);
    await m.goto(B + P + '/entrega'); await m.waitForLoadState('networkidle').catch(() => {});
    ok(await hay(m, /DOORDASH DE RESPALDO/), 'encendido: Entrega muestra «DoorDash de respaldo»');
    t = await cuerpo(m);
    ok(/Apagado/.test(t) && /Si mi equipo no puede/.test(t) && /Siempre/.test(t), 'los tres modos: Apagado · Si mi equipo no puede · Siempre');
    ok(/LO QUE PAGA EL CLIENTE CON DOORDASH/.test(t), 'el bloque «Lo que paga el cliente con DoorDash»');
    await clic(m.getByText('Si mi equipo no puede', { exact: true }));
    await clic(m.getByText('Cargo fijo', { exact: true }));
    ok(await hay(m, /EJEMPLO/), 'la fila EJEMPLO sale');
    ok(await hay(m, /\$9\.75/), 'el ejemplo lo calcula el servidor con la tarifa pública ($9.75 hasta 5 mi)');
    const ej1 = await cuerpo(m);
    await cap(m, '01-panel-entrega-telefono');
    const dEj = await b.newContext(D); await lang(dEj, 'es'); const d = await dEj.newPage(); watch(d, 'dueño-pc'); await entrar(d, DUENO);
    await d.goto(B + P + '/entrega'); await d.waitForLoadState('networkidle').catch(() => {});
    await hay(d, /DOORDASH DE RESPALDO/);
    await clic(d.getByText('Si mi equipo no puede', { exact: true }));
    await hay(d, /EJEMPLO/);
    await sinScroll(d, 'Entrega en computadora');
    await d.evaluate(() => window.scrollTo(0, 0));
    await capLarga(d, '02-panel-entrega-escritorio');
    // El servidor decide: un viaje de 2 mi de la tarifa pública, nunca el teléfono.
    const ejSrv = PC.ejemploDrive({ modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, 0);
    ok(/9\.75/.test(ejSrv.es) && /9\.75/.test(ejSrv.en) && /paga \$3[ ,]/.test(ejSrv.es) && /cubres \$6\.75/.test(ejSrv.es), 'ejemploDrive: costo $9.75, el cliente paga $3 y tú cubres $6.75, en ES y EN');
    const alto = PC.ejemploDrive({ modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 500 }, 0);
    ok(alto.es !== ejSrv.es && /tope/i.test(alto.es) && /limit/i.test(alto.en), 'con un tope más bajo que lo que costaría, el ejemplo dice que pasa tu tope (cambia con la regla)');
    ok(PC.costoEstimadoDrive(2) === 975 && PC.costoEstimadoDrive(5) === 975 && PC.costoEstimadoDrive(8) === 975 + 3 * 75 && PC.costoEstimadoDrive(7.2) === 975 + 3 * 75, 'costoEstimadoDrive: $9.75 hasta 5 mi y $0.75 por milla extra (redondeo hacia arriba)');
    // Guardar: de «si mi equipo no puede» a «siempre»
    await clic(m.getByText('Siempre', { exact: true }));
    await clic(m.getByRole('button', { name: /^Guardar$/ }));
    ok(await espera(() => /^always\|/.test(sql(`select r.drive_mode || '|' || r.customer_mode from drive_regla_negocio('${BIZ}') r`))), 'esperaba ver «^always|»');
    const rg = sql(`select r.drive_mode || '|' || r.customer_mode from drive_regla_negocio('${BIZ}') r`);
    ok(/^always\|/.test(rg), 'Guardar deja la regla del negocio en «siempre» (' + rg + ')');
    ok(await espera(() => sql(`select count(*) from audit_entries where action = 'drive.regla' and target_id = '${BIZ}' and at > now() - interval '5 minutes'`) !== '0'), 'queda en la auditoría («drive.regla»)');
    await m.goto(B + P + '/entrega'); await m.waitForLoadState('networkidle').catch(() => {});
    await hay(m, /EJEMPLO/);
    await capEn(m, '03-panel-entrega-guardado-telefono', /EJEMPLO/);
    // En inglés
    const oe = await b.newContext(M); await lang(oe, 'en'); const me = await oe.newPage(); watch(me, 'dueño-en'); await entrar(me, DUENO);
    await me.goto(B + P + '/entrega'); await me.waitForLoadState('networkidle').catch(() => {});
    ok(await hay(me, /DOORDASH AS BACKUP/), 'en inglés: «DoorDash as backup»');
    await hay(me, /EXAMPLE/);
    t = await cuerpo(me);
    ok(/If my team can't/.test(t) && /EXAMPLE/.test(t) && !/EJEMPLO|DE RESPALDO|Apagado/.test(t), 'en inglés el bloque y el ejemplo salen sin español');
    await capEn(me, '04-panel-entrega-ingles-telefono', /EXAMPLE/);

    // ═════════ 2 · Pedidos ═════════
    console.log('2 · Pedidos');
    const Pp = await pedido(CU, { pagado: false });                 // pendiente: nota «antes de aceptar»
    const Pb = await pedido(CU); const Db = await entrega(Pb, 'created');   // buscando Dasher
    const Pc = await pedido(CU); await entrega(Pc, 'confirmed');   // Dasher asignado
    const Pe = await pedido(CU); await entrega(Pe, 'enroute_to_dropoff'); // en camino
    const Pd = await pedido(CU); await entrega(Pd, 'delivered');
    const Ps = await pedido(CU); await entrega(Ps, 'soporte');
    // Hoy profesional: los aceptados viven en «En cocina» (la pestaña por defecto es «Por aceptar» porque Pp está pendiente); el filtro «Lo lleva: DoorDash»
    // (l=doordash) deja solo los de DoorDash y cada fila dice «Lo lleva DoorDash».
    await m.goto(B + P + '/hoy?h=cocina&l=doordash'); await m.waitForLoadState('networkidle').catch(() => {});
    await hay(m, /Lo lleva DoorDash/);
    ok(await espera(async () => ((await cuerpo(m)).match(/Lo lleva DoorDash/g) || []).length >= 5, 10000), 'esperaba: ((await cuerpo(m)).match(/Lo lleva DoorDash/g) || []).length >= 5');
    t = await cuerpo(m);
    ok((t.match(/Lo lleva DoorDash/g) || []).length >= 5, 'la lista marca con «Lo lleva DoorDash» los pedidos que lleva DoorDash (' + (t.match(/Lo lleva DoorDash/g) || []).length + ')');
    await sinScroll(m, 'lista de pedidos en el teléfono');
    await m.getByText(/Lo lleva DoorDash/).first().scrollIntoViewIfNeeded(); await cap(m, '05-pedidos-lista-telefono');
    await d.goto(B + P + '/hoy?h=cocina&l=doordash'); await d.waitForLoadState('networkidle').catch(() => {}); await hay(d, /Lo lleva DoorDash/);
    await d.getByText(/Lo lleva DoorDash/).first().scrollIntoViewIfNeeded(); await cap(d, '06-pedidos-lista-escritorio');
    // Abre el detalle y espera a lo que el detalle trae del servidor (re): el estado de la entrega llega después del esqueleto y se mide cuando ya está.
    const detalle = async (pg, num, re) => { await pg.goto(B + P + `/hoy?det=ped:${num}`); await hay(pg, `#${num}`); if (re) await hay(pg, re); else await dormir(600); return cuerpo(pg); };
    t = await detalle(m, Pb.num, /Buscando Dasher/);
    ok(/LO LLEVA DOORDASH/.test(t) && /Buscando Dasher/.test(t) && /COSTO DEL VIAJE/.test(t) && /EL CLIENTE PAGÓ/.test(t) && /TÚ CUBRES/.test(t), 'buscando Dasher: estado, costo, lo que pagó el cliente y lo que cubres');
    ok(/Cancelar DoorDash/.test(t) && /puede cobrar algo|sin costo/i.test(t), '…con «Cancelar DoorDash» y lo que cuesta (nada antes del Dasher)');
    await capLarga(m, '07-pedido-buscando-dasher-telefono');
    t = await detalle(m, Pc.num, /Seguir en el mapa/);
    ok(/Dasher asignado/.test(t) && /Carlos M\./.test(t) && /LLEGA A TU LOCAL/.test(t) && /LLEGA CON EL CLIENTE/.test(t), 'Dasher asignado: nombre, vehículo y las dos horas');
    ok(/Seguir en el mapa/.test(t) && /EN VIVO/.test(t), '…con el enlace «Seguir en el mapa» y la marca EN VIVO');
    ok(/PROPINA/.test(t) && /100 % para el Dasher/.test(t), '…y la propina «100 % para el Dasher»');
    ok(/DoorDash cobra|completo|full/i.test(t), 'con Dasher asignado, lo que cuesta cancelar lo dice (el viaje completo)');
    await capLarga(m, '08-pedido-dasher-asignado-telefono');
    t = await detalle(m, Pe.num, /En camino al cliente/);
    ok(/En camino al cliente/.test(t) && !/Cancelar DoorDash/.test(t), 'en camino al cliente: sin «Cancelar DoorDash» (ya recogió)');
    await capLarga(m, '09-pedido-en-camino-telefono');
    t = await detalle(m, Pd.num, /Entregado/);
    ok(/Entregado/.test(t) && /LO LLEVA DOORDASH/.test(t) && !/Cancelar DoorDash/.test(t), 'entregado: queda el detalle, sin cancelar');
    await capLarga(m, '10-pedido-entregado-telefono');
    t = await detalle(m, Ps.num, /soporte/i);
    ok(/soporte/i.test(t), 'en soporte: la nota dice que la cancelación está con soporte');
    await capLarga(m, '11-pedido-en-soporte-telefono');
    t = await detalle(m, Pp.num, /9\.75/);
    ok(/DoorDash/.test(t) && /\$9\.75|9\.75/.test(t), 'pendiente: la nota «antes de aceptar» dice lo que costaría el viaje y quién lo paga');
    await capLarga(m, '12-pedido-antes-de-aceptar-telefono');
    await detalle(d, Pc.num); await cap(d, '13-pedido-dasher-asignado-escritorio');
    await detalle(d, Pp.num); await cap(d, '14-pedido-antes-de-aceptar-escritorio');
    const ten = await detalle(me, Pc.num, /Dasher assigned/);
    ok(/DOORDASH IS DELIVERING IT/.test(ten) && /Dasher assigned/.test(ten) && !/Dasher asignado|LO LLEVA/.test(ten), 'en inglés: «DoorDash is delivering it» y el estado, sin español');
    await capLarga(me, '15-pedido-dasher-asignado-ingles-telefono');

    // ═════════ 3 · Cancelar DoorDash ═════════
    console.log('3 · Cancelar DoorDash');
    // 3a · un miembro del equipo que no es el dueño: ve el estado, no el botón
    const oq = await b.newContext(M); await lang(oq, 'es'); const mq = await oq.newPage(); watch(mq, 'equipo'); await entrar(mq, eq.slice(2));
    const tq = await detalle(mq, Pb.num, /Solo el dueño/);
    ok(/LO LLEVA DOORDASH/.test(tq) && !(await vis(mq.getByRole('button', { name: /Cancelar DoorDash/ })) ) && /Solo el dueño/.test(tq), 'un miembro del equipo ve el estado pero no el botón: «Solo el dueño cancela el viaje»');
    await capLarga(mq, '16-pedido-equipo-sin-boton-telefono');
    // 3b · con Dasher asignado (409): a soporte, el pedido NO se cancela
    m.removeAllListeners('dialog'); m.on('dialog', (x) => x.accept());
    await detalle(m, Pc.num, /Seguir en el mapa/);
    await clic(m.getByRole('button', { name: /Cancelar DoorDash/ }));
    ok(await espera(() => /^confirmed\|true\|/.test(sql(`select o.status || '|' || (d.support_at is not null)::text || '|' || d.status from operations o join drive_deliveries d on d.operation_id = o.id where o.number = '${Pc.num}'`))), 'esperaba ver «^confirmed|true|»');
    const stC = sql(`select o.status || '|' || (d.support_at is not null)::text || '|' || d.status from operations o join drive_deliveries d on d.operation_id = o.id where o.number = '${Pc.num}'`);
    ok(/^confirmed\|true\|/.test(stC), 'con Dasher asignado: DoorDash no deja, queda en soporte y el pedido sigue (' + stC + ')');
    // 3c · antes del Dasher: se cancela SOLO la entrega; el pedido sigue con el equipo y el cliente no recibe devolución (BV)
    const reemb0 = Number(sql(`select coalesce(sum(r.amount_cents), 0) from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${Pb.op}`));
    t = await detalle(m, Pb.num, /El pedido sigue: lo lleva tu equipo/);
    ok(/El pedido sigue: lo lleva tu equipo/.test(t) && !/recibe todo su dinero/.test(t), 'antes de cancelar dice qué pasa después: el pedido sigue y lo lleva tu equipo');
    await capLarga(m, '16b-pedido-cancelar-doordash-telefono-v2');
    await detalle(d, Pb.num); await cap(d, '16c-pedido-cancelar-doordash-escritorio-v2');
    let dialogo = '';
    m.removeAllListeners('dialog'); m.on('dialog', async (x) => { dialogo = x.message(); await x.accept(); });
    await clic(m.getByRole('button', { name: /Cancelar DoorDash/ })); await dormir(500);
    // La cancelación termina cuando están TODAS sus huellas (entrega, cierre del dinero, auditoría, rastro y el turno soltado), no solo el estado de la entrega.
    await espera(() => sql(`select status from drive_deliveries where operation_id = ${Pb.op}`) === 'cancelled' && sql(`select count(*) from drive_closures where operation_id = ${Pb.op}`) !== '0'
      && sql(`select count(*) from audit_entries where action = 'drive.cancelar_negocio' and target_id = '${Pb.op}'`) !== '0' && sql(`select count(*) from operation_events where operation_id = ${Pb.op} and kind = 'drive_cancelada_negocio'`) !== '0'
      && sql(`select count(*) from operations where id = ${Pb.op} and details ? 'drive_cx'`) === '0');
    ok(/Cancelar DoorDash|Cancel DoorDash/.test(dialogo) && /cobrar|charge|sin costo|no cost/i.test(dialogo), 'pide confirmar diciendo lo que cuesta');
    const stB = sql(`select o.status || '|' || coalesce(o.cancelled_by, '') || '|' || d.status || '|' || coalesce(d.cancelled_by, '') from operations o join drive_deliveries d on d.operation_id = o.id where o.number = '${Pb.num}'`);
    ok(/^confirmed\|\|cancelled\|business$/.test(stB), 'antes del Dasher: la entrega queda cancelada por el negocio y el PEDIDO sigue aceptado (' + stB + ')');
    const reemb1 = Number(sql(`select coalesce(sum(r.amount_cents), 0) from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${Pb.op}`));
    ok(reemb1 - reemb0 === 0, `el cliente no recibe devolución: su pedido sigue en pie (${reemb1 - reemb0})`);
    const kB = sql(`select closing || '|' || order_cancelled::text || '|' || customer_refund_cents from drive_closures where operation_id = ${Pb.op}`);
    ok(kB === 'business_cancel|false|0', `el cierre del dinero: «cancela_negocio» sin cancelar el pedido ni devolver (${kB})`);
    ok(sql(`select count(*) from audit_entries where action = 'drive.cancelar_negocio' and target_id = '${Pb.op}' and after->>'cancelaPedido' = 'false'`) === '1', 'queda UNA vez en la auditoría («drive.cancelar_negocio», sin cancelar el pedido)');
    ok(sql(`select count(*) from operation_events where operation_id = ${Pb.op} and kind = 'drive_cancelada_negocio'`) === '1' && sql(`select count(*) from operation_events where operation_id = ${Pb.op} and kind = 'cancelled'`) === '0', 'el rastro en el pedido dice que lo lleva el equipo (y no «cancelado»)');
    ok(sql(`select count(*) from operations where id = ${Pb.op} and details ? 'drive_cx'`) === '0', 'el turno de la cancelación se soltó');
    await hay(m, /Cancelado por ti/);
    t = await cuerpo(m);
    ok(/Cancelado por ti/.test(t) && !(await vis(m.getByRole('button', { name: /Cancelar DoorDash/ }))) && /Lo lleva tu equipo|Cancelaste DoorDash/.test(t), 'después: «Cancelado por ti», el rastro «Cancelaste DoorDash: lo lleva tu equipo» y sin el botón (no se cancela dos veces)');
    await capLarga(m, '17-pedido-cancelado-telefono-v2');
    await detalle(d, Pb.num); await cap(d, '17b-pedido-cancelado-escritorio-v2');
    // 3d · el servidor decide: el costo de cancelar por estado
    ok(/sin costo/i.test(PC.costoDeCancelar('requesting', 975).es) && /9\.75/.test(PC.costoDeCancelar('confirmed', 975).es) && /no se puede/.test(PC.costoDeCancelar('picked_up', 975).es), 'costoDeCancelar por estado (lo dice el servidor)');

    // ═════════ 4 · Cobros ═════════
    console.log('4 · Cobros');
    const dsBuscando = await q1(`select id::text as id from drive_deliveries where operation_id = $1::bigint`, [Pd.op]);
    const cz = await DR.cerrarDrive({ entrega: dsBuscando.id, cierre: 'entregado', actorId: null, motivo: 'DoorDash la entregó (prueba pan9dd6)' });
    ok(cz.ok, 'el cierre real de la entrega entregada (el dinero lo cierra el servidor)');
    await m.goto(B + P + '/cobros'); await m.waitForLoadState('networkidle').catch(() => {});
    ok(await hay(m, /ENTREGAS DOORDASH/), 'Cobros: la línea «Entregas DoorDash · esta semana»');
    t = await cuerpo(m);
    ok(/CUBRISTE/.test(t) && /VIAJES/.test(t), '…con los viajes y lo que cubriste');
    // BV · «Te llega» resta lo que DoorDash recobró de la transferencia (reverso: viaje + propina) menos lo devuelto: lo que de verdad transfiere Stripe.
    const ddSem = Number(sql(`select coalesce(sum(case kind when 'reverse' then amount_cents else -amount_cents end), 0) from drive_recoveries r join cities c on c.id = r.city_id
                               where r.business_id = '${BIZ}' and r.kind in ('reverse', 'return') and r.created_at at time zone c.timezone >= date_trunc('week', now() at time zone c.timezone)`));
    const usd = (n) => '$' + (n / 100).toFixed(2), usdP = (n) => (n % 100 === 0 ? '$' + (n / 100).toLocaleString('en-US') : '$' + (n / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })); // como money() del panel: sin «.00»
    ok(ddSem >= 975 + TIP && /VIAJES DOORDASH/.test(t) && t.includes('−' + usdP(ddSem)), `Cobros: «VIAJES DOORDASH −${usd(ddSem)}» (lo recobrado de la semana menos lo devuelto)`);
    const kp0 = await m.evaluate(() => document.body.innerText), kp = kp0.slice(Math.max(0, kp0.indexOf('ESTA SEMANA · LUNES A DOMINGO')));
    const monto = (k) => { const i = kp.indexOf(k); if (i < 0) return null; const x = /([−+]?)\$([\d,]+(?:\.\d{2})?)/.exec(kp.slice(i + k.length, i + k.length + 80)); return x ? Math.round(Number(x[2].replace(/,/g, '')) * 100) * (x[1] === '−' ? -1 : 1) : null; };
    const [cob, com, srv, dev, via, lle] = ['COBRADO CON TARJETA', 'COMISIÓN', 'CARGO DE SERVICIO DEL CLIENTE', 'DEVUELTO', 'VIAJES DOORDASH', 'TE LLEGA'].map(monto);
    ok(cob != null && lle != null && via === -ddSem && lle <= Math.max(0, cob + (com ?? 0) + (srv ?? 0) + (dev ?? 0) + via) && lle >= 0,
      `«Te llega» ya tiene restado DoorDash: ${usd(lle ?? 0)} ≤ cobrado ${usd(cob ?? 0)} − comisión − servicio − devuelto − DoorDash ${usd(ddSem)} (los viajes del equipo y el arrastre, si hay, también restan)`);
    await sinScroll(m, 'Cobros en el teléfono');
    await capEn(m, '18-cobros-doordash-telefono', /ENTREGAS DOORDASH/);
    await capEn(m, '18b-cobros-te-llega-telefono-v2', /VIAJES DOORDASH/);
    await d.goto(B + P + '/cobros'); await d.waitForLoadState('networkidle').catch(() => {}); await hay(d, /ENTREGAS DOORDASH/); await capEn(d, '19-cobros-doordash-escritorio', /ENTREGAS DOORDASH/);
    await capEn(d, '19b-cobros-te-llega-escritorio-v2', /VIAJES DOORDASH/);

    // ═════════ 5 · Cocina de casa y las leyes de comida ═════════
    console.log('5 · Cocina de casa y las leyes de comida');
    ok(LOG.cocinaCasa({ cat: 'NEG-FOOD', op: 'home' }) === true && LOG.cocinaCasa({ cat: 'NEG-FOOD', op: 'rest' }) === false && LOG.cocinaCasa({ cat: 'NEG-SHOP', op: 'home' }) === false, 'cocinaCasa(): solo Comida + «Cocino en mi casa»');
    // Un negocio nuevo por corrida (la aceptación de las leyes queda en la auditoría, que es de solo anexar): una cocina de casa, del mismo dueño.
    const CASA = `p6casa-${RUN}`, PC2 = '/panel/' + CASA;
    sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address, works_from_home, owner_user_id) select '${CASA}', city_id, category_id, 'Cocina de casa p6 ${RUN}', 'active', modules_on, phone, address, true, '${DU}' from businesses where id = '${BIZ}'`);
    sql(`insert into delivery_settings (business_id, delivery, pickup, who) select '${CASA}', true, true, 'team'`);
    sql(`insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, panel_access) values ('${CASA}', '${DU}', 'owner', 'Pedro Prueba', 'active', false, '{all}')`);
    sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${CASA}', 'acct_sim_p6casa${RUN}', 'enabled', true, true, true)`);
    const off = await DR.guardarReglaDrive(CASA, DU, { modo: 'off', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [CASA])).id);
    ok(off.ok, 'la regla del negocio vuelve a «apagado» para probar el encendido de una cocina de casa');
    await m.goto(B + PC2 + '/entrega'); await m.waitForLoadState('networkidle').catch(() => {});
    await hay(m, /DOORDASH DE RESPALDO/);
    await clic(m.getByText('Siempre', { exact: true }));
    ok(await hay(m, /Cumplo las leyes de comida de mi estado/), 'cocina de casa que enciende DoorDash: sale la línea «Cumplo las leyes de comida de mi estado»');
    const guardar = m.getByRole('button', { name: /^Guardar$/ });
    const g = await vis(guardar);
    ok(!g || (await g.isDisabled()), 'sin aceptar la línea, Guardar no deja guardar');
    await capEn(m, '20-entrega-cocina-casa-leyes-telefono', /Cumplo las leyes de comida de mi estado/);
    await m.getByText('Cumplo las leyes de comida de mi estado').first().locator('xpath=ancestor::*[.//*[@role="switch"]][1]').getByRole('switch').click();
    ok(await espera(async () => { const x = await vis(guardar); return x && !(await x.isDisabled()); }), 'esperaba: el botón Guardar se enciende');
    await clic(guardar);
    await espera(() => sql(`select r.drive_mode from drive_regla_negocio('${CASA}') r`) === 'always');
    ok(sql(`select r.drive_mode from drive_regla_negocio('${CASA}') r`) === 'always', 'aceptada la línea, Guardar enciende DoorDash');
    ok(await espera(() => sql(`select count(*) from audit_entries where action = 'negocio.leyes_comida' and target_id = '${CASA}' and at > now() - interval '5 minutes'`) !== '0'), 'la aceptación de las leyes queda en la auditoría («negocio.leyes_comida»)');
    await m.goto(B + PC2 + '/entrega'); await m.waitForLoadState('networkidle').catch(() => {}); await hay(m, /ACEPTADO/);
    await capEn(m, '21-entrega-cocina-casa-aceptado-telefono', /ACEPTADO/);
    // La ciudad apaga DoorDash para cocinas de casa: el bloque dice por qué no está
    const f1 = sql(`select enabled::text || '|' || scope || '|' || coalesce(cities::text, '{}') from feature_flags where key = 'reparto.drive_sin_cocinas_casa'`).split('|');
    try {
      sql(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array['${CIU}']::text[])) where key = 'reparto.drive_sin_cocinas_casa'`); await configLista();
      await m.goto(B + PC2 + '/entrega'); await m.waitForLoadState('networkidle').catch(() => {});
      ok(await espera(async () => !/Si mi equipo no puede/.test(await cuerpo(m)) && /cocinas? (de|en) casa/i.test(await cuerpo(m)), 10000), 'esperaba que dejara de verse «Si mi equipo no puede»');
      t = await cuerpo(m);
      ok(/DOORDASH DE RESPALDO/.test(t) && /cocinas? (de|en) casa/i.test(t) && !/Si mi equipo no puede/.test(t), 'con «reparto.drive_sin_cocinas_casa» el bloque dice que no está disponible para cocinas de casa');
      await capEn(m, '22-entrega-cocina-casa-no-disponible-telefono', /DoorDash no lleva por ahora/);
    } finally { sql(`update feature_flags set enabled = ${f1[0]}, scope = '${f1[1]}', cities = '${f1[2]}' where key = 'reparto.drive_sin_cocinas_casa'`); await configLista().catch(() => {}); }
  } finally {
    // lo que se cambió, como estaba
    try {
      sql(`update feature_flags set enabled = ${f0[0]}, scope = '${f0[1]}', cities = '${f0[2]}' where key = 'reparto.drive'`);
      sql(`update businesses set works_from_home = ${casa0 === 't'} where id = '${BIZ}'`);
      if (quien0) sql(`update delivery_settings set who = '${quien0}' where business_id = '${BIZ}'`);
      if (regla0 === '0') { /* las reglas son de solo anexar: la última queda (es la del negocio) */ }
    } catch (e) { console.log('  (restaurar) ' + e.message); }
    await quitarDoorDash(DU);
    await b.close();
  }
  ok(err.length === 0, 'sin errores de página' + (err.length ? ': ' + err.join(' | ') : ''));
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${Math.round((Date.now() - t0) / 1000)} s`);
  await db.end().catch(() => {});
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗ ' + e.stack); process.exit(1); });
