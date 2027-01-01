// 13 dic (9al-6, decisiones BQ y CA F2; plan alcohol.md §4.3, §4.4, §4.6, §4.7, §9.2) · Entrega propia del alcohol, RAMP y la vuelta sin ID, de punta a
// punta con los archivos REALES (alcohol-entrega, alcohol-id, alcohol-edad, repartidor, repartidor-ofertas, pedidos, mercado, cobros, la pasarela y
// drive-dinero-calculo) transpilados por pruebas/lib/ts-servidor.cjs, contra la base de la corrida y el simulador de pagos. Lo que la app hace corre con
// una SESIÓN REAL del rol de la app (tolatino_app: la DATABASE_URL_APP que base.sh deja y servir.sh usa; nunca «set local role», que deja la sesión
// del dueño y acceso_es_dueno() la ve); lo que se prepara y se mira, como el dueño. Los pedidos llevan artículos REALES (items con su clase y sus ml).
//   1. RAMP: el negocio sube la constancia (nace en revisión; vencida no entra); el negocio no la escribe directo ni la aprueba; la aprueba el equipo y
//      queda vigente; el repartidor sin RAMP no puede llevar alcohol (repartidor_puede_alcohol).
//   2. Quién lo lleva: ofrecer / misOfertas / aceptarOferta / asignarRepartidor no le dan un pedido con alcohol al repartidor sin RAMP (ni la base:
//      operations_alcohol_repartidor); la constancia que vence a mitad de turno impide recoger uno nuevo, pero lo que ya salió se termina.
//   3. «Entregado» de comida con tarjeta (pollo $14 + six-pack $12, impuesto 6 %, entrega $4.99, servicio $2.08, propina $3): sin revisión, sin ubicación,
//      lejos o con la revisión vieja, no (servidor y base); cerca y reciente, sí; el doble toque no repite; se cobra todo (al centavo).
//   4. Nunca en la puerta (base); Drive sin repartidor del negocio no se marca entregado (base).
//   5. Cada uno de los 7 resultados que no entregan: el repartidor avisa que vuelve (con lo que anotó, no otro), «Entregado» no pasa, «Volvió a la tienda»
//      lo cierra como devuelto una vez.
//   6. La vuelta con dinero: comida con tarjeta → se devuelve el six-pack con su impuesto ($12.72) y se cobra lo demás ($37.63 − $12.72 = $24.91); mercado
//      (retenido, o ya cobrado porque el cliente aprobó el peso antes de salir) → se cobra lo real y vuelve el six-pack: neto $21.91; en efectivo, $0 y el
//      aviso no promete devolución. La cuenta con descuento y la reposición, al centavo. Quién confirma la vuelta (solo el equipo del negocio con pedidos,
//      tras el aviso del repartidor). El proceso cae después de cerrar: el barrido lo termina una vez; a los 7 días sin terminar, abre su alerta.
//   7. Mostrador: «Lo recogió» sin el pedido listo o sin la revisión del equipo, no (servidor y base); con ella, sí. Sin ID en el mostrador: se cierra
//      como devuelto (el alcohol se queda en la tienda).
//   8. planCierre (Drive, 9al-12): devuelveLineas devuelve el alcohol al cliente con cargo a la parte del negocio, antes del recobro.
// Precondiciones propias (corre dos veces seguidas): su negocio, su gente y sus pedidos (sufijo al azar). No está en el reparto del CI (lo registra 9al-9).
const ENT = require('../lib/entorno.cjs');
const { declarar } = require('../lib/acceso-firmado.cjs'); // Seguridad · S-03: quién pide, firmado como lo firma la app
const { cargar } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), CIU = 'hzl';
process.env.TOLATINO_ENTORNO = 'pruebas';

const D = cargar('apps/web/lib/db.ts');
const db = D.db();
// La app: la MISMA db.ts con la URL del rol de la app (su propia sesión, sin superusuario).
// La URL de la app la deja base.sh en los secretos (DATABASE_URL_APP, la que usa servir.sh). Las dos piscinas se hacen aquí (la de la dueña ya está
// hecha): después la db.ts solo mira que la variable exista.
process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
const DA = cargar('apps/web/lib/db.ts');
const dbApp = DA.db();
const q = async (s, v = []) => (await db.query(s, v)).rows;
const q1 = async (s, v = []) => (await q(s, v))[0];
const err = async (s, v = []) => { try { await db.query(s, v); return null; } catch (e) { return String(e.message); } };
const enApp = async (f) => { const c = await dbApp.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };
const errApp = async (acc, s, v = []) => { try { await enApp(async (c) => { await declarar(c, acc); await c.query(s, v); }); return null; } catch (e) { return String(e.message); } };
// Pasa el tiempo (como el dueño, sin disparadores: la revisión y la constancia son de solo inserción / solo cambian de estado).
const atrasar = async (s, v = []) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(s, v); await c.query('commit'); } finally { c.release(); } };

// Seguridad · S-02 (0471) · Lo que corre como la app declara quién pide DE VERDAD (lib/acceso-db.ts firmado), también los cobros: el doble de
// ts-servidor no declara y, con RLS en los cobros, la app no los vería.
const AC = cargar('apps/web/lib/acceso-db.ts', { './db': DA });
class ErrorStripe extends Error {}
const P = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': DA, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisados = [];
const avisos = { avisar: async (_u, t, v) => { avisados.push({ t, v }); return true; }, avisarMuchos: async () => undefined, avisarNegocio: async (_b, t, v) => { avisados.push({ t, v }); return true; },
  avisarPedido: async () => undefined, avisarEntregado: async () => undefined };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': DA, './acceso-db': AC, '@/lib/acceso-db': AC, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': DA, './acceso-db': AC, '@/lib/acceso-db': AC, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {} });
const DR = cargar('apps/web/lib/drive-dinero.ts', { './db': DA, './acceso-db': AC, '@/lib/acceso-db': AC, './cobros': cobros, './dinero-alertas': alertas, './pagos/pasarela': { pasarela: P }, './admin': { auditar: async () => undefined } });
const K = cargar('apps/web/lib/drive-dinero-calculo.ts');
const MG = cargar('apps/web/lib/margenes.ts', { './db': DA, './acceso-db': AC, '@/lib/acceso-db': AC, './admin': { auditar: async () => undefined }, './pagos/pasarela': { pasarela: P } });
const MER = require('../lib/merc-visto.cjs')(cargar('apps/web/lib/mercado.ts', { './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': DA }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './merc-opciones': cargar('apps/web/lib/merc-opciones.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './alcohol-venta': cargar('apps/web/lib/alcohol-venta.ts', { './db': DA, './acceso-db': AC, '@/lib/acceso-db': AC, './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'), './alcohol-edad': { declararEdad: async () => ({ ok: false, error: 'sin-edad' }) } }), './dias-especiales': {}, './cobros': cobros, './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './db': DA, './acceso-db': AC, '@/lib/acceso-db': AC, './menu': { AGOTADO_SQL: 'false' },
  './pagos/pasarela': { pasarela: P }, './pagos/verificacion': { bancoPide: () => null, pideVerificar: () => null }, './pedir': {}, './avisos': avisos, './dinero-alertas': alertas, './margenes': MG,
  './drive-dinero': DR, './drive-dinero-calculo': K, './drive-despacho': {} }));
const RC = cargar('apps/web/lib/reparto-comun.ts');
const ED = cargar('apps/web/lib/alcohol-edad.ts', { './acceso-db': AC });
const ID = cargar('apps/web/lib/alcohol-id.ts', { './acceso-db': AC, './alcohol-edad': ED });
// repartidor ↔ alcohol-entrega se llaman el uno al otro: entran por su nombre. «caer»: el proceso cae después de cerrar la vuelta (una vez).
let AE = null, RP = null, caer = false;
const aeNom = { __esModule: true, motivoEntrega: (...a) => AE.motivoEntrega(...a), volverConAlcohol: (...a) => AE.volverConAlcohol(...a) };
const config = { valor: async (k) => ({ entrega_codigo_intentos: 5, oferta_seg: 60, rep_mensajes_max: 20 })[k] ?? 30, valores: async () => ({}), cfgSql: (k) => `cfg_int('${k}')` };
RP = cargar('apps/web/lib/repartidor.ts', { './recibe-otra': { recibeDelReparto: async () => new Map() }, './pedido-sin-cobro': require('../lib/sin-cobro-real.cjs')(DA, P, AC), './repartidor-pase': require('../lib/pase-real.cjs')(DA), './db': DA, './acceso-db': AC, '@/lib/acceso-db': AC, './avisos': avisos, './cobros': cobros, './config': config, './correo/recibos': { reciboPedido: async () => undefined },
  './drive-despacho': { driveVivo: async () => false, driveRecogido: async () => false }, './mercado': MER, './repartidor-admin': { incidenciaACola: async () => undefined }, './reparto-comun': RC, './ruta': { empezar: async () => null },
  './alcohol-entrega': aeNom });
const rpNom = { __esModule: true, liquidarVueltaMercado: async (id) => { if (caer) { caer = false; throw new Error('el proceso cayó'); } return RP.liquidarVueltaMercado(id); } };
const DSO = cargar('apps/web/lib/devolucion-sola.ts', { './db': DA, './acceso-db': AC, './cobros': cobros, './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './dinero-alertas': alertas, './avisos': avisos });
AE = cargar('apps/web/lib/alcohol-entrega.ts', { './alcohol-id': ID, './db': DA, './acceso-db': AC, '@/lib/acceso-db': AC, './reparto-comun': RC, './avisos': avisos, './cobros': cobros, './repartidor': rpNom,
  './cupon-seguidores': cargar('apps/web/lib/cupon-seguidores.ts', { './db': DA, './acceso-db': AC, '@/lib/acceso-db': AC }), './dinero-alertas': alertas,
  './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './devolucion-sola': DSO });
const OF = cargar('apps/web/lib/repartidor-ofertas.ts', { './repartidor-pase': require('../lib/pase-real.cjs')(DA), './config': config, './db': DA, './acceso-db': AC, '@/lib/acceso-db': AC, './reparto-comun': RC, './admin': { auditar: async () => undefined }, './ruta': { empezar: async () => null }, './ruta-servidor': {},
  './drive-despacho': { driveVivo: async () => false, driveRecogido: async () => false } });
const PE = cargar('apps/web/lib/pedidos.ts', { './reparto-comun': RC, './sin-cobros': cargar('apps/web/lib/sin-cobros.ts', { './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './noche-comun': cargar('apps/web/lib/noche-comun.ts') }), './pedido-sin-cobro': require('../lib/sin-cobro-real.cjs')(DA, P, AC), './vista-equipo': { soloLectura: () => false }, './devolucion-sola': {}, './ve-telefono': cargar('apps/web/lib/ve-telefono.ts', { './config': config }), './pedido-tarde-comun': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/pedido-tarde-comun.ts'), './alergia-pedido': { alergiaEspera: async () => null, errorAlergia: () => null }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': DA }), './encargos-comun': {}, './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts'), './encargos-ciclo': { cobrarAntesDeEntregar: async () => undefined }, './cobros': cobros, './db': DA, './acceso-db': AC, '@/lib/acceso-db': AC, './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './pedir': { hora: () => '' }, './avisos': avisos,
  './correo/recibos': { reciboPedido: async () => undefined }, './drive-panel': {}, './repartidor-ofertas': OF, './resena-pedir': {}, './alcohol-entrega': aeNom });

const PM = 'pm_sim_visa_4242';
const POLLO = 1400, SIX = 1200, TAX = 6, ENV = 499, SVC = 208, TIP = 300;
const TAXC = Math.round(POLLO * TAX / 100) + Math.round(SIX * TAX / 100); // 84 + 72
const ALC = SIX + Math.round(SIX * TAX / 100); // 1272: lo que vuelve por el six-pack
const CASA = { lat: 40.9584, lng: -75.9746 }, CERCA = { lat: 40.9588, lng: -75.9746 }, LEJOS = { lat: 40.9700, lng: -75.9746 };
const num12 = () => String(1e11 + crypto.randomInt(0, 8e11));
const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
const p2 = (n) => String(n).padStart(2, '0');
const vista = (o = {}) => ({ vista: true, tipo: 'licencia', estado: 'PA', nacimiento: '1980-03-14', vence: '2033-06-30', fotoCoincide: true, nombreCoincide: true, sobrio: true, ...o });

async function main() {
  const t0 = Date.now();
  const persona = async (n) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Al6', $3, true) returning id::text`, [await telNuevo(), n, CIU])).id;
  const [duena, ana, dario, eli, fede, eva] = [await persona('Duena'), await persona('Ana'), await persona('Dario'), await persona('Eli'), await persona('Fede'), await persona('Eva')];
  const B = `a9al6-${RUN}`, acct = `acct_sim_al6${RUN}`;
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address, owner_user_id) values ($1, $2, 'NEG-FOOD', $3, 'active', '{pedidos}', '+15705550142', '12 N Wyoming St, Hazleton PA 18201', $4::uuid)`, [B, CIU, `Prueba al6 ${RUN}`, duena]);
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, acct]);
  await q(`insert into delivery_settings (business_id, auto_offer, proof) values ($1, false, false) on conflict (business_id) do update set auto_offer = false, proof = false`, [B]);
  await q(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2::uuid, 'owner', 'Duena Al6', 'active'), ($1, $3::uuid, 'staff', 'Fede Al6', 'active')`, [B, duena, fede]);
  await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}') on conflict (user_id) do update set status = 'active', role = 'admin', cities = '{}'`, [eva]);
  const drv = async (u, n) => (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, status, online) values ($1, $2::uuid, $3, $4, 'active', true) returning id::text`, [B, u, n, await telNuevo()])).id;
  const dDario = await drv(dario, 'Dario Al6'), dEli = await drv(eli, 'Eli Al6');
  const dir = (await q1(`insert into user_addresses (user_id, street, zip, city_id, geo) values ($1::uuid, '450 Alter St', '18201', $2, st_setsrid(st_makepoint($3, $4), 4326)::geography) returning id::text`, [ana, CIU, CASA.lng, CASA.lat])).id;
  const detalles = (o = {}) => JSON.stringify({ to: { label: 'Casa', street: '450 Alter St', apt: null, zip: '18201', mi: 1.2, addressId: o.addressId === undefined ? dir : o.addressId }, drop: { drop: o.drop ?? 'mano', at: [], note: null } });
  // Los artículos REALES del negocio: la línea lleva su item_id y la clase sale del artículo (con 0442, su disparador la copia; sin él, se lee del artículo).
  const itPollo = (await q1(`insert into items (business_id, name, price_cents, tax_pct) values ($1, '{"es":"Pollo guisado","en":"Stewed chicken"}', $2, $3) returning id::text`, [B, POLLO, TAX])).id;
  const itSix = (await q1(`insert into items (business_id, name, price_cents, tax_pct, restricted, age_min, alcohol_class, alcohol_ml, alcohol_abv)
      values ($1, '{"es":"Six-pack de cerveza","en":"Beer six-pack"}', $2, $3, 'alcohol', 21, 'cerveza', 2130, 5) returning id::text`, [B, SIX, TAX])).id;
  const lineas = async (op, conAlcohol = true) => {
    await q(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct) values ($1::bigint, $2::bigint, '{"es":"Pollo guisado","en":"Stewed chicken"}', 1, $3, $3, $4)`, [op, itPollo, POLLO, TAX]);
    if (conAlcohol) await q(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct) values ($1::bigint, $2::bigint, '{"es":"Six-pack de cerveza","en":"Beer six-pack"}', 1, $3, $3, $4)`, [op, itSix, SIX, TAX]);
  };
  // Un pedido de comida con alcohol (sin cobro: efectivo) — para lo que no es dinero.
  const pedido = async (o = {}) => {
    const num = o.num ?? num12();
    const id = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, client_key, is_test, alcohol, driver_id, subtotal_cents, tax_cents, total_cents, details, confirmed_at)
       values ($1, 'order', $2, $3, $4::uuid, 'confirmed', $5, $6, 'entrega', $7::uuid, true, true, $8::bigint, $9, $10, $11, $12::jsonb, now()) returning id::text`,
      [num, CIU, o.negocio ?? B, ana, o.stage ?? 'on_the_way', o.modo ?? 'delivery', crypto.randomUUID(), o.driver === undefined ? dDario : o.driver, POLLO + SIX, TAXC, POLLO + SIX + TAXC, detalles(o)])).id;
    await lineas(id, o.conAlcohol !== false);
    return { op: id, num };
  };
  // Comida con tarjeta, como la deja pedir.ts: retenida y cobrada al aceptar, a nombre del negocio (lleva alcohol).
  const regla = (await q1(`select v.regla_id::text as r from margen_vigente($1) v`, [CIU])).r;
  const TOTAL = POLLO + SIX + TAXC + ENV + SVC + TIP;
  const comida = async (o = {}) => {
    const num = num12();
    const ret = await D.tx((c) => cobros.retenerPedido({ negocio: B, cuenta: acct, clave: crypto.randomUUID(), total: TOTAL, subtotal: POLLO + SIX, pm: PM, userId: ana, numero: num, regla, cargos: SVC, alcohol: true }, c)); // S-02 (0471): dentro de una transacción (la de la dueña), como en la app
    if (!ret.ok) throw new Error('retener: ' + ret.codigo);
    const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, client_key, is_test, alcohol, driver_id, subtotal_cents, tax_cents, total_cents,
         delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id, details, confirmed_at)
       values ($1, 'order', $2, $3, $4::uuid, 'confirmed', 'on_the_way', 'delivery', 'app', $5::uuid, true, true, $6::bigint, $7, $8, $9, $10, $11, 0, $12, 0, $13::bigint, $14::jsonb, now()) returning id::text`,
      [num, CIU, B, ana, crypto.randomUUID(), o.driver ?? dDario, POLLO + SIX, TAXC, TOTAL, ENV, TIP, SVC, regla, detalles()])).id;
    await lineas(op);
    await D.tx((c) => cobros.registrarRetencion(c, { opId: op, userId: ana, negocio: B, city: CIU, total: TOTAL, comision: ret.comision, servicio: ret.servicio, r: ret, pm: PM }));
    if (!(await cobros.cobrarOperacion(op))?.ok) throw new Error('cobrar');
    return { op, num };
  };
  // Mercado con envío, pesado y retenido (se cobra al entregar): lo estimado = lo real con las dos líneas.
  const EST = POLLO + SIX + TAXC + ENV + SVC;
  const mercado = async (det = 'camino') => {
    const num = `M-${crypto.randomInt(1e8, 2e9)}`;
    const ret = await D.tx((c) => cobros.retenerPedido({ negocio: B, cuenta: acct, clave: crypto.randomUUID(), total: EST, subtotal: POLLO + SIX, pm: PM, userId: ana, numero: num, tipo: 'merc', regla, cargos: SVC, alcohol: true }, c)); // S-02 (0471): dentro de una transacción (la de la dueña), como en la app
    if (!ret.ok) throw new Error('retener mercado: ' + ret.codigo);
    const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, pay_mode, client_key, is_test, alcohol, driver_id, subtotal_cents, tax_cents, total_cents,
         delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id, details, confirmed_at)
       values ($1, 'market_order', $2, $3, $4::uuid, 'confirmed', $14, 'on_the_way', 'delivery', 'app', $5::uuid, true, true, $6::bigint, $7, $8, $9, $10, 0, 0, $11, 0, $12::bigint, $13::jsonb, now()) returning id::text`,
      [num, CIU, B, ana, crypto.randomUUID(), dDario, POLLO + SIX, TAXC, EST, ENV, SVC, regla, JSON.stringify({ ...JSON.parse(detalles()), sub: 'call', est_cents: EST, hold_est_cents: EST, weighed_at: new Date().toISOString() }), det])).id;
    await lineas(op);
    await D.tx((c) => cobros.registrarRetencion(c, { opId: op, userId: ana, negocio: B, city: CIU, total: EST, comision: ret.comision, servicio: ret.servicio, r: ret, pm: PM }));
    return { op, num };
  };
  const pagos = async (op) => q1(`select coalesce(sum(amount_cents) filter (where status in ('captured', 'partially_refunded', 'refunded')), 0)::int as cobrado, coalesce(sum(refunded_cents), 0)::int as devuelto,
      coalesce(sum(case when status = 'released' then held_cents when status in ('captured', 'partially_refunded', 'refunded') then held_cents - amount_cents else 0 end), 0)::int as liberado, count(*) filter (where status = 'held')::int as retenidos from payments where operation_id = $1::bigint and kind in ('full', 'extra')`, [op]);
  const estado = (op) => q1(`select status, stage, status_detail as det from operations where id = $1::bigint`, [op]);

  console.log('1 · La constancia RAMP');
  const llave = () => `privado/ramp/${crypto.randomUUID()}.jpg`;
  const hoy = (await q1(`select fecha_en_ciudad($1, now())::text as h`, [CIU])).h;
  const dia = (n) => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; };
  ok(!(await AE.puedeLlevarAlcohol(dario, B)), 'sin constancia, Dario no puede llevar alcohol');
  const vieja = await AE.subirRamp(duena, dDario, llave(), dia(-1));
  ok(!vieja.ok && /venció/.test(vieja.msg.es) && /expired/.test(vieja.msg.en), `una constancia vencida no entra (${vieja.ok ? 'entró' : vieja.msg.es})`);
  const ajena = await AE.subirRamp(ana, dDario, llave(), dia(365));
  ok(!ajena.ok, 'quien no es del negocio no sube la constancia de su repartidor');
  const s1 = await AE.subirRamp(duena, dDario, llave(), dia(365));
  ok(s1.ok && (await q1(`select status from driver_alcohol_certs where id = $1::bigint`, [s1.id])).status === 'review' && !(await AE.puedeLlevarAlcohol(dario, B)), 'la dueña la sube: nace en revisión y todavía no lleva');
  ok(/permission denied|42501|solo con sus funciones/.test(await errApp(`negocio:${B}`, `insert into driver_alcohol_certs (user_id, driver_id, business_id, city_id, object_key, expires_on, status, created_by, reviewed_by, reviewed_at) values ($1::uuid, $2::bigint, $3, $4, $5, $6::date, 'approved', $7::uuid, $7::uuid, now())`, [dario, dDario, B, CIU, llave(), dia(365), duena]) ?? ''),
    'el negocio no escribe la constancia directo (aprobada, sin el equipo): la app no tiene insert');
  ok(/permission denied|42501/.test(await errApp(`negocio:${B}`, `update driver_alcohol_certs set status = 'approved' where id = $1::bigint`, [s1.id]) ?? ''), 'ni la aprueba con un update');
  ok((await dbApp.query('select current_user as u, acceso_es_dueno() as d')).rows[0].u === 'tolatino_app' && (await dbApp.query('select acceso_es_dueno() as d')).rows[0].d === false,
    'lo de la app corre con una sesión real de tolatino_app (no es la dueña)');
  const hal = await persona('Hal');
  await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{rdg}') on conflict (user_id) do update set status = 'active', role = 'admin', cities = '{rdg}'`, [hal]);
  const rh = await AE.revisarRamp(hal, s1.id, true, null);
  ok(!rh.ok && /otra ciudad/.test(rh.msg.es) && (await q1(`select status from driver_alcohol_certs where id = $1::bigint`, [s1.id])).status === 'review', `el equipo de otra ciudad no la aprueba (${rh.ok ? 'aprobó' : rh.msg.es})`);
  const rd = await AE.revisarRamp(duena, s1.id, true, null);
  ok(!rd.ok && (await q1(`select status from driver_alcohol_certs where id = $1::bigint`, [s1.id])).status === 'review', 'la dueña (que no es del equipo) no la aprueba');
  const rv = await AE.revisarRamp(eva, s1.id, true, null);
  ok(rv.ok && (await AE.puedeLlevarAlcohol(dario, B)) && !(await AE.puedeLlevarAlcohol(eli, B)), 'la aprueba el equipo: Dario lleva; Eli (sin constancia) no');
  const lista = await AE.rampDeNegocio(B, { negocio: B });
  ok(lista.length === 1 && lista[0].vigente === true, `el negocio ve su constancia vigente (${lista.length})`);
  // Quien es del equipo y también repartidor (de otro negocio) no aprueba la suya.
  const ota = await persona('Ota');
  const B2 = `a9al6b-${RUN}`;
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address, owner_user_id) values ($1, $2, 'NEG-FOOD', $3, 'active', '{pedidos}', '+15705550143', '14 N Wyoming St, Hazleton PA 18201', $4::uuid)`, [B2, CIU, `Prueba al6b ${RUN}`, ota]);
  await q(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2::uuid, 'owner', 'Ota Al6', 'active')`, [B2, ota]);
  const dEva = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, status, online) values ($1, $2::uuid, 'Eva Al6', $3, 'active', false) returning id::text`, [B2, eva, await telNuevo()])).id;
  const se = await AE.subirRamp(ota, dEva, llave(), dia(200));
  const ap = se.ok ? await AE.revisarRamp(eva, se.id, true, null) : se;
  ok(se.ok && !ap.ok && /tu propia constancia/.test(ap.msg.es) && (await q1(`select status from driver_alcohol_certs where id = $1::bigint`, [se.id])).status === 'review', `del equipo y repartidor: no aprueba su propia constancia (${ap.ok ? 'aprobó' : ap.msg.es})`);
  // Rechazada no pasa a aprobada (ni por la función ni a mano).
  const rj = await AE.revisarRamp(eva, se.id, false, 'ilegible');
  const ra = await AE.revisarRamp(hal, se.id, true, null);
  ok(rj.ok === false && /tu propia/.test(rj.msg.es), 'ni la rechaza (es la suya)');
  const sx = await AE.subirRamp(ota, dEva, llave(), dia(200));
  const fx = await q1(`select status, ended_by::text as by from driver_alcohol_certs where id = $1::bigint`, [se.id]);
  ok(sx.ok && fx.status === 'withdrawn' && fx.by === ota, 'subir otra reemplaza la que estaba en revisión (queda retirada, con quién)');
  await q(`update staff_members set cities = '{}' where user_id = $1::uuid`, [hal]);
  const rj2 = await AE.revisarRamp(hal, sx.id, false, 'ilegible');
  const ra2 = await AE.revisarRamp(hal, sx.id, true, null);
  ok(!ra.ok && rj2.ok && !ra2.ok && (await q1(`select status from driver_alcohol_certs where id = $1::bigint`, [sx.id])).status === 'rejected'
    && /solo cambia de estado/.test(await err(`update driver_alcohol_certs set status = 'approved', reviewed_by = $2::uuid, reviewed_at = now(), reject_code = null where id = $1::bigint`, [sx.id, hal]) ?? ''),
    'rechazada no pasa a aprobada (la función dice «ya»; la base no deja el cambio)');
  // El equipo revoca una aprobada; el negocio retira la suya: queda quién.
  const sE = await AE.subirRamp(duena, dEli, llave(), dia(100));
  await AE.revisarRamp(eva, sE.id, true, null);
  ok(await AE.puedeLlevarAlcohol(eli, B), 'Eli, aprobada, lleva…');
  const rv2 = await AE.revocarRamp(eva, sE.id);
  const rvx = await AE.revocarRamp(hal, sE.id);
  const fE = await q1(`select status, ended_by::text as by, ended_at is not null as fin from driver_alcohol_certs where id = $1::bigint`, [sE.id]);
  ok(rv2.ok && !rvx.ok && fE.status === 'withdrawn' && fE.by === eva && fE.fin && !(await AE.puedeLlevarAlcohol(eli, B)), '…el equipo se la revoca: retirada, con quién y cuándo; ya no lleva');
  const sE2 = await AE.subirRamp(duena, dEli, llave(), dia(100));
  const rt = await AE.retirarRamp(duena, sE2.id);
  ok(rt.ok && (await q1(`select ended_by::text as by from driver_alcohol_certs where id = $1::bigint`, [sE2.id])).by === duena, 'la que retira el negocio dice quién la retiró');
  ok(/dice quién/.test(await err(`update driver_alcohol_certs set status = 'withdrawn' where id = $1::bigint`, [s1.id]) ?? ''), 'retirarla sin decir quién, no');

  console.log('1b · Quién lo lleva para la venta (alcohol_quien_lleva de 0442, misma firma)');
  ok((await AE.quienLlevaAlcohol(B, null, ['cerveza'])) === null, 'sin licencia de licor vigente: nadie');
  // La licencia del negocio, verificada y con transportista vigente (como la deja el equipo en 9al-1; aquí escrita directo, sin disparadores).
  const lic = (await q1(`insert into licenses (business_id, city_id, kind, title, status, source, number, verified_at) values ($1, $2, 'pa_plcb', '{}', 'valid', 'panel', $3, now()) returning id::text`, [B, CIU, `R-${RUN}`])).id;
  await atrasar(`insert into alcohol_licenses (license_id, business_id, city_id, type_key, expires_on, transportista, transportista_expires_on, verified_at, verified_by, verified_how)
    values ($1::bigint, $2, $3, 'R', $4::date, true, $4::date, now(), $5::uuid, 'registro_plcb')`, [lic, B, CIU, dia(300), eva]);
  ok((await q1(`select alcohol_licencia_vigente($1) is not null as x`, [B])).x, 'con la licencia vigente…');
  ok((await AE.quienLlevaAlcohol(B, null, ['cerveza'])) === 'repartidor' && (await AE.quienLlevaAlcohol(B, null, ['licor'])) === null, '…el repartidor del negocio con RAMP lleva cerveza; licor (fuera de lo que la regla deja entregar), no');
  await atrasar(`update driver_alcohol_certs set expires_on = $2::date where id = $1::bigint`, [s1.id, dia(-1)]);
  ok((await AE.quienLlevaAlcohol(B, null, ['cerveza'])) === null, 'con la RAMP vencida (el único que la tenía), la venta a domicilio no tiene quién lo lleve');
  await atrasar(`update driver_alcohol_certs set expires_on = $2::date where id = $1::bigint`, [s1.id, dia(365)]);
  ok((await q1(`select count(*)::int as n from pg_proc where proname = 'alcohol_quien_lleva'`)).n === 1, 'una sola alcohol_quien_lleva (sin otra sobrecarga)');

  console.log('2 · Quién lo lleva: ofertas, aceptar, asignar y la base');
  const A = await pedido({ stage: 'ready', driver: null });
  const of = await OF.ofrecer(B, A.num, duena, null);
  ok(of.ok && of.avisos.length === 1 && of.avisos[0].uid === dario, `ofrecer a los que están en línea: solo a Dario (${of.ok ? of.avisos.length : of.msg.es})`);
  const fid = (await q1(`select id::text from delivery_offers where operation_id = $1::bigint and status = 'open'`, [A.op])).id;
  ok(!(await OF.misOfertas(eli)).some((x) => x.numero === A.num) && (await OF.misOfertas(dario)).some((x) => x.numero === A.num), 'Eli no ve la oferta; Dario sí');
  const ae = await OF.aceptarOferta(eli, fid);
  ok(!ae.ok && /RAMP/.test(ae.msg.es) && (await q1(`select driver_id from operations where id = $1::bigint`, [A.op])).driver_id === null, `Eli no la acepta (${ae.ok ? 'aceptó' : ae.msg.es})`);
  await q(`update delivery_offers set status = 'cancelled' where id = $1::bigint`, [fid]);
  const oe = await OF.ofrecer(B, A.num, duena, dEli);
  ok(!oe.ok && /RAMP/.test(oe.msg.es), `ofrecérsela a Eli en particular, no (${oe.ok ? 'se ofreció' : oe.msg.es})`);
  const as = await RP.asignarRepartidor(B, A.num, dEli, duena);
  ok(!as.ok && /RAMP/.test(as.msg.es), `asignársela a Eli desde el panel, no (${as.ok ? 'asignó' : as.msg.es})`);
  ok(/no puede llevar alcohol/.test(await err(`update operations set driver_id = $2::bigint where id = $1::bigint`, [A.op, dEli]) ?? ''), 'la base tampoco deja (operations_alcohol_repartidor)');
  const of2 = await OF.ofrecer(B, A.num, duena, null);
  const fid2 = (await q1(`select id::text from delivery_offers where operation_id = $1::bigint and status = 'open'`, [A.op]))?.id;
  const ad = of2.ok ? await OF.aceptarOferta(dario, fid2) : of2;
  ok(ad.ok && (await q1(`select driver_id::text as d from operations where id = $1::bigint`, [A.op])).d === dDario, `Dario la acepta (${ad.ok ? 'ok' : ad.msg.es})`);
  ok((await AE.quienLlevaAlcohol(B, A.op)) === 'repartidor', 'el pedido de Dario: lo lleva el repartidor (alcohol_quien_lleva_op)');
  // La constancia vence a mitad de turno: lo que no ha salido no lo recoge; lo que ya salió se termina.
  const Y = await pedido({ stage: 'on_the_way' });
  await atrasar(`update driver_alcohol_certs set expires_on = $2::date where id = $1::bigint`, [s1.id, dia(-1)]);
  const rec = await RP.pasoRepartidor(dario, A.num, 'recogi');
  ok(!rec.ok && /RAMP/.test(rec.msg.es) && (await estado(A.op)).stage === 'ready', `con la constancia vencida hoy no recoge el pedido con alcohol (${rec.ok ? 'recogió' : rec.msg.es})`);
  await ID.revisarId(dario, 'repartidor', Y.op, vista(), CERCA);
  const fin = await RP.pasoRepartidor(dario, Y.num, 'entregado', POLLO + SIX + TAXC); // en efectivo: lo que cobró
  ok(fin.ok && (await estado(Y.op)).status === 'done', `pero el que ya iba en camino lo termina (${fin.ok ? 'entregado' : fin.msg.es})`);
  await atrasar(`update driver_alcohol_certs set expires_on = $2::date where id = $1::bigint`, [s1.id, dia(365)]);
  const rec2 = await RP.pasoRepartidor(dario, A.num, 'recogi');
  ok(rec2.ok && (await estado(A.op)).stage === 'on_the_way', 'renovada, lo recoge');

  console.log('3 · «Entregado» de comida con tarjeta (al centavo)');
  const C = await comida();
  const p0 = await pagos(C.op);
  ok(p0.cobrado === TOTAL && TOTAL === 3763, `cobrado al aceptar: ${p0.cobrado} (pollo 1400 + six-pack 1200 + impuesto 156 + entrega 499 + servicio 208 + propina 300 = 3763)`);
  const sinR = await RP.pasoRepartidor(dario, C.num, 'entregado');
  ok(!sinR.ok && /primero revisa la identificación/.test(sinR.msg.es) && /first check the ID/.test(sinR.msg.en), `sin revisión, no (${sinR.ok ? 'entregó' : sinR.msg.es})`);
  ok(/no se entrega sin la identificación revisada \(sin_revision\)/.test(await err(`update operations set status = 'done', stage = 'delivered', done_at = now() where id = $1::bigint`, [C.op]) ?? ''), 'la base tampoco (operations_alcohol_entregado: sin_revision)');
  const misE = (await RP.misEntregas(dario, C.num))[0];
  ok(misE && misE.alcohol === true && misE.revisionOk === false && misE.entrega?.drop === 'mano', 'el repartidor ve «lleva alcohol», sin revisión, y la entrega en mano');
  const r1 = await ID.revisarId(dario, 'repartidor', C.op, vista(), LEJOS);
  const lej = await RP.pasoRepartidor(dario, C.num, 'entregado');
  ok(r1.ok && r1.resultado === 'ok' && !lej.ok && /lejos de la dirección/.test(lej.msg.es), `revisada a 1.3 km de la dirección: no (${lej.ok ? 'entregó' : lej.msg.es})`);
  ok(/\(lejos\)/.test(await err(`update operations set status = 'done', stage = 'delivered' where id = $1::bigint`, [C.op]) ?? ''), 'la base tampoco (lejos)');
  const C2 = await comida();
  await ID.revisarId(dario, 'repartidor', C2.op, vista(), null);
  const sinU = await RP.pasoRepartidor(dario, C2.num, 'entregado');
  ok(!sinU.ok && /no tiene tu ubicación/.test(sinU.msg.es), `revisada sin ubicación: no (${sinU.ok ? 'entregó' : sinU.msg.es})`);
  const C3 = await comida();
  const r3 = await ID.revisarId(dario, 'repartidor', C3.op, vista(), CERCA);
  await atrasar(`update alcohol_id_checks set checked_at = now() - interval '20 minutes' where id = $1::bigint`, [r3.id]);
  const vie = await RP.pasoRepartidor(dario, C3.num, 'entregado');
  ok(!vie.ok && /ya no vale/.test(vie.msg.es), `revisada hace 20 min (vigencia 15): no (${vie.ok ? 'entregó' : vie.msg.es})`);
  const C4 = await comida();
  const sinD = await pedido({ addressId: null });
  await ID.revisarId(dario, 'repartidor', sinD.op, vista(), CERCA);
  const sd = await RP.pasoRepartidor(dario, sinD.num, 'entregado');
  ok(!sd.ok && /No podemos ubicar la dirección/.test(sd.msg.es), `sin la dirección del cliente ubicada: no (${sd.ok ? 'entregó' : sd.msg.es})`);
  const r4 = await ID.revisarId(dario, 'repartidor', C4.op, vista(), CERCA);
  ok((await RP.misEntregas(dario, C4.num))[0]?.revisionOk === true, 'tras la revisión «ok», el repartidor la ve');
  const [e1, e2] = await Promise.all([RP.pasoRepartidor(dario, C4.num, 'entregado'), RP.pasoRepartidor(dario, C4.num, 'entregado')]);
  const p4 = await pagos(C4.op);
  ok(r4.ok && e1.ok && e2.ok && (await estado(C4.op)).status === 'done' && (await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'delivered'`, [C4.op])).n === 1,
    'revisada en la puerta (45 m) y reciente: entregado; el doble toque no repite');
  ok(p4.cobrado === 3763 && p4.devuelto === 0, `entregado: se cobra todo (${p4.cobrado}) y no se devuelve nada (${p4.devuelto})`);

  console.log('4 · Nunca en la puerta; Drive sin revisión');
  ok(/operations_alcohol_en_mano/.test(await err(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, client_key, is_test, alcohol, details)
      values ($1, 'order', $2, $3, $4::uuid, 'confirmed', 'accepted', 'delivery', 'entrega', $5::uuid, true, true, $6::jsonb)`, [num12(), CIU, B, ana, crypto.randomUUID(), detalles({ drop: 'puerta' })]) ?? ''), 'un pedido con alcohol «dejar en la puerta» no entra (operations_alcohol_en_mano)');
  const X = await pedido({ driver: null });
  ok(/\(sin_revision\)/.test(await err(`update operations set status = 'done', stage = 'delivered' where id = $1::bigint`, [X.op]) ?? ''), 'sin repartidor del negocio (Drive, Uber), no se marca entregado');

  console.log('5 · Los 7 resultados que no entregan: vuelve a la tienda');
  const CASOS = [['menor', vista({ nacimiento: dia(-365 * 20) })], ['id_vencida', vista({ vence: dia(-1) })], ['no_coincide', vista({ fotoCoincide: false })], ['tomado', vista({ sobrio: false })],
    ['sin_id', { vista: false, motivo: 'sin_id' }], ['se_nego', { vista: false, motivo: 'se_nego' }], ['no_esta', { vista: false, motivo: 'no_esta' }]];
  for (const [res, entrada] of CASOS) {
    const O = await pedido();
    const r = await ID.revisarId(dario, 'repartidor', O.op, entrada, CERCA);
    const otro = await RP.problemaRepartidor(dario, O.num, res === 'no_esta' ? 'se_nego' : 'no_esta', '');
    const v = await RP.problemaRepartidor(dario, O.num, res, '');
    const v2 = await RP.problemaRepartidor(dario, O.num, res, '');
    const ent = await RP.pasoRepartidor(dario, O.num, 'entregado');
    avisados.length = 0;
    const t = await AE.volvioALaTienda(B, O.num, duena);
    const t2 = await AE.volvioALaTienda(B, O.num, duena);
    const e = await estado(O.op);
    const ln = await q1(`select count(*) filter (where l.returned_at is not null and i.alcohol_class is not null)::int as vueltas, count(*) filter (where i.alcohol_class is null and l.returned_at is null)::int as comida,
        count(*) filter (where l.status = 'ok')::int as ok from operation_lines l join items i on i.id = l.item_id where l.operation_id = $1::bigint`, [O.op]);
    ok(r.ok && r.resultado === res && !otro.ok && v.ok && v.tpl === 'biz_alc_vuelve' && v.aviso?.vars?.motivo?.es && v.aviso.vars.motivo.en && v2.ok && !v2.aviso && !ent.ok
      && t.ok && t.devuelto === 0 && avisados.some((a) => a.t === 'alc_devuelto_sin_cobro') && !avisados.some((a) => a.t === 'alc_devuelto') && t2.ok && ln.ok === 2 && e.status === 'done' && e.det === 'devuelto' && e.stage !== 'delivered' && ln.vueltas === 1 && ln.comida === 1
      && (await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'alc_devuelto'`, [O.op])).n === 1,
      `«${res}»: avisa que vuelve (con lo que anotó; el segundo toque no repite), no se entrega, «Volvió a la tienda» lo cierra una vez; en efectivo vuelve $0 y el aviso no promete devolución; las líneas no cambian de estado (devuelto ${t.devuelto ?? t.msg?.es})`);
  }
  const Z = await pedido();
  const zt = await AE.volvioALaTienda(B, Z.num, duena);
  ok(!zt.ok && /no tiene una revisión/.test(zt.msg.es) && (await estado(Z.op)).status === 'confirmed', 'sin una revisión que no pasó, no vuelve a la tienda');
  ok(/vuelve a la tienda solo con la revisión/.test(await err(`update operations set status = 'done', status_detail = 'devuelto' where id = $1::bigint`, [Z.op]) ?? ''), 'ni la base lo deja cerrar como devuelto');

  console.log('5b · Quién confirma la vuelta, y lo que la base no deja');
  const W = await pedido();
  await ID.revisarId(dario, 'repartidor', W.op, { vista: false, motivo: 'sin_id' }, CERCA);
  const w0 = await AE.volvioALaTienda(B, W.num, duena);
  ok(!w0.ok && /no ha avisado/.test(w0.msg.es) && (await estado(W.op)).status === 'confirmed', `a domicilio, el negocio no cierra la vuelta antes de que el repartidor avise (${w0.ok ? 'cerró' : w0.msg.es})`);
  await RP.problemaRepartidor(dario, W.num, 'sin_id', '');
  const w1 = await AE.volvioALaTienda(B, W.num, ana);
  const w2 = await AE.volvioALaTienda(B, W.num, fede);
  const w3 = await AE.volvioALaTienda(B2, W.num, ota);
  const w4 = await AE.volvioALaTienda(B, W.num, ota);
  ok(!w1.ok && !w2.ok && /equipo del negocio/.test(w2.msg.es) && !w3.ok && /no existe/.test(w3.msg.es) && !w4.ok && (await estado(W.op)).status === 'confirmed',
    'la cliente no la confirma; Fede (del equipo, sin «Hoy y pedidos») tampoco; otro negocio no la ve; su dueña no la confirma en este');
  await q(`update business_members set panel_access = '{ord}' where business_id = $1 and user_id = $2::uuid`, [B, fede]);
  const w5 = await AE.volvioALaTienda(B, W.num, fede);
  ok(w5.ok && (await estado(W.op)).det === 'devuelto', `con «Hoy y pedidos», Fede la confirma (${w5.ok ? 'ok' : w5.msg.es})`);
  ok(/ya no cambia/.test(await err(`update operations set stage = 'delivered' where id = $1::bigint`, [W.op]) ?? '') && /ya no cambia/.test(await err(`update operations set status = 'confirmed', status_detail = null where id = $1::bigint`, [W.op]) ?? ''),
    'devuelto es final: ni pasa a entregado ni se reabre (base)');
  // Sin quien avise, el pedido no se queda atascado: el repartidor ya no está asignado, o la revisión que no pasó tiene más de alcohol_vuelta_espera_min.
  const S1 = await pedido();
  await ID.revisarId(dario, 'repartidor', S1.op, { vista: false, motivo: 'sin_id' }, CERCA);
  await q(`update operations set driver_id = null where id = $1::bigint`, [S1.op]);
  const s1v = await AE.volvioALaTienda(B, S1.num, duena);
  const S2 = await pedido();
  const rS2 = await ID.revisarId(dario, 'repartidor', S2.op, { vista: false, motivo: 'no_esta' }, CERCA);
  const s2a = await AE.volvioALaTienda(B, S2.num, duena);
  await atrasar(`update alcohol_id_checks set checked_at = now() - interval '50 minutes' where id = $1::bigint`, [rS2.id]);
  const s2b = await AE.volvioALaTienda(B, S2.num, duena);
  ok(s1v.ok && (await estado(S1.op)).det === 'devuelto' && !s2a.ok && s2b.ok && (await estado(S2.op)).det === 'devuelto',
    `sin el aviso del repartidor: sin repartidor asignado se cierra (${s1v.ok ? 'ok' : s1v.msg.es}); con él, a los 45 min de la revisión (antes no: ${s2a.ok ? 'cerró' : s2a.msg.es})`);
  const NA = await pedido({ conAlcohol: false });
  await ID.revisarId(dario, 'repartidor', NA.op, { vista: false, motivo: 'sin_id' }, CERCA);
  await RP.problemaRepartidor(dario, NA.num, 'sin_id', '');
  const na = await AE.volvioALaTienda(B, NA.num, duena);
  ok(!na.ok && /no tiene alcohol que devolver/.test(na.msg.es) && (await estado(NA.op)).status === 'confirmed', `sin líneas de alcohol, no cierra como devuelto (${na.ok ? 'cerró' : na.msg.es})`);
  const CX = await pedido();
  await ID.revisarId(dario, 'repartidor', CX.op, { vista: false, motivo: 'sin_id' }, CERCA);
  await q(`update operations set status = 'cancelled' where id = $1::bigint`, [CX.op]);
  ok(/solo un pedido activo/.test(await err(`update operations set status = 'done', status_detail = 'devuelto' where id = $1::bigint`, [CX.op]) ?? ''), 'un pedido que no está activo no se cierra como devuelto (base)');
  const OK2 = await pedido();
  await ID.revisarId(dario, 'repartidor', OK2.op, { vista: false, motivo: 'sin_id' }, CERCA);
  await ID.revisarId(dario, 'repartidor', OK2.op, vista(), CERCA);
  ok((await q1(`select count(*)::int as n from alcohol_vuelta_de($1::bigint, null)`, [OK2.op])).n === 0
    && /solo con la revisión/.test(await err(`update operations set status = 'done', status_detail = 'devuelto' where id = $1::bigint`, [OK2.op]) ?? ''), 'un «no» seguido de un «ok»: ya no vuelve a la tienda');
  const NOAL = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, client_key, is_test, alcohol, driver_id, details, confirmed_at)
     values ($1, 'order', $2, $3, $4::uuid, 'confirmed', 'on_the_way', 'delivery', 'entrega', $5::uuid, true, false, $6::bigint, $7::jsonb, now()) returning id::text`, [num12(), CIU, B, ana, crypto.randomUUID(), dEli, detalles()])).id;
  ok(/no puede llevar alcohol/.test(await err(`update operations set alcohol = true where id = $1::bigint`, [NOAL]) ?? ''), 'ponerle alcohol a un pedido que ya lleva un repartidor sin RAMP, no (base)');
  const vO = await pedido();
  await ID.revisarId(dario, 'repartidor', vO.op, { vista: false, motivo: 'sin_id' }, CERCA);
  const vEli = await AE.volverConAlcohol(eli, vO.num);
  ok(!vEli.ok && !(await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'alc_vuelta'`, [vO.op])).n, 'otro repartidor no declara la vuelta de un pedido que no lleva');

  console.log('6 · La vuelta con dinero (al centavo)');
  // La cuenta: lo que se cobró por el alcohol, entero (el cupón nunca lo toca, lib/pedir.ts): 1200 + 72 = 1272; la reposición de $3 lo baja a 972; en comida el impuesto de
  // varias líneas se suma y se redondea una vez (7.5 + 7.5 = 15, no 16) y en el mercado por línea, como se cobró (16). El camino entero con cupón: impuesto-cobro.cjs.
  ok(AE.cuentaDeLaVuelta([{ total: 1200, tax: 6 }], 0) === 1272 && AE.cuentaDeLaVuelta([{ total: 1200, tax: 6 }], 300) === 972
    && AE.cuentaDeLaVuelta([{ total: 125, tax: 6 }, { total: 125, tax: 6 }], 0) === 265 && AE.cuentaDeLaVuelta([{ total: 125, tax: 6 }, { total: 125, tax: 6 }], 0, true) === 266
    && AE.cuentaDeLaVuelta([{ total: 100, tax: 6 }], 500) === 0 && AE.cuentaDeLaVuelta([], 0) === 0,
    'la cuenta de lo que vuelve, al centavo (entero, sin descuento, impuesto como se cobró, reposición, nunca negativa)');
  const V = await comida();
  await ID.revisarId(dario, 'repartidor', V.op, { vista: false, motivo: 'sin_id' }, CERCA);
  await RP.problemaRepartidor(dario, V.num, 'sin_id', '');
  avisados.length = 0;
  const vt = await AE.volvioALaTienda(B, V.num, duena);
  const pv = await pagos(V.op);
  ok(vt.ok && vt.devuelto === ALC && pv.cobrado === 3763 && pv.devuelto === 1272 && pv.cobrado - pv.devuelto === 2491,
    `comida: se devuelve el six-pack con su impuesto (${pv.devuelto} = 1200 + 72) y queda cobrado lo demás (${pv.cobrado - pv.devuelto} = comida 1400 + 84, entrega 499, servicio 208, propina 300)`);
  ok(avisados.some((a) => a.t === 'alc_devuelto' && a.v.monto === '$12.72') && avisados.some((a) => a.t === 'biz_alc_devuelto'), 'el cliente recibe «No se pudo entregar el alcohol» con $12.72; el negocio, el suyo');
  await AE.volvioALaTienda(B, V.num, duena);
  ok((await pagos(V.op)).devuelto === 1272 && (await q1(`select count(*)::int as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint`, [V.op])).n === 1, 'tocar otra vez no devuelve dos veces (llave alc-vuelta)');
  // 24 dic · Con el cobro en disputa: no sale nada, el aviso lo dice sin prometer, y ganada vuelve solo, una vez.
  { const X = await comida(); await ID.revisarId(dario, 'repartidor', X.op, { vista: false, motivo: 'sin_id' }, CERCA); await RP.problemaRepartidor(dario, X.num, 'sin_id', '');
    await q(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated) select 'dp_alc_' || p.id, p.id, p.operation_id, p.business_id, p.city_id, p.amount_cents, 'general', 'needs_response', true from payments p where p.operation_id = $1::bigint`, [X.op]);
    avisados.length = 0; const x = await AE.volvioALaTienda(B, X.num, duena), del = avisados.filter((a) => /^alc_devuelto|^dev_sola/.test(a.t));
    ok(x.ok && x.devuelto === 0 && (await pagos(X.op)).devuelto === 0 && del.length === 1 && del[0].t === 'alc_devuelto_banco' && /en disputa con tu banco/.test(del[0].v.dinero.es), `con una disputa abierta no sale nada y se dice una vez (${del.map((a) => a.t).join(', ')})`);
    await q(`update disputes set status = 'won', closed_at = now() where operation_id = $1::bigint`, [X.op]); await DSO.saldar(`alc-vuelta-${X.op}`); await DSO.saldar(`alc-vuelta-${X.op}`);
    ok((await pagos(X.op)).devuelto === ALC, `ganada, el six-pack vuelve solo y una vez (${(await pagos(X.op)).devuelto})`); }
  const NET = POLLO + 84 + ENV + SVC; // 2191
  const M = await mercado();
  await ID.revisarId(dario, 'repartidor', M.op, vista({ nacimiento: dia(-365 * 19) }), CERCA);
  await RP.problemaRepartidor(dario, M.num, 'menor', '');
  const mt = await AE.volvioALaTienda(B, M.num, duena);
  const pm = await pagos(M.op);
  ok(mt.ok && mt.devuelto === ALC && pm.cobrado === EST && pm.devuelto === ALC && pm.cobrado - pm.devuelto === NET && NET === 2191 && pm.retenidos === 0,
    `mercado retenido: se cobra lo real (${pm.cobrado}) y vuelve el six-pack (${pm.devuelto}): neto ${pm.cobrado - pm.devuelto} = 1400 + 84 + 499 + 208`);
  ok((await q1(`select count(*)::int as n from operation_lines where operation_id = $1::bigint and status = 'ok' and returned_at is not null`, [M.op])).n === 1, 'la línea del six-pack queda devuelta (returned_at) y en su estado');
  // El cliente aprobó el peso antes de salir: el mercado ya cobró todo. La vuelta devuelve igual el alcohol.
  const MA = await mercado('pesado');
  const apr = await MER.aprobarPeso(ana, MA.num);
  await q(`update operations set status_detail = 'camino' where id = $1::bigint`, [MA.op]);
  const pa0 = await pagos(MA.op);
  await ID.revisarId(dario, 'repartidor', MA.op, { vista: false, motivo: 'se_nego' }, CERCA);
  await RP.problemaRepartidor(dario, MA.num, 'se_nego', '');
  avisados.length = 0;
  const ma = await AE.volvioALaTienda(B, MA.num, duena);
  const pa = await pagos(MA.op);
  ok(apr.ok && pa0.cobrado === EST && pa0.retenidos === 0 && ma.ok && ma.devuelto === ALC && pa.devuelto === ALC && pa.cobrado - pa.devuelto === NET && avisados.some((a) => a.t === 'alc_devuelto' && a.v.monto === '$12.72'),
    `mercado ya cobrado (aprobó antes de salir: ${pa0.cobrado}): vuelve el six-pack (${pa.devuelto}) y lo que el aviso dice es lo que vuelve`);
  const M2 = await mercado();
  await ID.revisarId(dario, 'repartidor', M2.op, { vista: false, motivo: 'se_nego' }, CERCA);
  await RP.problemaRepartidor(dario, M2.num, 'se_nego', '');
  caer = true;
  avisados.length = 0;
  const ct = await AE.volvioALaTienda(B, M2.num, duena);
  ok(ct.ok && (await estado(M2.op)).det === 'devuelto' && (await pagos(M2.op)).retenidos === 1 && avisados.some((a) => a.t === 'alc_devuelto' && a.v.monto === '$12.72' && /volvió/.test(a.v.donde?.es))
    && !avisados.some((a) => a.t === 'alc_devuelto_sin_cobro'),
    'el proceso cae después de cerrar: el pedido queda devuelto y el cobro, retenido; con tarjeta el aviso igual dice lo que toca devolver (nunca «no se te cobra»)');
  avisados.length = 0;
  const b1 = await AE.barrerVueltasAlcohol();
  ok(avisados.some((a) => a.t === 'alc_devuelto' && a.v.monto === '$12.72'), 'cuando el barrido devuelve, el cliente recibe su aviso');
  const pm2 = await pagos(M2.op);
  const b2 = await AE.barrerVueltasAlcohol();
  ok(b1 >= 1 && pm2.cobrado === EST && pm2.devuelto === ALC && pm2.retenidos === 0 && (await pagos(M2.op)).devuelto === ALC
    && (await q1(`select count(*)::int as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint`, [M2.op])).n === 1
    && (await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'alc_dinero'`, [M2.op])).n === 1,
    `el barrido lo termina (${pm2.cobrado} cobrado, ${pm2.devuelto} devuelto) y la vuelta siguiente no lo toca otra vez (${b1} y luego ${b2} del negocio y de otros)`);
  // Carrera: el segundo toque, otro toque y el barrido a la vez: una sola devolución y nadie da error. Ojo: aquí la pasarela simulada contesta tan rápido
  // que el perdedor casi nunca choca con la llave (pasa también sin la relectura); la relectura de las llaves la cuida el guardián alcoholLleva (N8).
  const RC2 = await comida();
  await ID.revisarId(dario, 'repartidor', RC2.op, { vista: false, motivo: 'sin_id' }, CERCA);
  await RP.problemaRepartidor(dario, RC2.num, 'sin_id', '');
  const car = await Promise.allSettled([AE.volvioALaTienda(B, RC2.num, duena), AE.volvioALaTienda(B, RC2.num, duena), AE.barrerVueltasAlcohol(), AE.barrerVueltasAlcohol()]);
  ok(car.every((x) => x.status === 'fulfilled' && (typeof x.value === 'number' || x.value.ok)) && (await pagos(RC2.op)).devuelto === ALC
    && (await q1(`select count(*)::int as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint`, [RC2.op])).n === 1,
    `carrera (dos toques y dos barridos a la vez): una sola devolución y nadie falla (${car.map((x) => x.status === 'rejected' ? String(x.reason).slice(0, 80) : 'ok').join(' · ')})`);
  ok((await RP.liquidarVueltaMercado(M.op)) === true && (await RP.liquidarVueltaMercado((await mercado()).op)) === false, 'liquidarVueltaMercado no liquida un pedido que no volvió (solo el devuelto con alcohol)');
  // A los 7 días sin terminar: su alerta de dinero, una sola.
  const M3 = await mercado();
  await ID.revisarId(dario, 'repartidor', M3.op, { vista: false, motivo: 'no_esta' }, CERCA);
  await RP.problemaRepartidor(dario, M3.num, 'no_esta', '');
  caer = true;
  await AE.volvioALaTienda(B, M3.num, duena);
  await atrasar(`update operations set done_at = now() - interval '8 days' where id = $1::bigint`, [M3.op]);
  await AE.barrerVueltasAlcohol(); await AE.barrerVueltasAlcohol();
  ok((await q1(`select count(*)::int as n from money_alerts where kind = 'refund_stuck' and subject_id = $1`, [`alc-vuelta:${M3.op}`])).n === 1 && (await pagos(M3.op)).retenidos === 1,
    'a los 7 días sin terminar no se suelta en silencio: abre su alerta de dinero (una) y la sigue el equipo');

  console.log('7 · El mostrador: «Lo recogió»');
  const K1 = await pedido({ modo: 'pickup', stage: 'preparing', driver: null });
  const k1 = await PE.cambiarPaso(B, K1.num, 'entregado', duena);
  ok(!k1.ok && /márcalo listo/.test(k1.msg.es), `sin estar listo, no (${k1.ok ? 'entregó' : k1.msg.es})`);
  await q(`update operations set stage = 'ready' where id = $1::bigint`, [K1.op]);
  const k2 = await PE.cambiarPaso(B, K1.num, 'entregado', duena);
  ok(!k2.ok && /primero revisa la identificación/.test(k2.msg.es), `listo pero sin la revisión, no (${k2.ok ? 'entregó' : k2.msg.es})`);
  ok(/\(sin_revision\)/.test(await err(`update operations set status = 'done', stage = 'picked_up' where id = $1::bigint`, [K1.op]) ?? ''), 'la base tampoco');
  const rk = await ID.revisarId(fede, 'equipo', K1.op, vista());
  const k3 = await PE.cambiarPaso(B, K1.num, 'entregado', duena);
  const ek = await estado(K1.op);
  ok(rk.ok && k3.ok && ek.status === 'done' && ek.stage === 'picked_up', `con la revisión del equipo en el mostrador: lo recogió (${k3.ok ? 'ok' : k3.msg.es})`);
  const K2 = await pedido({ modo: 'pickup', stage: 'ready', driver: null });
  const rk2 = await ID.revisarId(fede, 'equipo', K2.op, { vista: false, motivo: 'sin_id' });
  const kp = await PE.cambiarPaso(B, K2.num, 'entregado', duena);
  avisados.length = 0;
  const kd = await AE.volvioALaTienda(B, K2.num, duena);
  const ek2 = await estado(K2.op);
  ok(rk2.ok && !kp.ok && kd.ok && kd.devuelto === 0 && ek2.status === 'done' && ek2.det === 'devuelto' && ek2.stage !== 'picked_up' && avisados.some((x) => x.t === 'alc_devuelto_sin_cobro' && /se quedó/.test(x.v.donde?.es) && /stayed/.test(x.v.donde?.en)),
    `sin ID en el mostrador: no lo recoge; se cierra como devuelto (el alcohol se queda en la tienda) (${kd.ok ? 'ok' : kd.msg.es})`);

  console.log('8 · Drive (9al-12): planCierre con las líneas devueltas');
  const base = { total: 3763, fee: 600, restante: 3163, costo: 975, propina: 300, tarifa: 975, devuelto: 0, vuelta: true, cobroDoorDash: 0, cancelaPedido: false, vueltaAbsorbe: false };
  const sin = K.planCierre('culpa_cliente', base), con = K.planCierre('culpa_cliente', { ...base, devuelveLineas: 1272 });
  const parte = K.parteDelNegocio(1272, 3763, 600);
  ok(sin.cliente === 0 && con.cliente === 1272 && parte === Math.round(1272 * 3163 / 3763) && con.reverso + con.deuda === sin.reverso + sin.deuda && con.reverso === Math.min(sin.reverso + sin.deuda, 3163 - parte),
    `culpa del cliente: al cliente vuelven 1272; la parte del negocio (${parte}) sale de su transferencia antes del recobro (${con.reverso} + deuda ${con.deuda})`);
  ok(K.planCierre('entregado', { ...base, devuelveLineas: 1272 }).cliente === 0 && K.planCierre('culpa_cliente', { ...base, devuelveLineas: 99999 }).cliente === 3763, 'entregado no devuelve; nunca más de lo que queda');

  console.log(`   · ${checks} comprobaciones en ${Math.round((Date.now() - t0) / 1000)} s`);
}
main().catch((e) => { fallas++; console.log(`  ✗ la prueba se cayó: ${String(e?.stack ?? e).slice(0, 800)}`); })
  .finally(async () => { await db.end().catch(() => undefined); await dbApp.end().catch(() => undefined); console.log(fallas ? `✗ alc9al6: ${fallas} de ${checks} fallaron` : `✓ alc9al6: ${checks} comprobaciones`); process.exit(fallas ? 1 : 0); });
