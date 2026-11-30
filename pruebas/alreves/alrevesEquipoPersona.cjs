// Prueba al revés de equipoNoActuaSobreSuPersona (30 nov, LAUNCH 9b «Fusión 0256: lo que queda», (1) y (6); 0258). La clase «una regla de lo propio del
// equipo compara solo la misma cuenta» (decidir su apelación, sancionarse, ajustar sus puntos, monedas o rango, su Tabla, su 360°, un reporte sobre sí, el
// mensaje a su negocio) y los candados de «Me sirvió» sin orden entre las dos personas. Cada caso rompe el código real a propósito y el guardián tiene que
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
  [PC, ' where u.id is not null order by 1 loop', ' where u.id is not null loop', 'pts_candados_personas(uids): pts:<cuenta> de cada cuenta de cada persona', 'los candados sin orden de id'],
  [PC, 'unnest(sus_cuentas(cuenta_que_queda(u.id))) x', 'unnest(array[u.id::text]) x', 'pts_candados_personas(uids): pts:<cuenta> de cada cuenta de cada persona', 'solo la cuenta, no sus fusionadas'],
  // ── La app ──
  [SP, 'select cuenta_que_queda($1::uuid) = cuenta_que_queda($2::uuid) as s', 'select $1::uuid = $2::uuid as s', 'esSuPersona compara cuenta_que_queda', 'esSuPersona compara la misma cuenta'],
  [AU, 'cuenta_que_queda(u.id) = cuenta_que_queda($3::uuid) as suya', 'u.id = $3::uuid as suya', 'persona() trae si la cuenta es de la persona', 'Usuarios 360°: «suya» con la misma cuenta'],
  [AU, '    if (u.suya) return E2(', '    if (false) return E2(', 'hacer(): su propia persona se rechaza', 'Usuarios 360°: hacer() deja actuar sobre su persona'],
  [AU, 'if (await esSuPersona(c, s.id, h.id)) return E2(', 'if (h.id === s.id) return E2(', MISMA, 'pedirFusion: la otra punta con la misma cuenta'],
  [AU, 'if (await esSuPersona(c, s.id, h.id)) return E2(', 'if (false) return E2(', 'pedirFusion: la otra punta tampoco es su propia persona', 'pedirFusion: junta una cuenta con la suya'],
  [AG, '    if (await esSuPersona(c, s.id, uid)) return PROPIOS;\n', '    if (uid === s.id) return PROPIOS;\n', MISMA, 'como estaba: ajustar puntos con la misma cuenta (uid === s.id)'],
  [AG, '    if (await esSuPersona(c, s.id, uid)) return PROPIAS;\n', '', 'usrAjustarMonedas: su propia persona', 'usrAjustarMonedas sin la regla'],
  [AG, 'if (await esSuPersona(c, s.id, uid)) return PROPIO;', 'if (false) return PROPIO;', 'usrPisoRango: su propia persona', 'usrPisoRango sin la regla'],
  [AG, 'if (await esSuPersona(db(), s.id, uid)) return no(E2(', 'if (await esSuPersona(db(), s.id, s.id)) return no(E2(', 'gamExcluir: su propia persona', 'gamExcluir mira otra cuenta'],
  [AC, 'if (await esSuPersona(c, s.id, q.subject_id)) return E2(', 'if (accion === "sancionar" && q.subject_id === s.id) return E2(', 'decidirRepUsr: un reporte sobre su propia persona', 'como estaba: solo sancionar y la misma cuenta'],
  [AN, 'if (await esSuPersona(c, s.id, o.uid)) return E2(', 'if (o.uid === s.id) return E2(', 'mensajeAlDueno: el dueño no es su propia persona', 'como estaba: el mensaje al dueño con la misma cuenta'],
  [AP, '  if (u?.suya) throw new SancionNoAplica(E2(', '  if (false) throw new SancionNoAplica(E2(', 'aplicarSancion: nadie sanciona a su propia persona', 'aplicarSancion sanciona a su persona'],
  [AP, 'cuenta_que_queda(id) = cuenta_que_queda($2::uuid) as suya from users', 'id = $2::uuid as suya from users', 'aplicarSancion: nadie sanciona a su propia persona', 'aplicarSancion con la misma cuenta'],
  [AP, '  if (a.suya) return { err: E2(', '  if (a.uid === staffId) return { err: E2(', 'decidirApelacion: ni la persona de quien sancionó ni la de quien apela', 'como estaba: decidirApelacion con la misma cuenta'],
  [AP, 'cuenta_que_queda(sanctioned_by) = cuenta_que_queda($2::uuid) as por_suya', 'sanctioned_by = $2::uuid as por_suya', 'decidirApelacion: ni la persona de quien sancionó ni la de quien apela', 'quien sancionó con la misma cuenta'],
  [US, 'yoMismo: !!u.suya', 'yoMismo: u.id === s.id', 'usuario360: su propia persona sin ningún permiso', 'como estaba: «yoMismo» con la misma cuenta'],
  [US, 'puede: u.suya ? { editar: false, retirar: false, exportar: false, admin: false }', 'puede: false ? { editar: false, retirar: false, exportar: false, admin: false }', 'usuario360: su propia persona sin ningún permiso', 'la pantalla ofrece lo que el servidor rechaza'],
  [CO, 'esSuPersona(db(), s.id, ap.por)', 'Promise.resolve(ap.por === s.id)', MISMA, 'como estaba: Colas › «mia» con la misma cuenta'],
  [CO, 'suya: await esSuPersona(db(), s.id, q.subject_id)', 'suya: false', 'Colas: la apelación («mia», «suya») y el reporte de usuario («suya») miran toda la persona', 'Colas › reporte de usuario sin «suya»'],
  [CC, 'acts: a.mia || a.suya ? [] :', 'acts: a.mia ? [] :', 'Colas: sin botones en la apelación o el reporte de su propia persona', 'Colas › su apelación con botones'],
  [CC, 'acts: p.staff || suya ? [] :', 'acts: p.staff ? [] :', 'Colas: sin botones en la apelación o el reporte de su propia persona', 'Colas › el reporte sobre ella con botones'],
  [U3, 'if (u.yoMismo) avisos.push(', 'if (false) avisos.push(', 'Usuarios 360°: su propia persona lo dice arriba', 'Usuarios 360° sin decir por qué no hay acciones'],
  // ── La clase entera: una regla nueva de lo propio con la misma cuenta, en otro sitio ──
  [AU, '    if (h.id === u.id) return "Ese es el teléfono de esta misma cuenta.";\n', '    if (h.id === u.id) return "Ese es el teléfono de esta misma cuenta.";\n    if (u.id === s.id) return "Eso no se pide para uno mismo.";\n', MISMA, 'una regla nueva con u.id === s.id'],
  ['apps/web/lib/tabla.ts', 'export async function excluir(staffId: string, ciudad: string, mes: string, uid: string, fuera: boolean, motivo: string) {\n',
    'export async function excluir(staffId: string, ciudad: string, mes: string, uid: string, fuera: boolean, motivo: string) {\n  if (uid === staffId) return { ok: false as const, mensaje: "x" };\n', MISMA, 'en lib: uid === staffId'],
  // ── «Me sirvió»: los candados de las dos personas, en orden, ANTES de revertir y de sumar ──
  [PT, '  await c.query(`select pts_candados_personas($1::uuid[])`, [[a, o.autor].filter((x): x is string => !!x)]);\n', '', 'puntosMejorRespuesta: los candados pts:<cuenta> de las dos personas', 'como estaba: sin los candados de las dos personas'],
  [PT, '  await c.query(`select pts_candados_personas($1::uuid[])`, [[a, o.autor].filter((x): x is string => !!x)]);\n  if (cambia) await revertir(c, a, ["com_best", `${o.post}:${o.antes}`], "cambio");',
    '  if (cambia) await revertir(c, a, ["com_best", `${o.post}:${o.antes}`], "cambio");\n  await c.query(`select pts_candados_personas($1::uuid[])`, [[a, o.autor].filter((x): x is string => !!x)]);', 'puntosMejorRespuesta: los candados pts:<cuenta> de las dos personas', 'los candados después de revertir'],
  [PT, '[[a, o.autor].filter((x): x is string => !!x)]', '[[o.autor].filter((x): x is string => !!x)]', 'puntosMejorRespuesta: los candados pts:<cuenta> de las dos personas', 'solo la persona del autor nuevo'],
  // ── La prueba de punta a punta ──
  [E, '`dos «Me sirvió» cruzados a la vez no se interbloquean', '`dos «Me sirvió» cruzados a la vez sin mirar', 'la prueba de punta a punta no comprueba', 'equipo9b sin la prueba del cruce'],
  [E, "'la base no deja decidir la apelación de su fusionada", "'la base no deja decidir otra cosa", 'la prueba de punta a punta no comprueba', 'equipo9b sin la apelación de su fusionada'],
  // Controles: un comentario que cuenta el defecto no es el defecto; quien pidió contra quien aprueba (otra regla: dos personas del equipo) sigue igual.
  [AU, 'async function hacer(', '// antes: if (u.id === s.id) return "No puedes sancionar tu propia cuenta.";\nasync function hacer(', null, 'control: un comentario con el defecto no es el defecto'],
  ['apps/web/lib/crecimiento/campanas.ts', 'if (x.by === s.id) return mal(', 'if (x.by === s.id) return mal(', null, 'control: «la aprueba otra persona del equipo, no quien la creó» no es de esta clase'],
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
