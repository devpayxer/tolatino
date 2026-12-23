// Prueba al revés de fiestasDia, fiestasEquipo y fiestasPolitica (23 dic; guardianes/fragmentos/fiestas-dia.mjs y fiestas-equipo.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje;
// se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/fi1a-dia.cjs y fi1a-equipo.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, D = 'apps/web/lib/fiestas-dia.ts', V = 'apps/web/lib/fiestas-reservas.ts', C = 'apps/web/app/admin/acciones-colas.ts';
const M905 = 'packages/db/migrations/0905_fiestas_cierre_datos.sql', E = 'apps/web/lib/fiestas-equipo.ts', W = 'apps/web/lib/fiestas-vigilar.ts', H = 'apps/web/lib/fiestas.ts', P = 'apps/web/lib/fiestas-politica.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir, guardián (fiestasDia si no se dice)]
const casos = [
  [D, "await c.query(`select pg_advisory_xact_lock(hashtext('fiesta:' || $1 || ':' || $2))`", "await c.query(`select length('fiesta:' || $1 || ':' || $2)`", 'sin el candado de la fiesta'],
  [D, 'if (!puedeEl(x).cancelar) return CAMBIO;', '', 'cancelarNoLlego no pregunta puedeEl'],
  [D, 'if (!P.noHaLlegado) return CAMBIO;', '', 'diaCliente no pregunta puedeEl'],
  [D, '(noVa || (pasoElRato && !llegada))', '(noVa || pasoElRato)', 'con una llegada que se sostiene'],
  [D, 'if (x.llego === "sin_medir") {', 'if (false) {', 'cierra en el acto, o corre su plazo'],
  [D, 'if (!puedeEl(x).llegue) return CAMBIO;', 'if (!puedeEl(x).llegue) return CAMBIO;\n    console.log("punto", x.num);', 'la coordenada del teléfono'],
  [D, 'export const QUE_DIA', 'export const TEL = "select phone from users";\nexport const QUE_DIA', 'el teléfono del cliente'],
  [V, 'if (!(await puedeTerminar(c, o.id))) return no(', 'if (!o.past) return no(', 'cierra sin preguntar puedeTerminar'],
  [V, 'and d.case_at is null and (d.late_at is not null or d.noshow_at is not null)', 'and d.case_at is null', 'con algo abierto de ese día'],
  [C, 'await fiestaDia.candadoCaso(c, id);', '', 'sin su candado, sin decidir la fiesta'],
  // fiestasDatos
  [V, '{ es: "Canceló el negocio", en:', '{ es: `Canceló el negocio: ${mot}`, en:', 'copia el motivo escrito a mano', 'fiestasDatos'],
  [E, 'JSON.stringify({ es, en })', 'JSON.stringify({ es: `${es}: ${mot}`, en })', 'copia el motivo escrito a mano', 'fiestasDatos'],
  [M905, "#- '{terms,ip}'", '', 'no saca la dirección de internet', 'fiestasDatos'],
  [M905, " #- '{donde,t}'", '', 'no saca la calle', 'fiestasDatos'],
  [M905, "where o.kind = 'party' and not", "where o.kind = 'party' and o.status = 'done' and not", 'nunca por su estado', 'fiestasDatos'],
  [E, '"fiesta_eq_cx", { ', '"fiesta_eq_cx", { motivo: mot, ', 'copia el motivo escrito a mano a un aviso', 'fiestasDatos'],
  [E, "(details - 'datosFuera') ||", 'details ||', 'su motivo se quedaría para siempre', 'fiestasDatos'],
  [M905, 'and d.closed_at is null)', 'and false)', 'todavía abierta', 'fiestasDatos'],
  ['apps/web/lib/datos/retener.ts', '  await una("fiestas", () => retenerFiestas());\n', '', 'el barrido no corre', 'fiestasDatos'],
  ['packages/db/mapa-de-datos.json', 'motivoNeg,motivoEq,', '', 'borrar la cuenta deja motivoNeg', 'fiestasDatos'],
  // fiestasEquipo
  [E, 'if (!s.puede("tx", "aprobar")) return no(', 'if (false) return no(', 'sin el permiso de dinero', 'fiestasEquipo'],
  [E, 'if (await esSuPersona(', 'if (false && await esSuPersonaX(', 'sin mirar antes su ciudad', 'fiestasEquipo'],
  [E, 'action: "fiestas.cancelar"', 'action: "x"', 'sin auditoría en su transacción', 'fiestasEquipo'],
  [W, "o.cancel_reason in ('negocio', 'no_llego')", "o.cancel_reason in ('negocio', 'no_llego', 'equipo')", 'que no canceló él', 'fiestasEquipo'],
  [D, '    await vigilarCancelan(c, x.biz, x.id);\n    await cerrarCaso(', '    await cerrarCaso(', 'no se cuenta en la misma transacción', 'fiestasEquipo'],
  [V, 'order by id for share`', 'order by id`', 'paqueteVivo no bloquea', 'fiestasEquipo'],
  [V, 'if (paso !== "nopuedo" && !(await paqueteVivo(c, negocio, o0.id))) return no(', 'if (false) return no(', 'responderFecha: acepta una fecha sin mirar', 'fiestasEquipo'],
  [V, 'if (que === "aceptar" && !(await paqueteVivo(c, o0.biz, o0.id))) return no(', 'if (false) return no(', 'fiestaCliente: acepta una fecha sin mirar', 'fiestasEquipo'],
  [V, 'if (!(await soltarOtroMonto(c, {', 'if (false && !(await soltarOtroMonto(c, {', 'reusa la verificación del banco de otro depósito', 'fiestasEquipo'],
  [V, 'where id = $1 for key share`', 'where id = $1`', 'el negocio se bloquea antes que el artículo', 'fiestasEquipo'],
  [V, 'if (!vis && !seVendeEl(s, f.day)) {', 'if (false) {', 'en un día en que no se vende', 'fiestasEquipo'],
  [H, 'export const libreElDia', 'export const BAJAR = "update fiesta_settings set baja_hasta = null";\nexport const libreElDia', 'escribe baja_hasta', 'fiestasEquipo'],
  // fiestasPolitica
  [H, 'events_per_day as per, book_ahead_days as ahead from', 'events_per_day as per, book_ahead_days as ahead, cancel_full_days as cancel from', 'lee cancel_full_days', 'fiestasPolitica'],
  [H, 'export const libreElDia', 'export const regla = "update fiesta_cancel_rules set max_days = 90";\nexport const libreElDia', 'escribe las reglas', 'fiestasPolitica'],
  [V, 'if (dep > 0 && plazo.dias > (', 'if (false && plazo.dias > (', 'sin comparar antes', 'fiestasPolitica'],
  [V, 'cancel: plazo.dias, arrH', 'cancel: plazo.diasElegida, arrH', 'no guarda con la solicitud', 'fiestasPolitica'],
  [V, 'cargo = pierde ? queda : 0;', 'cargo = 0;', 'cuando la pantalla decía', 'fiestasPolitica'],
  [V, 'if (razon === "empezo") return no(', 'if (false) return no(', 'no decide con razonCancelar', 'fiestasPolitica'],
  [V, 'minConfirmada: o.conf_min,', 'minConfirmada: 0,', 'el reloj de la base', 'fiestasPolitica'],
  [P, 'r === "tarde"', 'r !== "solicitud"', 'solo cancelando tarde', 'fiestasPolitica'],
];
let bien = 0;
for (const [f, a, b, msg, G = 'fiestasDia'] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
