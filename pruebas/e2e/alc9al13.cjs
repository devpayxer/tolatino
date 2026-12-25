// 14 dic (9al-13; plan alcohol.md §3.5, §4.4, §4.6, §4.7, §7.1, §7.2, §7.4; migración 0443) · Las pantallas de la constancia RAMP y de la vuelta sin ID,
// de punta a punta con los archivos REALES (alcohol-ramp, alcohol-ramp-estado, panel-alcohol, alcohol-entrega, alcohol-id, repartidor, cobros, la
// pasarela) transpilados por pruebas/lib/ts-servidor.cjs, contra la base de la corrida. Lo de la app corre con una SESIÓN REAL de tolatino_app.
//   1. estadoDeRamp (pura): qué fila manda (aprobada / vencida / renovación / revisión / rechazada con su motivo / sin).
//   2. guardarRamp: la foto se rehace y va a privado/ramp/<uuid>.jpg; un PDF de verdad, a .pdf; lo que no es foto ni PDF, o un PDF con contenido activo, no
//      entra (y no deja archivo); si la base no la acepta (quien no es del negocio), el archivo sale del almacén.
//   3. La cola del Super Admin (rampParaRevisar): por revisar y aprobadas, por cursor; el rol de otra ciudad no la ve; sin «ver», nada.
//   4. El archivo (enlaceRamp / rampParaEntregar): solo Repartidores › aprobar en su ciudad; la firma es de ESA constancia y de ESA persona del equipo,
//      vence en 5 min; nunca para quien es del negocio de la constancia ni para la propia repartidora (rampEsSuya), ni con un enlace pedido antes.
//   2b. La fecha de vencimiento: un día que existe y como mucho a 5 años, antes de abrir el archivo.
//   5. Panel y repartidor: el estado sin el archivo (rampPanel / miRampVista no llevan la llave), y el negocio sin la bandera no ve «on».
//   6. La vuelta (estadoVuelta): sin aviso del repartidor el botón no sale (y dice por qué); con el aviso, o el repartidor ya no asignado, o pasados los
//      minutos de alcohol_vuelta_espera_min, sale; preguntar NO cierra nada; «Volvió a la tienda» lo cierra y ya no hay vuelta que mostrar.
//   7. Cobros: «no entregados por la identificación» cuenta los devueltos (done + devuelto) además de los cancelados sin revisión en regla.
// Precondiciones propias (corre dos veces seguidas): su negocio, su gente y sus pedidos (sufijo al azar); no enciende banderas.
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

class ErrorStripe extends Error {}
const P = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': DA, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisados = [];
const avisos = { avisar: async (_u, t, v) => { avisados.push({ t, v }); return true; }, avisarMuchos: async () => undefined, avisarNegocio: async (_b, t, v) => { avisados.push({ t, v }); return true; },
  avisarPedido: async () => undefined, avisarEntregado: async () => undefined };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': DA, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': DA, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {} });
const DR = cargar('apps/web/lib/drive-dinero.ts', { './db': DA, './cobros': cobros, './dinero-alertas': alertas, './pagos/pasarela': { pasarela: P }, './admin': { auditar: async () => undefined } });
const K = cargar('apps/web/lib/drive-dinero-calculo.ts');
const MG = cargar('apps/web/lib/margenes.ts', { './db': DA, './admin': { auditar: async () => undefined }, './pagos/pasarela': { pasarela: P } });
const MER = cargar('apps/web/lib/mercado.ts', { './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': DA }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './merc-opciones': cargar('apps/web/lib/merc-opciones.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './alcohol-venta': cargar('apps/web/lib/alcohol-venta.ts', { './db': DA, './alcohol-comun': cargar('apps/web/lib/alcohol-comun.ts'), './alcohol-edad': { declararEdad: async () => ({ ok: false, error: 'sin-edad' }) } }), './dias-especiales': {}, './cobros': cobros, './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './db': DA, './menu': { AGOTADO_SQL: 'false' },
  './pagos/pasarela': { pasarela: P }, './pagos/verificacion': { bancoPide: () => null, pideVerificar: () => null }, './pedir': {}, './avisos': avisos, './dinero-alertas': alertas, './margenes': MG,
  './drive-dinero': DR, './drive-dinero-calculo': K, './drive-despacho': {} });
const RC = cargar('apps/web/lib/reparto-comun.ts');
const AC = cargar('apps/web/lib/acceso-db.ts', { './db': DA });
const ED = cargar('apps/web/lib/alcohol-edad.ts', { './acceso-db': AC });
const ID = cargar('apps/web/lib/alcohol-id.ts', { './acceso-db': AC, './alcohol-edad': ED });
// repartidor ↔ alcohol-entrega se llaman el uno al otro: entran por su nombre. «caer»: el proceso cae después de cerrar la vuelta (una vez).
let AE = null, RP = null, caer = false;
const aeNom = { __esModule: true, motivoEntrega: (...a) => AE.motivoEntrega(...a), volverConAlcohol: (...a) => AE.volverConAlcohol(...a) };
const config = { valor: async (k) => ({ entrega_codigo_intentos: 5, oferta_seg: 60, rep_mensajes_max: 20 })[k] ?? 30, valores: async () => ({}), cfgSql: (k) => `cfg_int('${k}')` };
RP = cargar('apps/web/lib/repartidor.ts', { './repartidor-pase': require('../lib/pase-real.cjs')(DA), './db': DA, './avisos': avisos, './cobros': cobros, './config': config, './correo/recibos': { reciboPedido: async () => undefined },
  './drive-despacho': { driveVivo: async () => false, driveRecogido: async () => false }, './mercado': MER, './repartidor-admin': { incidenciaACola: async () => undefined }, './reparto-comun': RC, './ruta': { empezar: async () => null },
  './alcohol-entrega': aeNom });
const rpNom = { __esModule: true, liquidarVueltaMercado: async (id) => { if (caer) { caer = false; throw new Error('el proceso cayó'); } return RP.liquidarVueltaMercado(id); } };
AE = cargar('apps/web/lib/alcohol-entrega.ts', { './acceso-db': AC, './alcohol-id': ID, './db': DA, './reparto-comun': RC, './avisos': avisos, './cobros': cobros, './repartidor': rpNom,
  './cupon-seguidores': cargar('apps/web/lib/cupon-seguidores.ts', { './db': DA }), './dinero-alertas': alertas });

// El almacén, en memoria (lo que guardarRamp guarda y borra); el resto de las piezas, las REALES.
const fs = require('fs'), os = require('os'), path = require('path');
const ALM = new Map();
const medios = { mediosListos: () => true, guardarObjeto: async (k, b) => { ALM.set(k, b); }, guardarArchivo: async (k, ruta) => { ALM.set(k, fs.readFileSync(ruta)); }, borrarObjeto: async (k) => { ALM.delete(k); } };
const PP = cargar('apps/web/lib/repartidor-papeles.ts', { './db': DA, './formato-imagen': {}, './admin': {}, './acceso-db': AC, './medios': {}, './su-persona': {}, './antecedentes-proveedor': {} });
const ES = cargar('apps/web/lib/alcohol-ramp-estado.ts', { './alcohol-entrega': AE, './db': DA });
const RA = cargar('apps/web/lib/alcohol-ramp.ts', { './acceso-db': AC, './db': DA, './alcohol-entrega': AE, './alcohol-ramp-estado': ES, './medios': medios, './repartidor-papeles': { pdfActivo: PP.pdfActivo } });
const PAN = cargar('apps/web/lib/panel-alcohol.ts', { './db': DA, './alcohol-licencia': { licenciaAlcoholDe: async () => null, historialLicenciaAlcohol: async () => [] }, './alcohol-reglas': { reglaAlcohol: async () => null },
  './alcohol-id': ID, './alcohol-entrega': AE, './alcohol-ramp-estado': ES, './config': config });
process.env.AUTH_SECRET = process.env.AUTH_SECRET || `prueba-${RUN}-${crypto.randomBytes(16).toString('hex')}`;
const CERCA = { lat: 40.9588, lng: -75.9746 };
const num12 = () => String(1e11 + crypto.randomInt(0, 8e11));
const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
const p2 = (n) => String(n).padStart(2, '0');
// Un rol del equipo como lo arma staff(): id, ciudades y qué puede.
const rol = (id, cities, permisos) => ({ id, cities, puede: (s, a) => permisos.includes(`${s}.${a}`) });

async function main() {
  const t0 = Date.now();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'alc9al13-'));
  const persona = async (n) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Al13', $3, true) returning id::text`, [await telNuevo(), n, CIU])).id;
  const [duena, ana, dario, eli, eva, hal, ivo] = [await persona('Duena'), await persona('Ana'), await persona('Dario'), await persona('Eli'), await persona('Eva'), await persona('Hal'), await persona('Ivo')];
  const B = `a9al13-${RUN}`;
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address, owner_user_id) values ($1, $2, 'NEG-FOOD', $3, 'active', '{pedidos}', '+15705550144', '16 N Wyoming St, Hazleton PA 18201', $4::uuid)`, [B, CIU, `Prueba al13 ${RUN}`, duena]);
  await q(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2::uuid, 'owner', 'Duena Al13', 'active')`, [B, duena]);
  for (const [u, c] of [[eva, '{}'], [hal, '{rdg}'], [ivo, '{}']]) await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', $2) on conflict (user_id) do update set status = 'active', role = 'admin', cities = $2`, [u, c]);
  const drv = async (u, n) => (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, status, online) values ($1, $2::uuid, $3, $4, 'active', true) returning id::text`, [B, u, n, await telNuevo()])).id;
  const dDario = await drv(dario, 'Dario Al13'), dEli = await drv(eli, 'Eli Al13');
  const hoy = (await q1(`select fecha_en_ciudad($1, now())::text as h`, [CIU])).h;
  const dia = (n) => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; };
  const EVA = rol(eva, [], ['dlv.ver', 'dlv.aprobar']), HAL = rol(hal, ['rdg'], ['dlv.ver', 'dlv.aprobar']), IVO = rol(ivo, [], ['dlv.ver']);

  console.log('1 · estadoDeRamp (pura)');
  const f = (id, estado, vigente, rechazo = null) => ({ id, estado, vigente, vence: '2027-01-31', rechazo });
  const e0 = ES.estadoDeRamp([]), e1 = ES.estadoDeRamp([f('3', 'review', false), f('2', 'approved', true)]), e2 = ES.estadoDeRamp([f('2', 'approved', false)]);
  const e3 = ES.estadoDeRamp([f('4', 'review', false), f('3', 'rejected', false, 'ilegible')]), e4 = ES.estadoDeRamp([f('5', 'rejected', false, 'ilegible'), f('4', 'withdrawn', false)]);
  ok(e0.estado === 'sin' && e1.estado === 'aprobada' && e1.renovacion && e1.certId === '2' && e1.revisionId === '3' && e2.estado === 'vencida' && !e2.renovacion,
    'sin nada → «sin»; aprobada vigente con otra en revisión → «aprobada» + renovación; aprobada fuera de fecha → «vencida»');
  ok(e3.estado === 'revision' && e3.certId === '4' && e4.estado === 'rechazada' && e4.rechazo?.es === 'No se puede leer' && e4.rechazo?.en === 'Cannot be read' && e4.certId === null,
    'en revisión manda sobre la rechazada; la rechazada lleva su motivo ES/EN y ningún id para abrirla');

  console.log('2 · guardarRamp: el archivo al almacén privado');
  const sharp = require(require.resolve('sharp', { paths: [path.join(ENT.RAIZ, 'apps/web')] }));
  const jpg = path.join(tmp, 'c.jpg');
  fs.writeFileSync(jpg, await sharp({ create: { width: 600, height: 400, channels: 3, background: { r: 230, g: 230, b: 220 } } }).withMetadata({ exif: { IFD0: { Copyright: 'tel 5705550100' } } }).jpeg().toBuffer());
  const pdfOk = path.join(tmp, 'c.pdf'), pdfJs = path.join(tmp, 'js.pdf'), txt = path.join(tmp, 'falso.jpg');
  const pdfTxt = (extra) => `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R ${extra} >> endobj\n2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n`;
  fs.writeFileSync(pdfOk, pdfTxt('')); fs.writeFileSync(pdfJs, pdfTxt('/OpenAction << /S /JavaScript /JS (app.alert(1)) >>')); fs.writeFileSync(txt, 'esto no es una foto '.repeat(20));
  const arch = (r) => ({ ruta: r, bytes: fs.statSync(r).size });
  const antes = ALM.size;
  const g1 = await RA.guardarRamp(duena, dDario, dia(300), arch(jpg));
  const k1 = g1.ok ? (await q1(`select object_key as k, status from driver_alcohol_certs where id = $1::bigint`, [g1.id])) : null;
  ok(g1.ok && /^privado\/ramp\/[0-9a-f-]{36}\.jpg$/.test(k1.k) && k1.status === 'review' && ALM.has(k1.k), `la foto va a privado/ramp/<uuid>.jpg y nace en revisión (${g1.ok ? k1.k : g1.msg.es})`);
  const meta = g1.ok ? await sharp(ALM.get(k1.k)).metadata() : {};
  ok(g1.ok && !meta.exif && meta.format === 'jpeg', 'la foto se rehízo: JPEG sin metadatos');
  const g2 = await RA.guardarRamp(duena, dEli, dia(300), arch(pdfOk));
  const k2 = g2.ok ? (await q1(`select object_key as k from driver_alcohol_certs where id = $1::bigint`, [g2.id])).k : '';
  ok(g2.ok && /^privado\/ramp\/[0-9a-f-]{36}\.pdf$/.test(k2) && ALM.has(k2), `un PDF de verdad va a privado/ramp/<uuid>.pdf (${g2.ok ? k2 : g2.msg.es})`);
  const n0 = ALM.size;
  const g3 = await RA.guardarRamp(duena, dEli, dia(300), arch(pdfJs)), g4 = await RA.guardarRamp(duena, dEli, dia(300), arch(txt));
  ok(!g3.ok && /contenido/.test(g3.msg.es) && /content/.test(g3.msg.en) && !g4.ok && /foto/.test(g4.msg.es) && ALM.size === n0, 'un PDF con contenido activo o algo que no es foto ni PDF no entra (ni deja archivo)');
  const g5 = await RA.guardarRamp(ana, dEli, dia(300), arch(jpg));
  ok(!g5.ok && ALM.size === n0, `quien no es del negocio: la base no la acepta y el archivo sale del almacén (${g5.ok ? 'entró' : g5.msg.es})`);
  const g6 = await RA.guardarRamp(duena, dEli, '2020-13-45', arch(jpg)), g7 = await RA.guardarRamp(duena, dEli, dia(-1), arch(jpg));
  ok(!g6.ok && !g7.ok && ALM.size === n0 && antes + 2 === n0, 'sin fecha válida, o vencida, no entra y no deja archivo');

  console.log('2b · La fecha de vencimiento');
  const cinco = (n) => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCFullYear(d.getUTCFullYear() + n); return d.toISOString().slice(0, 10); };
  ok(!RA.venceRampValido('2027-02-30') && !RA.venceRampValido('2026-02-31') && !RA.venceRampValido('2027-13-01') && !RA.venceRampValido(null) && RA.venceRampValido('2028-02-29'),
    'un día que no existe no pasa (2027-02-30, 2026-02-31, mes 13); el 29 de febrero de un año bisiesto, sí');
  ok(RA.venceRampValido(cinco(4)) && !RA.venceRampValido(cinco(6)), 'como mucho a 5 años');
  const n2b = ALM.size;
  const gF = await RA.guardarRamp(duena, dEli, '2027-02-30', arch(jpg)), gG = await RA.guardarRamp(duena, dEli, cinco(6), arch(jpg));
  ok(!gF.ok && !gG.ok && /5 años/.test(gF.msg.es) && /5 years/.test(gF.msg.en) && ALM.size === n2b, 'guardarRamp las rechaza con su texto y sin dejar archivo');

  console.log('3 · La cola del Super Admin');
  const c1 = await RA.rampParaRevisar(EVA, 'revision', null, 100);
  const mias = c1.filas.filter((x) => x.negocioId === B);
  ok(mias.length === 2 && mias.every((x) => x.estado === 'review' && x.ciudad === CIU && !('object_key' in x) && !('clave' in x)) && mias.some((x) => x.repartidor === 'Dario Al13'),
    `por revisar: las dos de este negocio, con repartidor y ciudad, sin la llave del archivo (${mias.length})`);
  const p1 = await RA.rampParaRevisar(EVA, 'revision', null, 1), p2b = p1.mas ? await RA.rampParaRevisar(EVA, 'revision', p1.mas, 1) : { filas: [] };
  ok(p1.filas.length === 1 && !!p1.mas && p2b.filas.length === 1 && p2b.filas[0].id !== p1.filas[0].id, 'por cursor: la segunda página sigue donde quedó la primera');
  ok(!(await RA.rampParaRevisar(HAL, 'revision', null, 100)).filas.some((x) => x.negocioId === B), 'el rol de otra ciudad no ve las de Hazleton');
  ok((await RA.rampParaRevisar(rol(ivo, [], []), 'revision')).filas.length === 0, 'sin «ver» Repartidores: nada');
  const ap = await AE.revisarRamp(eva, g1.id, true, null);
  const c2 = (await RA.rampParaRevisar(EVA, 'aprobadas', null, 100)).filas.filter((x) => x.negocioId === B);
  ok(ap.ok && c2.length === 1 && c2[0].id === g1.id && c2[0].vigente === true, 'aprobada, pasa a «Aprobadas» (vigente)');

  console.log('4 · El archivo: enlace firmado de 5 minutos');
  const en = await RA.enlaceRamp(EVA, g1.id);
  const u = en ? new URL(en.url, 'http://x') : null, qy = u ? { h: u.searchParams.get('h'), f: u.searchParams.get('f') } : { h: null, f: null };
  ok(!!en && u.pathname === `/api/alcohol/ramp/${g1.id}` && en.vence - Math.floor(Date.now() / 1000) <= 300 && en.vence - Math.floor(Date.now() / 1000) >= 295, 'quien revisa (aprobar, su ciudad) recibe un enlace de 5 minutos');
  const e = await RA.rampParaEntregar(g1.id, qy, EVA);
  ok(e.ok && e.clave === k1.k && e.tipo === 'image/jpeg' && e.repartidor === dario, 'con el enlace y su sesión, el archivo es el de ESA constancia');
  ok(!(await RA.rampParaEntregar(g1.id, qy, rol(ivo, [], ['dlv.ver', 'dlv.aprobar']))).ok, 'el mismo enlace con la sesión de otra persona del equipo: no');
  ok(!(await RA.rampParaEntregar(g2.id, qy, EVA)).ok, 'la firma de una constancia no abre otra');
  ok(!(await RA.rampParaEntregar(g1.id, { ...qy, f: qy.f.replace(/^./, (c) => (c === 'a' ? 'b' : 'a')) }, EVA)).ok, 'la firma tocada: no');
  ok(!(await RA.rampParaEntregar(g1.id, qy, EVA, Date.now() + 301 * 1000)).ok, 'pasados los 5 minutos: no');
  ok(!(await RA.rampParaEntregar(g1.id, qy, null)).ok && !(await RA.rampParaEntregar(g1.id, { h: null, f: null }, EVA)).ok, 'sin sesión o sin firma: no');
  ok((await RA.enlaceRamp(IVO, g1.id)) === null && (await RA.enlaceRamp(HAL, g1.id)) === null, 'quien solo mira la cola, o el rol de otra ciudad, no recibe enlace');
  // Lo suyo: quien es del equipo del negocio de la constancia, o la propia repartidora, no la ve (ni con un enlace pedido antes de serlo).
  const olga = await persona('Olga');
  await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}') on conflict (user_id) do update set status = 'active', role = 'admin', cities = '{}'`, [olga]);
  const OLGA = rol(olga, [], ['dlv.ver', 'dlv.aprobar']);
  const eOl = await RA.enlaceRamp(OLGA, g1.id);
  ok(!!eOl && !(await RA.rampEsSuya(olga, g1.id)), 'Olga, del equipo y sin relación con el negocio, recibe su enlace…');
  await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2::uuid, 'staff', 'Olga Al13', 'active', '{ord}')`, [B, olga]);
  const qO = Object.fromEntries(new URL(eOl.url, 'http://x').searchParams);
  ok((await RA.rampEsSuya(olga, g1.id)) && (await RA.enlaceRamp(OLGA, g1.id)) === null && !(await RA.rampParaEntregar(g1.id, qO, OLGA)).ok,
    '…ya en el equipo del negocio: es lo suyo, no recibe enlace y el que pidió antes ya no abre');
  await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}') on conflict (user_id) do update set status = 'active', role = 'admin', cities = '{}'`, [dario]);
  ok((await RA.rampEsSuya(dario, g1.id)) && (await RA.enlaceRamp(rol(dario, [], ['dlv.ver', 'dlv.aprobar']), g1.id)) === null, 'Darío, si entra al equipo, no ve su propia constancia');
  await q(`update staff_members set status = 'removed' where user_id = $1::uuid`, [dario]);
  ok(!(await RA.rampEsSuya(eva, g1.id)) && !(await RA.rampEsSuya(eva, '999999999999')), 'para Eva no es lo suyo; una que no existe tampoco');
  const enHal = await RA.enlaceRamp(EVA, g1.id);
  ok(!(await RA.rampParaEntregar(g1.id, enHal ? Object.fromEntries(new URL(enHal.url, 'http://x').searchParams) : qy, rol(eva, ['rdg'], ['dlv.ver', 'dlv.aprobar']))).ok,
    'si a quien pidió el enlace le quitan la ciudad, el enlace ya no abre (la ruta vuelve a mirar el permiso)');

  console.log('5 · Panel y repartidor: el estado, nunca el archivo');
  const P = await PAN.alcoholPanel(B, { entrega: true });
  const rp = P.ramp?.repartidores ?? [];
  const pD = rp.find((x) => x.driver === dDario), pE = rp.find((x) => x.driver === dEli);
  ok(P.ramp && P.ramp.on === (await q1(`select flag_en_ciudad('alcohol.entrega', $1) as on`, [CIU])).on && pD?.estado === 'aprobada' && pE?.estado === 'revision', `el panel ve Dario «aprobada» y Eli «en revisión» (${pD?.estado}/${pE?.estado})`);
  const txt5 = JSON.stringify(P.ramp);
  ok(!/privado\/ramp|object_key|\.jpg|\.pdf/.test(txt5), 'lo que lee el panel no lleva la llave ni la ruta del archivo');
  ok((await PAN.alcoholPanel(B, {})).ramp === null, 'fuera de Entrega, el panel no pide la constancia');
  const MV = await ES.miRampVista(dario, [{ negocio: { id: B, nombre: 'Prueba' } }]);
  ok(MV.length === 1 && MV[0].estado === 'aprobada' && MV[0].vence === dia(300) && !/privado\/ramp|object_key/.test(JSON.stringify(MV)), 'el repartidor ve su constancia aprobada con su vencimiento, sin el archivo');
  await AE.revisarRamp(eva, g2.id, false, 'no_coincide');
  const ME = await ES.miRampVista(eli, [{ negocio: { id: B, nombre: 'Prueba' } }]);
  ok(ME.length === 1 && ME[0].estado === 'rechazada' && ME[0].rechazo?.es === "No es de este repartidor" && ME[0].rechazo?.en, 'rechazada: el repartidor ve el motivo (ES/EN)');
  const otro = `a9al13o-${RUN}`;
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address, owner_user_id) values ($1, $2, 'NEG-FOOD', 'Otro al13', 'active', '{pedidos}', '+15705550148', '22 N Wyoming St, Hazleton PA 18201', $3::uuid)`, [otro, CIU, duena]);
  ok((await ES.miRampVista(ana, [{ negocio: { id: otro, nombre: 'Otro' } }])).length === ((await q1(`select flag_en_ciudad('alcohol.entrega', $1) as on`, [CIU])).on ? 1 : 0),
    'un negocio sin constancias sale solo si la entrega de alcohol está encendida en su ciudad');

  console.log('6 · La vuelta: el botón lo decide la misma regla');
  // La licencia (como en alc9al6) y los artículos REALES, para que el pedido con alcohol exista como lo deja pedir.ts.
  const lic = (await q1(`insert into licenses (business_id, city_id, kind, title, status, source, number, verified_at) values ($1, $2, 'pa_plcb', '{}', 'valid', 'panel', $3, now()) returning id::text`, [B, CIU, `R13-${RUN}`])).id;
  await atrasar(`insert into alcohol_licenses (license_id, business_id, city_id, type_key, expires_on, transportista, transportista_expires_on, verified_at, verified_by, verified_how)
    values ($1::bigint, $2, $3, 'R', $4::date, true, $4::date, now(), $5::uuid, 'registro_plcb')`, [lic, B, CIU, dia(300), eva]);
  const itPollo = (await q1(`insert into items (business_id, name, price_cents, tax_pct) values ($1, '{"es":"Pollo guisado","en":"Stewed chicken"}', 1400, 6) returning id::text`, [B])).id;
  const itSix = (await q1(`insert into items (business_id, name, price_cents, tax_pct, restricted, age_min, alcohol_class, alcohol_ml, alcohol_abv)
      values ($1, '{"es":"Six-pack de cerveza","en":"Beer six-pack"}', 1200, 6, 'alcohol', 21, 'cerveza', 2130, 5) returning id::text`, [B])).id;
  const dir = (await q1(`insert into user_addresses (user_id, street, zip, city_id, geo) values ($1::uuid, '450 Alter St', '18201', $2, st_setsrid(st_makepoint(-75.9746, 40.9584), 4326)::geography) returning id::text`, [ana, CIU])).id;
  const det = JSON.stringify({ to: { label: 'Casa', street: '450 Alter St', apt: null, zip: '18201', mi: 1.2, addressId: dir }, drop: { drop: 'mano', at: [], note: null } });
  const pedido = async () => {
    const num = num12();
    const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, client_key, is_test, alcohol, driver_id, subtotal_cents, tax_cents, total_cents, details, confirmed_at, sent_at)
       values ($1, 'order', $2, $3, $4::uuid, 'confirmed', 'on_the_way', 'delivery', 'entrega', $5::uuid, true, true, $6::bigint, 2600, 156, 2756, $7::jsonb, now(), now()) returning id::text`,
      [num, CIU, B, ana, crypto.randomUUID(), dDario, det])).id;
    await q(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct) values ($1::bigint, $2::bigint, '{"es":"Pollo guisado","en":"Stewed chicken"}', 1, 1400, 1400, 6),
      ($1::bigint, $3::bigint, '{"es":"Six-pack de cerveza","en":"Beer six-pack"}', 1, 1200, 1200, 6)`, [op, itPollo, itSix]);
    return { op, num };
  };
  const estado = (op) => q1(`select status, status_detail as det from operations where id = $1::bigint`, [op]);
  const cifras = async () => (await PAN.alcoholPanel(B, { cobros: true })).cifras;
  const c0 = await cifras();
  const O = await pedido();
  ok((await AE.estadoVuelta(B, O.num, duena)) === null && (await PAN.alcoholPanel(B, { pedido: { numero: O.num, usuario: duena } })).pedido?.vuelta === null, 'sin una revisión que no pasó, no hay vuelta que mostrar');
  const rv = await ID.revisarId(dario, 'repartidor', O.op, { vista: false, motivo: 'sin_id' }, CERCA);
  const v0 = await AE.estadoVuelta(B, O.num, duena);
  ok(rv.ok && v0 && v0.puede === false && v0.modo === 'delivery' && v0.avisada === false && /no ha avisado/.test(v0.motivo?.es ?? '') && v0.motivo?.en && v0.esperaMin > 0 && !!v0.desde,
    `sin el aviso del repartidor, el botón no sale y dice por qué (espera ${v0?.esperaMin} min)`);
  ok((await AE.estadoVuelta(B, O.num, ana)) === null && (await AE.estadoVuelta(B, O.num, eva)) === null, 'a la cliente o a alguien fuera del negocio no le dice nada (ni el motivo)');
  const av = await RP.problemaRepartidor(dario, O.num, 'sin_id', '');
  const v1 = await AE.estadoVuelta(B, O.num, duena);
  const pa = (await PAN.alcoholPanel(B, { pedido: { numero: O.num, usuario: duena } })).pedido?.vuelta;
  ok(av.ok && v1?.puede === true && v1.avisada === true && v1.motivo === null && pa?.puede === true, 'con el aviso del repartidor, sale «Volvió a la tienda» (y el panel lo ve igual)');
  ok((await estado(O.op)).status === 'confirmed', 'preguntar si se puede NO cierra nada');
  const t = await AE.volvioALaTienda(B, O.num, duena);
  const eO = await estado(O.op);
  ok(t.ok && eO.status === 'done' && eO.det === 'devuelto' && (await AE.estadoVuelta(B, O.num, duena)) === null, '«Volvió a la tienda» lo cierra como devuelto; ya no hay vuelta que mostrar');
  // Sin quien avise: el repartidor ya no está asignado.
  const O2 = await pedido();
  await ID.revisarId(dario, 'repartidor', O2.op, { vista: false, motivo: 'se_nego' }, CERCA);
  ok((await AE.estadoVuelta(B, O2.num, duena))?.puede === false, 'otro pedido: sin aviso, todavía no…');
  await q(`update operations set driver_id = null where id = $1::bigint`, [O2.op]);
  ok((await AE.estadoVuelta(B, O2.num, duena))?.puede === true && (await estado(O2.op)).status === 'confirmed', '…si el repartidor ya no está asignado, sale (y sigue sin cerrar)');
  // Pasados los minutos de alcohol_vuelta_espera_min.
  const O3 = await pedido();
  await ID.revisarId(dario, 'repartidor', O3.op, { vista: false, motivo: 'no_esta' }, CERCA);
  ok((await AE.estadoVuelta(B, O3.num, duena))?.puede === false, 'otro: sin aviso y recién revisado, no…');
  await atrasar(`update alcohol_id_checks set checked_at = now() - make_interval(mins => cfg_int('alcohol_vuelta_espera_min') + 1) where operation_id = $1::bigint`, [O3.op]);
  ok((await AE.estadoVuelta(B, O3.num, duena))?.puede === true, '…pasados los minutos de espera, sale');

  console.log('7 · Cobros cuenta los devueltos');
  const c1b = await cifras();
  ok(c1b.noEntregados30 === c0.noEntregados30 + 1 && c1b.pedidos30 === c0.pedidos30 + 3, `«no entregados por la identificación» suma el devuelto (${c0.noEntregados30} → ${c1b.noEntregados30})`);
  await q(`update operations set status = 'cancelled' where id = $1::bigint`, [O2.op]);
  ok((await cifras()).noEntregados30 === c0.noEntregados30 + 2, 'y el cancelado sin revisión en regla, como antes');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`   · ${checks} comprobaciones en ${Math.round((Date.now() - t0) / 1000)} s`);
}
main().catch((e) => { fallas++; console.log(`  ✗ la prueba se cayó: ${String(e?.stack ?? e).slice(0, 800)}`); })
  .finally(async () => { await db.end().catch(() => undefined); await dbApp.end().catch(() => undefined); console.log(fallas ? `✗ alc9al13: ${fallas} de ${checks} fallaron` : `✓ alc9al13: ${checks} comprobaciones`); process.exit(fallas ? 1 : 0); });
