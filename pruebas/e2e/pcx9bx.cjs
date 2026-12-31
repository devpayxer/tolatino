// BX (fundador, 12 dic) · «El negocio puede cancelar un pedido ya aceptado, con motivo», de punta a punta, a 390 y a 1440, en ES y EN.
//   Comparado con DoorDash Merchant (cancelar con motivo de una lista; el cliente recibe todo; cuenta en la tasa de cancelaciones), Uber Eats Manager (motivo
//   obligatorio con «otro» de texto; la tasa afecta la visibilidad) y Grubhub (cancelar seguido pausa al restaurante).
//   1. Panel › el pedido › «Cancelar pedido» (botón secundario) → la hoja: los motivos, lo que pasa (devolución completa, el aviso, tu tasa) y «Sí, cancelar y
//      devolver» apagado hasta elegir motivo; «otro» pide texto. En aceptado, en cocina y listo: cancela, devuelve COMPLETO (lo cobrado vuelve; lo retenido se
//      suelta), deja la fila de la tasa, el rastro («cancelled» con el motivo), la auditoría («pedido.cancelar_aceptado») y el aviso al cliente con el motivo en
//      SU idioma (ord_cx_neg, ES y EN). El cliente ve el motivo en su pedido.
//   2. No se puede: pendiente (es «Rechazar»), en camino, entregado, recogido por el repartidor propio: sin botón; y si el estado cambió con la hoja abierta,
//      el SERVIDOR se niega y nada cambia. Permisos: «Hoy y pedidos» sin «Cobros» no ve el botón; con «Cobros» sí; si le quitan «Cobros» con la hoja abierta,
//      el servidor se niega.
//   3. Dos toques (dos pantallas a la vez): UNA fila, UNA devolución, UN aviso.
//   4. Repartidor propio asignado sin recoger: se cancela, el repartidor recibe drv_ord_cx; la oferta abierta se cierra.
//   5. DoorDash vivo (BV/BW): antes del Dasher, se cancela el viaje (cierre «cancela_negocio» que cancela el pedido) y el cliente recibe UNA devolución completa;
//      con Dasher (409) pasa a soporte y el pedido sigue; quien tiene «Cobros» sin ser el dueño no ve el botón.
//   6. Super Admin: Negocios › Cancelaciones (la tasa) y el 360° › Operación (la tasa de 30 días = la de la base, y cada motivo).
//   7. BZ (fundador, 12 dic): rojo desde 3 % en el Super Admin y AVISO en Hoy del negocio con tasa ≥ 3 % Y ≥ 2 cancelados (un solo cancelado no avisa; 2 de 100 = 2 % no avisa;
//      3 % exacto sí; solo con «Hoy y pedidos»; ES/EN; no se pausa nada). Un negocio propio de la corrida (la base de la tasa es solo inserción).
//      Comparado con DoorDash Merchant (Operations Quality: tasa de cancelaciones evitables con su meta) y Uber Eats Manager (aviso de la tasa de cancelación).
// Precondiciones propias (corre dos veces seguidas): el negocio de siempre (Sabor Dominicano, dueño +1 570 555 0133); sus pedidos, clientes, equipo, repartidor
// y el Admin son de esta corrida; enciende «reparto.drive» en hzl y lo deja como estaba; DoorDash por el simulador de la API (como pan9dd6).
// Guardián: cancelarAceptadoUnaVez (al revés: pruebas/alreves/alrevesCancelarAceptado.cjs). Capturas: PCX9BX_CAP=<carpeta> (por defecto la salida de la corrida).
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
const CAP = process.env.PCX9BX_CAP || ENT.OUT;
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

const SUB = 2119, TAX = 127, TIP = 300, PM = 'pm_sim_visa_4242';
const ACCT = () => q1(`select stripe_account_id as a from stripe_accounts where business_id = $1`, [BIZ]).then((r) => r.a);
const exts = [];
// ── DoorDash como lo ve el servidor servido: el simulador de la API (aquí) y las llaves en el llavero, con el modo de pruebas ──
let SIM = null;
const LLAVES_DD = ['doordash_developer_id', 'doordash_key_id', 'doordash_signing_secret'], puestas = [];
const LL = cargar('apps/web/lib/tiendas/llavero.ts', { '../db': D0, '../admin': { auditar: async () => undefined } });
async function ponerDoorDash(actor) {
  if (!process.env.DATOS_SECRET) throw new Error('faltan los secretos de la corrida (DATOS_SECRET): corre con «node pruebas/correr.mjs --servir pcx9bx»');
  const vivas = Number((await q1(`select count(*)::int as n from store_secrets where kind = any($1::text[]) and retired_at is null`, [LLAVES_DD])).n);
  if (vivas) throw new Error(`el llavero ya tiene ${vivas} llave(s) de DoorDash vivas (de otra prueba): no se pisan`);
  const DEV = crypto.randomUUID(), KID = crypto.randomUUID(), SEC = crypto.randomBytes(32).toString('base64url');
  SIM = await SIMPROV.iniciar({ doordash: ENT.P.provDoordash });
  SIM.aceptar('doordash', KID, { secreto: SEC, developer: DEV });
  for (const [tipo, valor] of [['doordash_developer_id', DEV], ['doordash_key_id', KID], ['doordash_signing_secret', SEC]]) {
    const rv = LL.revisarTexto(tipo, valor, 'pruebas', 'sandbox');
    if (!rv.ok) throw new Error(`llavero ${tipo}: ${rv.msg.es}`);
    puestas.push((await enTx((c) => LL.guardarTexto(c, { tipo, valor: rv.valor, meta: rv.meta, actor, motivo: 'pcx9bx: DoorDash del servidor de pruebas' }))).id);
  }
}
async function quitarDoorDash(actor) {
  for (const id of puestas.splice(0)) await LL.retirar(id, actor, 'pcx9bx: fin de la prueba').catch((e) => console.log('  (retirar llave) ' + e.message));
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
      [num, CIU, BIZ, u, pend ? 'pending' : 'confirmed', pend ? 'sent' : (o.stage ?? 'accepted'), SUB, TAX, total, crypto.randomUUID(), envio, TIP, v.servicio, v.pequeno, v.regla,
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
  const TL = require('../lib/telefono-libre.cjs');
  const f0 = sql(`select enabled::text || '|' || scope || '|' || coalesce(cities::text, '{}') from feature_flags where key = 'reparto.drive'`).split('|');
  const quien0 = sql(`select who from delivery_settings where business_id = '${BIZ}'`);
  const persona = (pre, nom, ape, lang) => { const t = `+1${TL.telefonoLibre(pre)}`; sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('${t}', now(), '${nom}', '${ape}${RUN}', 'hzl', '${lang}', true) on conflict (phone) do nothing`); return { tel: t, id: sql(`select id from users where phone = '${t}'`) }; };
  const CLI = persona('5705557', 'Marta', 'Cx', 'es'), CLE = persona('5705557', 'Mary', 'Cx', 'en');
  const EQ1 = persona('5705556', 'Rosa', 'Ord', 'es'), EQ2 = persona('5705556', 'Luis', 'Pay', 'es'), ADM = persona('5705558', 'Adela', 'Cx', 'es'), REP = persona('5705559', 'Ramon', 'Rep', 'es');
  const DU = sql(`select id from users where phone = '+1${DUENO}'`);
  const miembro = (u, nombre, acc) => { sql(`insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, panel_access) select '${BIZ}', '${u}', 'staff', '${nombre}', 'active', false, '${acc}'
       where not exists (select 1 from business_members where business_id = '${BIZ}' and user_id = '${u}')`); sql(`update business_members set panel_access = '${acc}', status = 'active' where business_id = '${BIZ}' and user_id = '${u}'`); };
  miembro(EQ1.id, 'Rosa Pedidos', '{ord}'); miembro(EQ2.id, 'Luis Cobros', '{ord,pay}');
  const REPD = sql(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) values ('${BIZ}', '${REP.id}', 'Ramon Rep', '${REP.tel}', 'auto', 'active', true, now(), now()) returning id`);
  sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${ADM.id}', 'admin', '{}', 'active', '${ADM.id}') on conflict (user_id) do update set role = 'admin', cities = '{}', status = 'active';
       insert into staff_mfa_pruebas (phone, note) values ('${ADM.tel}', 'pcx9bx · Admin propio de la corrida') on conflict do nothing`);
  sql(`update delivery_settings set who = 'team', delivery = true where business_id = '${BIZ}'`);
  sql(`delete from rate_counters where scope like 'drive%'`);
  // Las huellas de un pedido: estado|quién|motivo · filas de la tasa · devoluciones (n|suma) · lo cobrado · el aviso del cliente.
  const huella = (P0) => ({
    op: sql(`select status || '|' || coalesce(cancelled_by, '') || '|' || coalesce(cancel_reason, '') from operations where id = ${P0.op}`),
    fila: Number(sql(`select count(*) from order_business_cancellations where operation_id = ${P0.op}`)),
    dev: sql(`select count(*) || '|' || coalesce(sum(r.amount_cents), 0) from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${P0.op} and r.status <> 'failed'`),
    pago: sql(`select status || '|' || amount_cents || '|' || refunded_cents from payments where operation_id = ${P0.op} and kind = 'full'`),
    aviso: Number(sql(`select count(*) from notifications where tpl = 'ord_cx_neg' and ref_id = '${P0.num}'`)),
  });
  const detalle = async (pg, num, re) => { await pg.goto(B + P + `/hoy?det=ped:${num}`); await hay(pg, `#${num}`); if (re) await hay(pg, re); else await dormir(600); return cuerpo(pg); };
  const boton = (pg, re) => pg.getByRole('button', { name: re });
  const abrirHoja = async (pg) => { await clic(boton(pg, /^(Cancelar pedido|Cancel order)$/)); await hay(pg, /CANCELAR PEDIDO|CANCEL ORDER/); };
  const confirmar = (pg) => clic(boton(pg, /^(Sí, cancelar y devolver|Sí, cancelar|Yes, cancel and refund|Yes, cancel)$/));
  const cancelado = (P0) => espera(() => huella(P0).op.startsWith('cancelled|business|') && huella(P0).aviso >= 1, 20000);
  try {
    await ponerDoorDash(DU);
    sql(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array['${CIU}']::text[])) where key = 'reparto.drive'`); await configLista();
    const rx = await DR.guardarReglaDrive(BIZ, DU, { modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [BIZ])).id);
    if (!rx.ok) throw new Error('regla: ' + rx.msg.es);
    const o = await b.newContext(M); await lang(o, 'es'); const m = await o.newPage(); watch(m, 'dueño-tel'); await entrar(m, DUENO);
    const dc = await b.newContext(D); await lang(dc, 'es'); const d = await dc.newPage(); watch(d, 'dueño-pc'); await entrar(d, DUENO);

    // ═════════ 1 · Aceptado, en cocina y listo: cancela con motivo, devuelve completo, avisa ═════════
    console.log('1 · Cancelar en aceptado, en cocina y listo');
    const Pa = await pedido(CLI.id, { sinDrive: true });
    let t = await detalle(m, Pa.num, /Cancelar pedido/);
    ok(!!(await vis(boton(m, /^Cancelar pedido$/))), 'aceptado: el detalle trae el botón secundario «Cancelar pedido»');
    await sinScroll(m, 'detalle del pedido en el teléfono');
    await capEn(m, 'pcx-01-boton-cancelar-pedido-telefono', /^Cancelar pedido$/);
    await abrirHoja(m);
    t = await cuerpo(m);
    ok(/Se acabó un producto/.test(t) && /Cierre imprevisto/.test(t) && /No hay quien lo entregue/.test(t) && /fuera de la zona/.test(t) && /Otro motivo/.test(t), 'la hoja trae los motivos (lista cerrada)');
    ok(/Le devolvemos todo al cliente/.test(t) && /aviso con el motivo/.test(t) && /tasa de cancelaciones/.test(t), 'la hoja dice qué pasa: devolución completa, el aviso con el motivo y tu tasa');
    const cta = await vis(boton(m, /^Sí, cancelar y devolver$/));
    ok(!!cta && (await cta.isDisabled()), 'sin motivo, «Sí, cancelar y devolver» está apagado');
    await clic(m.getByText('Otro motivo', { exact: true }));
    ok(!!(await vis(m.getByText(/CUÉNTALE EL MOTIVO/))) && (await (await vis(boton(m, /^Sí, cancelar y devolver$/))).isDisabled()), '«Otro motivo» pide el texto y sin él no deja');
    await clic(m.getByText('Se acabó un producto', { exact: true }));
    await sinScroll(m, 'la hoja de cancelar en el teléfono');
    await capEn(m, 'pcx-02-hoja-cancelar-telefono', /CANCELAR PEDIDO/);
    await capLarga(m, 'pcx-02b-hoja-cancelar-telefono-entera');
    await confirmar(m);
    const aviso1 = await hay(m, /Pedido cancelado\./); // el aviso dura 2,6 s: se busca antes de las consultas a la base (son síncronas y lo tapan)
    ok(await cancelado(Pa), 'aceptado: se cancela (cancelled por el negocio)');
    let h = huella(Pa);
    ok(h.op === 'cancelled|business|agotado' && h.fila === 1, `el pedido y la fila de la tasa (${h.op} · ${h.fila})`);
    ok(h.dev === `1|${Pa.total}` && h.pago.startsWith('refunded|'), `devolución COMPLETA, una sola (${h.dev} de ${Pa.total} · ${h.pago})`);
    ok(sql(`select count(*) from operation_events where operation_id = ${Pa.op} and kind = 'cancelled' and note->>'es' like '%Se acabó un producto%'`) === '1', 'el rastro: «cancelled» con el motivo');
    ok(sql(`select count(*) || '|' || coalesce(min(status), '') || '|' || coalesce(sum(amount_cents), 0) from refunds where idem_key = 'pcx-${Pa.op}'`) === `1|done|${Pa.total}`, 'la devolución tiene su llave fija «pcx-<pedido>» (anotada en la transacción que cancela; la termina el barrido si el proceso cae)');
    ok(sql(`select count(*) from audit_entries where action = 'pedido.cancelar_aceptado' and target_id = '${Pa.op}' and actor_id = '${DU}'`) === '1', 'la auditoría: pedido.cancelar_aceptado, con el dueño como actor');
    const av = sql(`select title || ' · ' || body from notifications where tpl = 'ord_cx_neg' and ref_id = '${Pa.num}' and user_id = '${CLI.id}'`);
    ok(/canceló tu pedido/.test(av) && /Se acabó un producto/.test(av) && new RegExp(`#${Pa.num}`).test(av), 'el cliente recibe el aviso con el motivo en español: ' + av.slice(0, 160));
    ok(aviso1, 'el panel dice «Pedido cancelado.» con lo que pasó con el dinero');
    await hay(m, /Cancelaste este pedido/);
    ok(/Cancelaste este pedido: Se acabó un producto\. El cliente ya recibió su dinero de vuelta\./.test(await cuerpo(m)) && !(await vis(boton(m, /^Cancelar pedido$/))), 'después: «Cancelaste este pedido: <motivo>», lo que de verdad pasó con el dinero, y sin el botón');
    await capEn(m, 'pcx-03-cancelado-telefono', /Cancelaste este pedido/);
    // El cliente ve el motivo en su pedido.
    const oc = await b.newContext(M); await lang(oc, 'es'); const mc = await oc.newPage(); watch(mc, 'cliente'); await entrar(mc, CLI.tel.slice(2));
    await mc.goto(B + `/pedido/${Pa.num}`); await hay(mc, /canceló tu pedido/);
    ok(/canceló tu pedido: Se acabó un producto/.test(await cuerpo(mc)), 'el cliente ve en su pedido «… canceló tu pedido: Se acabó un producto»');
    await sinScroll(mc, 'el pedido del cliente'); await cap(mc, 'pcx-04-cliente-pedido-cancelado-telefono');
    // En cocina, en la computadora, con un cliente en inglés y «Cierre imprevisto».
    const Pb = await pedido(CLE.id, { sinDrive: true, stage: 'preparing' });
    await detalle(d, Pb.num, /Cancelar pedido/);
    await capEn(d, 'pcx-05-boton-cancelar-pedido-escritorio', /^Cancelar pedido$/);
    await abrirHoja(d); await clic(d.getByText('Cierre imprevisto', { exact: true }));
    await sinScroll(d, 'la hoja en la computadora');
    await capEn(d, 'pcx-06-hoja-cancelar-escritorio', /CANCELAR PEDIDO/);
    await confirmar(d);
    ok(await cancelado(Pb), 'en cocina: se cancela');
    h = huella(Pb);
    ok(h.op === 'cancelled|business|cierre' && h.fila === 1 && h.dev === `1|${Pb.total}`, `en cocina: fila y devolución completa (${h.op} · ${h.dev})`);
    const ave = sql(`select title || ' · ' || body from notifications where tpl = 'ord_cx_neg' and ref_id = '${Pb.num}' and user_id = '${CLE.id}'`);
    ok(/cancelled your order/.test(ave) && /Unexpected closure/.test(ave) && !/canceló|Cierre imprevisto/.test(ave), 'el cliente en inglés recibe el aviso en inglés con el motivo: ' + ave.slice(0, 160));
    // Listo, con «otro» de texto.
    const Pc = await pedido(CLI.id, { sinDrive: true, stage: 'ready' });
    await detalle(m, Pc.num, /Cancelar pedido/); await abrirHoja(m);
    await clic(m.getByText('Otro motivo', { exact: true }));
    await m.getByPlaceholder(/se fue la luz/).fill('Se fue la luz en la cocina');
    await confirmar(m);
    ok(await cancelado(Pc), 'listo: se cancela con «otro» y su texto');
    h = huella(Pc);
    ok(h.op === 'cancelled|business|otro' && sql(`select reason_text from order_business_cancellations where operation_id = ${Pc.op}`) === 'Se fue la luz en la cocina', 'el texto de «otro» queda en la fila (lo ve el Super Admin)');
    const avo = sql(`select title || ' · ' || body from notifications where tpl = 'ord_cx_neg' and ref_id = '${Pc.num}'`);
    ok(/Otro motivo/.test(avo) && !/Se fue la luz/.test(avo), 'el aviso (campana, push y SMS) dice «Otro motivo», nunca el texto libre: ' + avo.slice(0, 140));
    await mc.goto(B + `/pedido/${Pc.num}`); await hay(mc, /canceló tu pedido/);
    ok(/canceló tu pedido: Se fue la luz en la cocina/.test(await cuerpo(mc)), 'el texto de «otro» solo dentro de la app, en su pedido');
    // En inglés, el panel: la hoja sin español.
    const oe = await b.newContext(M); await lang(oe, 'en'); const me = await oe.newPage(); watch(me, 'dueño-en'); await entrar(me, DUENO);
    const Pe = await pedido(CLI.id, { sinDrive: true });
    await detalle(me, Pe.num, /Cancel order/); await abrirHoja(me);
    t = await cuerpo(me);
    ok(/CANCEL ORDER/.test(t) && /An item ran out/.test(t) && /We refund the client in full/.test(t) && /cancellation rate/.test(t) && !/Se acabó|Le devolvemos|CANCELAR PEDIDO/.test(t), 'en inglés la hoja sale sin español');
    await sinScroll(me, 'la hoja en inglés'); await capEn(me, 'pcx-07-hoja-cancelar-ingles-telefono', /CANCEL ORDER/);
    await clic(boton(me, /^No, go back$/));

    // ═════════ 2 · Lo que no se puede ═════════
    console.log('2 · Estados y permisos');
    const Pp = await pedido(CLI.id, { sinDrive: true, pagado: false });
    t = await detalle(m, Pp.num, /Rechazar/);
    ok(!(await vis(boton(m, /^Cancelar pedido$/))), 'pendiente: sin «Cancelar pedido» (eso es «Rechazar»)');
    const Pw = await pedido(CLI.id, { sinDrive: true, stage: 'on_the_way' });
    await detalle(m, Pw.num, /Entregado/);
    ok(!(await vis(boton(m, /^Cancelar pedido$/))), 'en camino: sin «Cancelar pedido»');
    const Pz = await pedido(CLI.id, { sinDrive: true }); await q(`update operations set status = 'done', done_at = now() where id = $1::bigint`, [Pz.op]).catch(async () => q(`update operations set status = 'done' where id = $1::bigint`, [Pz.op]));
    await detalle(m, Pz.num);
    ok(!(await vis(boton(m, /^Cancelar pedido$/))), 'entregado: sin «Cancelar pedido»');
    // El servidor decide: la hoja abierta y el pedido sale en camino (o se entrega) mientras tanto → se niega y nada cambia.
    for (const [que, cambio, re] of [['en camino', `update operations set stage = 'on_the_way' where id = $1::bigint`, /va en camino/], ['entregado', `update operations set status = 'done' where id = $1::bigint`, /ya se entregó/]]) {
      const Px = await pedido(CLI.id, { sinDrive: true });
      await detalle(m, Px.num, /Cancelar pedido/); await abrirHoja(m); await clic(m.getByText('Cierre imprevisto', { exact: true }));
      await q(cambio, [Px.op]);
      await confirmar(m);
      ok(await hay(m, re), `con la hoja abierta y el pedido ${que}: el servidor se niega y lo dice`);
      h = huella(Px);
      ok(!h.op.startsWith('cancelled') && h.fila === 0 && h.dev === '0|0', `…y nada cambió (${h.op} · fila ${h.fila} · ${h.dev})`);
    }
    // Permisos: «Hoy y pedidos» sin «Cobros» no ve el botón; con «Cobros» sí y cancela; si se lo quitan con la hoja abierta, el servidor se niega.
    const o1 = await b.newContext(M); await lang(o1, 'es'); const m1 = await o1.newPage(); watch(m1, 'eq-ord'); await entrar(m1, EQ1.tel.slice(2));
    const Pq = await pedido(CLI.id, { sinDrive: true });
    await detalle(m1, Pq.num);
    ok(!(await vis(boton(m1, /^Cancelar pedido$/))), '«Hoy y pedidos» sin «Cobros»: no ve «Cancelar pedido»');
    await capLarga(m1, 'pcx-08-equipo-sin-cobros-sin-boton-telefono');
    const o2 = await b.newContext(M); await lang(o2, 'es'); const m2 = await o2.newPage(); watch(m2, 'eq-pay'); await entrar(m2, EQ2.tel.slice(2));
    await detalle(m2, Pq.num, /Cancelar pedido/);
    ok(!!(await vis(boton(m2, /^Cancelar pedido$/))), '«Hoy y pedidos» + «Cobros»: ve «Cancelar pedido»');
    await abrirHoja(m2); await clic(m2.getByText('La cocina no da abasto', { exact: true }));
    sql(`update business_members set panel_access = '{ord}' where business_id = '${BIZ}' and user_id = '${EQ2.id}'`);
    await confirmar(m2);
    ok(await hay(m2, /Cobros/), 'le quitan «Cobros» con la hoja abierta: el servidor se niega');
    h = huella(Pq); ok(!h.op.startsWith('cancelled') && h.fila === 0, `…y nada cambió (${h.op})`);
    sql(`update business_members set panel_access = '{ord,pay}' where business_id = '${BIZ}' and user_id = '${EQ2.id}'`);
    await detalle(m2, Pq.num, /Cancelar pedido/); await abrirHoja(m2); await clic(m2.getByText('La cocina no da abasto', { exact: true })); await confirmar(m2);
    ok(await cancelado(Pq), 'con «Cobros» devuelta, el miembro cancela');
    ok(sql(`select actor_id from order_business_cancellations where operation_id = ${Pq.op}`) === EQ2.id, '…y la fila dice quién (el miembro, no el dueño)');

    // ═════════ 3 · Dos toques ═════════
    console.log('3 · Dos toques a la vez');
    const P2 = await pedido(CLI.id, { sinDrive: true });
    await detalle(m, P2.num, /Cancelar pedido/); await detalle(d, P2.num, /Cancelar pedido/);
    await abrirHoja(m); await abrirHoja(d);
    await clic(m.getByText('Se acabó un producto', { exact: true })); await clic(d.getByText('Se acabó un producto', { exact: true }));
    await Promise.all([confirmar(m), confirmar(d)]);
    ok(await cancelado(P2), 'dos pantallas a la vez: se cancela');
    await dormir(1500);
    h = huella(P2);
    ok(h.fila === 1 && h.dev === `1|${P2.total}` && h.aviso === 1, `UNA fila, UNA devolución completa y UN aviso (fila ${h.fila} · ${h.dev} · avisos ${h.aviso})`);
    ok(sql(`select count(*) from audit_entries where action = 'pedido.cancelar_aceptado' and target_id = '${P2.op}'`) === '1' && sql(`select count(*) from operation_events where operation_id = ${P2.op} and kind = 'cancelled'`) === '1', 'una auditoría y un rastro');

    // ═════════ 4 · Repartidor propio ═════════
    console.log('4 · Repartidor propio');
    const Pr = await pedido(CLI.id, { sinDrive: true }); await q(`update operations set driver_id = $2::bigint where id = $1::bigint`, [Pr.op, REPD]);
    t = await detalle(m, Pr.num, /Cancelar pedido/); await abrirHoja(m);
    ok(/Ramon Rep deja de verlo en su app y recibe el aviso/.test(await cuerpo(m)), 'la hoja dice que el repartidor deja de verlo y recibe el aviso');
    await clic(m.getByText('No hay quien lo entregue', { exact: true })); await confirmar(m);
    ok(await cancelado(Pr), 'con repartidor asignado sin recoger: se cancela');
    ok(await espera(() => sql(`select count(*) from notifications where tpl = 'drv_ord_cx' and user_id = '${REP.id}' and ref_id = '${Pr.num}'`) === '1'), 'el repartidor recibe drv_ord_cx');
    ok(sql(`select had_driver::text from order_business_cancellations where operation_id = ${Pr.op}`) === 'true', 'la fila anota que tenía repartidor');
    const Po = await pedido(CLI.id, { sinDrive: true });
    await q(`insert into delivery_offers (operation_id, business_id, city_id, driver_id, status, expires_at, created_by) values ($1::bigint, $2, $3, $4::bigint, 'open', now() + interval '2 minutes', $5::uuid)`, [Po.op, BIZ, CIU, REPD, DU]);
    await detalle(m, Po.num, /Cancelar pedido/); await abrirHoja(m); await clic(m.getByText('Cierre imprevisto', { exact: true })); await confirmar(m);
    ok(await cancelado(Po), 'con una oferta abierta: se cancela');
    ok(sql(`select string_agg(status, ',') from delivery_offers where operation_id = ${Po.op}`) === 'cancelled', 'la oferta abierta queda cerrada');
    const Pk = await pedido(CLI.id, { sinDrive: true }); await q(`update operations set driver_id = $2::bigint where id = $1::bigint`, [Pk.op, REPD]);
    await q(`insert into delivery_codes (operation_id, city_id, cliente, recogida, recogido_at) values ($1::bigint, $2, '1234', '5678', now()) on conflict (operation_id) do update set recogido_at = now()`, [Pk.op, CIU]);
    await detalle(m, Pk.num);
    ok(!(await vis(boton(m, /^Cancelar pedido$/))), 'ya recogido por el repartidor: sin «Cancelar pedido»');

    // ═════════ 5 · DoorDash vivo ═════════
    console.log('5 · DoorDash vivo');
    const Pd = await pedido(CLI.id); await entrega(Pd, 'created');
    await detalle(m2, Pd.num, /LO LLEVA DOORDASH/);
    ok(!(await vis(boton(m2, /^Cancelar pedido$/))), 'con DoorDash vivo, quien tiene «Cobros» sin ser el dueño no ve «Cancelar pedido»');
    t = await detalle(m, Pd.num, /Cancelar pedido/); await abrirHoja(m);
    ok(/Cancelamos también el viaje de DoorDash/.test(await cuerpo(m)), 'la hoja dice que cancela también el viaje de DoorDash y quién paga');
    await capLarga(m, 'pcx-09-hoja-cancelar-doordash-telefono');
    await clic(m.getByText('No hay quien lo entregue', { exact: true })); await confirmar(m);
    ok(await cancelado(Pd), 'DoorDash antes del Dasher: el pedido se cancela');
    await dormir(800);
    h = huella(Pd);
    const kd = sql(`select closing || '|' || order_cancelled::text from drive_closures where operation_id = ${Pd.op}`);
    ok(sql(`select status from drive_deliveries where operation_id = ${Pd.op}`) === 'cancelled' && kd === 'business_cancel|true', `el viaje cancelado y el cierre «cancela_negocio» que cancela el pedido (${kd})`);
    ok(h.dev.split('|')[0] === '1' && Number(h.dev.split('|')[1]) === Pd.total && h.pago.startsWith('refunded|'), `UNA devolución completa (la del cierre; nunca dos: BW) (${h.dev} de ${Pd.total})`);
    ok(sql(`select had_drive::text from order_business_cancellations where operation_id = ${Pd.op}`) === 'true' && sql(`select count(*) from audit_entries where action = 'drive.cancelar_negocio' and target_id = '${Pd.op}' and after->>'cancelaPedido' = 'true'`) === '1', 'la fila anota DoorDash y la auditoría del viaje dice que canceló el pedido');
    const Pdd = await pedido(CLI.id); await entrega(Pdd, 'confirmed');
    await detalle(m, Pdd.num, /Cancelar pedido/); await abrirHoja(m); await clic(m.getByText('Cierre imprevisto', { exact: true })); await confirmar(m);
    ok(await hay(m, /soporte/i), 'con Dasher asignado: pasa a soporte y lo dice');
    await dormir(800);
    h = huella(Pdd);
    ok(h.op.startsWith('confirmed|') && h.fila === 0 && sql(`select (support_at is not null)::text from drive_deliveries where operation_id = ${Pdd.op}`) === 'true', `…y el pedido sigue (${h.op}), sin fila, la entrega en soporte`);

    // ═════════ 6 · Super Admin ═════════
    console.log('6 · Super Admin');
    const ta = sql(`select aceptados || '|' || cancelados || '|' || tasa from tasa_cancelacion_negocio('${BIZ}', 30)`).split('|');
    ok(Number(ta[1]) >= 8, `la tasa de la base cuenta las cancelaciones (${ta.join(' · ')})`);
    const oa = await b.newContext(D); await lang(oa, 'es'); const a = await oa.newPage(); watch(a, 'admin'); await entrar(a, ADM.tel.slice(2));
    await a.goto(B + `/admin/negocios/${BIZ}?tab=oper`); await hay(a, /CANCELACIONES DEL NEGOCIO/);
    t = await cuerpo(a);
    ok(/CANCELACIONES DEL NEGOCIO · 30 D/.test(t) && t.includes(`${Number(ta[2])} %`) && t.includes(`de ${ta[0]} aceptados`), `360° › Operación: la tasa (${Number(ta[2])} %) y cuántos de cuántos, como la base`);
    ok(/Se acabó un producto/.test(t) && /Se fue la luz en la cocina/.test(t) && /Cierre imprevisto/.test(t), 'cada cancelación con su motivo (también el texto de «otro»)');
    await sinScroll(a, '360° en la computadora'); await capEn(a, 'pcx-10-admin-360-tasa-escritorio', /CANCELACIONES DEL NEGOCIO/);
    const ta2 = await b.newContext(M); await lang(ta2, 'es'); const at = await ta2.newPage(); watch(at, 'admin-tel'); await entrar(at, ADM.tel.slice(2));
    await at.goto(B + `/admin/negocios/${BIZ}?tab=oper`); await hay(at, /CANCELACIONES DEL NEGOCIO/);
    await sinScroll(at, '360° en el teléfono'); await capEn(at, 'pcx-11-admin-360-tasa-telefono', /CANCELACIONES DEL NEGOCIO/);
    await a.goto(B + '/admin/negocios?vista=cx'); await hay(a, /Sabor Dominicano/);
    t = await cuerpo(a);
    ok(/Cancelaciones/.test(t) && /Sabor Dominicano/.test(t) && t.includes(`${Number(ta[2])} %`) && t.includes(`${ta[1]} de ${ta[0]} aceptados`), 'Negocios › Cancelaciones: el negocio con su tasa y «N de M» de la MISMA ventana');
    await capEn(a, 'pcx-12-admin-lista-cancelaciones-escritorio', /Sabor Dominicano/);
    await at.goto(B + '/admin/negocios?vista=cx'); await hay(at, /Sabor Dominicano/);
    await sinScroll(at, 'la lista en el teléfono'); await capEn(at, 'pcx-13-admin-lista-cancelaciones-telefono', /Sabor Dominicano/);
    await lang(oa, 'en'); await a.goto(B + `/admin/negocios/${BIZ}?tab=oper`); await hay(a, /BUSINESS CANCELLATIONS/);
    t = await cuerpo(a);
    ok(/BUSINESS CANCELLATIONS · 30 D/.test(t) && /An item ran out/.test(t) && !/CANCELACIONES DEL NEGOCIO|Se acabó un producto/.test(t), 'en inglés el 360° sale sin español');

    // ═════════ 7 · BZ · el aviso en el panel y el rojo del Super Admin (umbral 3 %, aviso con ≥ 2 cancelados) ═════════
    // Un negocio propio de la corrida (la tasa del de siempre ya trae las cancelaciones de arriba): la base es solo inserción, así que cada paso agrega.
    console.log('7 · BZ · aviso de la tasa de cancelaciones');
    const BZ = `bz${RUN}`, PZ = `/panel/${BZ}/hoy`;
    const SOLO = persona('5705556', 'Ana', 'Pag', 'es'), ORD = persona('5705556', 'Omar', 'Ord', 'es');
    sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address, owner_user_id) values ('${BZ}', '${CIU}', 'NEG-FOOD', 'Cocina Aviso ${RUN}', 'active', '{pedidos}', '+15705550142', '12 N Wyoming St, Hazleton PA 18201', '${DU}')`);
    sql(`insert into business_members (business_id, user_id, kind, display_name, status, show_on_page, panel_access) values ('${BZ}', '${DU}', 'owner', 'Dueño Aviso', 'active', false, '{all}'), ('${BZ}', '${ORD.id}', 'staff', 'Omar Pedidos', 'active', false, '{ord}'), ('${BZ}', '${SOLO.id}', 'staff', 'Ana Pagina', 'active', false, '{page}')`);
    // n pedidos aceptados del negocio (en los últimos días) y, de ellos, k cancelados por el negocio (con su fila de la tasa).
    let seq = 0;
    const aceptados = (n, k) => { for (let i = 0; i < n; i++) { const cx = i < k, num = String(2e11 + Number(RUN.replace(/\D/g, '1') || 1) * 1000 + (++seq));
      const id = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, sent_at, cancelled_by, cancel_reason)
                      values ('${num}-${seq}', 'order', '${CIU}', '${BZ}', '${CLI.id}', '${cx ? 'cancelled' : 'done'}', null, 'pickup', 1000, 60, 1060, 'app', '${crypto.randomUUID()}', true, now() - interval '2 days', now() - interval '2 days',
                              ${cx ? "'business', 'agotado'" : 'null, null'}) returning id`);
      if (cx) sql(`insert into order_business_cancellations (operation_id, business_id, city_id, reason, stage, actor_id) values (${id}, '${BZ}', '${CIU}', 'agotado', 'accepted', '${DU}')`); } };
    const tasaBz = () => sql(`select aceptados || '|' || cancelados || '|' || tasa from tasa_cancelacion_negocio('${BZ}', 30)`).split('|').map(Number);
    const aviso = (pg) => pg.getByText(/Cancelaste \d+ de \d+ pedidos aceptados|You cancelled \d+ of \d+ accepted orders/);
    const verAviso = async (pg, ruta) => { await pg.goto(B + ruta); await hay(pg, /ESPERAN TU RESPUESTA|AWAITING YOU/); await dormir(500); return !!(await vis(aviso(pg))); };

    // (a) Un solo cancelado (10 %): la tasa pasa del 3 % pero NO se avisa (poco volumen).
    aceptados(10, 1);
    ok(tasaBz().join('|') === '10|1|10', `base: 1 de 10 (${tasaBz().join('|')})`);
    ok(!(await verAviso(m, PZ)), 'un solo cancelado (10 %): el panel NO avisa, aunque pase del 3 %');
    // (b) Dos cancelados: avisa, con la cuenta de la base.
    aceptados(1, 1);
    const tb = tasaBz();
    ok(tb[0] === 11 && tb[1] === 2 && tb[2] >= 3, `base: 2 de 11, en rojo (${tb.join('|')})`);
    ok(await verAviso(m, PZ), 'dos cancelados y tasa ≥ 3 %: el panel avisa');
    t = await cuerpo(m);
    ok(/Cancelaste 2 de 11 pedidos aceptados en los últimos 30 días \(18,2 %|\(18\.2 %\)/.test(t) && /To’Latino lo revisa cuando pasa del 3 %: cancela solo si no queda otra/.test(t), 'el aviso dice cuántos de cuántos, la tasa y qué pasa (texto sobrio)');
    ok(!!(await vis(m.getByRole('button', { name: /^Cómo funciona$/ }))) || !!(await vis(m.getByText('Cómo funciona', { exact: true }))), 'el aviso lleva «Cómo funciona» (la ayuda)');
    ok(!/pausad|pausó/i.test(t.split('Cancelaste')[1]?.slice(0, 260) ?? ''), 'no se pausa nada: es solo un aviso');
    await sinScroll(m, 'el aviso en el teléfono'); await capEn(m, 'pcx-14-bz-aviso-panel-telefono', /Cancelaste 2 de 11/);
    ok(await verAviso(d, PZ), 'computadora: también avisa'); await sinScroll(d, 'el aviso en la computadora'); await capEn(d, 'pcx-15-bz-aviso-panel-escritorio', /Cancelaste 2 de 11/);
    // Permisos: «Hoy y pedidos» lo ve; quien solo tiene «Tu página» no.
    const oz2 = await b.newContext(M); await lang(oz2, 'es'); const mo = await oz2.newPage(); watch(mo, 'ord'); await entrar(mo, ORD.tel.slice(2));
    ok(await verAviso(mo, PZ), 'un miembro con «Hoy y pedidos» lo ve');
    const oz3 = await b.newContext(M); await lang(oz3, 'es'); const ms = await oz3.newPage(); watch(ms, 'solo-pagina'); await entrar(ms, SOLO.tel.slice(2));
    await ms.goto(B + PZ); await dormir(2500); t = await cuerpo(ms);
    ok(!/Cancelaste \d+ de \d+ pedidos/.test(t), 'quien solo tiene «Tu página» (sin «Hoy y pedidos») no lo ve');
    // EN.
    await lang(o, 'en'); await m.goto(B + PZ); await hay(m, /AWAITING YOU/); await dormir(500); t = await cuerpo(m);
    ok(/You cancelled 2 of 11 accepted orders in the last 30 days \(18\.2 %\)\. To’Latino reviews it when it goes over 3 %: cancel only if there is no other way/.test(t) && !/Cancelaste 2 de 11/.test(t), 'en inglés el aviso sale sin español');
    await capEn(m, 'pcx-16-bz-aviso-panel-telefono-en', /You cancelled 2 of 11/); await lang(o, 'es');
    // Super Admin: la tasa en rojo (360° › Operación). (La página del admin quedó en inglés al cerrar 6.)
    await lang(oa, 'es');
    await a.goto(B + `/admin/negocios/${BZ}?tab=oper`); await hay(a, /CANCELACIONES DEL NEGOCIO/);
    t = await cuerpo(a);
    ok(/en rojo desde 3 %/.test(t) && (await a.evaluate(() => [...document.querySelectorAll('span')].some((e) => e.textContent === 'TASA' && getComputedStyle(e.parentElement).backgroundColor !== 'rgb(255, 255, 255)'))), 'Super Admin 360°: la tasa sale en rojo («en rojo desde 3 %»)');
    await capEn(a, 'pcx-17-bz-admin-tasa-roja-escritorio', /CANCELACIONES DEL NEGOCIO/);
    // (c) Mucho volumen: 2 de 100 (2 %): bajo el 3 %, sin aviso y sin rojo.
    aceptados(89, 0);
    const tc = tasaBz();
    ok(tc[0] === 100 && tc[1] === 2 && tc[2] === 2, `base: 2 de 100 = 2 % (${tc.join('|')})`);
    await lang(o, 'es'); ok(!(await verAviso(m, PZ)), 'dos cancelados pero la tasa bajo el 3 % (2 %): el panel NO avisa');
    await capEn(m, 'pcx-18-bz-sin-aviso-bajo-umbral-telefono', /ESPERAN TU RESPUESTA/);
    await a.goto(B + `/admin/negocios/${BZ}?tab=oper`); await hay(a, /CANCELACIONES DEL NEGOCIO/); t = await cuerpo(a);
    ok(/2 %/.test(t) && !/en rojo desde 3 %/.test(t), 'Super Admin 360°: 2 % no sale en rojo');
    // (d) En el umbral exacto (3 de 101 = 3,0 %): avisa («desde 3 %», incluido).
    aceptados(1, 1);
    const td = tasaBz();
    ok(td[1] === 3 && td[2] === 3, `base: 3 de ${td[0]} = 3 % (${td.join('|')})`);
    ok(await verAviso(m, PZ), 'en el umbral (3 %): el panel avisa («desde 3 %» incluye el 3)');
    // La lista va por páginas: el negocio de esta corrida puede salir en cualquiera; se busca por su nombre pasando a la siguiente.
    await a.goto(B + '/admin/negocios?vista=cx'); await a.getByText(/^Cancelaciones/i).first().waitFor();
    for (let i = 0; i < 12 && !(await hay(a, new RegExp(`Cocina Aviso ${RUN}`), 8)); i++) { const sig = a.getByRole('button', { name: '→', exact: true }); if (!(await sig.count())) break; const antes = a.url(); await sig.click(); await a.waitForURL((u) => u.href !== antes); }
    t = await cuerpo(a);
    ok(new RegExp(`Cocina Aviso ${RUN}`).test(t), 'Super Admin › Cancelaciones lista el negocio con su tasa en el umbral');
  } finally {
    try {
      sql(`update feature_flags set enabled = ${f0[0]}, scope = '${f0[1]}', cities = '${f0[2]}' where key = 'reparto.drive'`);
      if (quien0) sql(`update delivery_settings set who = '${quien0}' where business_id = '${BIZ}'`);
      sql(`update business_members set status = 'removed' where business_id = '${BIZ}' and user_id in ('${EQ1.id}', '${EQ2.id}')`);
      sql(`update delivery_drivers set status = 'removed', online = false where id = ${REPD}`);
      sql(`update staff_members set status = 'removed' where user_id = '${ADM.id}'`);
      await configLista().catch(() => {});
    } catch (e) { console.log('  (restaurar) ' + e.message); }
    await quitarDoorDash(DU);
    await b.close();
  }
  ok(err.length === 0, 'sin errores de página' + (err.length ? ': ' + err.join(' | ') : ''));
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${Math.round((Date.now() - t0) / 1000)} s`);
  await db.end().catch(() => {});
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗ ' + e.stack); process.exit(1); });
