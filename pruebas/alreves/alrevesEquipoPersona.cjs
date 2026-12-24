// Prueba al revés de equipoNoActuaSobreSuPersona (30 nov, LAUNCH 9b «Fusión 0256: lo que queda», (1) y (6), y «Fusión 0258: lo que queda»; 0258). La clase
// «una regla de lo propio del equipo compara solo la misma cuenta, o no hay regla» (decidir su apelación, sancionarse, ajustar sus puntos, monedas o rango,
// su Tabla, su 360°, un reporte, un cambio sensible o un reclamo sobre sí, el mensaje a su negocio, su sanción de repartidor, devolverse dinero) y los
// candados de «Me sirvió» sin orden entre las dos personas. Revisión de Fable (M1): cada forma que la burlaba (otra comparación con la misma cuenta en
// otro archivo, una acción que no pasa por hacer(), «as suya» en SQL, un atajo en esSuPersona, una condición con «&&», «false &&» o negada) tiene su caso.
// Tercera revisión (M1): Colas › Ayuda y «Devolver otra vez» sin la regla, dinero con «por: "admin"» sin su persona antes (función nueva, la pregunta
// después, el «por» en una variable o disfrazado), la lista del dinero y la de comparaciones por sitio, y driver_sanctions fuera de su único camino.
// Cuarta revisión: disputas, daños de rentas y «Elegir cuál vale» sin la regla; aceptar una disputa o dar monedas desde otra función; mon_asentar con
// quien ajusta en una función nueva de la base; una devolución o lo devuelto escritos a mano; la pantalla. Cada caso rompe el código real a propósito y el guardián tiene que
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
// Tercera revisión de Fable: Colas › Ayuda, «Devolver otra vez», la clase «dinero que sale por el equipo», la lista por sitio y driver_sanctions.
const DA = 'apps/web/lib/dinero-alertas.ts', AT = 'apps/web/lib/admin-tx.ts', TR = 'apps/web/app/admin/Transacciones.tsx', SA = 'apps/web/app/admin/SoporteAdmin.tsx',
  SU = 'apps/web/lib/suscripcion.ts', ACC = 'apps/web/app/admin/acciones.ts', ARE = 'apps/web/app/admin/acciones-repartidores.ts';
// Cuarta revisión de Fable: disputas, daños de rentas, «Elegir cuál vale», las funciones que deciden dinero, mon_asentar y las escrituras directas.
const RNT = 'apps/web/lib/rentas.ts', RV = 'apps/web/lib/revision-pasarela.ts', PL = 'apps/web/app/admin/Planes.tsx', BD = 'apps/web/lib/boletos-despues.ts';
// Revisión final de Fable: nadie del equipo se nombra promotor; liquidarDeposito y el código de promotor en la lista de lo que decide dinero.
const PRO = 'apps/web/lib/crecimiento/promotores.ts';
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
  [ACO, '    if (!rv) return E2("Esa reseña ya no existe.", "That review no longer exists.");\n', '    if (!rv) return E2("Esa reseña ya no existe.", "That review no longer exists.");\n    if (rv.user_id === s.id) return "Es tu reseña.";\n', MISMA, 'una regla nueva con «rv.user_id === s.id»'],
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
  [AU, '    if (h.id === u.id) return E2("Ese es el teléfono de esta misma cuenta.", "That is this same account’s phone number.");\n', '    if (h.id === u.id) return E2("Ese es el teléfono de esta misma cuenta.", "That is this same account’s phone number.");\n    if (u.id === s.id) return "Eso no se pide para uno mismo.";\n', MISMA, 'una regla nueva con u.id === s.id'],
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
  // ── Tercera revisión de Fable: Colas › Ayuda y «Devolver otra vez», sin excepción ──
  [ACO, 'if (await esSuPersona(c, s.id, q.uid, q.cliente)) return E2(', 'if (false) return E2(', 'decidirSop: su propia persona se rechaza', 'como estaba: Colas › Ayuda resuelve (y devuelve hasta lo cobrado) la ayuda de su persona'],
  [ACO, 'if (await esSuPersona(c, s.id, q.uid, q.cliente)) return E2(', 'if (await esSuPersona(c, s.id, q.uid)) return E2(', 'decidirSop: su propia persona se rechaza', 'decidirSop sin el dueño del pedido (a quien vuelve el dinero)'],
  [ACO, 'h.user_id::text as uid, o.user_id::text as cliente\n', 'h.user_id::text as uid, h.user_id::text as cliente\n', 'decidirSop: las cuentas que mira esSuPersona', 'decidirSop: «cliente» sale de la ayuda, no del pedido'],
  [ACO, 'if (await esSuPersona(c, s.id, q.uid, q.cliente)) return no(', 'if (false) return no(', 'reponerSop: su propia persona se rechaza', 'como estaba: reponerse su propio pedido'],
  [ACO, 'if (await esSuPersona(c, s.id, h.uid)) return E2(', 'if (false) return E2(', 'decidirEstafa: su propia persona se rechaza', 'como estaba: decidir la posible estafa de su propia ayuda'],
  [ACO, 'if (await esSuPersona(c, s.id, h.user_id)) return E2(', 'if (false) return E2(', 'pausaEstafa: su propia persona se rechaza', 'como estaba: pausar o reanudar lo de su propia ayuda'],
  [DA, 'if (await esSuPersona(db(), s.id, a.quien, a.cliente)) return', 'if (false) return', 'devolverOtraVez: su propia persona se rechaza', 'como estaba (LAUNCH (9)): «Devolver otra vez» unos boletos suyos'],
  [DA, 'p.user_id::text as quien, o.user_id::text as cliente,', 'p.user_id::text as quien, p.user_id::text as cliente,', 'devolverOtraVez: las cuentas que mira esSuPersona', 'devolverOtraVez sin el dueño del pedido'],
  // ── La clase «dinero que sale por el equipo»: todo «por: "admin"» con su persona ANTES, o en la lista con motivo (por sitio) ──
  [DA, 'export async function devolverOtraVez(', 'export async function devolverRapido(s: Staff, pid: string) {\n  const { anotarDevolucionPago } = await import("./cobros");\n  return tx((c) => anotarDevolucionPago(c, { paymentId: pid, centavos: 100, por: "admin", actorId: s.id, motivo: "x", idem: "x" }));\n}\nexport async function devolverOtraVez(',
    'dinero que sale por el equipo', 'una función nueva que devuelve con «por: "admin"» sin mirar su persona'],
  [ACO, 'export async function reponerSop(', 'export async function devolverYMirar(id: string): Promise<ResAdm> {\n  const s = await quien(); if (!s) return no("x");\n  const cobros = await import("@/lib/cobros");\n  const r = await tx(async (c) => {\n    await cobros.anotarDevolucionPago(c, { paymentId: id, centavos: 100, por: "admin", actorId: s.id, motivo: "x", idem: "x" });\n    if (await esSuPersona(c, s.id, id)) return "x";\n    return "ok";\n  });\n  return r === "ok" ? { ok: true, mensaje: "ok" } : no(r);\n}\nexport async function reponerSop(',
    'dinero que sale por el equipo', 'la pregunta por su persona DESPUÉS de sacar el dinero'],
  [TX, 'por: "admin", actorId: s.id, motivo: mo.m', 'por: POR, actorId: s.id, motivo: mo.m', 'sin su «por» escrito', 'devolverTx con «por» en una variable (esconde «admin»)'],
  [TX, 'por: "admin", actorId: s.id, motivo: mo.m', 'por: "business", actorId: s.id, motivo: mo.m', 'desde el Super Admin con «por: "business"»', 'devolverTx disfrazado de devolución del negocio'],
  [SU, 'await evento(negocio, "ended", { note: { por: "admin" } }, c);', 'await evento(negocio, "ended", { note: { por: "equipo" } }, c);', 'está en la lista DINERO_SIN_PERSONA y ya no tiene', 'la lista del dinero sin persona no se acumula'],
  [SU, 'async function enTxDe(', 'export async function devolverPlan(c: PoolClient, pid: string) {\n  const { anotarDevolucionPago } = await import("./cobros");\n  return anotarDevolucionPago(c, { paymentId: pid, centavos: 1, por: "admin", actorId: null, motivo: "x", idem: "x" });\n}\nasync function enTxDe(',
    'devolverPlan: dinero que sale por el equipo', 'la excepción del dinero va por sitio: otra función del mismo archivo cae'],
  // ── La lista de comparaciones permitidas va por sitio (archivo + función + expresión) ──
  [ACC, 'export async function quitarMiembro(', 'export async function notaMiembro(id: string, nota: string) {\n  const s = await staff(); if (!s || id === s.id) return { ok: false, nota };\n  return { ok: true, nota };\n}\nexport async function quitarMiembro(', MISMA, 'la excepción «id === s.id» va por sitio: en otra función de acciones.ts cae'],
  [ACC, '  if (id === s.id) return { ok: false, mensaje: E2("No puedes quitarte a ti mismo.", "You can\'t remove yourself.") };\n', '', '«id === s.id» (en quitarMiembro) está en la lista de comparaciones permitidas y ya no está', 'una excepción que ya no está, por sitio'],
  // ── Un solo camino para driver_sanctions (como el de sanctions) ──
  [ARE, 'export async function dlvResolver(', 'export async function dlvQuitar(id: string) {\n  await tx(async (c) => { await c.query(`update driver_sanctions set lifted_at = now() where id = $1::bigint`, [id]); });\n}\nexport async function dlvResolver(',
    'una sanción de repartidor se aplica o se levanta solo en lib/repartidor-admin.ts', 'levantar una sanción de repartidor fuera de repartidor-admin.ts'],
  [RA, 'export async function rep360(', 'export async function quitarTodas(uid: string) {\n  await db().query(`update driver_sanctions set lifted_at = now() where user_id = $1 and lifted_at is null`, [uid]);\n}\nexport async function rep360(',
    'driver_sanctions se escribe solo en sancionar y levantarSancion', 'otra función de repartidor-admin.ts que levanta sanciones sin mirar su persona'],
  // ── La pantalla: Colas › Ayuda, Soporte y Transacciones ──
  [CT, 'if ("ayuda" in k && k.ayuda && "suya" in k && k.suya) {', 'if (false) {', 'Colas › Ayuda: la ayuda de su propia persona', 'Colas › su propia ayuda con botones'],
  [CO, 'suya: await esSuPersona(db(), s.id, h?.uid, h?.cliente)', 'suya: await esSuPersona(db(), s.id, h?.uid)', 'Colas › Ayuda: la ayuda de su propia persona', 'Colas › la ayuda sin el dueño del pedido'],
  [SA, '&& k.puedeDevolver && !k.suya && pago && queda > 0) {', '&& k.puedeDevolver && pago && queda > 0) {', 'Soporte: un caso de su propia persona sin «Resolver y devolver»', 'Soporte ofrece «Resolver y devolver» sobre lo suyo'],
  [SE, 'suya: await esSuPersona(db(), s.id, c.uid)', 'suya: false', 'Soporte: un caso de su propia persona', 'Soporte sin «suya»'],
  [AT, 'suya: mias.has(x.uid)', 'suya: false', 'Transacciones: una operación de su propia persona', 'Transacciones sin «suya»'],
  [TR, 'devolver && !x.suya && DEVUELVE.has(x.k)', 'devolver && DEVUELVE.has(x.k)', 'Transacciones: una operación de su propia persona', 'Transacciones ofrece «Devolver» sobre lo suyo'],
  [E, '`Colas › Ayuda no le devuelve dinero a ${quien}', '`Colas › Ayuda sin mirar a ${quien}', 'la prueba de punta a punta no comprueba', 'equipo9b sin el dinero de Colas › Ayuda'],
  [E, '`«Devolver otra vez» no le devuelve a ${quien}', '`«Devolver otra vez» sin mirar a ${quien}', 'la prueba de punta a punta no comprueba', 'equipo9b sin «Devolver otra vez»'],
  // ── Cuarta revisión de Fable: disputas, daños de rentas, «Elegir cuál vale», las funciones que deciden dinero, mon_asentar y las escrituras directas ──
  [ACO, 'if (await esSuPersona(db(), s.id, dp?.quien, dp?.cliente)) return no(', 'if (false) return no(', 'decidirDisputa: su propia persona se rechaza', 'como estaba (I1): «Aceptar» la disputa de un cobro suyo'],
  [ACO, 'if (await esSuPersona(db(), s.id, dp?.quien, dp?.cliente)) return no(', 'if (await esSuPersona(db(), s.id, dp?.quien)) return no(', 'decidirDisputa: su propia persona se rechaza', 'decidirDisputa sin el dueño del pedido'],
  [ACO, 'select p.user_id::text as quien, o.user_id::text as cliente from disputes d', 'select d.business_id as quien, o.user_id::text as cliente from disputes d', 'decidirDisputa: las cuentas que mira esSuPersona', 'decidirDisputa: «quien» no es quien pagó'],
  [ACO, 'if (await esSuPersona(c, s.id, ...k.cuentas)) return E2(PC.ES_SUYO.es', 'if (false) return E2(PC.ES_SUYO.es', 'decidirPlanMes: su propia persona se rechaza', 'pieza 6a: decidir el mes de su propio plan'],
  ['apps/web/lib/plan-cola.ts', 'if (await esSuPersona(c, x.quien, m0.persona)) return', 'if (false) return', 'decidirMes: su propia persona se rechaza', 'pieza 6a: el motor también lo pregunta'],
  [ACO, 'if (await esSuPersona(db(), s.id, x?.uid, x?.cliente)) return no(', 'if (false) return no(', 'decidirRenta: su propia persona se rechaza', 'como estaba (I2): «No descontar» su propia renta'],
  [RNT, 'if (await esSuPersona(db(), adminId, x.uid)) return no(', 'if (false) return no(', 'resolverDano: su propia persona se rechaza', 'resolverDano sin la segunda capa antes del update'],
  [RV, 'if (await esSuPersona(db(), s.id, ...quienes)) return', 'if (false) return', 'decidirRevision: su propia persona se rechaza', 'como estaba (M2): «Elegir cuál vale» el dinero suyo'],
  [DA, "when 'refunds' then (select array[p.user_id::text, o.user_id::text, z.actor_id::text]", "when 'refunds' then (select array[null::text, null::text, null::text]", 'personasDeIntenciones: las cuentas que mira esSuPersona', 'personasDeIntenciones sin quien pagó una devolución'],
  [ACO, 'export async function decidirNoche(', 'export async function aceptarRapido(id: string): Promise<ResAdm> {\n  const s = await quien(); if (!s) return no("x");\n  const r = await (await import("@/lib/disputas")).aceptarDisputa(id);\n  return r.ok ? { ok: true, mensaje: "ok" } : no(r.msg);\n}\nexport async function decidirNoche(',
    'aceptarDisputa(…) decide dinero de una persona sin preguntar ANTES', 'aceptar una disputa desde otra función sin mirar su persona'],
  [ACO, 'export async function decidirNoche(', 'export async function regalarMonedas(uid: string): Promise<ResAdm> {\n  const s = await quien(); if (!s) return no("x");\n  await db().query(`select mon_asentar($1::uuid, 100, \'ajuste\', \'equipo\', \'x\', null, $2::uuid, \'x\', null)`, [uid, s.id]);\n  return { ok: true, mensaje: "ok" };\n}\nexport async function decidirNoche(',
    'mon_asentar(…) decide dinero de una persona sin preguntar ANTES', 'monedas con mon_asentar desde la app sin mirar su persona'],
  [MA, 'create or replace function pts_candados_personas(', "create or replace function mon_regalar(uid uuid, staff uuid) returns void language plpgsql as $$\nbegin\n  perform mon_asentar(uid, 10, 'ajuste', 'equipo', gen_random_uuid()::text, null, staff, 'regalo', null);\nend $$;\ncreate or replace function pts_candados_personas(",
    'mon_regalar: llama a mon_asentar con alguien del equipo (staff) sin preguntar ANTES', 'en la base: una función nueva que da monedas con quien ajusta, sin su persona'],
  [ACO, 'export async function decidirNoche(', 'export async function anotarAMano(c: PoolClient, pid: string): Promise<void> {\n  await c.query(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values ($1::bigint, 100, \'x\', \'admin\', \'pending\', \'x\')`, [pid]);\n}\nexport async function decidirNoche(',
    '«insert into refunds» fuera de su camino', 'una devolución «pending» escrita a mano fuera de anotarDevolucionPago'],
  [ACO, 'export async function decidirNoche(', 'export async function ponerDevuelto(c: PoolClient, pid: string): Promise<void> {\n  await c.query(`update payments set refunded_cents = amount_cents, status = \'refunded\' where id = $1::bigint`, [pid]);\n}\nexport async function decidirNoche(',
    '«update payments … refunded_cents» fuera de su camino', 'poner payments.refunded_cents a mano'],
  [BD, 'insert into refunds (', 'insert into refunds_otra (', '«insert into refunds» en anotarDevolucion está en la lista de escrituras directas permitidas y ya no está', 'la lista de escrituras directas no se acumula'],
  // ── La pantalla ──
  [CT, 'if (k.puedeDinero && !suyaR && (r.st', 'if (k.puedeDinero && (r.st', 'Colas › Disputas y Daños de rentas', 'Colas › el daño de su renta con botones'],
  [CT, '&& k.puedeDinero && !suyaD) acts', '&& k.puedeDinero) acts', 'Colas › Disputas y Daños de rentas', 'Colas › la disputa de un cobro suyo con botones'],
  [CO, 'suya: await esSuPersona(db(), s.id, d?.pagador, d?.uid)', 'suya: false', 'Colas › Disputas y Daños de rentas', 'Colas › la disputa sin «suya»'],
  [PL, '...(a.revisar && !a.suya ? [{ l: E2("Elegir cuál vale"', '...(a.revisar ? [{ l: E2("Elegir cuál vale"', 'las alertas del dinero: lo de su propia persona', 'las alertas ofrecen «Elegir cuál vale» sobre lo suyo'],
  [DA, 'suya: suyas.has(x.id)', 'suya: false', 'las alertas del dinero: lo de su propia persona', 'las alertas sin «suya»'],
  [E, '`Disputas: ni «Responder» ni «Aceptar» la de un cobro de ${quien}', '`Disputas sin mirar a ${quien}', 'la prueba de punta a punta no comprueba', 'equipo9b sin las disputas'],
  [E, '`«Elegir cuál vale» no decide el dinero de ${quien}', '`«Elegir cuál vale» sin mirar a ${quien}', 'la prueba de punta a punta no comprueba', 'equipo9b sin «Elegir cuál vale»'],
  // ── Revisión final de Fable: el código de promotor (sus recompensas) y liquidarDeposito ──
  [PRO, 'if (await esSuPersona(c, s.id, u.id)) return mal(', 'if (false) return mal(', 'nombrarPromotor: su propia persona se rechaza', 'como estaba: nombrarse promotor con su propio teléfono'],
  [PRO, 'export async function retirarCodigo(', 'export async function codigoPara(s: Staff, uid: string) {\n  await db().query(`insert into promo_codes (code, kind, city_id, promoter_user_id, trial_days, created_by) values ($1, \'promotor\', null, $2, 30, $3)`, ["XTL10", uid, s.id]);\n}\nexport async function retirarCodigo(',
    'codigoPara: «insert into promo_codes … promoter_user_id» (un código de promotor, con sus recompensas) decide dinero', 'un código de promotor creado en otra función sin mirar su persona'],
  [RNT, 'export async function numeroDeRenta(', 'export async function soltarDeposito(rid: string) {\n  await liquidarDeposito(rid);\n}\nexport async function numeroDeRenta(', 'soltarDeposito: liquidarDeposito(…) decide dinero de una persona', 'soltar un depósito desde otra función sin mirar su persona'],
  [RNT, '(x) => liquidarDeposito(x.rid));', '(x) => Promise.resolve(x.rid));', 'barrerRentas está en la lista DINERO_SIN_PERSONA y ya no tiene', 'la lista del dinero sin persona no se acumula (por sitio, también con DECIDEN)'],
  [E, "'Crecimiento › Promotores no la nombra promotora a sí misma", "'Crecimiento › Promotores sin mirar", 'la prueba de punta a punta no comprueba', 'equipo9b sin el promotor'],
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
