// 9dd-4 (12 dic; BN, BP, BQ; plan docs/diseno/plan/doordash-drive.md §5 y §9) · Lo que DoorDash Drive NO lleva, de punta a punta, sobre lo servido y con los
// archivos reales:
//   1. LA decisión en la base (0424 › drive_prohibido): la familia del negocio en la lista de su ciudad (de fábrica Comida y Mercados, nunca licorería,
//      cerveza y vino, tabaquería ni vape), un artículo marcado por el negocio, un artículo de 21+ (BQ: hoy nunca, sin interruptor), el valor y la
//      distancia máximos de la ciudad. Los artículos de OTRO negocio no cuentan. La base no deja crear la entrega de un pedido prohibido
//      (drive_deliveries_prohibidos) ni encender DoorDash a un negocio fuera de la lista (business_drive_rules_categoria). Las cocinas de casa no son motivo.
//   2. El despacho (drive-despacho y drive-proveedor reales contra el simulador de la API de DoorDash, como dlv9dd3; nunca TOLATINO_DRIVE_SIMULADOR):
//      un pedido permitido se cotiza; uno con un artículo marcado, con más valor o más lejos que el máximo NO llega a DoorDash (ninguna cotización), vuelve
//      al panel con su motivo ES/EN; y uno que ya estaba pidiendo cuando el negocio marcó el artículo, el barrido lo rechaza sin cotizar.
//   3. Panel › Lo que vendes: el dueño marca un artículo «Alcohol» (¿DOORDASH LO PUEDE LLEVAR?), queda en la base y la lista dice «NO VA CON DOORDASH».
//      2b. Lo ya cobrado: el pedido con reparto congelado se mide con SUS límites aunque la ciudad los baje después; al sacarlo por un artículo marcado
//      no queda nada de DoorDash (ni libro ni recobro) y el envío que pagó va con el pedido.
//   4. Checkout: el negocio que reparte él mismo («Si mi equipo no puede», con o sin repartidores) sigue con su envío, sin DoorDash y sin aviso; solo con
//      «Siempre» y ninguna forma propia de entregar, «Este pedido lleva … (alcohol): solo para recoger» con «Cambiar a recoger», y la oferta del servidor
//      (ofertaDriveCliente) dice lo mismo. Panel › Pedidos dice por qué DoorDash no lo lleva.
//      4b. Lo mismo por crearPedido y crearPedidoMercado reales: con el artículo marcado sale sin Drive y con el envío del negocio; sin forma propia, rechazo.
//   5. Super Admin › Repartidores › DoorDash: «QUIÉN PUEDE USAR DOORDASH» por ciudad; abrir Tiendas pide motivo, deja versión nueva, auditoría e historial,
//      y entonces una tienda sí enciende DoorDash. Al final la lista vuelve a la de antes (otra versión, con su motivo).
// Teléfono (iPhone 13) y escritorio (1440×900): capturas en $PRUEBAS_CAPTURAS (o <salida>/cap). Precondiciones propias (corre dos veces seguidas): sus negocios
// de prueba, su artículo «Cerveza Presidente» en Sabor Dominicano (se retira al final), su cliente y su tarjeta; enciende «reparto.drive» en hzl y deja todo
// como estaba (el repartidor del negocio, la entrega del negocio, la lista de la ciudad). Guardián driveNoLlevaProhibidos; al revés alrevesDriveProhibidos.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const { cargar } = require('../lib/ts-servidor.cjs');
const SIMPROV = require('../../scripts/proveedores-sim/sim.cjs');
const { entrarComo, telLibre, tarjeta, direccion, abiertoTodoElDia, sql } = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const crypto = require('crypto'), fs = require('fs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

const B = ENT.B, BIZ = 'sabor-dominicano', P = '/panel/' + BIZ, CIU = 'hzl', DUENO = '5705550133', ADM = '5705550199', TIENDA = 'boutique-yaritza', LICOR = 'licores-la-cumbre';
const CAP = process.env.PRUEBAS_CAPTURAS || ENT.OUT;
fs.mkdirSync(CAP, { recursive: true });
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(3).toString('hex');
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) { await hidratado(x); return x.click(); } await dormir(250); } throw new Error('no visible: ' + l); };
const hay = async (p, re, veces = 60) => { for (let i = 0; i < veces; i++) { if (await vis(p.getByText(re))) return true; await dormir(250); } return false; };
const cuerpo = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const TEL = { ...devices['iPhone 13'] }, ESC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const shot = (p, nom) => p.screenshot({ path: `${CAP}/${nom}.png`, fullPage: true });
const capEn = async (p, nom, re) => { const x = await vis(p.getByText(re)); if (x) await x.evaluate((e) => e.scrollIntoView({ block: 'center' })); await dormir(300); await p.screenshot({ path: `${CAP}/${nom}.png` }); };
const sinScroll = async (p, m) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sin scroll de lado · ' + m);

// ── DoorDash como en dlv9dd3: el simulador de la API (aquí) y las llaves del sandbox en el proceso (ts-servidor lee las llaves del entorno) ──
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
const avisos = { avisar: async () => true, avisarMuchos: async () => undefined, avisarNegocio: async () => true, avisarPedido: async () => undefined, avisarEntregado: async () => undefined };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: PAS }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {} });
const auditados = [];
const DR = cargar('apps/web/lib/drive-dinero.ts', { './db': D, './cobros': cobros, './dinero-alertas': alertas, './pagos/pasarela': { pasarela: PAS }, './admin': { auditar: async (_c, a) => { auditados.push(a); } } });
const K = cargar('apps/web/lib/drive-dinero-calculo.ts');
const TOP = cargar('apps/web/lib/topes.ts', { './db': D, './cifrado': { huella: (s) => crypto.createHash('sha256').update(String(s)).digest('hex') } });
const DP = cargar('apps/web/lib/drive-proveedor.ts', { './db': D, './topes': TOP, './entorno': { ENTORNO: 'pruebas' } });
const DD = cargar('apps/web/lib/drive-despacho.ts', { './zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }), './pedido-sin-cobro': require('../lib/sin-cobro-real.cjs')(D, PAS), './db': D, './drive-dinero': DR, './drive-dinero-calculo': K, './drive-proveedor': DP, './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'),
  './avisos': avisos, './cobros': cobros, './mercado': { entregadoPorDoorDash: async () => false }, './correo/recibos': { reciboPedido: async () => undefined } });
// crearPedido (lib/pedir.ts) y crearPedidoMercado (lib/mercado.ts) reales, con esta base, el despacho de arriba y la pasarela del sandbox (como sqldin9b-mercado).
function cargarPedidos() {
  const valores = async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await q1(`select cfg_int($1) as v`, [k])).v); return o; };
  const config = { valores, valor: async (k) => (await valores(k))[k], cfgSql: (k) => `cfg_int('${k}')` };
  const DE = cargar('apps/web/lib/dias-especiales.ts'), MV = cargar('apps/web/lib/menu-ventas.ts'), VP = cargar('apps/web/lib/visible-publico.ts');
  const MENU = cargar('apps/web/lib/menu.ts', { './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }), './db': D, './menu-ventas': MV });
  const MARG = cargar('apps/web/lib/margenes.ts', { './db': D, './admin': { auditar: async () => undefined }, './pagos/pasarela': { pasarela: PAS } });
  const VER = { bancoPide: () => null, pideVerificar: () => null };
  const PEDIR = cargar('apps/web/lib/pedir.ts', { './tope-franja': { franjasHoy: async () => null, franjaPara: async () => null, errorFranja: () => null }, './pagos/carteras': {}, './combos': { leerCombos: async () => ({}) }, './recibe-otra': { leerRecibe: () => ({ ok: true, v: null }), errorRecibe: () => null }, './guardia-retencion': cargar('apps/web/lib/guardia-retencion.ts', { './db': D, './cobros': cobros, './dinero-alertas': alertas }), './alergia-pedido': { leerPeticion: () => ({ ok: true, peticion: null }), errorAlergia: () => null }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './encargos': { errorEncargo: () => null }, './apertura': { errorApertura: () => null }, './camion': { errorCamion: () => null }, './encargos-comun': {}, './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './punto': cargar('apps/web/lib/punto.ts'), './alcohol-venta': cargar('apps/web/lib/alcohol-venta.ts', { './db': D, './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'), './alcohol-edad': { declararEdad: async () => ({ ok: false, error: 'sin-edad' }) } }), './dias-especiales': DE, './menu-ventas': MV, './visible-publico': VP, './platos-guardados': {}, './config': config, './db': D, './menu': MENU,
    './pedidos': { vencer: async () => undefined }, './cobros': cobros, './cupon-seguidores': cargar('apps/web/lib/cupon-seguidores.ts', { './db': D }), '@/lib/dos-idiomas': cargar('apps/web/lib/dos-idiomas.ts'), './margenes': MARG,
    './pedido-cancelar-comun': cargar('apps/web/lib/pedido-cancelar-comun.ts', { './apartado-soltar-comun': cargar('apps/web/lib/apartado-soltar-comun.ts'), './pedido-tarde-comun': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/pedido-tarde-comun.ts'), './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts') }), './drive-dinero': DR, './drive-dinero-calculo': K, './drive-despacho': DD, './pagos/verificacion': VER, './avisos': avisos });
  const MER = require('../lib/merc-visto.cjs')(cargar('apps/web/lib/mercado.ts', { './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './merc-opciones': cargar('apps/web/lib/merc-opciones.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './alcohol-venta': cargar('apps/web/lib/alcohol-venta.ts', { './db': D, './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'), './alcohol-edad': { declararEdad: async () => ({ ok: false, error: 'sin-edad' }) } }), './dias-especiales': DE, './cobros': cobros, './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './db': D, './menu': MENU,
    './pagos/pasarela': { pasarela: PAS }, './pagos/verificacion': VER, './pedir': PEDIR, './avisos': avisos, './dinero-alertas': alertas, './margenes': MARG,
    './drive-dinero': DR, './drive-dinero-calculo': K, './drive-despacho': DD }));
  return { PEDIR, MER };
}

let SIM = null;
const cotizaciones = () => SIM.registro.filter((r) => r.prov === 'doordash' && r.metodo === 'POST' && r.ruta === '/drive/v2/quotes').length;
const SUB = 2119, TAX = 127, TIP = 300, PM = 'pm_sim_visa_4242';
const COLS = () => sql(`select string_agg(quote_ident(column_name), ', ' order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = 'items' and column_name not in ('id', 'business_id', 'name', 'restricted', 'age_min') and is_generated = 'NEVER' and identity_generation is null`);
// Un artículo nuevo del negocio, copiado de uno que existe (sus columnas, su sección), con su nombre: no se depende de la semilla para lo que se marca.
const copiar = (src, biz, es, en, precio) => sql(`insert into items (business_id, name, restricted, age_min, ${COLS()}) select '${biz}', '{"es": "${es}", "en": "${en}"}'::jsonb, null, 0, ${COLS()} from items where id = ${src} returning id`).split('\n')[0];
async function negocio(suf, o = {}) {
  const id = `d9dd4-${RUN}-${suf}`;
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address) values ($1, $2, $3, $4, 'active', '{pedidos}', '+15705550142', '12 N Wyoming St, Hazleton PA 18201')`, [id, CIU, o.cat ?? 'NEG-FOOD', `Prueba dd4 ${suf} ${RUN}`]);
  const acct = `acct_sim_dd4${RUN}${suf}`.replace(/[^A-Za-z0-9_]/g, '');
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, acct]);
  await q(`insert into delivery_settings (business_id) values ($1) on conflict (business_id) do nothing`, [id]);
  return { id, acct, city: CIU };
}
// El pedido como lo deja pedir.ts con Drive (tarjeta, reparto congelado, retenido y cobrado), con SUS líneas, su subtotal y sus millas.
async function pedido(Bz, u, o = {}) {
  const sub = o.sub ?? SUB, mi = o.mi ?? 1.2;
  const v = await q1(`select v.regla_id::text as regla, (margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1, true)).* from margen_vigente($2) v`, [sub, Bz.city]);
  const R = await DR.reglaDriveDe(db, Bz.id, Bz.city);
  const envio = R ? K.cargoDrive(R, sub) : 300, total = sub + TAX + envio + TIP + v.servicio + v.pequeno, num = String(1e11 + crypto.randomInt(0, 8e11));
  const op = await enTx(async (c) => {
    const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test,
                                 delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id, details, confirmed_at)
                               values ($1, 'order', $2, $3, $4, 'confirmed', 'accepted', 'delivery', $5, $6, $7, 'app', $8, true, $9, $10, 0, $11, $12, $13::bigint, $14::jsonb, now()) returning id::text`,
      [num, Bz.city, Bz.id, u, sub, TAX, total, crypto.randomUUID(), envio, TIP, v.servicio, v.pequeno, v.regla, JSON.stringify({ to: { label: 'Casa', street: '450 Alter St', apt: null, zip: '18201', mi, addressId: null }, drop: { drop: 'mano', at: [], note: null } })])).rows[0].id;
    if (R && o.sinDrive !== true) await DR.congelarDrive(c, id, R);
    for (const it of o.items ?? []) await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct) values ($1, $2, '{"es":"x","en":"x"}', 1, 100, 100, 0)`, [id, it]);
    return id;
  });
  const ret = await D.tx((c) => cobros.retenerPedido({ negocio: Bz.id, cuenta: Bz.acct, clave: crypto.randomUUID(), total, subtotal: sub, pm: PM, userId: u, numero: num, regla: v.regla, cargos: v.servicio + v.pequeno }, c));
  if (!ret.ok) throw new Error('retener: ' + ret.codigo);
  await D.tx((c) => cobros.registrarRetencion(c, { opId: op, userId: u, negocio: Bz.id, city: Bz.city, total, comision: ret.comision, servicio: ret.servicio, r: ret, pm: PM }));
  const cob = await cobros.cobrarOperacion(op);
  if (!cob?.ok) throw new Error('cobrar');
  return { op, num };
}
const entregas = async (op) => q(`select id::text, status, external_delivery_id as ext, cancel_reason as motivo from drive_deliveries where operation_id = $1::bigint order by drive_deliveries.id`, [op]);
const proh = async (biz, sub, mi, items) => (await q1(`select drive_prohibido($1, $2, $3, $4::bigint[]) as p`, [biz, sub, mi, items])).p;

(async () => {
  const t0 = Date.now();
  // ── Precondiciones propias (y lo de antes, para dejarlo como estaba) ──
  const flag0 = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive'`);
  const ent0 = await q1(`select delivery, pay_card, auto_accept, who, fee_cents, free_over_cents, min_order_cents from delivery_settings where business_id = $1`, [BIZ]);
  const equipo0 = (await q(`select id::text from delivery_drivers where business_id = $1 and kind = 'fixed' and status = 'active' and user_id is not null`, [BIZ])).map((r) => r.id);
  const L0 = await DR.limitesDrive(db, CIU), C0 = await DR.categoriasDrive(db, CIU);
  const SA = { id: null, puede: () => true, ciudadesRol: [] };
  sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${BIZ}', 'acct_sim_${BIZ}', 'enabled', true, true, true)
       on conflict (business_id) do update set status = 'enabled', charges_enabled = true, payouts_enabled = true, simulated = true, payouts_paused = false`);
  const volverHoras = abiertoTodoElDia(BIZ);
  sql(`update menu_settings set pause_until = null where business_id = '${BIZ}'`);
  const TRES = sql(`select id from items where business_id = '${BIZ}' and name->>'es' = 'Tres leches' and removed_at is null limit 1`);
  const FLAN = sql(`select id from items where business_id = '${BIZ}' and name->>'es' = 'Flan de leche' and removed_at is null limit 1`);
  const CERV = copiar(TRES, BIZ, `Cerveza Presidente ${RUN}`, `Presidente beer ${RUN}`);
  sql(`update items set price_cents = 400, sold_out = false, stock_mode = 'none', stock_left = greatest(stock_left, stock_par), stock_day = null, channels = '{dlv,pick}', status = 'live' where id = ${CERV}`);
  const VEC = telLibre(); let U = null, REG = null;
  const b = await chromium.launch(); const ctxs = [], errs = [];
  let listaPuesta = null;
  SIM = await SIMPROV.iniciar({ doordash: PUERTO });
  SIM.aceptar('doordash', KID, { secreto: SEC, developer: DEV });
  try {
    const nuevo = async (cfg, lang = 'es') => { const c = await b.newContext(cfg); ctxs.push(c); await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]).catch(() => {}); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(p.url().replace(B, '') + ' ' + e.message.slice(0, 60))); return p; };
    const vec = await nuevo(TEL);
    await entrarComo(vec, VEC, { nombre: `Vera${RUN}`, apellido: 'Dd4' }); U = sql(`select id from users where phone = '+1${VEC}'`); SA.id = U;
    direccion(VEC); tarjeta(VEC, '4242');
    sql(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array['hzl']::text[])) where key = 'reparto.drive'`);

    // ── 1 · LA decisión en la base ──
    console.log('1 · drive_prohibido: categoría, artículo marcado, 21+, valor y distancia (0424)');
    const N = await negocio('n'), NT = await negocio('t', { cat: 'NEG-TIENDA' });
    const A1 = copiar(FLAN, N.id, 'Flan', 'Flan'), A2 = copiar(TRES, N.id, 'Ron Brugal', 'Brugal rum'), A3 = copiar(TRES, N.id, 'Tarjeta de regalo $200', '$200 gift card');
    const LICI = sql(`select id from items where business_id = '${LICOR}' and removed_at is null order by items.id limit 1`);
    ok(C0.categorias.includes('NEG-FOOD') && C0.categorias.includes('NEG-MERC') && C0.bloqueadas.includes('NEG-MERC-21') && C0.bloqueadas.includes('NEG-MERC-24'), `la lista de ${CIU}: Comida y Mercados, sin licorería ni vape (${C0.categorias.join(',')} · ${C0.bloqueadas.join(',')})`);
    ok((await proh(N.id, SUB, 2, [A1, A2])) === null, 'un pedido de comida, dentro del valor y la distancia, sin nada marcado: DoorDash lo lleva (null)');
    await q(`update items set restricted = 'alcohol' where id = $1`, [A2]);
    let p = await proh(N.id, SUB, 2, [A1, A2]);
    ok(p && p.motivo === 'articulo' && p.clase === 'alcohol' && p.es === 'Ron Brugal' && p.en === 'Brugal rum', `un artículo marcado «alcohol»: no (${JSON.stringify(p)})`);
    await q(`update items set restricted = null, age_min = 21, in_store_only = true where id = $1`, [A2]);
    p = await proh(N.id, SUB, 2, [A2]);
    ok(p && p.motivo === 'articulo' && p.clase === 'alcohol', 'BQ: un artículo de 21+ sin marcar cuenta como alcohol (hoy nunca por DoorDash, sin interruptor)');
    await q(`update items set age_min = 0, in_store_only = false, restricted = 'alcohol' where id = $1`, [A2]);
    p = await proh(N.id, L0.pedidoMax + 1, 2, [A1]);
    ok(p && p.motivo === 'valor' && p.max === L0.pedidoMax, `más que el valor máximo de la ciudad (${L0.pedidoMax}): no`);
    ok((await proh(N.id, L0.pedidoMax, 2, [A1])) === null, 'justo el máximo: sí');
    p = await proh(N.id, SUB, L0.millasMax + 0.5, [A1]);
    ok(p && p.motivo === 'distancia' && Number(p.max) === L0.millasMax, `más lejos que la distancia máxima (${L0.millasMax} mi): no`);
    ok((await proh(N.id, SUB, 2, [A1, LICI])) === null, 'un artículo de OTRO negocio en la lista no cuenta (se mira contra el negocio del pedido)');
    p = await proh(LICOR, SUB, 2, []);
    ok(p && p.motivo === 'categoria', 'una licorería (Mercados › Licorería): no, por su subcategoría cerrada');
    ok((await proh(NT.id, SUB, 2, [])).motivo === 'categoria', 'una tienda (NEG-TIENDA): no, su familia no está en la lista de la ciudad');
    await q(`update businesses set works_from_home = true where id = $1`, [N.id]);
    ok((await proh(N.id, SUB, 2, [A1])) === null, 'BP: una cocina de casa NO es un prohibido (la gobierna reparto.drive_sin_cocinas_casa)');
    await q(`update businesses set works_from_home = false where id = $1`, [N.id]);
    ok((await pista(() => q(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, business_cap_cents, created_by) values ($1, $2, 'fallback', 'fixed', 300, 800, $3)`, [NT.id, CIU, U]))) === 'drive_categoria_ciudad',
      'la base no deja encender DoorDash a una tienda fuera de la lista (business_drive_rules_categoria)');
    ok((await pista(() => q(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, business_cap_cents, created_by) values ($1, $2, 'off', 'fixed', 300, 0, $3)`, [NT.id, CIU, U]))) === null,
      'apagarlo sí se deja');
    ok((await pista(() => q(`update items set restricted = 'licor' where id = $1`, [A2]))) === '23514', 'una clase que no existe no entra (items_restricted_clase)');
    { const r = await DR.nuevosLimitesDrive(SA, CIU, { ...L0 }, 'dlv9dd4: categoría sin pedidos', L0.id, { categorias: [...C0.categorias, 'NEG-AUTO'], bloqueadas: C0.bloqueadas });
      ok(!r.ok && (await DR.categoriasDrive(db, CIU)).categorias.join() === C0.categorias.join(), 'una familia que no vende con pedido (Auto) no entra en la lista y la lista no cambia'); }

    // ── 2 · El despacho ──
    console.log('2 · El despacho real contra el simulador de la API de DoorDash');
    const rg = await DR.guardarReglaDrive(N.id, U, { modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, null);
    ok(rg.ok, 'el negocio de prueba enciende DoorDash de respaldo' + (rg.ok ? '' : ' · ' + rg.msg.es));
    const c0 = cotizaciones();
    const P1 = await pedido(N, U, { items: [A1] });
    const m1 = await DD.mandarDrive(P1.op, 'a_mano');
    ok(m1.ok && cotizaciones() === c0 + 1 && (await entregas(P1.op)).length === 1, `un pedido permitido SÍ se cotiza en DoorDash (control: ${m1.ok ? m1.estado : m1.motivo})`);
    const casos = [['articulo', { items: [A1, A2] }, /Ron Brugal \(alcohol\): DoorDash no lo lleva/, /Brugal rum \(alcohol\): DoorDash does not carry it/],
      ['valor', { items: [A1], sub: L0.pedidoMax + 100 }, /pasa de \$/, /is over \$/], ['distancia', { items: [A1], mi: L0.millasMax + 2 }, /más de \d+ mi/, /more than \d+ mi/]];
    for (const [mot, o, es, en] of casos) {
      const c1 = cotizaciones(), Px = await pedido(N, U, o);
      const m = await DD.mandarDrive(Px.op, 'nadie_acepta');
      ok(!m.ok && m.motivo === mot && m.panel === true && es.test(m.msg.es) && en.test(m.msg.en) && cotizaciones() === c1 && (await entregas(Px.op)).length === 0,
        `${mot}: NO llega a DoorDash (ninguna cotización, ninguna entrega), vuelve al panel con su motivo ES/EN («${m.msg?.es}»)`);
      if (mot === 'articulo') ok((await pista(() => q(`insert into drive_deliveries (operation_id, status, dispatch_reason) values ($1::bigint, 'requesting', 'a_mano')`, [Px.op]))) === 'drive_prohibido',
        'y la base no deja crear la entrega aunque alguien se salte el despacho (drive_deliveries_prohibidos)');
    }
    // En vuelo: pidiendo cuando el negocio marca el artículo; el barrido la rescata y NO la cotiza.
    const P5 = await pedido(N, U, { items: [A1, A3] });
    const d5 = (await q1(`insert into drive_deliveries (operation_id, status, dispatch_reason) values ($1::bigint, 'requesting', 'nadie_acepta') returning id::text, external_delivery_id as ext`, [P5.op]));
    await q(`update items set restricted = 'tarjetas_regalo' where id = $1`, [A3]);
    await enTx(async (c) => { await c.query(`set local session_replication_role = replica`); await c.query(`update drive_deliveries set updated_at = now() - interval '2 minutes' where id = $1::bigint`, [d5.id]); });
    // El barrido recorre TODAS las entregas pidiendo de la base (también las que dejan otras pruebas de la corrida): «no la cotizó» se mira por SU id en
    // el simulador (una cotización que DoorDash acepta deja la entrega con ese id; y ninguna llamada a su id), no por el total de cotizaciones.
    await DD.barridoDrive();
    const f5 = (await entregas(P5.op))[0];
    ok(f5.status === 'quote_rejected' && f5.motivo === 'articulo' && !SIM.entregasDd.has(d5.ext) && !SIM.registro.some((r) => r.prov === 'doordash' && r.ruta === `/drive/v2/deliveries/${d5.ext}`), `ya pidiendo cuando se marcó el artículo: el barrido la rechaza sin cotizar y el pedido vuelve al panel (${f5.status} · ${f5.motivo})`);
    const pc = await DD.driveSePuede(db, { negocio: N.id, sub: SUB, millas: 2, articulos: [A1, A3] });
    ok(!pc.ok && pc.motivo === 'articulo' && /Tarjeta de regalo \$200 \(tarjetas de regalo de alto valor\)/.test(pc.msg.es), 'driveSePuede con el carrito: el mismo motivo, con el nombre del artículo y su clase');
    const carN = { negocio: N.id, sub: SUB, millas: 2, articulos: [A1, A3] };
    ok((await DD.soloPickupDrive(db, carN, pc)) === null, '«Si mi equipo no puede» SIN repartidores registrados: reparte él mismo, nunca pierde su entrega (nada de «solo para recoger»)');
    const reglaN = (modo) => q(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, business_cap_cents, created_by) values ($1, $2, $3, 'fixed', 300, 800, $4)`, [N.id, CIU, modo, U]);
    await reglaN('always');
    const pcA = await DD.driveSePuede(db, carN);
    ok((await DD.soloPickupDrive(db, carN, pcA))?.es.endsWith(': solo para recoger.'), '«Siempre» con DoorDash, sin repartidor activo ni app externa (ninguna forma propia de entregar): «… solo para recoger.»');
    await q(`update delivery_settings set who = 'external' where business_id = $1`, [N.id]);
    ok((await DD.soloPickupDrive(db, carN, pcA)) === null, 'con su app externa: nada cambia (la entrega es suya)');
    await q(`update delivery_settings set who = 'team' where business_id = $1`, [N.id]);
    await q(`insert into delivery_drivers (business_id, user_id, display_name, vehicle, status, accepted_at, city_id) values ($1, $2, 'Rep Dd4', 'auto', 'active', now(), $3)`, [N.id, U, CIU]);
    ok((await DD.soloPickupDrive(db, carN, pcA)) === null, 'con un repartidor activo: nada cambia (lo lleva su equipo)');
    await reglaN('fallback');
    ok((await DD.soloPickupDrive(db, { negocio: NT.id, sub: SUB, millas: 2, articulos: [] }, await DD.driveSePuede(db, { negocio: NT.id, sub: SUB, millas: 2, articulos: [] }))) === null,
      'la categoría no deja «solo para recoger» (ese negocio no tiene DoorDash: sigue como siempre)');

    // Límites NO retroactivos: el pedido que ya pagó el cargo de Drive se mide con los de SU reparto; un artículo marcado después sí lo saca (seguridad).
    console.log('2b · Lo ya cobrado: límites congelados; el artículo marcado después sí lo saca, sin dejar dinero de DoorDash');
    const PF = await pedido(N, U, { items: [A1], sub: L0.pedidoMax - 500, mi: L0.millasMax - 1 });
    const congelada = (await q1(`select limits_rule_id::text as l from operation_drive_splits where operation_id = $1::bigint`, [PF.op])).l;
    const rb = await DR.nuevosLimitesDrive(SA, CIU, { ...L0, pedidoMin: 0, pedidoMax: 1000, millasMax: 1 }, 'dlv9dd4: límites más bajos después de cobrar', L0.id);
    ok(rb.ok && (await proh(N.id, L0.pedidoMax - 500, L0.millasMax - 1, [A1]))?.motivo === 'valor', 'la ciudad baja el valor y la distancia: un carrito NUEVO igual ya no va con DoorDash');
    ok((await q1(`select drive_prohibido_op($1::bigint) as p`, [PF.op])).p === null && (await DD.driveSePuede(db, PF.op)).motivo !== 'valor', `el pedido ya cobrado se mide con SUS límites (regla ${congelada ?? 'de fábrica'}): sigue pudiendo ir con DoorDash`);
    { const r = await DR.nuevosLimitesDrive(SA, CIU, { clienteMin: L0.clienteMin, topeMax: L0.topeMax, pedidoMin: L0.pedidoMin, pedidoMax: L0.pedidoMax, millasMax: L0.millasMax, esperaMin: L0.esperaMin }, 'dlv9dd4: límites de vuelta', rb.ok ? rb.id : null);
      ok(r.ok, 'los límites de la ciudad vuelven a los de antes (otra versión, con su motivo)'); }
    const PG = await pedido(N, U, { items: [A1, A2] }), cG = cotizaciones();
    const sacado = await DD.mandarDrive(PG.op, 'nadie_acepta');
    const din = await q1(`select (select count(*)::int from drive_ledger where operation_id = $1::bigint) as libro, (select count(*)::int from drive_recoveries where operation_id = $1::bigint) as recobros,
                                 (select count(*)::int from drive_deliveries where operation_id = $1::bigint) as entregas, o.delivery_cents as envio, o.pay_status as pago, s.customer_cents as cargo
                            from operations o join operation_drive_splits s on s.operation_id = o.id where o.id = $1::bigint`, [PG.op]);
    ok(!sacado.ok && sacado.motivo === 'articulo' && sacado.panel && cotizaciones() === cG && din.entregas === 0, 'cobrado con Drive y un artículo marcado: no llega a DoorDash y vuelve al panel');
    ok(din.libro === 0 && din.recobros === 0 && din.envio === din.cargo, `y no queda nada de DoorDash por cobrar: sin asiento en el libro ni recobro; el envío que pagó (${din.envio}) va con el pedido que entrega el negocio (o se devuelve entero si lo cancela)`);

    // ── 3 · Panel › Lo que vendes: el dueño marca el artículo ──
    console.log('3 · Panel › Lo que vendes: «¿DOORDASH LO PUEDE LLEVAR?»');
    const du = await nuevo(TEL);
    await entrarComo(du, DUENO);
    await du.goto(B + P + '/vendes/menu'); await hay(du, /Lo que vendes|Platos/);
    await clic(du.getByText(`Cerveza Presidente ${RUN}`, { exact: true }));
    ok(await hay(du, '¿DOORDASH LO PUEDE LLEVAR?'), 'el plato tiene «¿DOORDASH LO PUEDE LLEVAR?»');
    await capEn(du, '01-panel-marcar-telefono', '¿DOORDASH LO PUEDE LLEVAR?');
    await clic(du.getByText('Alcohol', { exact: true }));
    ok(await hay(du, /Un pedido con este artículo nunca va con DoorDash/), 'al marcarlo: «Un pedido con este artículo nunca va con DoorDash…»');
    await capEn(du, '02-panel-marcado-telefono', /Un pedido con este artículo nunca va con DoorDash/);
    await clic(du.getByRole('button', { name: 'Guardar', exact: true }));
    let marca = ''; for (let i = 0; i < 40 && marca !== 'alcohol'; i++) { marca = sql(`select coalesce(restricted, '') from items where id = ${CERV}`); if (marca !== 'alcohol') await dormir(250); }
    ok(marca === 'alcohol', 'queda en la base: items.restricted = alcohol');
    ok(sql(`select count(*) from audit_entries where action = 'menu.plato.editar' and target_id = '${BIZ}' and after->>'noDoorDash' = 'alcohol' and after->>'plato' = 'Cerveza Presidente ${RUN}'`) === '1', 'y en la auditoría del negocio (menu.plato.editar, noDoorDash: alcohol)');
    await du.goto(B + P + '/vendes/menu'); ok(await hay(du, /NO VA CON DOORDASH/), 'la lista del menú dice «NO VA CON DOORDASH»');
    await sinScroll(du, 'Lo que vendes (teléfono)');
    const due = await nuevo(ESC); await entrarComo(due, DUENO);
    await due.goto(B + P + '/vendes/menu'); await hay(due, /Platos/); await clic(due.getByText(`Cerveza Presidente ${RUN}`, { exact: true }));
    ok(await hay(due, '¿DOORDASH LO PUEDE LLEVAR?'), 'en la computadora, lo mismo');
    await capEn(due, '03-panel-marcado-computadora', '¿DOORDASH LO PUEDE LLEVAR?');
    const duEn = await nuevo(TEL, 'en'); await entrarComo(duEn, DUENO); await duEn.goto(B + P + '/vendes/menu'); await hay(duEn, /Dishes|What you sell/);
    await clic(duEn.getByText(`Presidente beer ${RUN}`, { exact: true }).or(duEn.getByText(`Cerveza Presidente ${RUN}`, { exact: true })));
    ok(await hay(duEn, 'CAN DOORDASH CARRY IT?') && await hay(duEn, /An order with this item never goes with DoorDash/), 'en inglés: «CAN DOORDASH CARRY IT?»');

    // ── 4 · Checkout: con equipo, sin equipo; y el panel dice por qué ──
    console.log('4 · Checkout del cliente: «solo para recoger» sin equipo propio');
    // 9al-5 (BQ) · La cerveza marcada «Alcohol» ya no se puede pedir por la app (la venta de alcohol va por la decisión de la base, apagada aquí): el pago
    // se prueba con otro artículo que DoorDash no lleva y no es alcohol, una tarjeta de regalo de alto valor. El motivo «alcohol» de DoorDash se prueba en
    // la función (drive_prohibido en §1–§2 y ofertaDriveCliente con la cerveza, abajo).
    REG = copiar(TRES, BIZ, `Tarjeta de regalo ${RUN}`, `Gift card ${RUN}`);
    sql(`update items set price_cents = 400, sold_out = false, stock_mode = 'none', stock_left = greatest(stock_left, stock_par), stock_day = null, channels = '{dlv,pick}', status = 'live', restricted = 'tarjetas_regalo' where id = ${REG}`);
    sql(`update delivery_settings set delivery = true, pay_card = true, auto_accept = false, who = 'team', fee_cents = 300, free_over_cents = 0, min_order_cents = 0 where business_id = '${BIZ}'`);
    sql(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, business_cap_cents, created_by) values ('${BIZ}', 'hzl', 'fallback', 'fixed', 450, 800, '${U}')`);
    const alPago = async (pg, lineas) => {
      await pg.goto(B + '/n/' + BIZ);
      await pg.evaluate(([b, l]) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ [b]: { at: Date.now(), lines: l.map((id) => ({ id, ch: {}, q: 1, nt: '' })) } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ [b]: 'delivery' })); }, [BIZ, lineas]);
      await pg.goto(B + '/n/' + BIZ + '/pagar'); await pg.locator('text=/Retenemos|Se cobran|Solo para recoger|We hold|Pickup only/ >> visible=true').first().waitFor({ timeout: 20000 }); await dormir(1500);
    };
    await alPago(vec, [FLAN, REG]);
    let t = await cuerpo(vec);
    ok(!/solo para recoger/i.test(t) && !/Si lo lleva DoorDash/.test(t) && /Envío \$3(?!\.)/.test(t), 'con equipo propio: sin aviso y sin DoorDash; el envío es el del negocio ($3)');
    await q(`update delivery_drivers set status = 'removed', removed_at = now() where id = any($1::bigint[])`, [equipo0]);
    await alPago(vec, [FLAN, REG]);
    t = await cuerpo(vec);
    ok(!/solo para recoger/i.test(t) && !/Si lo lleva DoorDash/.test(t) && /Envío \$3(?!\.)/.test(t), '«Si mi equipo no puede» sin repartidores registrados: reparte él mismo, sin aviso y con su envío ($3)');
    const reglaB = (modo) => sql(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, business_cap_cents, created_by) values ('${BIZ}', 'hzl', '${modo}', 'fixed', 450, 800, '${U}')`);
    reglaB('always');
    await alPago(vec, [FLAN, REG]);
    const aviso = vec.locator('[data-screen-label="Checkout · solo para recoger"]');
    ok(await aviso.isVisible().catch(() => false), '«Siempre» con DoorDash y sin ningún repartidor (ninguna forma propia de entregar): el aviso «solo para recoger»');
    t = (await aviso.innerText()).replace(/\s+/g, ' ');
    ok(new RegExp(`Este pedido lleva Tarjeta de regalo ${RUN} \\(tarjetas de regalo de alto valor\\): solo para recoger\\.`).test(t) && /solo entrega con DoorDash/.test(t), `dice qué lleva y por qué («${t.slice(0, 120)}»)`);
    ok(await vis(vec.getByText('Solo para recoger', { exact: true })) !== null, 'el botón de enviar dice «Solo para recoger» (no se puede pedir con entrega)');
    await shot(vec, '04-checkout-solo-recoger-telefono');
    const ve = await nuevo(ESC); await entrarComo(ve, VEC); await alPago(ve, [FLAN, REG]);
    ok(await ve.locator('[data-screen-label="Checkout · solo para recoger"]').isVisible().catch(() => false), 'en la computadora, el mismo aviso');
    await shot(ve, '05-checkout-solo-recoger-computadora');
    await clic(vec.getByRole('button', { name: 'Cambiar a recoger' }));
    ok(await (async () => { for (let i = 0; i < 40; i++) { if (!(await aviso.isVisible().catch(() => false))) return true; await dormir(250); } return false; })(), '«Cambiar a recoger»: el aviso se va y el pedido sigue como pickup');
    const ven = await nuevo(TEL, 'en'); await entrarComo(ven, VEC); await alPago(ven, [FLAN, REG]);
    ok(new RegExp(`This order has Gift card ${RUN} \\(high-value gift cards\\): pickup only\\.`).test(await cuerpo(ven)), 'en inglés: «This order has … (high-value gift cards): pickup only.»');
    // La oferta del servidor (la acción del checkout), con el archivo real.
    const DC = cargar('apps/web/lib/drive-cliente.ts', { './db': D, './drive-dinero': DR, './drive-dinero-calculo': K, './drive-proveedor': DP, './pedir': { dirEntrega: async () => ({ mi: 1.5 }) }, './drive-despacho': DD });
    const of = await DC.ofertaDriveCliente(U, BIZ, null, 850, true, [String(FLAN), String(CERV)]);
    ok(of && of.soloPickup && new RegExp(`Cerveza Presidente ${RUN} \\(alcohol\\): solo para recoger`).test(of.soloPickup.es), 'ofertaDriveCliente (servidor) con la cerveza: { soloPickup } con el motivo «alcohol»');
    const ofR = await DC.ofertaDriveCliente(U, BIZ, null, 850, true, [String(FLAN), String(REG)]);
    ok(ofR && ofR.soloPickup && /tarjetas de regalo de alto valor/.test(ofR.soloPickup.es), 'y con la tarjeta de regalo, el suyo');
    reglaB('fallback');
    await alPago(vec, [FLAN]);
    t = await cuerpo(vec);
    ok(!/solo para recoger/i.test(t) && /Si lo lleva DoorDash/.test(t), 'sin la tarjeta de regalo, el mismo carrito sí va con DoorDash');
    const of2 = await DC.ofertaDriveCliente(U, BIZ, null, 450, true, [String(FLAN)]);
    ok(of2 && of2.clave && of2.cargo === 450, 'y sin el artículo, la oferta de siempre ($4.50 de la regla)');
    // Panel › Pedidos: por qué este pedido no va con DoorDash.
    const PB = await pedido({ id: BIZ, acct: `acct_sim_${BIZ}`, city: CIU }, U, { items: [FLAN, CERV], sub: 850 });
    await du.goto(B + P + `/hoy?det=ped:${PB.num}`); await hay(du, `#${PB.num}`);
    ok(await hay(du, new RegExp(`Cerveza Presidente ${RUN} \\(alcohol\\): DoorDash no lo lleva\\. Si no lo lleva tu equipo`)), 'Panel › Pedidos: «Este pedido lleva … (alcohol): DoorDash no lo lleva. Si no lo lleva tu equipo, entrégalo tú o cámbialo a recoger.»');
    await capEn(du, '06-panel-pedido-por-que-telefono', /DoorDash no lo lleva/);
    await q(`update operations set status = 'cancelled' where id = $1::bigint and status in ('pending', 'confirmed')`, [PB.op]);

    // ── 4b · Los pedidos de verdad: crearPedido (restaurante) y crearPedidoMercado (mercado), con los archivos reales ──
    console.log('4b · crearPedido y crearPedidoMercado: el negocio que reparte conserva su envío; sin forma propia, «solo para recoger»');
    const { PEDIR, MER } = cargarPedidos();
    const pmU = sql(`select stripe_pm_id from payment_methods where user_id = '${U}' order by id desc limit 1`);
    const reglaC = sql(`select coalesce(regla_id::text, '') from margen_vigente('hzl')`) || null;
    // Un postre propio (sin existencias contadas): pedir de verdad no gasta las del Flan de la semilla, que usan otras pruebas.
    const POS = copiar(TRES, BIZ, `Postre ${RUN}`, `Dessert ${RUN}`);
    sql(`update items set price_cents = 450, sold_out = false, stock_mode = 'none', stock_left = greatest(stock_left, stock_par), stock_day = null, channels = '{dlv,pick}', status = 'live' where id = ${POS}`);
    const lineasB = [{ item: String(POS), ch: {}, q: 1 }, { item: String(CERV), ch: {}, q: 1 }];
    // 9dd-10 · El servidor exige el precio que vio la pantalla (visto): sin pantalla, el primer intento con un precio imposible devuelve el del servidor
    // («el precio cambió», precio) y se envía con ese, como la pantalla después de refrescar.
    const crear = async (clave, lineas = lineasB) => { const a = { negocio: BIZ, lineas, cuando: 'asap', clave, modo: 'delivery', pago: { tipo: 'tarjeta', pm: pmU }, regla: reglaC, reglaEntrega: null, avisosDrive: true, visto: { envio: -1, propina: -1, total: -1 } };
      const r0 = await PEDIR.crearPedido(U, a, 'pruebas'); return r0.ok || !r0.precio ? r0 : PEDIR.crearPedido(U, { ...a, visto: r0.precio }, 'pruebas'); };
    const delPedido = (clave) => q1(`select o.id::text, o.number, o.mode, o.delivery_cents as envio, exists (select 1 from operation_drive_splits s where s.operation_id = o.id) as drive from operations o where o.user_id = $1 and o.client_key = $2`, [U, clave]);
    // 9al-5 (BQ) · La cerveza marcada «Alcohol» no se pide por la app: crearPedido la rechaza (el menú no la deja pedir) y no queda pedido.
    let k = crypto.randomUUID(), r = await crear(k), o = await delPedido(k);
    ok(!r.ok && /no está disponible/.test(r.msg.es) && !o, `crearPedido: con la cerveza marcada «Alcohol», no se crea el pedido («${r.ok ? o?.number : r.msg.es}»)`);
    // Lo que DoorDash no lleva y no es alcohol (la tarjeta de regalo de alto valor): el negocio que reparte conserva su envío.
    const lineasR = [{ item: String(POS), ch: {}, q: 1 }, { item: String(REG), ch: {}, q: 1 }];
    k = crypto.randomUUID(); r = await crear(k, lineasR); o = await delPedido(k);
    ok(r.ok && o && o.mode === 'delivery' && !o.drive && o.envio === 300, `crearPedido: con una tarjeta de regalo y «Si mi equipo no puede» sin repartidores, el pedido sale SIN DoorDash y con el envío del negocio ($3) (${r.ok ? o?.number : r.msg.es})`);
    if (o) await q(`update operations set status = 'cancelled' where id = $1::bigint and status in ('pending', 'confirmed')`, [o.id]);
    reglaB('always');
    k = crypto.randomUUID(); r = await crear(k, lineasR);
    ok(!r.ok && new RegExp(`Este pedido lleva Tarjeta de regalo ${RUN} \\(tarjetas de regalo de alto valor\\): solo para recoger\\.`).test(r.msg.es) && /pickup only\./.test(r.msg.en) && !(await delPedido(k)),
      `crearPedido: con «Siempre» y sin ninguna forma propia de entregar, se rechaza «solo para recoger» y no queda pedido («${r.msg?.es}»)`);
    reglaB('fallback');
    // El mercado: uno nuevo en Hazleton, con envío, tarjeta, horario y la ubicación de Sabor Dominicano; un producto marcado «receta».
    const NM = await negocio('m', { cat: 'NEG-MERC' });
    await q(`update businesses set geo = (select geo from businesses where id = $2) where id = $1`, [NM.id, BIZ]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [NM.id]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]'::jsonb)`, [NM.id, d]);
    await q(`update delivery_settings set delivery = true, pickup = true, pay_card = true, who = 'team', fee_cents = 500, zone_mi = 10, min_order_cents = 0, free_over_cents = 0 where business_id = $1`, [NM.id]);
    const prod = async (nombre, rest) => (await q1(`insert into items (business_id, module, name, price_cents, shop_kind, unit, stock_mode, stock_left, sell, status, restricted) values ($1, 'shop', $2::jsonb, 900, 'unid', 'u', 'none', 0, true, 'live', $3) returning id::text`,
      [NM.id, JSON.stringify({ es: nombre, en: nombre }), rest])).id;
    const MP = await prod(`Pan ${RUN}`, null), MR = await prod(`Jarabe ${RUN}`, 'receta');
    const reglaM = (modo) => q(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, business_cap_cents, created_by) values ($1, $2, $3, 'fixed', 450, 800, $4)`, [NM.id, CIU, modo, U]);
    await reglaM('fallback');
    const opM = await MER.opcionesMercado(NM.id, U), horaM = opM?.dias.find((d) => d.k === 'man')?.dl.find((f) => !f.lleno)?.v;
    ok(!!horaM && opM.dir?.dentro, `el mercado de prueba hace envíos mañana (${horaM}) y la dirección del cliente queda dentro (${opM?.dir?.mi} mi)`);
    const crearM = (clave) => MER.crearPedidoMercado(U, { negocio: NM.id, clave, lineas: [{ item: MP, q: 1, o: null }, { item: MR, q: 1, o: null }], modo: 'delivery', sub: 'call', dia: 'man', hora: horaM,
      pago: { tipo: 'tarjeta', pm: pmU }, regla: reglaC, reglaEntrega: null, avisosDrive: true }, 'pruebas');
    k = crypto.randomUUID(); r = await crearM(k); o = await delPedido(k);
    ok(r.ok && o && o.mode === 'delivery' && !o.drive && o.envio === 500, `crearPedidoMercado: con el jarabe (receta) y «Si mi equipo no puede» sin repartidores, sale SIN DoorDash y con el envío del mercado ($5) (${r.ok ? o?.number : r.msg.es})`);
    if (o) await q(`update operations set status = 'cancelled' where id = $1::bigint and status in ('pending', 'confirmed')`, [o.id]);
    await reglaM('always');
    k = crypto.randomUUID(); r = await crearM(k);
    ok(!r.ok && new RegExp(`Este pedido lleva Jarabe ${RUN} \\(medicina con receta\\): solo para recoger\\.`).test(r.msg.es) && !(await delPedido(k)),
      `crearPedidoMercado: con «Siempre» y sin ninguna forma propia de entregar, se rechaza «solo para recoger» y no queda pedido («${r.msg?.es}»)`);
    await reglaM('off');

    // ── 5 · Super Admin › Repartidores › DoorDash: quién puede usar DoorDash ──
    console.log('5 · Super Admin: «QUIÉN PUEDE USAR DOORDASH» por ciudad, con motivo');
    const ad = await nuevo(TEL); await entrarComo(ad, ADM);
    await ad.goto(B + '/admin/repartidores/doordash?ciudad=' + CIU);
    ok(await hay(ad, 'QUIÉN PUEDE USAR DOORDASH'), 'el bloque «QUIÉN PUEDE USAR DOORDASH»');
    t = await cuerpo(ad);
    ok(/PUEDEN USAR DOORDASH/.test(t) && /NUNCA CON DOORDASH/.test(t) && /Licorería/.test(t) && /Vape shop/.test(t) && /Tiendas/.test(t), 'las familias con pedidos y las subcategorías cerradas (licorería, vape…)');
    await capEn(ad, '07-admin-quien-telefono', 'QUIÉN PUEDE USAR DOORDASH');
    await clic(ad.getByText('Tiendas', { exact: true }));
    await clic(ad.getByText(/Revisar y guardar · 1 cambio/));
    ok(await hay(ad, /Pueden usar DoorDash: .* → .*Tiendas/), 'revisar dice lo que cambia: «Pueden usar DoorDash: … → … Tiendas»');
    const motivo = `dlv9dd4 ${RUN}: floristerías con pedidos`;
    await (await vis(ad.locator('textarea'))).fill(motivo);
    await capEn(ad, '08-admin-motivo-telefono', /Pueden usar DoorDash/);
    await clic(ad.getByRole('button', { name: 'Guardar', exact: true }));
    let C1 = null; for (let i = 0; i < 40; i++) { C1 = await DR.categoriasDrive(db, CIU); if (C1.categorias.includes('NEG-TIENDA')) break; await dormir(250); }
    listaPuesta = C1.categorias.includes('NEG-TIENDA');
    const r1 = await q1(`select id::text, reason, order_max_cents as e, max_miles as f from drive_city_rules where city_id = $1 order by drive_city_rules.id desc limit 1`, [CIU]);
    ok(listaPuesta && r1.reason === motivo && r1.e === L0.pedidoMax && r1.f === L0.millasMax, 'versión nueva con Tiendas y su motivo; los límites siguen igual');
    const au = await q1(`select after, before from audit_entries where action = 'drive.limites' and reason = $1 order by audit_entries.id desc limit 1`, [motivo]);
    ok(au && JSON.stringify(au.after).includes('NEG-TIENDA') && !JSON.stringify(au.before).includes('NEG-TIENDA'), 'la auditoría guarda la lista de antes y la de después');
    ok((await q1(`select drive_categoria_ok($1) as a`, [NT.id])).a === true && (await proh(NT.id, SUB, 2, [])) === null, 'ahora una tienda sí puede usar DoorDash en la ciudad');
    // 9dd-10 (LAUNCH «9dd-4 · la herencia de listas de drive_city_rules sin prueba de comportamiento»): con Tiendas abierta, una versión NUEVA de los límites que llega SIN listas
    // (una app anterior, un insert a mano) HEREDA las vigentes: lo hace el disparador drive_city_rules_listas (0424), no el guardián de texto. Tiendas sigue permitida.
    const antes = await q1(`select max(id)::text as id from drive_city_rules where city_id = $1`, [CIU]);
    const sinListas = await q1(`insert into drive_city_rules (city_id, customer_min_cents, business_cap_max_cents, order_min_cents, order_max_cents, max_miles, team_wait_min, created_by, reason)
      select city_id, customer_min_cents, business_cap_max_cents, order_min_cents, order_max_cents, max_miles, team_wait_min, created_by, $2 from drive_city_rules where id = $1::bigint
      returning id::text as id, categories, blocked_subcategories`, [antes.id, `dlv9dd4 ${RUN}: versión sin listas`]);
    const CH = await DR.categoriasDrive(db, CIU);
    ok(sinListas.id !== antes.id && JSON.stringify(sinListas.categories) === JSON.stringify(C1.categorias) && JSON.stringify(sinListas.blocked_subcategories) === JSON.stringify(C1.bloqueadas),
      `una versión nueva SIN listas hereda las vigentes (las dos listas, tal cual: ${sinListas.categories?.join(',')})`);
    ok(CH.categorias.includes('NEG-TIENDA') && (await q1(`select drive_categoria_ok($1) as a`, [NT.id])).a === true && (await proh(NT.id, SUB, 2, [])) === null,
      'Tiendas sigue permitida tras la versión sin listas: la herencia la hace el disparador drive_city_rules_listas, no la app');
    const sinUna = await q1(`select count(*)::int as n from drive_city_rules where city_id = $1 and (categories is null or blocked_subcategories is null) and id > $2::bigint`, [CIU, antes.id]);
    ok(sinUna.n === 0, 'ninguna versión nueva queda con las listas vacías (el disparador las llena siempre)');
    ok(await hay(ad, new RegExp(motivo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))), 'el historial muestra la versión con su motivo');
    await capEn(ad, '09-admin-historial-telefono', 'HISTORIAL DE LÍMITES');
    const ade = await nuevo(ESC); await entrarComo(ade, ADM); await ade.goto(B + '/admin/repartidores/doordash?ciudad=' + CIU);
    ok(await hay(ade, 'QUIÉN PUEDE USAR DOORDASH'), 'en la computadora, lo mismo');
    await capEn(ade, '10-admin-quien-computadora', 'QUIÉN PUEDE USAR DOORDASH');
    await sinScroll(ad, 'Super Admin › DoorDash (teléfono)');
  } catch (e) {
    fallas++; console.log('  ✗ ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | '));
  } finally {
    for (const c of ctxs) await c.close().catch(() => {});
    await b.close().catch(() => {});
    if (SIM) await SIM.cerrar().catch(() => {});
    // Lo de antes: la lista de la ciudad (otra versión, con su motivo), el repartidor, la entrega, el interruptor; el artículo se retira (nada se borra).
    const Cf = await DR.categoriasDrive(db, CIU).catch(() => C0), Lf = await DR.limitesDrive(db, CIU).catch(() => L0);
    const mismos = ['clienteMin', 'topeMax', 'pedidoMin', 'pedidoMax', 'millasMax', 'esperaMin'].every((x) => Lf[x] === L0[x]);
    if (!mismos || Cf.categorias.join() !== C0.categorias.join() || Cf.bloqueadas.join() !== C0.bloqueadas.join()) {
      const r = await DR.nuevosLimitesDrive({ id: U, puede: () => true, ciudadesRol: [] }, CIU, { clienteMin: L0.clienteMin, topeMax: L0.topeMax, pedidoMin: L0.pedidoMin, pedidoMax: L0.pedidoMax, millasMax: L0.millasMax, esperaMin: L0.esperaMin },
        'dlv9dd4: la lista y los límites de vuelta', Lf.id, C0).catch((e) => ({ ok: false, msg: { es: e.message } }));
      if (!r.ok) { fallas++; console.log('  ✗ no pude dejar la lista de la ciudad como estaba: ' + r.msg.es); }
    }
    if (equipo0.length) await q(`update delivery_drivers set status = 'active', removed_at = null where id = any($1::bigint[])`, [equipo0]).catch((e) => console.log('  (repartidor) ' + e.message));
    if (ent0) sql(`update delivery_settings set delivery = ${ent0.delivery}, pay_card = ${ent0.pay_card}, auto_accept = ${ent0.auto_accept}, who = '${ent0.who}', fee_cents = ${ent0.fee_cents}, free_over_cents = ${ent0.free_over_cents ?? 'null'}, min_order_cents = ${ent0.min_order_cents ?? 'null'} where business_id = '${BIZ}'`);
    sql(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, business_cap_cents, created_by) select business_id, city_id, 'off', 'fixed', 300, 0, created_by from business_drive_rules where id = (select max(id) from business_drive_rules where business_id = '${BIZ}') and drive_mode <> 'off'`);
    await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive'`, [flag0.enabled, flag0.scope, flag0.cities]);
    sql(`update items set removed_at = now(), status = 'hidden' where id = ${CERV}`);
    if (REG) sql(`update items set removed_at = now(), status = 'hidden' where id = ${REG}`);
    sql(`update items set removed_at = now(), status = 'hidden' where business_id = '${BIZ}' and name->>'es' = 'Postre ${RUN}'`);
    if (U) sql(`update operations set status = 'cancelled' where user_id = '${U}' and status in ('pending', 'confirmed')`);
    volverHoras();
  }
  if (errs.length) { fallas++; console.log('  ✗ errores en el navegador: ' + errs.slice(0, 3).join(' | ')); }
  console.log(`\ndlv9dd4: ${checks} comprobaciones, ${fallas} fallo(s) · ${Math.round((Date.now() - t0) / 1000)} s · capturas en ${CAP}`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
