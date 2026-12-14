// Prueba al revés de equipoNoActuaSobreSuNegocio (30 nov, LAUNCH 9b «Fusión 0258: lo que queda», (1) moderar lo suyo, (3) lo de su negocio, Sistema ›
// Equipo y «Tomar» / «Asignar a…»; 0260; revisión de Fable de 0260, M1-M13). La clase «una acción del Super Admin que recibe un negocio, un caso o algo
// con autor y escribe, sin preguntar si es de quien actúa». Cada forma que la burla tiene su caso:
//   · la base aflojada (sus_negocios sin el miembro con panel, con la misma cuenta a secas, sin la invitada o la que pidió entrar, sacando a quien
//     To'Latino le quitó el acceso; caso_partes sin una rama o abierto con lo que no conoce; caso_es_de sin el negocio; featured_reglas);
//   · esSuNegocio con un atajo y partesDelCaso sin caso_partes;
//   · CADA FILA de SITIOS del guardián (leída del guardián mismo: una fila nueva trae su caso sola), con la regla quitada SOLO dentro del cuerpo de su
//     función (lo que mira el guardián), y 4 con la regla movida después de escribir;
//   · lo que mira cada sitio (el negocio del dinero, el de la pausa, lo apelado…), una acción nueva sin clasificar (también en dos-pasos/), una exportada
//     de otra forma («export const», «export { }»), una que escribe antes de pasar por su sitio, las listas que se acumulan;
//   · «Tomar siguiente», «Asignar a…» y «Soltar»; la pantalla que ofrece lo que el servidor rechaza, y la prueba de punta a punta sin un sitio.
//   · (30 nov · «Fusión 0260: lo que queda», (1); N2, N3, N5) CADA FORMA de cada fila de PANTALLAS del guardián (leída del guardián: la forma quitada de
//     su archivo), susNegocios con atajos, catFotoSuya fuera de la lista, la rama de «event» de primer nivel borrada (el «case» anidado de la apelación
//     no la cubre), «Me hago cargo» y «Reabrir» sobre lo suyo, y lo desconocido al repartir con otro texto que el de abrir().
//   · (30 nov · «Fusión 0260: lo que queda», (2)) Soporte sin dinero: abrirAjeno y ligar (filas de SITIOS), la regla de ligar después de escribir, una acción
//     de Soporte que abre el caso con abrir() a secas o escribe antes de abrirAjeno, una función nueva sin la regla, las partes del caso aflojadas (sin la
//     clienta de la operación, sin el negocio de la operación ni el de la ayuda), «Tomar el siguiente caso» sin saltar lo suyo, «Soltar» que hace algo más o
//     suelta lo de otra persona, una acción de Soporte que no pasa por su función, y la pantalla (cada forma de PANTALLAS) y la prueba sin Soporte.
//   · (2 dic · revisión de Fable de 326c626, S1-S3) «Resolver y devolver» y «Sugerir respuesta con El Compa» (filas de SITIOS), caso_partes (0265) sin las
//     partes de Soporte, el copiloto sin las partes del caso o con otro nombre, partesSop con sus propias partes y la prueba sin el copiloto.
//   · (2 dic · revisión de Fable de b2b309d, T1-T2) La ficha de Colas con El Compa en lo suyo, la prueba sin mirarlo, y «Resolver y devolver» con las reglas
//     del caso entero ANTES de las del dinero.
// Cada caso rompe el código real a propósito UNA vez (dentro de la función que se nombra; si el texto no está exactamente una vez, el caso sale en rojo)
// y el guardián tiene que fallar con SU mensaje (o, en los de control, NO fallar); después se restaura y los guardianes quedan limpios. No toca la base:
// solo escribe archivos y los devuelve. Lo de la base se rompe en la ÚLTIMA definición de cada función (pruebas/lib/ultima-fn.cjs).
// Uso: node pruebas/alreves/alrevesEquipoNegocio.cjs [--seco]   (--seco: solo comprueba que cada texto a cambiar está, sin correr el guardián)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ, G = 'equipoNoActuaSobreSuNegocio', SECO = process.argv.includes('--seco');
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const leer = (f) => fs.readFileSync(path.join(R, f), 'utf8');
// El cuerpo de una función como lo lee el guardián: en TS, de «function nombre(» al primer «\n}» (cuerpoFn); en SQL, de «create or replace function
// nombre(» al «$$» que la cierra. En el archivo tal cual (con comentarios).
const rango = (t, fn, sql) => {
  if (sql) { const i = t.indexOf(`create or replace function ${fn}(`); if (i < 0) return null; const a = t.indexOf('$$', i); const b = a < 0 ? -1 : t.indexOf('$$', a + 2); return b < 0 ? null : [i, b + 2]; }
  const m = new RegExp(String.raw`\n(?:export )?(?:async )?function ${fn}\(`).exec(t); if (!m) return null;
  const j = t.indexOf('\n}', m.index + 1); return [m.index, j < 0 ? t.length : j + 2];
};
const veces = (t, x) => (typeof x === 'string' ? t.split(x).length - 1 : (t.match(new RegExp(x.source, 'g')) ?? []).length);
// Cambia `bueno` UNA vez: dentro del cuerpo de `fn` (si se da) o en el archivo. `defecto`: el texto nuevo, o una función del cuerpo entero.
const cambiar = (f, t, fn, bueno, defecto) => {
  const r = fn ? rango(t, fn, f.endsWith('.sql')) : [0, t.length];
  if (!r) return { err: `no encontré la función ${fn}` };
  const cuerpo = t.slice(r[0], r[1]), n = veces(cuerpo, bueno);
  if (n !== 1) return { err: `está ${n} veces en ${fn ?? 'el archivo'}: ${String(bueno).slice(0, 80)}` };
  const nuevo = typeof defecto === 'function' && defecto.length === 1 ? defecto(cuerpo) : cuerpo.replace(bueno, typeof defecto === 'string' ? () => defecto : defecto);
  if (nuevo === cuerpo) return { err: `el defecto no cambió nada en ${fn ?? 'el archivo'}` };
  return { t: t.slice(0, r[0]) + nuevo + t.slice(r[1]) };
};
const probar = (f, fn, bueno, defecto, msg, que) => {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const r = cambiar(f, orig, fn, bueno, defecto);
  if (r.err) { caso(false, `${G}: no encontré el texto a cambiar en ${f} (${que})`, r.err); return; }
  if (SECO) { caso(true, `encontrado: ${que}`); return; }
  fs.writeFileSync(ruta, r.t);
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); return; }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
};

// ── SITIOS, leídos del guardián: una fila, un caso ──
const fuente = leer('guardianes/run.mjs'), ini = fuente.indexOf(`\n  ${G}() {`), gq = fuente.slice(ini, fuente.indexOf('\n  },\n', ini));
const cons = /const G = "equipoNoActuaSobreSuNegocio",[\s\S]*?ACG = A \+ "acciones-catalogo\.ts"[^;]*;/.exec(gq), blq = /const N = "esSuNegocio", P = "esSuPersona";\s*const SITIOS = (\[[\s\S]*?\n {4}\]);/.exec(gq);
if (ini < 0 || !cons || !blq) { console.log(`✗ no pude leer SITIOS de ${G} en guardianes/run.mjs (¿cambió su forma?)`); process.exit(1); }
const SITIOS = new Function(`${cons[0]}\nconst N = "esSuNegocio", P = "esSuPersona";\nreturn ${blq[1]};`)();
// (Fusión 0260: lo que queda, (1)) Las pantallas: cada forma de cada fila, quitada de su archivo (dentro de su función, si la tiene).
const blqP = /const PANTALLAS = (\[[\s\S]*?\n {4}\]);/.exec(gq);
if (!blqP) { console.log(`✗ no pude leer PANTALLAS de ${G} en guardianes/run.mjs (¿cambió su forma?)`); process.exit(1); }
const PANTALLAS = new Function(`${cons[0]}\nreturn ${blqP[1]};`)();
const plano = (a) => a.replace(/\\/g, '');
const forma = (regla, args) => new RegExp(String.raw`(\n[ \t]*)if \(await ${regla}\(${args}\)\) return`);
const SITIO = (fn, regla, args) => `${fn}: lo suyo se rechaza con la forma exacta «if (await ${regla}(${plano(args)})) return …»`;
// Lo que la revisión de Fable pidió con caso propio (estaban sin él) y lo que trajo: que sigan siendo filas.
const DEBEN = [['reponerSop', 'esSuNegocio'], ['verNinoCaso', 'esSuNegocio'], ['decidirRec', 'esSuNegocio', 'c, s\\.id, bid'], ['comentarioOcultar', 'esSuPersona'], ['terminarPorAdminEvento', 'esSuNegocio'],
  ['resolverIncidencia', 'esSuPersona'], ['resolverIncidencia', 'esSuNegocio'], ['hacer', 'esSuPersona', 'c, s\\.id, p\\.autor'], ['hacer', 'esSuNegocio', 'c, s\\.id, p\\.negocio'], ['loteOcultarUno', 'esSuPersona'],
  ['loteOcultarUno', 'esSuNegocio'], ['cmComOcultar', 'esSuPersona'], ['cmComOcultar', 'esSuNegocio'], ['pausarEn', 'esSuNegocio'], ['levantarPausa', 'esSuNegocio'], ['apagarEnHilo', 'esSuNegocio'],
  ['agregarNumero', 'esSuNegocio'], ['retirarNumero', 'esSuNegocio'], ['notaAlerta', 'esSuNegocio'], ['decidirApel', 'esSuNegocio'], ['catPortada', 'esSuNegocio'], ['catMosaico', 'esSuNegocio'],
  ['notaDiferencia', 'esSuNegocio', 'db\\(\\), s\\.id, d\\.negocio'], ['terminarPorAdminEvento', 'esSuNegocio', 'c, staffId, s\\.negocio, s\\.negocio_pat'],
  ['decidirSop', 'esSuNegocio', 'c, s\\.id, \\.\\.\\.k\\.negocios'], ['reponerSop', 'esSuNegocio', 'c, s\\.id, \\.\\.\\.k\\.negocios'], ['devolverOtraVez', 'esSuNegocio', 'db\\(\\), s\\.id, a\\.negocio, a\\.negocio_pago'],
  // (30 nov · «Fusión 0260: lo que queda», (2)) Soporte sin dinero.
  ['abrirAjeno', 'esSuPersona', 'c, s\\.id, \\.\\.\\.k\\.cuentas'], ['abrirAjeno', 'esSuNegocio', 'c, s\\.id, \\.\\.\\.k\\.negocios'], ['ligar', 'esSuPersona', 'c, s\\.id, d\\.cuenta'], ['ligar', 'esSuNegocio', 'c, s\\.id, d\\.negocio'],
  // (2 dic · S1, S3)
  ['resolverYDevolver', 'esSuPersona', 'c, s\\.id, \\.\\.\\.k\\.cuentas'], ['resolverYDevolver', 'esSuNegocio', 'c, s\\.id, \\.\\.\\.k\\.negocios'], ['copilotoSugerir', 'esSuPersona'], ['copilotoSugerir', 'esSuNegocio']];
for (const [fn, regla, args] of DEBEN) caso(SITIOS.some(([, x, r, a]) => x === fn && r === regla && (!args || a === args)), `SITIOS tiene la fila de ${fn} (${regla}${args ? `: ${plano(args)}` : ''})`);
caso(SITIOS.length >= 81, `SITIOS tiene ${SITIOS.length} filas (al menos 81: no se achica)`);
const sitios = SITIOS.map(([f, fn, regla, args]) => [f, fn, forma(regla, args), (_, sangria) => `${sangria}if (false) return`, SITIO(fn, regla, args), `${fn} sin la regla (${regla}: ${plano(args)})`]);
// La regla movida después de escribir (la línea entera, tras el «;» de lo primero que escribe).
const mover = (regla, args, escribe) => (cuerpo) => {
  const m = forma(regla, args).exec(cuerpo), fin = cuerpo.indexOf('\n', m.index + 1), linea = cuerpo.slice(m.index, fin), sin = cuerpo.slice(0, m.index) + cuerpo.slice(fin);
  const w = escribe.exec(sin); if (!w) return cuerpo;
  const k = sin.indexOf(';\n', w.index); return k < 0 ? cuerpo : sin.slice(0, k + 1) + linea + sin.slice(k + 1);
};
// Cada forma de PANTALLAS: el texto que casa con ella en el archivo tal cual (con comentarios) se quita; el guardián debe decir esa pantalla y esa forma.
const pantallas = PANTALLAS.flatMap(([f, fn, res, que]) => res.map((re) => [f, fn, new RegExp(re.source, re.flags.replace('g', '')), '', `${que} (falta ${String(re).slice(1, 90)}`, `${que.slice(0, 70)}… sin ${String(re).slice(1, 50)}`]));
caso(PANTALLAS.length >= 28 && pantallas.length >= 95, `PANTALLAS tiene ${PANTALLAS.length} filas y ${pantallas.length} formas (al menos 28 y 95: no se achica)`);
// (30 nov · «Fusión 0260: lo que queda», (2)) Y la de ligar (su persona: la clienta de lo que se liga) después de escribir (tras el mensaje «ligado»).
const movidas = [['pausarEn', 'insert into compa_pauses'], ['notaAlerta', 'insert into money_alert_notes'], ['decidirApel', 'decidirApelacion('], ['catPortada', "update media set owner_kind = 'category'"],
  ['ligar', 'insert into support_messages']].map(([fn, w]) => {
  const [f, , regla, args] = SITIOS.find(([, x]) => x === fn);
  return [f, fn, forma(regla, args), mover(regla, args, new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))), SITIO(fn, regla, args), `${fn}: la regla movida después de escribir (${w})`];
});

// ── Lo demás: [archivo, función (o null: el archivo), texto bueno (o RegExp), el defecto, mensaje que debe salir (null = el guardián NO debe fallar), qué es] ──
const SN = archivoUltimaFn('sus_negocios'), EN = archivoUltimaFn('es_su_negocio'), CP = archivoUltimaFn('caso_partes'), CE = archivoUltimaFn('caso_es_de'), FR = archivoUltimaFn('featured_reglas');
const A = 'apps/web/app/admin/', L = 'apps/web/lib/';
const CO = L + 'conciliacion.ts', PE = L + 'patrocinio-evento.ts', AK = A + 'acciones-conciliacion.ts';
const SP = L + 'su-persona.ts', AN = A + 'acciones-negocios.ts', PL = A + 'acciones-planes.ts', ACP = A + 'acciones-compa.ts', AH = A + 'acciones-hoy.ts', ACO = A + 'acciones-colas.ts',
  ACF = A + 'acciones-confianza.ts', ACC = A + 'acciones.ts', SE = L + 'soporte-equipo.ts', DA = L + 'dinero-alertas.ts', CI = L + 'compa/interruptores.ts', ACG = A + 'acciones-catalogo.ts',
  CL = A + 'Colas.tsx', PN = A + 'Planes.tsx', E = 'pruebas/e2e/equipo9b2.cjs';
const FORMA = 'esSuNegocio fuera de su forma', SNM = 'sus_negocios: los de su persona', DE = (fn) => `${fn}: lo que mira esSuNegocio / esSuPersona sale de`;
const SUELTA = '«Soltar»: quien trabaja la cola suelta lo que tiene asignado', ALERTAS = 'las alertas del dinero: lo de su negocio (el de la alerta o el del dinero)', COL = 'Colas: lo suyo sin decidir ni «Tomar»';
const NUEVA = 'export async function exportarNegocios(';
const N5 = '«Asignar a…» con un caso que caso_partes no conoce lo dice con el texto de abrir()', N3 = 'notaAlerta: el negocio de la alerta y el del dinero, con TODA acción';
const SOLTAR_A = 'notaAlerta: el negocio de la alerta y el del dinero, con TODA acción', SOLTAR_D = 'notaDiferencia: el negocio de la diferencia, con TODA acción';
// (30 nov · «Fusión 0260: lo que queda», (2)) Soporte sin dinero.
const S1_DEV = '      if (await esSuPersona(c, s.id, ...k.cuentas)) return SUYO_P(E2);\n      if (await esSuNegocio(c, s.id, ...k.negocios)) return SUYO_N(E2);\n', DIN_P = '      if (await esSuPersona(c, s.id, k.user_id)) return E2("Ese dinero es para tu cuenta';
const ACP2 = A + 'acciones-copiloto.ts', ASO = A + 'acciones-soporte.ts', PARTES_SOP = 'Soporte: de quién es un caso en un solo lugar', SOP_SIG = 'tomarSiguienteSop salta lo suyo', SOP_SOLTAR = 'soltar: solo deja sin asignar el caso que tiene a su nombre';
const casos = [
  // ── La base (la definición viva) ──
  [SN, 'sus_negocios', " and (m.kind = 'owner' or cardinality(m.panel_access) > 0)", " and m.kind = 'owner'", SNM, 'sin el miembro del equipo del negocio con panel'],
  [SN, 'sus_negocios', 'b.owner_user_id in (select x::uuid from unnest(sus_cuentas(cuenta_que_queda(staff))) x)', 'b.owner_user_id = staff', SNM, 'la dueña con la misma cuenta a secas (sin su fusionada)'],
  [SN, 'sus_negocios', "m.status in ('active', 'invited', 'requested')", "m.status = 'active'", SNM, 'sin la invitada ni la que pidió entrar al equipo (M12a)'],
  [SN, 'sus_negocios', "m.status in ('active', 'invited', 'requested')", "m.status in ('active', 'invited', 'requested') and m.panel_off_at is null", SNM, 'el acceso que To\'Latino le quitó la saca'],
  [EN, 'es_su_negocio', 'negocios && sus_negocios(staff)', 'negocios && array(select b.id from businesses b where b.owner_user_id = staff)', 'es_su_negocio = negocios && sus_negocios(staff)', 'es_su_negocio con su propia lista'],
  [CP, 'caso_partes', " || (x.payload->>'dup')", '', 'caso_partes: falta lo de «sensitive_change»', 'la fusión de negocios sin el otro negocio'],
  [CP, 'caso_partes', '  if q.business_id is not null then negocios := negocios || q.business_id; end if;\n', '', 'caso_partes: falta lo de «q.business_id»', 'sin el negocio del caso'],
  [CP, 'caso_partes', 'select r.user_id, r.business_id into x from reviews r', 'select null::uuid as user_id, r.business_id into x from reviews r', 'caso_partes: falta lo de «review»', 'la reseña sin su autor'],
  [CP, 'caso_partes', "when 'event' then (select e.business_id from events e", "when 'event' then (select null::text from events e", 'caso_partes: falta lo de «appeal (el negocio de lo apelado)»', 'la apelación de un evento sin su negocio (M2)'],
  [CP, 'caso_partes', "if x.owner_kind = 'chat' then", 'if false then', 'caso_partes: falta lo de «media de un mensaje (su conversación)»', 'la foto de un mensaje sin su conversación (M5)'],
  [CP, 'caso_partes', 'else desconocido := true;', 'else null;', 'caso_partes: falta lo de «lo que no conoce (falla cerrado)»', 'lo que no conoce, abierto: de nadie (M5)'],
  [CP, 'caso_partes', "    when 'listing' then null;", '', 'caso_partes no tiene rama para el subject_kind «listing»', 'un subject_kind que se inserta, sin su rama (M5)'],
  [SP, null, 'export async function partesDelCaso(', "export async function nuevoCaso(c: Pick<PoolClient, \"query\">): Promise<void> {\n  await c.query(`insert into queue_items (queue, subject_kind, subject_id, city_id) values ('rep', 'nuevo_tipo', $1, 'hzl')`, ['1']);\n}\nexport async function partesDelCaso(",
    'caso_partes no tiene rama para el subject_kind «nuevo_tipo»', 'un subject_kind nuevo en la app sin su rama (M5)'],
  [CE, 'caso_es_de', ' or es_su_negocio(staff, p.negocios)', '', 'caso_es_de(qid, staff): su persona', 'caso_es_de solo con la persona'],
  [CE, 'caso_es_de', 'p.desconocido or ', '', 'caso_es_de(qid, staff): su persona', 'caso_es_de abierto con lo que no conoce (M5)'],
  [FR, 'featured_reglas', "  if public.es_su_negocio(new.by_staff_id, array[coalesce(new.business_id, (select e.business_id from public.events e where e.id = new.event_id))]) then\n    raise exception 'nadie del equipo destaca ni retira su propio negocio'; end if;\n", '',
    'featured_reglas: nadie del equipo destaca su propio negocio', 'la base deja destacar su negocio'],
  [FR, 'featured_reglas', '    if new.retired_at is not null and public.es_su_negocio(', '    if false and public.es_su_negocio(', 'featured_reglas: ni retira el destacado', 'la base deja retirar el destacado de su negocio'],
  // ── esSuNegocio y partesDelCaso: la base, sin atajos ──
  [SP, 'esSuNegocio', 'select es_su_negocio($1::uuid, $2::text[]) as s', 'select exists (select 1 from businesses where id = any($2::text[]) and owner_user_id = $1::uuid) as s', 'esSuNegocio pregunta a la base', 'esSuNegocio con su propia consulta (solo la dueña)'],
  [SP, 'esSuNegocio', '  if (!a || !b.length) return false;\n', '  if (!a || !b.length) return false;\n  if (b.length > 3) return false;\n', 'esSuNegocio sin atajos', 'un atajo antes de la base'],
  [SP, 'partesDelCaso', 'from caso_partes($1::bigint)', 'from (select array[]::uuid[] as cuentas, array[]::text[] as negocios, false as desconocido) x', 'partesDelCaso lee caso_partes', 'partesDelCaso sin caso_partes'],
  [SP, 'partesDelCaso', 'desconocido: r?.desconocido !== false', 'desconocido: r?.desconocido === true', 'partesDelCaso lee caso_partes', 'partesDelCaso abierto cuando no sabe (M5)'],
  // ── Lo que mira cada sitio sale de donde debe ──
  [DA, 'notaAlerta', 'a.business_id as negocio, ${NEGOCIO_DEL_DINERO}', 'null::text as negocio, ${NEGOCIO_DEL_DINERO}', DE('notaAlerta'), 'notaAlerta sin el negocio de la alerta (M3)'],
  [DA, 'notaAlerta', '${NEGOCIO_DEL_DINERO} as negocio_dinero', 'null::text as negocio_dinero', 'notaAlerta y alertasDinero leen el negocio del dinero detrás de la alerta con el mismo NEGOCIO_DEL_DINERO', 'notaAlerta sin el negocio del dinero (M3)'],
  [DA, 'devolverOtraVez', 'a.business_id as negocio, p.business_id as negocio_pago,', 'coalesce(a.business_id, p.business_id) as negocio, null::text as negocio_pago,', DE('devolverOtraVez'), 'como estaba: «Devolver otra vez» con coalesce (M11)'],
  [ACO, 'decidirSop', 'const k = await partesDelCaso(c, s.id, id);', 'const k = { negocios: [] as string[] };', DE('decidirSop'), 'la ayuda sin caso_partes (M11)'],
  [ACO, 'reponerSop', 'const k = await partesDelCaso(c, s.id, id);', 'const k = { negocios: [] as string[] };', DE('reponerSop'), 'reponer sin caso_partes (M11)'],
  [ACF, 'decidirApel', 'const k = await partesDelCaso(c, s.id, q.id);', 'const k = { negocios: [] as string[] };', DE('decidirApel'), 'la apelación sin lo apelado (M2)'],
  [CI, 'levantarPausa', 'p.business_id as negocio', 'null::text as negocio', DE('levantarPausa'), 'la pausa sin su negocio (M1)'],
  // (Revisión de Fable de 33cd4d9, P2 y P3) La diferencia sin su negocio; el patrocinio de un evento sin el negocio que lo pagó.
  [CO, 'notaDiferencia', 'business_id as negocio from recon_diffs d', 'null::text as negocio from recon_diffs d', DE('notaDiferencia'), 'la diferencia sin su negocio (P2)'],
  [PE, 'terminarPorAdminEvento', ', business_id as negocio_pat from event_sponsorships', ' from event_sponsorships', DE('terminarPorAdminEvento'), 'el patrocinio de un evento sin el negocio que lo pagó (P3)'],
  [ACG, 'catPortada', 'x.owner_id = any(sus_negocios($2::uuid))', 'x.owner_id = $2', DE('catPortada'), 'la portada sin sus negocios (M12b)'],
  // ── Colas: lo que no conoce, «Tomar siguiente», «Asignar a…», «Soltar» ──
  [ACO, 'abrir', /\n[ \t]*if \(k\.desconocido\) return DESCONOCIDO\(E2\);/, '\n  if (false) return DESCONOCIDO(E2);', 'abrir() y repartir: un caso que caso_partes no conoce', 'abrir() deja decidir lo que no conoce (M5)'],
  [ACO, 'repartir', '      if (k.desconocido) return "desconocido";\n', '', 'abrir() y repartir: un caso que caso_partes no conoce', 'repartir asigna lo que no conoce (M5)'],
  // (N5) Lo desconocido al repartir dice el texto de abrir(), no «es de esa persona».
  [ACO, 'repartir', '  if (!hechos && desconocidos && !suyos && !saltados) return no(DESCONOCIDO(E2));\n', '', N5, 'como estaba: «Asignar a…» con lo desconocido dice «es de esa persona» (N5)'],
  [ACO, 'repartir', 'else if (r === "desconocido") desconocidos++; ', '', N5, 'lo desconocido se cuenta como «suyo» (N5)'],
  [ACO, null, 'const DESCONOCIDO = (E2: (a: string, b: string) => string) => E2("Este tipo de caso todavía no dice de quién es', 'const DESCONOCIDO = (E2: (a: string, b: string) => string) => E2("Ese caso es de esa persona; este tipo de caso todavía no dice de quién es', N5, 'lo desconocido con otro texto (N5)'],
  // (N2) Solo cuentan las ramas del «case q.subject_kind» de primer nivel: el «case» anidado de lo apelado (event, media…) no cubre la suya.
  [CP, 'caso_partes', "    when 'event' then negocios := negocios || (select e.business_id from events e where e.id = entero_o_nulo(q.subject_id));\n", '', 'caso_partes no tiene rama para el subject_kind «event»', 'la rama de «event» borrada: el «case» anidado de la apelación no la cubre (N2)'],
  [CP, 'caso_partes', "    when 'media' then\n      select md.id, md.owner_kind, md.owner_id, md.uploaded_by into x from media md where md.id = uuid_o_nulo(q.subject_id);", "    when 'media_borrada' then\n      select md.id, md.owner_kind, md.owner_id, md.uploaded_by into x from media md where md.id = uuid_o_nulo(q.subject_id);",
    'caso_partes no tiene rama para el subject_kind «media»', 'la rama de «media» con otro nombre: el «case» anidado de la apelación no la cubre (N2)'],
  // (N3) «Me hago cargo» y «Reabrir» sobre el dinero de su negocio: la regla con TODA acción, y la pantalla sin «Me hago cargo».
  [DA, 'notaAlerta', '  if (await esSuNegocio(db(), s.id, a.negocio, a.negocio_dinero)) return', '  if (accion === "me_hago_cargo" || accion === "reabierta") return { ok: true };\n  if (await esSuNegocio(db(), s.id, a.negocio, a.negocio_dinero)) return', N3, '«Me hago cargo» y «Reabrir» se saltan la regla (N3)'],
  [DA, 'notaAlerta', '  if (await esSuNegocio(db(), s.id, a.negocio, a.negocio_dinero)) return', '  const decide = accion === "resuelta" || accion === "resuelta_a_mano" ? [a.negocio, a.negocio_dinero] : [];\n  if (await esSuNegocio(db(), s.id, ...decide)) return', N3, 'como estaba: la regla solo al resolver (N3)'],
  // (Revisión de Fable de 33cd4d9, P1 y P2) Soltar lo suyo: la salida solo es «Reabrir» de lo que tiene a su nombre (aSuNombre), con la última nota y de ESA cuenta.
  [DA, 'notaAlerta', 'if (accion !== "reabierta" || !(await aSuNombre(db(), "alerta", id, s.id))) {', 'if (accion !== "reabierta") {', SOLTAR_A, '«Reabrir» sobre lo suyo sin mirar si lo tiene a su nombre (P1)'],
  [DA, 'notaAlerta', 'if (accion !== "reabierta" || !(await aSuNombre(db(), "alerta", id, s.id))) {', 'if (accion === "resuelta" || !(await aSuNombre(db(), "alerta", id, s.id))) {', SOLTAR_A, 'la salida abre otra acción que «Reabrir» (P1)'],
  [CO, 'notaDiferencia', 'if (accion !== "reabierta" || !(await aSuNombre(db(), "diferencia", key, s.id))) {', 'if (accion !== "reabierta") {', SOLTAR_D, 'la diferencia: «Reabrir» sin mirar si la tiene a su nombre (P2)'],
  [CO, 'notaDiferencia', '  if (accion !== "reabierta" || !(await aSuNombre(db(), "diferencia", key, s.id))) {\n    if (await esSuNegocio(db(), s.id, d.negocio)) return', '  if (accion === "me_hago_cargo") return { ok: true };\n  if (accion !== "reabierta" || !(await aSuNombre(db(), "diferencia", key, s.id))) {\n    if (await esSuNegocio(db(), s.id, d.negocio)) return', SOLTAR_D, 'la diferencia: «Me hago cargo» se salta la regla (P2)'],
  [SP, 'aSuNombre', "from money_alert_notes n where n.alert_id = $1::bigint order by n.at desc, n.id desc limit 1", "from money_alert_notes n where n.alert_id = $1::bigint and n.staff_id = $2::uuid order by n.at desc, n.id desc limit 1", 'aSuNombre: solo si la ÚLTIMA nota', 'aSuNombre con su última nota, no la de todos (P1)'],
  [SP, 'aSuNombre', "select n.action = 'me_hago_cargo' and n.staff_id = $2::uuid as x from recon_diff_notes", "select n.action = 'me_hago_cargo' as x from recon_diff_notes", 'aSuNombre: solo si la ÚLTIMA nota', 'aSuNombre sin mirar de quién es la nota (P2)'],
  [SP, 'aSuNombre', '  return r.rows[0]?.x === true;', '  return r.rows[0]?.x !== false;', 'aSuNombre: solo si la ÚLTIMA nota', 'aSuNombre da por suya una alerta sin notas (P1)'],
  [AK, 'conciliacionNota', '(await import("@/lib/conciliacion")).notaDiferencia(s, String(llave)', '(await import("@/lib/conciliacion")).notaDiferenciaSinRegla(s, String(llave)', 'conciliacionNota: no pasa por notaDiferencia()', 'la nota de la conciliación sin pasar por su sitio (P2)'],
  [A + 'crecimiento/page.tsx', null, 'mios.has(x.negocio) || (x.kind === "evento" && ', '(x.kind === "evento" && ', 'Patrocinios: «suyo» por fila con los negocios que mira «Terminar»', 'Patrocinios de eventos sin el negocio que lo pagó (P3)'],
  [PN, null, '...(a.estado === "abierta" && !a.suyoNeg ? [{ l: E2("Me hago cargo"', '...(a.estado === "abierta" ? [{ l: E2("Me hago cargo"', 'las alertas del dinero: lo de su negocio sin «Me hago cargo»', 'Planes ofrece «Me hago cargo» en lo de su negocio (N3)'],
  // (Fusión 0260: lo que queda, (1)) susNegocios sin atajos; catFotoSuya, en la lista; la pantalla de Catálogo pregunta en las dos subidas; casos de la vida real.
  [SP, 'susNegocios', 'select sus_negocios($1::uuid) as n', 'select array(select b.id from businesses b where b.owner_user_id = $1::uuid) as n', 'susNegocios lee sus_negocios', 'susNegocios con su propia consulta (solo la dueña)'],
  [SP, 'susNegocios', '  if (!a) return new Set();\n', '  if (!a) return new Set();\n  if (staffId.length > 40) return new Set();\n', 'susNegocios lee sus_negocios', 'susNegocios con un atajo antes de la base'],
  [ACG, null, 'export async function catFotoSuya(', 'export async function catFotoDeNegocio(', 'catFotoDeNegocio: acción nueva del Super Admin sin clasificar', 'catFotoSuya con otro nombre: sin clasificar'],
  [A + 'Catalogo.tsx', null, '    const r = await subirFoto(f);\n    const suya = r.ok && r.id ? await catFotoSuya(r.id).catch(() => false) : false;\n    setSube(false);', '    const r = await subirFoto(f);\n    const suya = false;\n    setSube(false);',
    'Catálogo: la portada y el mosaico preguntan con catFotoSuya', 'la portada no pregunta si la foto es de su negocio'],
  [A + 'Liquidaciones.tsx', null, '...(puede.decidir && !x.suyo && x.st === "held"', '...(puede.decidir && x.st === "held"', 'Liquidaciones: la de su negocio sin «Retener» ni «Soltar»', 'Liquidaciones ofrece «Soltar» en su negocio'],
  [A + 'Crecimiento.tsx', null, 'acts: d.puede.editar && vivo && !x.suyo ? [{ l: E2("Terminar"', 'acts: d.puede.editar && vivo ? [{ l: E2("Terminar"', 'Crecimiento: lo de su negocio sin', 'Patrocinios ofrece «Terminar» en su negocio'],
  [A + 'Gamificacion.tsx', null, 'ed = edita && !x.suyo;', 'ed = edita;', 'Cupones: el de su negocio sin aprobar', 'Cupones ofrece aprobar el de su negocio'],
  [A + 'ElCompaAdmin.tsx', null, 'acts: cambiar && !suyos.includes(z.donde) ? [{ l: E2("Levantar"', 'acts: cambiar ? [{ l: E2("Levantar"', 'El Compa: la pausa de su negocio sin «Levantar»', 'El Compa ofrece «Levantar» la pausa de su negocio'],
  [A + 'eventos/[id]/page.tsx', null, 'puede={suyo ? { aprobar: false', 'puede={false ? { aprobar: false', 'la ficha del evento de su negocio sin decidir', 'la ficha del evento ofrece las acciones en su negocio'],
  [ACO, 'tomarSiguiente', ' and not caso_es_de(q.id, $3::uuid)', '', 'tomarSiguiente salta lo suyo', '«Tomar siguiente» le da un caso suyo'],
  [ACO, 'tomarSiguiente', 'with top as materialized (', 'with top as (', 'tomarSiguiente salta lo suyo', '«Tomar siguiente» sin materializar los 25 (caso_partes por cada fila: M8)'],
  [ACO, 'equipoDeCola', 'and not caso_es_de(q.id, m.user_id) ', '', 'equipoDeCola no ofrece el caso a quien es el caso', '«Asignar a…» ofrece a quien es el caso'],
  [ACO, 'repartir', 'const q = await abrirCaso(c, s, id);', 'const q = await abrir(c, s, id);', 'repartir abre el caso sin la regla de quien reparte', '«Asignar a…» con la regla de quien reparte'],
  [ACO, 'asignarCaso', '  if (s && uid === null && !s.puede("colas", "editar") && s.puede("colas", "aprobar")) return repartir(s, ids, null, motivoOk(nota) || null, false, true);\n', '', SUELTA, 'lo suyo asignado queda atrapado sin «Soltar» (M9)'],
  [ACO, 'repartir', 'and ($2::uuid is null or assigned_to = $2::uuid)', '', SUELTA, '«Soltar» sin repartir suelta lo de otra persona (M9)'],
  [ACC, 'cambiarPermiso', 'if (role === s.role && s.role !== "admin") return', 'if (false) return', 'cambiarPermiso: nadie (salvo el Admin)', 'como estaba: los permisos de su propio rol'],
  // ── (30 nov · «Fusión 0260: lo que queda», (2)) Soporte sin dinero ──
  [SE, 'responder', 'const k = await abrirAjeno(c, s, numero);', 'const k = await abrir(c, s, numero);', 'responder: abre el caso con abrirAjeno', 'Soporte › responder abre el caso sin la regla de lo suyo (abrir a secas)'],
  [SE, 'unir', 'const kb = await abrirAjeno(c, s, b!);', 'const kb = await abrir(c, s, b!);', 'unir: abre un caso con abrir() a secas', 'Soporte › unir abre el otro caso sin la regla'],
  [SE, 'reabrir', '    const k = await abrirAjeno(c, s, numero);\n', '    await c.query(`update support_cases set assigned_staff_id = null where number = $1`, [numero]);\n    const k = await abrirAjeno(c, s, numero);\n',
    'reabrir: abre el caso con abrirAjeno (la regla de lo suyo) antes de escribir', 'Soporte › reabrir escribe antes de su regla'],
  [SE, null, 'export async function soltar(', 'export async function cerrarSinRegla(s: Staff, numero: string): Promise<ResE> {\n  return tx(async (c) => { const k = await abrir(c, s, numero); if (typeof k === "string") return no(k); await c.query(`update support_cases set priority = \'normal\' where id = $1`, [k.id]); return { ok: true }; });\n}\nexport async function soltar(',
    'cerrarSinRegla: abre un caso con abrir() a secas', 'una función nueva de Soporte que abre un caso sin la regla'],
  [SE, null, 'const CUENTAS_SOP = `array_remove(array[c.user_id::text, o.user_id::text], null)`;', 'const CUENTAS_SOP = `array_remove(array[c.user_id::text], null)`;', PARTES_SOP, 'Soporte sin la clienta de la operación ligada'],
  [SE, null, 'const NEGOCIOS_SOP = `array_remove(array[c.business_id, o.business_id, h.business_id], null)`;', 'const NEGOCIOS_SOP = `array_remove(array[c.business_id], null)`;', PARTES_SOP, 'Soporte sin el negocio de la operación ni el de la ayuda'],
  [SE, 'listaSoporte', '${CUENTAS_SOP} as cuentas, ${NEGOCIOS_SOP} as negocios', 'array[c.user_id::text] as cuentas, array_remove(array[c.business_id], null) as negocios', 'Soporte › listaSoporte: lee de quién es el caso', 'la lista de Soporte con sus propias partes'],
  [SE, 'tomarSiguienteSop', ' and not (${NEGOCIOS_SOP} && (select sus_negocios($2::uuid)))', '', SOP_SIG, '«Tomar el siguiente caso» de Soporte le da uno de su negocio'],
  [SE, 'tomarSiguienteSop', 'and not (${CUENTAS_SOP} && (select sus_cuentas(cuenta_que_queda($2::uuid))))', 'and not (array[c.user_id::text] && array[$2::text])', SOP_SIG, '«Tomar el siguiente caso» de Soporte con la misma cuenta a secas'],
  [SE, 'soltar', 'update support_cases set assigned_staff_id = null where id = $1 and assigned_staff_id = $2', "update support_cases set assigned_staff_id = null, status = 'waiting' where id = $1 and assigned_staff_id = $2", SOP_SOLTAR, '«Soltar» de Soporte también cambia el estado'],
  [SE, 'soltar', '    if (k.assigned_staff_id !== s.id) return', '    if (false) return', SOP_SOLTAR, '«Soltar» de Soporte suelta lo de otra persona'],
  [SE, 'soltar', '    await audit(c, s, k, "soporte.soltar"', '    await c.query(`update support_cases set priority = \'normal\' where id = $1`, [k.id]);\n    await audit(c, s, k, "soporte.soltar"', SOP_SOLTAR, '«Soltar» de Soporte escribe algo más'],
  [ASO, 'sopResponder', 'S.responder(s, ', 'S.responderSinRegla(s, ', 'sopResponder: no pasa por responder()', 'una acción de Soporte que no pasa por su función'],
  [ASO, null, 'export async function sopSoltar(', 'export async function sopLiberar(', 'sopSoltar está en CAMINOS y ya no es una acción exportada', 'la lista CAMINOS de Soporte no se acumula'],
  [E, null, 'Soporte no atiende un caso suyo', 'Soporte sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin Soporte'],
  [E, null, '«Tomar el siguiente caso» de Soporte salta lo suyo', '«Tomar el siguiente caso» sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin «Tomar el siguiente caso» de Soporte'],
  // (2 dic · revisión de Fable de 326c626, S1-S3)
  [CP, 'caso_partes', ' || x.negocio_op || x.negocio_ayuda;', ';', 'caso_partes: falta lo de «support_case (las partes de Soporte)»', 'el ticket de Soporte sin el negocio de la operación ni el de la ayuda (S2)'],
  [CP, 'caso_partes', 'cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id || x.negocio_op', 'cuentas := cuentas || x.user_id; negocios := negocios || x.business_id || x.negocio_op',
    'caso_partes: falta lo de «support_case (las partes de Soporte)»', 'el ticket de Soporte sin la clienta de la operación (S2)'],
  [CP, 'caso_partes', 'left join help_requests h on h.id = k.help_request_id', 'left join help_requests h on false', 'caso_partes: falta lo de «support_case (las partes de Soporte)»', 'el ticket de Soporte sin la ayuda ligada (S2)'],
  [ACP2, 'copilotoSugerir', 'const k = caso ? (await partesSop(s, caso)) ?? { cuentas: [], negocios: [] } : await partesDelCaso(null, s.id, String(cola));', 'const k = { cuentas: [] as string[], negocios: [] as string[] };',
    DE('copilotoSugerir'), 'el copiloto sin las partes del caso (S3)'],
  [ACP2, null, 'export async function copilotoSugerir(', 'export async function copilotoPedir(', 'copilotoPedir: acción nueva del Super Admin sin clasificar', 'el copiloto con otro nombre: sin clasificar (S3)'],
  [SE, 'partesSop', '${CUENTAS_SOP} as cuentas, ${NEGOCIOS_SOP} as negocios', 'array[c.user_id::text] as cuentas, array_remove(array[c.business_id], null) as negocios', 'Soporte › partesSop: lee de quién es el caso', 'partesSop con sus propias partes (S3)'],
  [E, null, '«Sugerir respuesta con El Compa» no escribe un borrador de lo suyo', 'El Compa sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin el copiloto (S3)'],
  [E, null, 'Soporte › «Resolver y devolver» no devuelve en un caso suyo por la clienta', '«Resolver y devolver» sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin «Resolver y devolver» con las partes (S1)'],
  // (2 dic · revisión de Fable de b2b309d, T1-T2)
  [L + 'admin-colas.ts', 'caso', ' && !base.suyoP && !base.suyoN && !base.desconocido && !!h', ' && !!h', 'caso(): «Sugerir respuesta con El Compa» no sale en lo suyo', 'la ficha de Colas ofrece El Compa en lo suyo (T1)'],
  [E, null, 'Colas › la ficha de la ayuda de su negocio no ofrece «Sugerir respuesta con El Compa»', 'El Compa en Colas sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin El Compa en la ficha de Colas (T1)'],
  [E, null, '${w} · Colas › la ayuda de su negocio: sin «Sugerir respuesta con El Compa»', '${w} · Colas sin mirar El Compa', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin El Compa en la pantalla de Colas (T1)'],
  [SE, 'resolverYDevolver', S1_DEV, (cuerpo) => cuerpo.replace(S1_DEV, '').replace(DIN_P, S1_DEV + DIN_P), 'resolverYDevolver: las dos reglas del dinero', '«Resolver y devolver» con las reglas del caso antes de las del dinero (T2)'],
  // ── La clase entera, por sitio ──
  [AN, null, NUEVA, `export async function ponerLogo(id: string, url: string): Promise<ResAdm> {\n  return tx(async (c) => { await c.query(\`update businesses set logo_url = $2 where id = $1\`, [id, url]); return { ok: true as const }; });\n}\n${NUEVA}`,
    'ponerLogo: acción nueva del Super Admin sin clasificar', 'una acción nueva que cambia un negocio sin la regla ni clasificar'],
  [A + 'acciones-textos.ts', null, 'export async function idiomaAdmin(', 'export async function anuncioNegocio(negocio: string): Promise<void> {\n  void negocio;\n}\nexport async function idiomaAdmin(', 'anuncioNegocio: acción nueva del Super Admin sin clasificar', 'una acción nueva en un archivo sin negocios también se clasifica'],
  [A + 'dos-pasos/acciones.ts', null, 'export async function accionEmpezarAlta(', 'export async function accionCambiarNegocio(id: string): Promise<void> {\n  void id;\n}\nexport async function accionEmpezarAlta(', 'accionCambiarNegocio: acción nueva del Super Admin sin clasificar', 'una acción nueva en dos-pasos/ también (M6)'],
  [AN, null, NUEVA, `export const ponerFoto = async (id: string): Promise<void> => { void id; };\n${NUEVA}`, 'las acciones del Super Admin se exportan como «export async function nombre(»', '«export const x = async» se escaparía de la lista (M6)'],
  [AN, null, NUEVA, `export { nota as notaNegocio };\n${NUEVA}`, 'las acciones del Super Admin se exportan como «export async function nombre(»', '«export { x }» se escaparía de la lista (M6)'],
  [ACP, 'compaPausarEn', '  return res(await pausarEn(', '  await db().query(`update businesses set name = name where id = $1`, [donde]);\n  return res(await pausarEn(', 'compaPausarEn: escribe en la base antes de pasar por pausarEn()', 'una acción que escribe antes de pasar por su sitio (M6)'],
  [PL, 'planCortesia', 'return hacer("aprobar", negocio, motivo, (s, al) => darCortesia(', 'return hacerSin("aprobar", negocio, motivo, (s, al) => darCortesia(', 'planCortesia: no pasa por hacer()', 'una acción de Planes que no pasa por hacer()'],
  [ACP, null, 'export async function compaPausarEn(', 'export async function compaPausar(', 'compaPausarEn está en CAMINOS y ya no es una acción exportada', 'la lista CAMINOS no se acumula'],
  [AN, null, NUEVA, 'export async function exportarNegocios2(', 'exportarNegocios está en SIN_NEGOCIO y ya no es una acción exportada', 'la lista SIN_NEGOCIO no se acumula'],
  [AH, null, 'export async function hoyRetirar(', 'export async function hoyQuitar(', 'hoyRetirar está en CAMINOS y ya no es una acción exportada', 'la lista CAMINOS no se acumula (otra)'],
  // ── La pantalla ──
  [L + 'admin-negocios.ts', 'negocio360', 'puede: suyo ? { editar: false', 'puede: false ? { editar: false', 'negocio360: su propio negocio sin ningún permiso', 'Negocio 360° ofrece lo que el servidor rechaza'],
  [L + 'admin-negocios.ts', 'negocio360', 'const suyo = await esSuNegocio(db(), s.id, b.id);', 'const suyo = (await esSuNegocio(db(), s.id, b.id)) || false;', FORMA, 'el valor de la pantalla con otra forma'],
  [A + 'N360.tsx', null, 'if (n.suyo) notasEstado.push(', 'if (false) notasEstado.push(', 'Negocio 360°: su propio negocio lo dice arriba', 'Negocio 360° sin decir por qué no hay acciones'],
  [L + 'admin-dinero.ts', 'datosDinero', 'puede: suyo ? { pausar: false', 'puede: false ? { pausar: false', 'datosDinero: su propio negocio sin pausar', 'Dinero ofrece pausar y el plan de su negocio'],
  [A + 'negocios/[id]/page.tsx', null, 'aprobar: s.puede("evt", "aprobar") && !n.suyo', 'aprobar: s.puede("evt", "aprobar")', 'Negocio 360°: los eventos y El Compa de su propio negocio', 'los eventos de su negocio con acciones'],
  [L + 'admin-colas.ts', 'caso', 'suyoP, suyoN, desconocido: pk.desconocido }', 'suyoP, suyoN: false, desconocido: pk.desconocido }', 'caso(): de quién es', 'Colas sin «suyoN»'],
  [L + 'admin-colas.ts', 'caso', 'suyoP, suyoN, desconocido: pk.desconocido }', 'suyoP, suyoN }', 'caso(): de quién es', 'Colas sin «desconocido» (M5)'],
  [CL, null, '    if (suyo) acts = [];\n', '', COL, 'Colas ofrece decidir lo suyo'],
  [CL, null, 'cta={k.puedeDecidir && !suyo ? E2("Tomarlo"', 'cta={k.puedeDecidir ? E2("Tomarlo"', COL, 'Colas ofrece «Tomarlo» en lo suyo'],
  [CL, null, 'const suyo = k.suyoP || k.suyoN || k.desconocido;', 'const suyo = k.suyoP || k.suyoN;', COL, 'Colas ofrece decidir lo que no conoce (M5)'],
  [CL, null, 'else if (k.suyoP && !yaDice) notas.push(', 'else if (false) notas.push(', COL, 'Colas: lo de su persona sin el candado que lo dice (M10)'],
  [CL, null, 'if (k.mine && suyo && k.puedeDecidir) notas.push(', 'if (false) notas.push(', COL, 'Colas: lo suyo asignado sin «Soltar» (M9)'],
  [A + 'Contenido.tsx', null, 'actions: x.suya ?', 'actions: false ?', 'Contenido: lo de su persona o de su negocio sin ocultar', 'Contenido ofrece ocultar lo suyo'],
  [A + 'HoyAdmin.tsx', null, 'acts: [...(puede && !x.suya ?', 'acts: [...(puede ?', 'Hoy en el barrio: la novedad de su negocio', 'Hoy ofrece retirar la novedad de su negocio'],
  [A + 'Transacciones.tsx', null, 'DEVUELVE.has(x.k) && !x.suyoNeg && ', 'DEVUELVE.has(x.k) && ', 'Transacciones: una operación de su negocio sin «Devolver»', 'Transacciones ofrece «Devolver» en su negocio'],
  [SE, 'casoEquipo', 'puedeDevolver: puedeDevolverRol(s) && t !== 0 && !suyoNeg', 'puedeDevolver: puedeDevolverRol(s) && t !== 0', 'Soporte: un caso de su negocio sin «Resolver y devolver»', 'Soporte ofrece «Resolver y devolver» en su negocio'],
  [DA, 'alertasDinero', 'revisar: deSuNeg.has(x.id) ? null :', 'revisar:', ALERTAS, 'las alertas ofrecen «Elegir cuál vale» en su negocio'],
  [DA, 'alertasDinero', ' && !deSuNeg.has(x.id), otraVez', ', otraVez', ALERTAS, 'las alertas ofrecen «Resolver a mano» en su negocio (M3)'],
  [DA, 'alertasDinero', 'flatMap((x) => [x.negocio, x.negocio_dinero])', 'flatMap((x) => [x.negocio])', ALERTAS, 'las alertas sin el negocio del dinero detrás (M3)'],
  [PN, null, '...(a.revisar || a.suyoNeg || a.sinResolver || a.estado === "resuelta" ? [] : [{ l: E2("Resuelta"', '...(a.revisar || a.sinResolver || a.estado === "resuelta" ? [] : [{ l: E2("Resuelta"', ALERTAS, 'Planes ofrece «Resuelta» en lo de su negocio (M3)'],
  // ── La prueba de punta a punta ──
  [E, null, '«Tomar siguiente» salta lo suyo', '«Tomar siguiente» sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin «Tomar siguiente»'],
  [E, null, "'Planes no toca el plan de su negocio", "'Planes sin mirar", 'la prueba de punta a punta no comprueba', 'equipo9b2 sin Planes'],
  [E, null, 'El Compa no se pausa, ni se levanta su pausa', 'El Compa sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin El Compa (M1)'],
  [E, null, '«Soltar»: Hilda suelta el caso de su negocio', '«Soltar» sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin «Soltar» (M9)'],
  [E, null, '«Me hago cargo» y «Reabrir» no se hacen sobre', '«Me hago cargo» sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin «Me hago cargo» ni «Reabrir» (N3)'],
  [E, null, 'Liquidaciones: la de su negocio sin «Retener» ni «Soltar»', 'Liquidaciones sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin la pantalla de Liquidaciones'],
  [E, null, '«Reabrir» suelta la alerta de su negocio que tenía a su nombre', '«Reabrir» sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin soltar lo suyo (P1)'],
  [E, null, 'Conciliación: no toma, resuelve ni reabre la diferencia de su negocio', 'Conciliación sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin la conciliación (P2)'],
  [E, null, 'Patrocinios: no termina el de un evento que pagó su negocio', 'Patrocinios sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin el patrocinio que pagó (P3)'],
  [E, null, 'Catálogo: la foto de su negocio sin «Poner de portada»', 'Catálogo sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b2 sin la pantalla de Catálogo'],
  // Controles: un comentario que cuenta el defecto no es el defecto; la regla repetida en un comentario después de escribir no es la regla movida.
  [AN, null, 'async function hacer(', '// antes: if (false && await esSuNegocio(c, e.s.id, b.id)) return x;\nasync function hacer(', null, 'control: un comentario con el defecto no es el defecto'],
  [CI, 'pausarEn', 'insert into compa_pauses', 'insert into compa_pauses /* if (await esSuNegocio(c, s.id, neg)) return */', null, 'control: la regla en un comentario dentro de lo que escribe no cuenta'],
];
console.log(`${G} al revés: ${sitios.length} filas de SITIOS, ${movidas.length} reglas movidas, ${pantallas.length} formas de PANTALLAS y ${casos.length} casos más${SECO ? ' (en seco)' : ''}`);
for (const [f, fn, a, b, msg, que] of [...sitios, ...movidas, ...pantallas, ...casos]) probar(f, fn, a, b, msg, que);
let limpio = true;
if (!SECO && !require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${SECO ? 'no se corrió (en seco)' : limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
