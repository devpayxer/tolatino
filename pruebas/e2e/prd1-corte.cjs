// P-1 (DA; plan docs/diseno/plan/productos-p1.md, parte B) · Corte y punto por línea en Mercados, reglas 11–14 de su tabla, contra la base de pruebas y con una
// pasarela de mentira (sin servidor), con los archivos REALES (mercado, merc-publico, admin-tx, merc-opciones, nota-linea, pedir, menu, cobros):
//  11. Todos los grupos obligatorios elegidos, sin pasar de max_pick, opción encendida y la misma etiqueta y centavos que se vieron: si no, no hay pedido.
//  12. Lo que cuesta la opción entra en la línea (por unidad o por libra), el estimado, la retención y el pesaje; lo que no hubo, $0; el sustituto va sin las
//      opciones; nunca se captura más de lo retenido sin el OK. Las existencias, por artículo (dos líneas del mismo, y dos pedidos a la vez).
//  13. La nota: hasta 200, sin teléfonos, correos ni enlaces; la hereda el sustituto; no sale al equipo (panel en solo lectura ni Transacciones).
//  14. El cuerpo viejo ({o}) y los pedidos de antes ({g, o} sin centavos) se siguen aceptando y viendo.
// Datos propios (corre dos veces seguidas): su mercado, sus clientes y sus pedidos. Uso: node pruebas/e2e/prd1-corte.cjs
const ENT = require('../lib/entorno.cjs');
const { modosDelSandbox } = require('../lib/pasarela-mentira.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const hex = () => crypto.randomBytes(6).toString('hex');

const RUN = hex().slice(0, 8);

// ── Los módulos reales, con lo de afuera de mentira ──
const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const avisados = [];
const avisos = { avisar: async (u, t, v) => { avisados.push(['u', u, t, v]); return true; }, avisarMuchos: async () => undefined, avisarNegocio: async (b, t, v) => { avisados.push(['b', b, t, v]); return true; } };
const valores = async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await q1(`select cfg_int($1) as v`, [k])).v); return o; };
const config = { valores, valor: async (k) => (await valores(k))[k], cfgSql: (k) => `cfg_int('${k}')` };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
// La pasarela de mentira: cada intento contesta lo que diga `plan` (por intento: una función que puede hacer de «otro proceso» antes de contestar).
const P = {
  modo: () => 'simulador', ...modosDelSandbox(), plan: new Map(), cobros: [], liberadas: [],
  async cobrar(pi, n, fee) { this.cobros.push([pi, n, fee]); const f = this.plan.get(pi); return f ? f(n) : { ok: true, cobrado: n }; },
  async liberar(pi) { this.liberadas.push(pi); return { ok: true }; },
  retenidas: [],
  async intento() { return { estado: 'requires_capture' }; }, // la retención sigue viva
  async retener(x) { this.retenidas.push(x); return { ok: true, pi: `pi_fake_prd1_${RUN}_${this.retenidas.length}`, estado: 'retenido', marca: 'visa', ultimos4: '4242', huella: null }; },
  cliente: async () => null, buscarCobro: async () => ({ ok: false }),
};
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': {}, './devolucion-consulta': {} });
const DE = cargar('apps/web/lib/dias-especiales.ts'), MV = cargar('apps/web/lib/menu-ventas.ts'), VP = cargar('apps/web/lib/visible-publico.ts');
const MENU = cargar('apps/web/lib/menu.ts', { './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }), './db': D, './menu-ventas': MV });
// BO · La regla de los cargos de la ciudad (lib/margenes.ts real, con esta base): pedir y el mercado la congelan al pedir.
const MARG = cargar('apps/web/lib/margenes.ts', { './db': D, './admin': { auditar: async () => undefined }, './pagos/pasarela': { pasarela: P } });
const PEDIR = cargar('apps/web/lib/pedir.ts', { './tope-franja': { franjasHoy: async () => null, franjaPara: async () => null, errorFranja: () => null }, './pagos/carteras': { carteraVale: async () => ({ ok: true, cartera: null }) }, './combos': { leerCombos: async () => ({}) }, './recibe-otra': { leerRecibe: () => ({ ok: true, v: null }), errorRecibe: () => null }, './alergia-pedido': { leerPeticion: () => ({ ok: true, peticion: null }), errorAlergia: () => null }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './encargos': { errorEncargo: () => null }, './apertura': { errorApertura: () => null }, './camion': { errorCamion: () => null }, './encargos-comun': {}, './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './punto': cargar('apps/web/lib/punto.ts'), './alcohol-venta': cargar('apps/web/lib/alcohol-venta.ts', { './db': D, './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'), './alcohol-edad': { declararEdad: async () => ({ ok: false, error: 'sin-edad' }) } }), './dias-especiales': DE, './menu-ventas': MV, './visible-publico': VP, './platos-guardados': {}, './config': config, './db': D, './menu': MENU,
  './pedidos': {}, './cobros': cobros, './cupon-seguidores': {}, '@/lib/dos-idiomas': cargar('apps/web/lib/dos-idiomas.ts'), './margenes': MARG, './pedido-cancelar-comun': cargar('apps/web/lib/pedido-cancelar-comun.ts', { './apartado-soltar-comun': cargar('apps/web/lib/apartado-soltar-comun.ts'), './pedido-tarde-comun': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/pedido-tarde-comun.ts'), './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts') }) });
const MER = require('../lib/merc-visto.cjs')(cargar('apps/web/lib/mercado.ts', { './pedido-minutos': { masMinDe: async () => null }, './otra-tarjeta': { faltaTarjeta: async () => 0 }, /* aquí ninguna retención muere: no-se-entrega-sin-cobro */ './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './merc-opciones': cargar('apps/web/lib/merc-opciones.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './alcohol-venta': cargar('apps/web/lib/alcohol-venta.ts', { './db': D, './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'), './alcohol-edad': { declararEdad: async () => ({ ok: false, error: 'sin-edad' }) } }), './dias-especiales': DE, './cobros': cobros, './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './db': D, './menu': MENU,
  './pagos/pasarela': { pasarela: P }, './pagos/verificacion': { bancoPide: () => null, pideVerificar: () => null }, './pedir': PEDIR, './avisos': avisos, './dinero-alertas': alertas, './margenes': MARG }));
const VIVO = cargar('apps/web/lib/merc-publico.ts', { './cobros': cobros, './pedir': PEDIR, './merc-opciones': cargar('apps/web/lib/merc-opciones.ts'), './db': D, './menu': MENU, './retail': { herramientaRetail: async () => ({ pk: true, env: false }) }, './menu-ventas': MV, './visible-publico': VP,
  './platos-guardados': { platosGuardadosDe: async () => [] }, './alcohol-venta': cargar('apps/web/lib/alcohol-venta.ts', { './db': D, './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'), './alcohol-edad': {} }) });
const ATX = cargar('apps/web/lib/admin-tx.ts', { './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './devolver-equipo': cargar('apps/web/lib/devolver-equipo.ts'), './pro-camino': cargar('apps/web/lib/pro-camino.ts'), './cobros': cobros, './ayuda-etapa': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/ayuda-etapa.ts'), './nombre-equipo': cargar('apps/web/lib/nombre-equipo.ts'), './operacion-delicada': cargar('apps/web/lib/operacion-delicada.ts'), './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts'), './merc-opciones': cargar('apps/web/lib/merc-opciones.ts'), './total-sql': cargar('apps/web/lib/total-sql.ts'), './db': D, './oficios-texto': {} });
const NOTA = cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') });
const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
const persona = async (nombre) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Prd1') returning id::text`, [await telNuevo(), nombre])).id;
const B = `prd1-corte-${RUN}`, bi = (es, en) => ({ es, en });
const grupo = async (n, req, max, ops) => (await q1(`insert into option_groups (business_id, name, required, max_pick, options) values ($1, $2::jsonb, $3, $4, $5::jsonb) returning id::text`,
  [B, JSON.stringify(n), req, max, JSON.stringify(ops.map(([es, en, cents = 0, on = true]) => ({ es, en, cents, on })))])).id;
const item = async (n, o) => (await q1(`insert into items (business_id, module, name, price_cents, shop_kind, unit, stock_mode, stock_left, stock_par, sell, status, tax_pct, group_ids) values ($1, 'shop', $2::jsonb, $3, $4, $5, $6, $7, 10, true, 'live', $8, $9::bigint[]) returning id::text`,
  [B, JSON.stringify(n), o.cents, o.kind ?? 'unid', o.kind === 'peso' ? 'lb' : 'u', o.stock ?? 'none', o.left ?? 0, o.tax ?? 0, o.g ?? []])).id;
const opDe = (num) => q1(`select id::text, status, status_detail as det, subtotal_cents::int as sub, tax_cents::int as tax, total_cents::int as total from operations where number = $1`, [num]);
const lineasDe = async (num) => (await db.query(`select l.id::text, l.item_id::text as item, l.qty::int as q, l.unit_price_cents::int as unit, l.line_total_cents::int as tot, l.final_cents::int as fin, l.options as ops, l.instructions as nota, l.status as st, l.sub_of::text as sub
  from operation_lines l join operations o on o.id = l.operation_id where o.number = $1 order by l.id`, [num])).rows;
const pago = (op) => q1(`select status as st, held_cents::int as held, amount_cents::int as amt from payments where operation_id = $1::bigint and kind = 'full'`, [op]);

(async () => {
  try {
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-MERC', $2, 'active', '{pedidos}')`, [B, `Prueba corte ${RUN}`]);
    await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    await db.query(`insert into delivery_settings (business_id, pickup, pay_card) values ($1, true, true) on conflict (business_id) do update set pickup = true, pay_card = true`, [B]);
    for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","20:00"]]'::jsonb)`, [B, d]);
    const CORTE = await grupo(bi('Corte', 'Cut'), true, 1, [['Entero', 'Whole'], ['En trozos', 'In chunks', 50], ['Molido', 'Ground', 0, false]]);
    const GROSOR = await grupo(bi('Grosor', 'Thickness'), true, 1, [['Fino', 'Thin'], ['Grueso', 'Thick', 25]]);
    const ADOBO = await grupo(bi('Adobado', 'Seasoning'), false, 2, [['Ajo', 'Garlic', 30], ['Orégano', 'Oregano', 20], ['Limón', 'Lime', 10]]);
    const PUNTO = await grupo(bi('Punto', 'Ripeness'), true, 1, [['Para hoy', 'For today'], ['Para mañana', 'For tomorrow'], ['Escogido', 'Hand-picked', 15]]);
    const NADA = await grupo(bi('Corte agotado', 'Cut out'), true, 1, [['Fino', 'Thin', 0, false]]);
    const RES = await item(bi('Bistec prd1', 'Steak prd1'), { cents: 700, kind: 'peso', tax: 6, g: [CORTE, GROSOR, ADOBO] });
    const AGU = await item(bi('Aguacate prd1', 'Avocado prd1'), { cents: 150, stock: 'qty', left: 5, g: [PUNTO] });
    const POLLO = await item(bi('Pollo prd1', 'Chicken prd1'), { cents: 400, kind: 'peso' });
    const SIN = await item(bi('Chuleta prd1', 'Chop prd1'), { cents: 500, g: [NADA] });
    const DIA = await item(bi('Pan del día prd1', 'Daily bread prd1'), { cents: 100, stock: 'day', left: 0 });
    await db.query(`update items set stock_day = current_date - 3 where id = $1::bigint`, [DIA]);
    const U = await persona('Corte'), U2 = await persona('Corte dos'), DUENA = await persona('Dueña'), PM = `pm_sim_visa_4242_${RUN}`;
    const op0 = await MER.opcionesMercado(B, U), hora = op0?.dias.find((d) => d.k === 'man')?.pk.find((f) => !f.lleno)?.v;
    const regla = (await q1(`select regla_id::text as r from margen_vigente('hzl')`))?.r ?? null;
    // MER-0b · El tope de 24 horas por persona ya cuenta en el mercado: lo de antes se manda a ayer.
    const pedir = async (u, lineas, tarjeta = false) => (await db.query(`update operations set sent_at = sent_at - interval '25 hours' where user_id = $1 and sent_at > now() - interval '24 hours'`, [u]), MER.crearPedidoMercado(u, { negocio: B, clave: crypto.randomUUID(), lineas, modo: 'pickup', sub: 'call', dia: 'man', hora, regla, pago: tarjeta ? { tipo: 'tarjeta', pm: PM } : { tipo: 'local' } }, 'pruebas'));
    const cerrar = () => db.query(`update operations set status = 'cancelled', cancelled_at = now() where business_id = $1 and status = 'pending'`, [B]); // el tope de 3 sin contestar
    const pedidos = async () => Number((await q1(`select count(*)::int as n from operations where business_id = $1`, [B])).n);
    const linea = (o = {}) => ({ item: RES, q: 2, ch: { [CORTE]: [1], [GROSOR]: [0] }, k: { [CORTE]: ['En trozos'], [GROSOR]: ['Fino'] }, c: { [CORTE]: [50], [GROSOR]: [0] }, ...o });
    const con = (g, ix, k, c, base = linea()) => ({ ...base, ch: { ...base.ch, [g]: ix }, k: { ...base.k, [g]: k }, c: { ...base.c, [g]: c } });

    console.log('Lo que ven las pantallas');
    const pub = await VIVO.mercPublico(B, U), pr = (id) => pub.prods.find((x) => x.id === id), po = (id) => op0.prods.find((x) => x.id === id);
    ok(!!hora && pr(RES).grp.map((g) => g.id).join() === [CORTE, GROSOR, ADOBO].join() && pr(RES).grp[2].max === 2 && !pr(RES).grp[2].req && pr(RES).grp[0].o[1].cents === 50 && pr(RES).grp[0].o[2].off, 'la ficha trae todos los grupos en su orden, con centavos, tope y lo apagado');
    ok(JSON.stringify(po(RES).grp) === JSON.stringify(pr(RES).grp) && pr(RES).nota && pr(POLLO).nota && pr(AGU).nota && !pr(DIA).nota && pr(RES).opc.o.length === 2, 'el pedido trae los mismos; la nota se ofrece con opciones o por libra; `opc` sigue para la pantalla de antes');
    ok(pr(SIN).ago && !po(SIN).puede, 'un grupo obligatorio sin nada encendido: el producto no se puede pedir');

    console.log('11 · Grupos, tope, opción encendida y lo que se vio');
    const n0 = await pedidos();
    const malos = [
      ['falta un grupo obligatorio', { ...linea(), ch: { [CORTE]: [1] } }, 'Elige una opción en «Grosor» de «Bistec prd1».', 'Choose one option in “Thickness” for “Steak prd1”.'],
      ['dos en un grupo de una', con(CORTE, [0, 1], ['Entero', 'En trozos'], [0, 50]), 'Elige una opción en «Corte»'],
      ['tres en un grupo de dos', con(ADOBO, [0, 1, 2], ['Ajo', 'Orégano', 'Limón'], [30, 20, 10]), 'Elige hasta 2 opciones en «Adobado»'],
      ['la misma dos veces', con(ADOBO, [0, 0], ['Ajo', 'Ajo'], [30, 30]), 'cambió. Elígela otra vez.'],
      ['una opción apagada', con(CORTE, [2], ['Molido'], [0]), 'cambió. Elígela otra vez.', 'changed. Choose it again.'],
      ['otra etiqueta en ese lugar', con(CORTE, [1], ['Molido'], [50]), 'cambió. Elígela otra vez.'],
      ['otro precio del que vio', con(CORTE, [1], ['En trozos'], [0]), 'cambió. Elígela otra vez.'],
      ['sin la etiqueta', { ...linea(), k: undefined }, 'cambió. Elígela otra vez.'], ['sin los centavos', { ...linea(), c: undefined }, 'cambió. Elígela otra vez.'],
      ['una posición que no existe', con(CORTE, [9], ['En trozos'], [50]), 'cambió. Elígela otra vez.'], ['un grupo de otro producto', con(PUNTO, [0], ['Para hoy'], [0]), 'cambió. Elígela otra vez.'],
      ['el producto sin opciones encendidas', { item: SIN, q: 1, ch: {} }, 'no se puede pedir ahora'],
    ];
    for (const [que, l, es, en] of malos) { const r = await pedir(U, [l]); ok(!r.ok && r.msg.es.includes(es) && (!en || r.msg.en.includes(en)), `${que}: «${r.msg?.es ?? r.numero}»`); }
    const rx = await pedir(U, [{ item: POLLO, q: 1 }, { ...linea(), ch: {} }]);
    ok(!rx.ok && rx.opciones?.linea === 1 && rx.opciones.item === RES, 'el «no» dice qué línea hay que volver a elegir');
    ok(await pedidos() === n0 && P.retenidas.length === 0, 'ninguno dejó pedido ni retención');

    console.log('12 · El precio de la opción en línea, estimado, retención y pesaje');
    // Bistec 2 lb con trozos (+50) y ajo + limón (+40): 790/lb → $15.80; el mismo, fino y entero, 1 lb: $7.00; aguacate escogido (+15) × 2: $3.30.
    const r1 = await pedir(U, [{ ...con(ADOBO, [2, 0], ['Limón', 'Ajo'], [10, 30]), nota: '  sin hueso,\nen trozos chicos ' }, { item: RES, q: 1, ch: { [CORTE]: [0], [GROSOR]: [0] }, k: { [CORTE]: ['Entero'], [GROSOR]: ['Fino'] }, c: { [CORTE]: [0], [GROSOR]: [0] } },
      { item: AGU, q: 2, ch: { [PUNTO]: [2] }, k: { [PUNTO]: ['Escogido'] }, c: { [PUNTO]: [15] }, nota: 'maduritos' }], true);
    ok(r1.ok, `el pedido sale (${r1.numero ?? r1.msg?.es})`);
    const N = r1.numero, O = await opDe(N), L = await lineasDe(N), pg = await pago(O.id);
    ok(L.length === 3 && L[0].unit === 790 && L[0].tot === 1580 && L[1].unit === 700 && L[1].tot === 700 && L[2].unit === 165 && L[2].tot === 330, `líneas: 790/lb × 2, 700/lb × 1 y 165 × 2; dos cortes del mismo producto, dos líneas (${L.map((x) => x.tot)})`);
    const svc = Number((await q1(`select (service_fee_cents + small_order_fee_cents)::int as n from operations where id = $1::bigint`, [O.id])).n);
    ok(O.sub === 2610 && O.tax === 95 + 42 && O.total === 2610 + 137 + svc, `el estimado lleva las opciones y su impuesto (${O.sub} + ${O.tax} + ${svc})`);
    const hold = O.total + Math.round((1580 + 95 + 700 + 42) * 0.1);
    ok(pg.st === 'held' && pg.held === hold && P.retenidas.at(-1).centavos === hold, `se retiene el estimado + 10 % de lo que va por peso, con sus opciones (${pg.held})`);
    ok(L[0].ops.length === 4 && ((x) => x.gid === CORTE && x.ix === 1 && x.g.en === 'Cut' && x.o.es === 'En trozos' && x.o.en === 'In chunks' && x.cents === 50)(L[0].ops[0]) && L[0].ops.reduce((a, x) => a + x.cents, 0) === 90, 'la línea guarda etiqueta ES/EN y centavos de cada opción');
    ok(L[0].nota === 'sin hueso, en trozos chicos' && L[1].nota === null, 'y la nota, en una sola línea de texto');
    ok((await MER.pasoMercado(B, N, 'aceptar', DUENA)).ok, 'el mercado acepta');
    const foto = async () => (await q1(`insert into media (owner_kind, owner_id, url, uploaded_by, status, private) values ('user', $1::text, $2, $1::text::uuid, 'visible', true) returning id::text`, [DUENA, `privado/prd1-${RUN}-${hex()}.jpg`])).id;
    const p1 = await MER.pesarLinea(B, N, L[0].id, 1.9, await foto(), DUENA), p2 = await MER.pesarLinea(B, N, L[1].id, 1.05, await foto(), DUENA);
    const L2 = await lineasDe(N);
    ok(p1.ok && p2.ok && L2[0].fin === Math.round(790 * 1.9) && L2[1].fin === 735, `el pesaje cobra lo que pesó con sus opciones: 1.9 lb × 790 = ${L2[0].fin}`);
    // Agotado con sustituto: el aguacate no hay; proponen pollo (por libra).
    ok((await MER.noHay(B, N, L[2].id, POLLO, DUENA)).ok, 'no hay aguacate: proponen pollo');
    const pv = (await MER.vistaMercado(N, { userId: U })).props[0];
    ok((await MER.decidirSustituto(U, N, pv.id, true)).ok, 'el cliente lo acepta');
    const S = (await lineasDe(N)).find((x) => x.sub), fuera = (await lineasDe(N))[2];
    ok(fuera.st === 'out' && fuera.fin === 0 && S.unit === 400 && Array.isArray(S.ops) && S.ops.length === 0 && S.nota === 'maduritos', 'lo que no hubo, $0 con su opción; el sustituto a su precio, sin opciones y con la nota');
    // Pesa de más: sin el OK no se manda ni se cobra lo de más.
    ok((await MER.pesarLinea(B, N, S.id, 3, await foto(), DUENA)).ok && (await MER.pesarLinea(B, N, L[0].id, 5, await foto(), DUENA)).ok, 'pesan de más (5 lb y 3 lb)');
    const rm = await MER.pasoMercado(B, N, 'mandar', DUENA);
    ok(!rm.ok && /pasa lo retenido/.test(rm.msg.es), `no se manda sin pedir el OK (${rm.msg?.es?.slice(0, 60)})`);
    const vr = (await MER.vistaMercado(N, { userId: U })).t;
    const c0 = P.cobros.length; await MER.liquidarMercado(O.id);
    ok(vr.real > hold && P.cobros.length === c0 + 1 && P.cobros.at(-1)[1] === hold && (await pago(O.id)).amt === hold, `aunque se liquidara así (real ${vr.real}), nunca se captura más de lo retenido (${hold})`);

    console.log('12 · Existencias por artículo');
    const agu = (q, ix = 0) => ({ item: AGU, q, ch: { [PUNTO]: [ix] }, k: { [PUNTO]: [ix ? 'Para mañana' : 'Para hoy'] }, c: { [PUNTO]: [0] } });
    const quedan = async (id) => Number((await q1(`select stock_left::int as n from items where id = $1::bigint`, [id])).n);
    ok(await quedan(AGU) === 3, 'el pedido de 2 dejó 3');
    const rs = await pedir(U, [agu(2), agu(2, 1)]);
    ok(!rs.ok && rs.msg.es === '«Aguacate prd1»: solo quedan 3.' && await quedan(AGU) === 3, `2 para hoy + 2 para mañana con 3: «${rs.msg?.es}»`);
    const [ra, rb] = await Promise.all([pedir(U, [agu(1), agu(1, 1)]), pedir(U2, [agu(1), agu(1, 1)])]);
    ok([ra, rb].filter((x) => x.ok).length === 1 && await quedan(AGU) === 1, `dos pedidos de 2 a la vez con 3: entra uno y queda 1 (${await quedan(AGU)})`);
    const rd = await pedir(U, [{ item: DIA, q: 3 }]);
    ok(rd.ok && await quedan(DIA) === 7, `la cuenta del día que ya pasó vuelve a 10 y baja a 7 (${await quedan(DIA)})`);
    await cerrar();

    console.log('El inventario vuelve y la tasa sale de la ciudad');
    const pone = (id, n) => db.query(`update items set stock_left = $2, stock_day = case when stock_mode = 'day' then (now() at time zone 'America/New_York' - interval '6 hours')::date else stock_day end where id = $1::bigint`, [id, n]);
    await pone(AGU, 9); await pone(DIA, 9); await db.query(`update items set stock_mode = 'qty', stock_left = 9 where id = $1::bigint`, [POLLO]);
    const todo = () => pedir(U, [agu(2), agu(1, 1), { item: DIA, q: 3 }, { item: POLLO, q: 2 }]);
    const tres = async () => `${await quedan(AGU)}/${await quedan(DIA)}/${await quedan(POLLO)}`;
    let ri = await todo();
    ok(ri.ok && await tres() === '6/6/9', `descuenta 3 y 3; lo que va por peso no (${ri.msg?.es ?? await tres()})`);
    const dos = await Promise.all([MER.cancelarMercado(U, ri.numero), MER.cancelarMercado(U, ri.numero)]);
    ok(dos.filter((x) => x.ok).length === 1 && await tres() === '9/9/9', `cancelar dos veces a la vez: vuelve una sola vez (${await tres()})`);
    ri = await todo(); const rz = await MER.pasoMercado(B, ri.numero, 'rechazar', U, { m: 'agotado', t: '' });
    ok(rz.ok && await tres() === '9/9/9', `el mercado lo rechaza: vuelve (${await tres()})`);
    ri = await todo(); await db.query(`update operations set respond_by = now() - interval '1 minute' where number = $1`, [ri.numero]);
    await Promise.all([MER.vencerMercado({ numero: ri.numero }), MER.vencerMercado({ negocio: B })]);
    ok((await q1(`select status from operations where number = $1`, [ri.numero])).status === 'expired' && await tres() === '9/9/9', `vence: vuelve una sola vez (${await tres()})`);
    const a1 = await pedir(U, [agu(2)]), a2 = await pedir(U2, [agu(3)]); await db.query(`update operations set respond_by = now() - interval '1 minute' where number = any($1)`, [[a1.numero, a2.numero]]);
    await MER.vencerMercado({ negocio: B }); ok(a1.ok && a2.ok && await tres() === '9/9/9', `dos pedidos del mismo producto vencen a la vez: vuelve lo de los dos (${await tres()})`);
    ri = await todo(); await db.query(`update operations set sent_at = sent_at - interval '2 days' where number = $1`, [ri.numero]); await MER.cancelarMercado(U, ri.numero);
    ok(await tres() === '9/6/9', `la cuenta de otro día no vuelve a la de hoy (${await tres()})`);
    const t0 = (await q1(`select tax_rate::text as t from cities where id = 'hzl'`)).t;
    try {
      await db.query(`update items set tax_pct = 6 where id = $1::bigint`, [DIA]); await db.query(`update cities set tax_rate = 0.08 where id = 'hzl'`);
      ri = await pedir(U, [{ item: DIA, q: 6 }, agu(1)]);
      const oi = await q1(`select o.tax_cents::int as t, (select l.tax_pct::float from operation_lines l where l.operation_id = o.id and l.item_id = $2::bigint) as p, (select l.tax_pct::float from operation_lines l where l.operation_id = o.id and l.item_id = $3::bigint) as x from operations o where o.number = $1`, [ri.numero, DIA, AGU]);
      ok(ri.ok && oi.t === 48 && oi.p === 8 && oi.x === 0, `$6.00 al 8 % de la ciudad = 48 centavos; lo exento, 0 (${JSON.stringify(oi)})`);
    } finally { await db.query(`update cities set tax_rate = $1::numeric where id = 'hzl'`, [t0]); await db.query(`update items set tax_pct = 0 where id = $1::bigint`, [DIA]); }
    await db.query(`update items set stock_mode = 'none' where id = $1::bigint`, [POLLO]); await cerrar();

    console.log('13 · La nota');
    ok(!NOTA.notaLinea('x'.repeat(201)).ok && NOTA.notaLinea('ñ'.repeat(200)).ok && NOTA.notaLinea(' \n ').nota === null, 'hasta 200; vacía = sin nota');
    const antes13 = await pedidos();
    for (const t of ['llámame 570-555-0123', 'al 5 7 0 5 5 5 0 1 2 3', '５７０５５５０１２３', '570·555·0123', 'ana@correo.com', 'mira https://x.y', 'www.sitio.net', 've a carnes.com', 'wa.me/1570', 'bit.ly/abc'])
      { const r = await pedir(U, [{ item: POLLO, q: 1, nota: t }]); ok(!r.ok && r.msg.es === 'En la nota no van teléfonos, correos ni enlaces.' && r.msg.en === 'No phone numbers, emails or links in the note.' && r.opciones?.linea === 0, `«${t}» no pasa`); }
    ok(await pedidos() === antes13 && ['1/2 pulgada, 2.5 lb por paquete', 'delgado.me lo cortan fino', '12 piezas de 4 oz'].every((t) => NOTA.notaLinea(t).ok), 'sin pedido; y lo que se le dice a un carnicero sí pasa');
    const vC = await MER.vistaMercado(N, { userId: U }), vN = await MER.vistaMercado(N, { negocio: B }), vE = await MER.vistaMercado(N, { negocio: B, equipo: true });
    ok(vC.lineas[0].nota === 'sin hueso, en trozos chicos' && vN.lineas[0].nota === vC.lineas[0].nota && vN.lineas[0].unit === 790 && vN.lineas[0].opc[0].o.en === 'In chunks' && vN.lineas[0].opc[0].cents === 50, 'el cliente y el mercado ven la nota y las opciones (ES/EN, centavos)');
    ok(vE.lineas.every((x) => x.nota === null) && !JSON.stringify(vE).includes('sin hueso') && vE.lineas[0].opc.length === 4, 'el equipo mirando el panel ve las opciones y no la nota');
    const tx = await ATX.lineasMercTx({ id: U, cities: [] }, [N, 'M-1; drop', N]);
    ok(tx[N].length === 4 && tx[N][0].opc.length === 4 && tx[N][0].unit === 790 && tx[N][3].sustituto && !JSON.stringify(tx).includes('sin hueso') && !('nota' in tx[N][0]), 'Transacciones: cada línea con sus opciones y centavos, sin la nota');
    ok(Object.keys(await ATX.lineasMercTx({ id: U, cities: ['otra-ciudad'] }, [N])).length === 0, '… y solo en las ciudades de quien mira');

    console.log('14 · Lo de antes');
    const v1 = await pedir(U, [{ item: AGU, q: 1, o: 1 }, { item: POLLO, q: 1, o: null }]);
    const Lv = v1.ok ? await lineasDe(v1.numero) : [];
    ok(v1.ok && Lv[0].ops[0].o.es === 'Para mañana' && Lv[0].unit === 150, `el carrito de antes ({o}) entra con una opción de $0 (${v1.numero ?? v1.msg?.es})`);
    await db.query(`update items set stock_left = 5 where id = $1::bigint`, [AGU]);
    ok((await pedir(U, [{ item: AGU, q: 1, o: 2 }])).msg?.es.includes('cambió. Elígela otra vez.'), '… pero no con una que cuesta');
    ok((await pedir(U, [{ item: AGU, q: 1, o: null }])).msg?.es === 'Elige una opción en «Punto» de «Aguacate prd1».', '… ni sin elegir lo obligatorio');
    ok(!(await pedir(U, [{ item: RES, q: 1, o: 0 }])).ok, '… ni con una opción apagada en el grupo u otro grupo obligatorio');
    await db.query(`update operation_lines set options = '[{"g":{"es":"Punto","en":"Ripeness"},"o":{"es":"Para hoy","en":"For today"}}]'::jsonb where id = $1::bigint`, [Lv[0].id]);
    const vv = (await MER.vistaMercado(v1.numero, { userId: U })).lineas[0];
    ok(vv.ops[0] === 'Para hoy' && vv.opc[0].cents === 0 && vv.opc[0].o.en === 'For today' && vv.nota === null, 'una línea vieja {g, o} se sigue viendo');
    await cerrar();
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.query(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} prd1-corte: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
