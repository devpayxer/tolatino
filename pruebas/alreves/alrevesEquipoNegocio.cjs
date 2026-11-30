// Prueba al revés de equipoNoActuaSobreSuNegocio (30 nov, LAUNCH 9b «Fusión 0258: lo que queda», (1) moderar lo suyo, (3) lo de su negocio, Sistema ›
// Equipo y «Tomar» / «Asignar a…»; 0260). La clase «una acción del Super Admin que recibe un negocio, un caso o algo con autor y escribe, sin preguntar si
// es de quien actúa». Cada forma que la burla tiene su caso: la regla de la base aflojada (la misma cuenta, sin el miembro con panel, sacando a quien
// To'Latino le quitó el acceso), esSuNegocio con un atajo, cada sitio sin la regla o con la condición torcida («false &&»), una acción nueva sin
// clasificar, una de las listas que ya no existe, «Tomar siguiente» y «Asignar a…» sin caso_es_de, la pantalla que ofrece lo que el servidor rechaza y la
// prueba de punta a punta sin un sitio. Cada caso rompe el código real a propósito y el guardián tiene que fallar con SU mensaje (o, en los de control,
// NO fallar); después se restaura y los guardianes quedan limpios. No toca la base: solo escribe archivos y los devuelve. Lo de la base se rompe en la
// ÚLTIMA definición de cada función (pruebas/lib/ultima-fn.cjs), la que mira el guardián.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ, G = 'equipoNoActuaSobreSuNegocio';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const EN = archivoUltimaFn('es_su_negocio'), CP = archivoUltimaFn('caso_partes'), CE = archivoUltimaFn('caso_es_de'), FR = archivoUltimaFn('featured_reglas');
const A = 'apps/web/app/admin/', L = 'apps/web/lib/';
const SP = L + 'su-persona.ts', AN = A + 'acciones-negocios.ts', PL = A + 'acciones-planes.ts', AD = A + 'acciones-dinero.ts', ACP = A + 'acciones-compa.ts', AGM = A + 'acciones-gam.ts',
  AH = A + 'acciones-hoy.ts', ATX = A + 'acciones-tx.ts', AEV = A + 'acciones-eventos.ts', ACO = A + 'acciones-colas.ts', ACF = A + 'acciones-confianza.ts', ACM = A + 'acciones-comunidad.ts',
  ACT = A + 'acciones-contenido.ts', ACC = A + 'acciones.ts', SE = L + 'soporte-equipo.ts', ER = L + 'evt-revision.ts', EA = L + 'evt-admin.ts', EL = L + 'evt-liquidacion.ts', DS = L + 'crecimiento/destacados.ts',
  PA = L + 'patrocinio.ts', PE = L + 'patrocinio-evento.ts', RA = L + 'repartidor-admin.ts', RV = L + 'revision-pasarela.ts', DA = L + 'dinero-alertas.ts', E = 'pruebas/e2e/equipo9b2.cjs';
const FORMA = 'esSuNegocio fuera de su forma', SITIO = (fn) => `${fn}: lo suyo se rechaza con la forma exacta`;
// [archivo, texto bueno que se cambia (o una lista de [bueno, defecto]), el defecto, mensaje que debe salir (null = el guardián NO debe fallar), qué es]
const casos = [
  // ── La base (la definición viva) ──
  [EN, ' and (m.kind = \'owner\' or cardinality(m.panel_access) > 0)', ' and m.kind = \'owner\'', 'es_su_negocio: la dueña (owner_user_id) o un miembro activo', 'sin el miembro del equipo del negocio con panel'],
  [EN, 'cuenta_que_queda(b.owner_user_id) = cuenta_que_queda(staff)', 'b.owner_user_id = staff', 'es_su_negocio: la dueña (owner_user_id) o un miembro activo', 'la dueña con la misma cuenta a secas (sin su fusionada)'],
  [EN, " and m.status = 'active' and m.user_id is not null", " and m.status = 'active' and m.panel_off_at is null and m.user_id is not null", 'es_su_negocio: la dueña (owner_user_id) o un miembro activo', 'el acceso que To\'Latino le quitó la saca (se lo vuelve a dar ella)'],
  [CP, " || (x.payload->>'dup')", '', 'caso_partes: falta lo de «sensitive_change»', 'la fusión de negocios sin el otro negocio'],
  [CP, '  if q.business_id is not null then negocios := negocios || q.business_id; end if;\n', '', 'caso_partes: falta lo de «q.business_id»', 'sin el negocio del caso'],
  [CP, "when 'review' then\n      select r.user_id, r.business_id into x", "when 'review' then\n      select null::uuid as user_id, r.business_id into x", 'caso_partes: falta lo de «review»', 'la reseña sin su autor'],
  [CE, ' or es_su_negocio(staff, p.negocios)', '', 'caso_es_de(qid, staff): su persona', 'caso_es_de solo con la persona'],
  [FR, "  if public.es_su_negocio(new.by_staff_id, array[coalesce(new.business_id, (select e.business_id from public.events e where e.id = new.event_id))]) then\n    raise exception 'nadie del equipo destaca ni retira su propio negocio'; end if;\n", '', 'featured_reglas: nadie del equipo destaca su propio negocio', 'la base deja destacar su propio negocio'],
  [FR, "    if new.retired_at is not null and public.es_su_negocio(", "    if false and public.es_su_negocio(", 'featured_reglas: ni retira el destacado', 'la base deja retirar el destacado de su negocio'],
  // ── esSuNegocio y partesDelCaso: la base, sin atajos ──
  [SP, 'select es_su_negocio($1::uuid, $2::text[]) as s', 'select exists (select 1 from businesses where id = any($2::text[]) and owner_user_id = $1::uuid) as s', 'esSuNegocio pregunta a la base', 'esSuNegocio con su propia consulta (solo la dueña, la misma cuenta)'],
  [SP, '  if (!a || !b.length) return false;\n  return !!(await c.query<{ s: boolean | null }>(`select es_su_negocio', '  if (!a || !b.length) return false;\n  if (b.length > 3) return false;\n  return !!(await c.query<{ s: boolean | null }>(`select es_su_negocio', 'esSuNegocio sin atajos', 'un atajo antes de la base'],
  [SP, 'from caso_partes($1::bigint)', 'from (select array[]::uuid[] as cuentas, array[]::text[] as negocios) x', 'partesDelCaso lee caso_partes', 'partesDelCaso sin caso_partes'],
  // ── La forma exacta en cada sitio, antes de escribir ──
  [AN, 'if (await esSuNegocio(c, e.s.id, b.id)) return E2(', 'if (false) return E2(', SITIO('hacer'), 'como estaba: Negocio 360° entero sobre su propio negocio'],
  [AN, 'if (await esSuNegocio(c, e.s.id, b.id)) return E2(', 'if (false && await esSuNegocio(c, e.s.id, b.id)) return E2(', FORMA, 'Negocio 360°: «if (false && await esSuNegocio(…))»'],
  [AN, 'if (await esSuNegocio(c, s.id, o.id)) return E2(', 'if (false) return E2(', SITIO('pedirFusion'), 'pedir la fusión con un negocio suyo'],
  [AN, 'if (await esSuNegocio(c, s.id, b)) return E2(', 'if (false) return E2(', SITIO('noEsDuplicado'), '«no es duplicado» con un negocio suyo'],
  [AN, 'if (await esSuPersona(c, s.id, r.autor)) return E2(', 'if (false) return E2(', SITIO('resenaOcultar'), 'ocultar o restaurar su propia reseña desde Negocio 360°'],
  [PL, 'if (await esSuNegocio(db(), s.id, String(negocio))) return', 'if (false) return', 'hacer: lo suyo se rechaza con la forma exacta «if (await esSuNegocio(db(), s.id, String(negocio))', 'como estaba: el plan de su negocio (cortesía, extender…)'],
  [AD, 'if (await esSuNegocio(db(), s.id, id)) return', 'if (false) return', SITIO('pagosPausar'), 'como estaba: reanudar los pagos de su negocio'],
  [ACP, 'if (await esSuNegocio(db(), s.id, id)) return', 'if (false) return', SITIO('compaAutoNegocio'), 'El Compa de su negocio'],
  [AGM, 'if (await esSuNegocio(c, s.id, x.bid)) return E2(', 'if (false) return E2(', SITIO('gamCuponAprobar'), 'aprobar el cupón de su negocio'],
  [AH, 'if (await esSuNegocio(c, s.id, p.biz)) return', 'if (false) return', SITIO('hoyRetirar'), 'Hoy en el barrio: la novedad de su negocio'],
  [ATX, 'if (await esSuNegocio(db(), s.id, o.negocio)) return', 'if (false) return', SITIO('devolverTx'), 'devolver desde un pedido de su negocio'],
  [SE, 'if (await esSuNegocio(c, s.id, k.business_id, negOp)) return', 'if (false) return', SITIO('resolverYDevolver'), 'Soporte: devolver desde un caso de su negocio'],
  [AEV, 'if (await esSuNegocio(db(), s.id, await negocioDelEvento(String(id)))) return', 'if (false) return', SITIO('evtCancelarAdmin'), 'cancelar o congelar un evento de su negocio'],
  [AEV, 'if (await esSuNegocio(db(), s.id, q.biz)) return', 'if (false) return', SITIO('evtCasoCancela'), 'el caso de su negocio como organizador'],
  [ER, 'if (await esSuNegocio(c, s.id, e.business_id)) return', 'if (false) return', SITIO('decidirEvento'), 'aprobar (u ocultar) un evento de su negocio'],
  [ER, 'if (await esSuNegocio(c, s.id, negocio)) return', 'if (false) return', SITIO('organizadorPaso'), 'verificar o bloquear a su negocio como organizador'],
  [EA, 'if (await esSuNegocio(c, s.id, f.biz)) return', 'if (false) return', SITIO('ajustarCupo'), 'el cupo o la venta de un evento de su negocio'],
  [EL, 'if (await esSuNegocio(c, s.id, x.biz)) return', 'if (false) return', SITIO('soltarLiquidacion'), 'como estaba: soltar la liquidación de su negocio'],
  [DS, 'if (await esSuNegocio(c, s.id, p.negocio)) return', 'if (false) return', SITIO('fijarDestacado'), 'como estaba: destacar su negocio'],
  [DS, 'if (await esSuNegocio(c, s.id, f.negocio)) return', 'if (false) return', SITIO('retirarDestacado'), 'retirar el destacado de su negocio'],
  [DS, 'if (await esSuNegocio(c, s.id, e.biz)) return', 'if (false) return', SITIO('fijarDestacadoEvento'), 'destacar un evento de su negocio'],
  [PA, 'if (await esSuNegocio(c, staffId, s.negocio)) return no("Este patrocinio es de un negocio tuyo', 'if (false) return no("Este patrocinio es de un negocio tuyo', SITIO('terminarPorAdmin'), 'como estaba: terminar (y devolver) el patrocinio de su negocio'],
  [RA, 'if (await esSuNegocio(c, s.id, i.negocio)) return', 'if (false) return', SITIO('resolverIncidencia'), 'la incidencia de entrega de su negocio'],
  [RV, 'if (await esSuNegocio(db(), s.id, a.negocio, x?.negocio)) return', 'if (false) return', SITIO('decidirRevision'), 'como estaba: «Elegir cuál vale» el dinero de su negocio'],
  [RV, 'if (await esSuNegocio(db(), s.id, a.negocio, x?.negocio)) return', 'if (await esSuNegocio(db(), s.id, a.negocio)) return', SITIO('decidirRevision'), '«Elegir cuál vale» sin el negocio de la intención'],
  [DA, 'if (await esSuNegocio(db(), s.id, a.negocio)) return', 'if (false) return', SITIO('devolverOtraVez'), '«Devolver otra vez» unos boletos de su negocio'],
  // ── Colas: abrir(), «Tomar», el lote, «Asignar a…», «Tomar siguiente» y moderar lo suyo ──
  [ACO, '  if (await esSuNegocio(c, s.id, ...k.negocios)) return E2("Este caso es de un negocio tuyo', '  if (false) return E2("Este caso es de un negocio tuyo', SITIO('abrir'), 'como estaba: decidir un caso de su negocio (todas las decisiones de Colas)'],
  [ACO, '    if (await esSuPersona(c, s.id, ...k.cuentas)) return TOMAR_SUYO(E2);', '    if (false) return TOMAR_SUYO(E2);', SITIO('tomarCaso'), 'como estaba: «Tomar» el reporte de su publicación'],
  [ACO, '      if (await esSuPersona(c, uid, ...k.cuentas)) return "suyo";', '      if (false) return "suyo";', SITIO('repartir'), 'asignarle a alguien un caso de su persona'],
  [ACO, '      if (await esSuNegocio(c, uid, ...k.negocios)) return "suyo";', '      if (false) return "suyo";', SITIO('repartir'), 'asignarle a alguien el caso de un negocio suyo'],
  [ACO, '      const q = await abrirCaso(c, s, id);\n      if (typeof q === "string") return false;', '      const q = await abrir(c, s, id);\n      if (typeof q === "string") return false;', 'repartir abre el caso sin la regla de quien reparte', '«Asignar a…» con la regla de quien reparte (no se lo podría pasar a otra persona)'],
  [ACO, '    if (await esSuNegocio(c, s.id, q.biz)) return E2(', '    if (false) return E2(', SITIO('decidirSop'), 'como estaba: resolver (y devolver) la ayuda sobre su negocio'],
  [ACO, '    if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);', '    if (false) return MIO(E2);', SITIO('decidirRep'), 'como estaba: decidir el reporte de su reseña, foto, video o conversación'],
  [ACO, ' and not caso_es_de(q.id, $3::uuid)', '', 'tomarSiguiente salta lo suyo', '«Tomar siguiente» le da un caso suyo'],
  [ACO, '\n        and not caso_es_de(q.id, m.user_id)', '', 'equipoDeCola no ofrece el caso a quien es el caso', '«Asignar a…» ofrece a quien es el caso'],
  [ACF, 'if (await esSuPersona(c, s.id, x.autor)) return E2(', 'if (false) return E2(', SITIO('decidirRepCom'), 'como estaba: decidir el reporte de su publicación'],
  [ACF, 'if (await esSuNegocio(c, s.id, x.negocio)) return E2(', 'if (false) return E2(', SITIO('decidirRepCom'), 'el reporte de lo que recomienda su negocio'],
  [ACF, 'if (await esSuPersona(c, s.id, f.autor)) return E2(', 'if (false) return E2(', SITIO('decidirFotoCom'), 'como estaba: decidir su propia foto'],
  [ACM, 'if (await esSuPersona(c, s.id, p.autor)) return { err:', 'if (false) return { err:', SITIO('hacer'), 'como estaba: ocultar, fijar o cerrar lo suyo en Contenido'],
  [ACM, 'if (await esSuNegocio(c, s.id, x.negocio)) return { err:', 'if (false) return { err:', SITIO('cmComOcultar'), 'el comentario que recomienda su negocio'],
  [ACT, 'if (await esSuPersona(c, s.id, x.autor)) return E2(', 'if (false) return E2(', SITIO('loteOcultarUno'), 'ocultar lo suyo en lote'],
  [ACT, 'if (await esSuPersona(c, s.id, p.autor)) return E2(', 'if (false) return E2(', SITIO('pubMoverCiudad'), 'mover lo suyo de ciudad'],
  // ── Sistema › Equipo ──
  [ACC, 'if (await esSuPersona(c, s.id, u.rows[0].id)) return E2(', 'if (false) return E2(', SITIO('agregarMiembro'), 'como estaba: con su propio teléfono se cambia el rol'],
  [ACC, 'if (role === s.role && s.role !== "admin") return', 'if (false) return', 'cambiarPermiso: nadie (salvo el Admin)', 'como estaba: los permisos de su propio rol'],
  // ── La clase entera, por sitio ──
  [AN, 'export async function exportarNegocios(', 'export async function ponerLogo(id: string, url: string): Promise<ResAdm> {\n  return tx(async (c) => { await c.query(`update businesses set logo_url = $2 where id = $1`, [id, url]); return { ok: true as const }; });\n}\nexport async function exportarNegocios(',
    'ponerLogo: acción nueva del Super Admin sin clasificar', 'una acción nueva que cambia un negocio sin la regla ni clasificar'],
  [A + 'acciones-textos.ts', 'export async function idiomaAdmin(', 'export async function anuncioNegocio(negocio: string): Promise<void> {\n  void negocio;\n}\nexport async function idiomaAdmin(', 'anuncioNegocio: acción nueva del Super Admin sin clasificar', 'una acción nueva en un archivo sin negocios también se clasifica'],
  [PL, 'return hacer("aprobar", negocio, motivo, (s, al) => darCortesia(', 'return hacerSin("aprobar", negocio, motivo, (s, al) => darCortesia(', 'planCortesia: no pasa por hacer()', 'una acción de Planes que no pasa por hacer()'],
  [AN, 'export async function exportarNegocios(', 'export async function exportarNegocios2(', 'exportarNegocios está en SIN_NEGOCIO y ya no es una acción exportada', 'la lista SIN_NEGOCIO no se acumula'],
  [AH, 'export async function hoyRetirar(', 'export async function hoyQuitar(', 'hoyRetirar está en CAMINOS y ya no es una acción exportada', 'la lista CAMINOS no se acumula'],
  // ── La pantalla ──
  [L + 'admin-negocios.ts', 'puede: suyo ? { editar: false', 'puede: false ? { editar: false', 'negocio360: su propio negocio sin ningún permiso', 'Negocio 360° ofrece lo que el servidor rechaza'],
  [L + 'admin-negocios.ts', 'const suyo = await esSuNegocio(db(), s.id, b.id);', 'const suyo = (await esSuNegocio(db(), s.id, b.id)) || false;', FORMA, 'el valor de la pantalla con otra forma'],
  [A + 'N360.tsx', 'if (n.suyo) notasEstado.push(', 'if (false) notasEstado.push(', 'Negocio 360°: su propio negocio lo dice arriba', 'Negocio 360° sin decir por qué no hay acciones'],
  [L + 'admin-dinero.ts', 'puede: suyo ? { pausar: false', 'puede: false ? { pausar: false', 'datosDinero: su propio negocio sin pausar', 'Dinero ofrece pausar y el plan de su negocio'],
  [A + 'negocios/[id]/page.tsx', 'aprobar: s.puede("evt", "aprobar") && !n.suyo', 'aprobar: s.puede("evt", "aprobar")', 'Negocio 360°: los eventos y El Compa de su propio negocio', 'los eventos de su negocio con acciones'],
  [L + 'admin-colas.ts', 'puedeDecidir: s.puede("colas", "aprobar"), suyoP, suyoN }', 'puedeDecidir: s.puede("colas", "aprobar"), suyoP, suyoN: false }', 'caso(): de quién es', 'Colas sin «suyoN»'],
  [A + 'Colas.tsx', '    if (suyo) acts = [];\n', '', 'Colas: lo suyo sin decidir ni «Tomar»', 'Colas ofrece decidir lo suyo'],
  [A + 'Colas.tsx', 'cta={k.puedeDecidir && !suyo ? E2("Tomarlo"', 'cta={k.puedeDecidir ? E2("Tomarlo"', 'Colas: lo suyo sin decidir ni «Tomar»', 'Colas ofrece «Tomarlo» en lo suyo'],
  [A + 'Contenido.tsx', 'actions: x.suya ?', 'actions: false ?', 'Contenido: lo de su persona o de su negocio sin ocultar', 'Contenido ofrece ocultar lo suyo'],
  [A + 'HoyAdmin.tsx', 'acts: [...(puede && !x.suya ?', 'acts: [...(puede ?', 'Hoy en el barrio: la novedad de su negocio', 'Hoy ofrece retirar la novedad de su negocio'],
  [A + 'Transacciones.tsx', 'DEVUELVE.has(x.k) && !x.suyoNeg && ', 'DEVUELVE.has(x.k) && ', 'Transacciones: una operación de su negocio sin «Devolver»', 'Transacciones ofrece «Devolver» en su negocio'],
  [SE, 'puedeDevolver: puedeDevolverRol(s) && t !== 0 && !suyoNeg', 'puedeDevolver: puedeDevolverRol(s) && t !== 0', 'Soporte: un caso de su negocio sin «Resolver y devolver»', 'Soporte ofrece «Resolver y devolver» en su negocio'],
  [DA, 'revisar: negSuyos.has(x.negocio ?? "") ? null :', 'revisar:', 'las alertas del dinero: lo de su negocio', 'las alertas ofrecen «Elegir cuál vale» en su negocio'],
  // ── La prueba de punta a punta ──
  [E, '«Tomar siguiente» salta lo suyo', '«Tomar siguiente» sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin «Tomar siguiente»'],
  [E, "'Planes no toca el plan de su negocio", "'Planes sin mirar", 'la prueba de punta a punta no comprueba', 'equipo9b2 sin Planes'],
  // Controles: un comentario que cuenta el defecto no es el defecto; el esSuNegocio de la Comunidad (un vecino que no se recomienda) no es este.
  [AN, 'async function hacer(', '// antes: if (false && await esSuNegocio(c, e.s.id, b.id)) return x;\nasync function hacer(', null, 'control: un comentario con el defecto no es el defecto'],
  [L + 'comunidad.ts', 'export async function esSuNegocio(', 'export async function esSuNegocio(', null, 'control: la declaración del esSuNegocio de la Comunidad no es una llamada'],
];
for (const [f, a, b, msg, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const pares = Array.isArray(a) ? a : [[a, b]];
  const falta = pares.find(([x]) => !orig.includes(x));
  if (falta) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${falta[0].slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, pares.reduce((t, [x, y]) => t.split(x).join(y), orig));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); continue; }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
