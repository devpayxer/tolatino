// Prueba al revés de equipoNoActuaSobreSuPersona (30 nov, LAUNCH 9b «Fusión 0256: lo que queda», (1) y (6), y «Fusión 0258: lo que queda»; 0258). La clase
// «una regla de lo propio del equipo compara solo la misma cuenta, o no hay regla» (decidir su apelación, sancionarse, ajustar sus puntos, monedas o rango,
// su Tabla, su 360°, un reporte, un cambio sensible o un reclamo sobre sí, el mensaje a su negocio, su sanción de repartidor, devolverse dinero) y los
// candados de «Me sirvió» sin orden entre las dos personas. Revisión de Fable (M1): cada forma que la burlaba (otra comparación con la misma cuenta en
// otro archivo, una acción que no pasa por hacer(), «as suya» en SQL, un atajo en esSuPersona, una condición con «&&», «false &&» o negada) tiene su caso. Cada caso rompe el código real a propósito y el guardián tiene que
// fallar con SU mensaje (o, en los de control, NO fallar); después se restaura y los guardianes quedan limpios. No toca la base: solo escribe archivos y
// los devuelve. Lo de la base se rompe en la ÚLTIMA definición de cada función (pruebas/lib/ultima-fn.cjs), la que mira el guardián.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ, G = 'equipoNoActuaSobreSuPersona';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const AA = archivoUltimaFn('appeals_antes'), PA = archivoUltimaFn('pts_ajustar'), MA = archivoUltimaFn('mon_ajustar'), PP = archivoUltimaFn('pts_piso'), TE = archivoUltimaFn('tabla_excluir'),
  PC = archivoUltimaFn('pts_candados_personas');
const SP = 'apps/web/lib/su-persona.ts', AU = 'apps/web/app/admin/acciones-usuarios.ts', AG = 'apps/web/app/admin/acciones-gam.ts', AC = 'apps/web/app/admin/acciones-confianza.ts',
  AN = 'apps/web/app/admin/acciones-negocios.ts', AP = 'apps/web/lib/apelaciones.ts', US = 'apps/web/lib/admin-usuarios.ts', CO = 'apps/web/lib/admin-colas.ts', CC = 'apps/web/app/admin/ColasComunidad.tsx',
  U3 = 'apps/web/app/admin/U360.tsx', PT = 'apps/web/lib/puntos.ts', E = 'pruebas/e2e/equipo9b.cjs';
const MISMA = 'compara la misma cuenta, no la persona';
const CHK = (msg) => `  if cuenta_que_queda(staff) = cuenta_que_queda(uid) then raise exception '${msg}'; end if;\n`;
const ACO = 'apps/web/app/admin/acciones-colas.ts', CT = 'apps/web/app/admin/Colas.tsx', RA = 'apps/web/lib/repartidor-admin.ts', RP = 'apps/web/app/admin/repartidores/[id]/page.tsx',
  TX = 'apps/web/app/admin/acciones-tx.ts', SE = 'apps/web/lib/soporte-equipo.ts', TB = 'apps/web/lib/tabla.ts';
const FORMA = 'esSuPersona fuera de su forma';
// [archivo, texto bueno que se cambia (o una lista de [bueno, defecto]), el defecto, mensaje que debe salir (null = el guardián NO debe fallar), qué es]
const casos = [
  // ── La base (la definición viva) ──
  [AA, "if cuenta_que_queda(new.decided_by) = cuenta_que_queda(old.user_id) then", 'if new.decided_by = old.user_id then', 'appeals_antes: quien decide no es de la persona de quien apela', 'como estaba: la apelación de su fusionada se decide (la misma cuenta a secas)'],
  [AA, 'and cuenta_que_queda(new.decided_by) = cuenta_que_queda(old.sanctioned_by) then', 'and new.decided_by = old.sanctioned_by then', 'appeals_antes: quien decide no es de la persona de quien sancionó', 'como estaba: lo que ocultó su fusionada lo decide ella'],
  [PA, "if cuenta_que_queda(staff) = cuenta_que_queda(uid) then raise exception 'nadie ajusta sus propios puntos'", "if staff = uid then raise exception 'nadie ajusta sus propios puntos'", 'pts_ajustar: «nadie ajusta sus propios puntos» con toda la persona', 'como estaba: los puntos de su fusionada'],
  [PA, [[CHK('nadie ajusta sus propios puntos'), ''], ['  perform pts_salir(prev);\n  return d;', `  perform pts_salir(prev);\n${CHK('nadie ajusta sus propios puntos')}  return d;`]], null, 'pts_ajustar: la regla de su propia persona va ANTES de escribir', 'la regla después de escribir el asiento'],
  [MA, "if cuenta_que_queda(staff) = cuenta_que_queda(uid) then raise exception 'nadie ajusta sus propias monedas'", "if staff = uid then raise exception 'nadie ajusta sus propias monedas'", 'mon_ajustar: «nadie ajusta sus propias monedas» con toda la persona', 'como estaba: las monedas de su fusionada'],
  [PP, "if cuenta_que_queda(staff) = cuenta_que_queda(uid) then raise exception 'nadie cambia su propio rango'", "if staff = uid then raise exception 'nadie cambia su propio rango'", 'pts_piso: «nadie cambia su propio rango» con toda la persona', 'como estaba: el rango de su fusionada'],
  [TE, CHK('nadie se excluye ni se incluye a sí mismo en la tabla'), '', 'tabla_excluir: «nadie se excluye ni se incluye a sí mismo en la tabla» con toda la persona', 'como estaba: la Tabla sin regla'],
  [TE, [['  if n = 0 then raise', '  if not found then raise']], null, 'tabla_excluir: «no está en la tabla de ese mes» con las filas del update', 'como estaba (0102): «if not found» después de com_derivados_salir (nunca salta)'],
  [PC, ' where u.id is not null order by 1 loop', ' where u.id is not null loop', 'pts_candados_personas(uids): pts:<cuenta> de cada cuenta de cada persona', 'los candados sin orden de id'],
  [PC, 'unnest(sus_cuentas(cuenta_que_queda(u.id))) x', 'unnest(array[u.id::text]) x', 'pts_candados_personas(uids): pts:<cuenta> de cada cuenta de cada persona', 'solo la cuenta, no sus fusionadas'],
  // ── esSuPersona: la comparación de la base, sin atajos ──
  [SP, 'select cuenta_que_queda($1::uuid) = any (array(select cuenta_que_queda(x) from unnest($2::uuid[]) x)) as s', 'select $1::uuid = any ($2::uuid[]) as s', 'esSuPersona compara cuenta_que_queda', 'esSuPersona compara la misma cuenta'],
  [SP, '  if (!a || !b.length) return false;\n', '  if (!a || !b.length) return false;\n  if (!b.includes(a)) return false;\n', 'esSuPersona sin atajos', 'un atajo: solo la misma cuenta'],
  [SP, '  if (!a || !b.length) return false;\n', '  if (!a || !b.length) return false;\n  if (a !== b[0]) return false;\n', 'esSuPersona sin atajos', 'un atajo: if (a !== b) return false'],
  // ── La forma exacta en cada sitio, antes de escribir ──
  [AU, '    if (u.suya) return E2(', '    if (false) return E2(', 'hacer(): su propia persona se rechaza', 'Usuarios 360°: hacer() deja actuar sobre su persona'],
  [AU, 'cuenta_que_queda(u.id) = cuenta_que_queda($3::uuid) as suya', 'u.id = $3::uuid as suya', 'persona() trae si la cuenta es de la persona', 'Usuarios 360°: «suya» con la misma cuenta'],
  [AU, 'if (await esSuPersona(c, s.id, h.id)) return E2(', 'if (h.id === s.id) return E2(', MISMA, 'pedirFusion: la otra punta con la misma cuenta'],
  [AU, 'if (await esSuPersona(c, s.id, h.id)) return E2(', 'if (false && await esSuPersona(c, s.id, h.id)) return E2(', FORMA, 'pedirFusion: «if (false && await esSuPersona(…))»'],
  [AU, 'if (await esSuPersona(c, s.id, h.id)) return E2(', 'if (false) return E2(', 'pedirFusion: su propia persona se rechaza', 'pedirFusion: junta una cuenta con la suya'],
  [AU, 'export async function quitarFotoPerfil(', 'export async function ponerFoto(id: string, url: string): Promise<ResAdm> {\n  return tx(async (c) => { await c.query(`update users set photo_url = $2 where id = $1`, [id, url]); return { ok: true }; });\n}\nexport async function quitarFotoPerfil(', 'toda acción de Usuarios 360° pasa por hacer()', 'una acción nueva que cambia users sin hacer()'],
  [AU, 'export async function quitarFotoPerfil(', 'export async function ponerNombre(id: string, n: string): Promise<ResAdm> {\n  const s = await staff(); if (!s || id === s.id) return no("x");\n  return hacer(id, ["editar"], n, async () => null, "ok");\n}\nexport async function quitarFotoPerfil(', MISMA, 'una acción nueva con «id === s.id»'],
  [AG, '    if (await esSuPersona(c, s.id, uid)) return PROPIOS;\n', '    if (uid === s.id) return PROPIOS;\n', MISMA, 'como estaba: ajustar puntos con la misma cuenta (uid === s.id)'],
  [AG, '    if (await esSuPersona(c, s.id, uid)) return PROPIAS;\n', '', 'usrAjustarMonedas: su propia persona', 'usrAjustarMonedas sin la regla'],
  [AG, 'if (await esSuPersona(c, s.id, uid)) return PROPIO;', 'if (false) return PROPIO;', 'usrPisoRango: su propia persona', 'usrPisoRango sin la regla'],
  [AG, 'if (await esSuPersona(db(), s.id, uid)) return no(E2(', 'if (await esSuPersona(db(), s.id, s.id)) return no(E2(', 'gamExcluir: su propia persona', 'gamExcluir mira otra cuenta'],
  [AG, 'if (await esSuPersona(db(), s.id, uid)) return no(E2(', 'if (!(await esSuPersona(db(), s.id, uid))) return no(E2(', FORMA, 'gamExcluir con la condición negada'],
  [AC, 'if (await esSuPersona(c, s.id, q.subject_id)) return E2(', 'if (accion === "sancionar" && q.subject_id === s.id) return E2(', MISMA, 'como estaba: solo sancionar y la misma cuenta'],
  [AC, 'if (await esSuPersona(c, s.id, q.subject_id)) return E2(', 'if (accion === "sancionar" && await esSuPersona(c, s.id, q.subject_id)) return E2(', FORMA, 'decidirRepUsr: solo al sancionar («Sin acción» sobre sí, abierto)'],
  [AC, [['    if (await esSuPersona(c, s.id, q.subject_id)) return E2(', '    const u0 = 1;\n    if (await esSuPersona(c, s.id, q.subject_id)) return E2(']], null, 'decidirRepUsr: su propia persona es lo primero tras abrir el caso', 'decidirRepUsr: otra sentencia antes de la regla'],
  [AN, 'if (await esSuPersona(c, s.id, o.uid)) return E2(', 'if (o.uid === s.id) return E2(', MISMA, 'como estaba: el mensaje al dueño con la misma cuenta'],
  [AN, 'if (await esSuPersona(c, s.id, o.uid)) return E2(', 'if (false && await esSuPersona(c, s.id, o.uid)) return E2(', FORMA, 'mensajeAlDueno: «if (false && await esSuPersona(…))»'],
  [AN, 'if (await esSuPersona(c, s.id, u.id, dueno)) return E2(', 'if (await esSuPersona(c, s.id, u.id)) return E2(', 'pedirTransferencia: su propia persona se rechaza', 'pedir la transferencia de un negocio suyo (sin el dueño de hoy)'],
  [ACO, 'if (await esSuPersona(c, s.id, ...sc.personas)) return E2(', 'if (aprobar && await esSuPersona(c, s.id, ...sc.personas)) return E2(', FORMA, 'decidirCambio: solo al aplicar (rechazar lo suyo, abierto)'],
  [ACO, "case when target_kind = 'user' then array[target_id, payload->>'into']", "case when target_kind = 'user' then array[target_id]", "decidirCambio: las cuentas del cambio", 'decidirCambio sin la cuenta de destino de una fusión'],
  [ACO, 'if (await esSuPersona(c, s.id, cl.user_id, b?.owner)) return E2(', 'if (await esSuPersona(c, s.id, cl.user_id)) return E2(', 'decidirReclamo: su propia persona se rechaza', 'decidirReclamo sin el dueño de hoy'],
  [ACO, '    if (!rv) return "Esa reseña ya no existe.";\n', '    if (!rv) return "Esa reseña ya no existe.";\n    if (rv.user_id === s.id) return "Es tu reseña.";\n', MISMA, 'una regla nueva con «rv.user_id === s.id»'],
  [ACO, 'ref: ["review", rv.id], E2 });', 'ref: ["review", rv.id] });', 'aplicarSancion sin su E2', 'decidirRep: aplicarSancion sin E2 (revisión de Fable, M2)'],
  [RA, 'if (await esSuPersona(c, s.id, uid)) return { ok: false', 'if (false) return { ok: false', 'sancionar: su propia persona se rechaza', 'como estaba: un repartidor del equipo se sanciona'],
  [RA, 'if (await esSuPersona(c, s.id, x.uid)) return { ok: false', 'if (false) return { ok: false', 'levantarSancion: su propia persona se rechaza', 'como estaba: un repartidor del equipo se levanta su suspensión'],
  [TX, 'if (await esSuPersona(db(), s.id, o.quien)) return', 'if (false) return', 'devolverTx: su propia persona se rechaza', 'como estaba: devolverse dinero de un pedido suyo'],
  [SE, 'if (await esSuPersona(c, s.id, k.user_id)) return E2(', 'if (false) return E2(', 'resolverYDevolver: su propia persona se rechaza', 'como estaba: devolverse dinero de un caso suyo'],
  [AP, '  if (u?.suya) throw new SancionNoAplica(E2(', '  if (false) throw new SancionNoAplica(E2(', 'aplicarSancion: nadie sanciona a su propia persona', 'aplicarSancion sanciona a su persona'],
  [AP, 'cuenta_que_queda(id) = cuenta_que_queda($2::uuid) as suya from users', 'id = $2::uuid as suya from users', '» compara la misma cuenta, no la persona: cuenta_que_queda de las dos', 'aplicarSancion con la misma cuenta (as suya)'],
  [AP, '  if (a.suya) return { err: E2(', '  if (a.uid === staffId) return { err: E2(', MISMA, 'como estaba: decidirApelacion con la misma cuenta'],
  [AP, 'cuenta_que_queda(sanctioned_by) = cuenta_que_queda($2::uuid) as por_suya', 'sanctioned_by = $2::uuid as por_suya', 'decidirApelacion: ni la persona de quien sancionó ni la de quien apela', 'quien sancionó con la misma cuenta'],
  // ── La pantalla ──
  [US, 'yoMismo: !!u.suya', 'yoMismo: u.id === s.id', 'usuario360: su propia persona sin ningún permiso', 'como estaba: «yoMismo» con la misma cuenta'],
  [US, 'puede: u.suya ? { editar: false, retirar: false, exportar: false, admin: false }', 'puede: false ? { editar: false, retirar: false, exportar: false, admin: false }', 'usuario360: su propia persona sin ningún permiso', 'la pantalla ofrece lo que el servidor rechaza'],
  [CO, 'esSuPersona(db(), s.id, ap.por)', 'Promise.resolve(ap.por === s.id)', MISMA, 'como estaba: Colas › «mia» con la misma cuenta'],
  [CO, 'suya: await esSuPersona(db(), s.id, q.subject_id)', 'suya: false', 'Colas: la apelación («mia», «suya»)', 'Colas › reporte de usuario sin «suya»'],
  [CO, 'suya: await esSuPersona(db(), s.id, cl.quien_id, cl.dueno_id)', 'suya: await esSuPersona(db(), s.id, cl.quien_id)', 'Colas: la apelación («mia», «suya»)', 'Colas › el reclamo de un negocio suyo con botones'],
  [CC, 'acts: a.mia || a.suya ? [] :', 'acts: a.mia ? [] :', 'Colas: sin botones en la apelación o el reporte de su propia persona', 'Colas › su apelación con botones'],
  [CC, 'acts: p.staff || suya ? [] :', 'acts: p.staff ? [] :', 'Colas: sin botones en la apelación o el reporte de su propia persona', 'Colas › el reporte sobre ella con botones'],
  [CT, 'acts = c.suya ? [] : [', 'acts = [', 'Colas: sin botones en un cambio sensible o un reclamo de su propia persona', 'Colas › su reclamo con botones'],
  [U3, 'if (u.yoMismo) avisos.push(', 'if (false) avisos.push(', 'Usuarios 360°: su propia persona lo dice arriba', 'Usuarios 360° sin decir por qué no hay acciones'],
  [RP, 'sancionar: s.puede("dlv", "retirar") && !r.suya', 'sancionar: s.puede("dlv", "retirar")', 'el 360° del repartidor no ofrece sancionar', 'el 360° del repartidor ofrece sancionarse'],
  // ── La clase entera: una regla nueva de lo propio con la misma cuenta, en otro sitio ──
  [AU, '    if (h.id === u.id) return "Ese es el teléfono de esta misma cuenta.";\n', '    if (h.id === u.id) return "Ese es el teléfono de esta misma cuenta.";\n    if (u.id === s.id) return "Eso no se pide para uno mismo.";\n', MISMA, 'una regla nueva con u.id === s.id'],
  [TB, 'export async function excluir(staffId: string, ciudad: string, mes: string, uid: string, fuera: boolean, motivo: string) {\n',
    'export async function excluir(staffId: string, ciudad: string, mes: string, uid: string, fuera: boolean, motivo: string) {\n  if (uid === staffId) return { ok: false as const, mensaje: "x" };\n', MISMA, 'en lib: uid === staffId'],
  [TB, 'export async function excluir(', 'export function esLaMia(persona: { id: string }, yo: { id: string }) { return persona.id === yo.id; }\nexport async function excluir(', MISMA, 'en lib: persona.id === yo.id'],
  [TB, 'export async function excluir(', 'export const QUIEN_SQL = `select u.id = $2::uuid as suya from users u where u.id = $1`;\nexport async function excluir(', '» compara la misma cuenta, no la persona: cuenta_que_queda de las dos', 'en SQL de un lib: «u.id = $2::uuid as suya»'],
  // ── «Me sirvió»: los candados de las dos personas, en orden, ANTES de revertir y de sumar ──
  [PT, '  await c.query(`select pts_candados_personas($1::uuid[])`, [[a, o.autor].filter((x): x is string => !!x)]);\n', '', 'puntosMejorRespuesta: los candados pts:<cuenta> de las dos personas', 'como estaba: sin los candados de las dos personas'],
  [PT, '  await c.query(`select pts_candados_personas($1::uuid[])`, [[a, o.autor].filter((x): x is string => !!x)]);\n  if (cambia) await revertir(c, a, ["com_best", `${o.post}:${o.antes}`], "cambio");',
    '  if (cambia) await revertir(c, a, ["com_best", `${o.post}:${o.antes}`], "cambio");\n  await c.query(`select pts_candados_personas($1::uuid[])`, [[a, o.autor].filter((x): x is string => !!x)]);', 'puntosMejorRespuesta: los candados pts:<cuenta> de las dos personas', 'los candados después de revertir'],
  [PT, '[[a, o.autor].filter((x): x is string => !!x)]', '[[o.autor].filter((x): x is string => !!x)]', 'puntosMejorRespuesta: los candados pts:<cuenta> de las dos personas', 'solo la persona del autor nuevo'],
  // ── La prueba de punta a punta ──
  [E, '`dos «Me sirvió» cruzados a la vez no se interbloquean', '`dos «Me sirvió» cruzados a la vez sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b sin la prueba del cruce'],
  [E, "'la base no deja decidir la apelación de su fusionada", "'la base no deja decidir otra cosa", 'la prueba de punta a punta no comprueba', 'equipo9b sin la apelación de su fusionada'],
  [E, "'no se devuelve dinero a sí misma", "'devuelve dinero", 'la prueba de punta a punta no comprueba', 'equipo9b sin las devoluciones'],
  // Controles: un comentario que cuenta el defecto no es el defecto; la regla de cuatro ojos (quien pidió no decide) no es de esta clase.
  [AU, 'async function hacer(', '// antes: if (u.id === s.id) return "No puedes sancionar tu propia cuenta.";\nasync function hacer(', null, 'control: un comentario con el defecto no es el defecto'],
  ['apps/web/lib/crecimiento/campanas.ts', 'if (x.by === s.id) return mal(', 'if (x.by === s.id) return mal(', null, 'control: «la aprueba otra persona del equipo, no quien la creó» está en la lista con su motivo'],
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
