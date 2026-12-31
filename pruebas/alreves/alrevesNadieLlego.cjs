// Prueba al revés de nadieLlego (31 dic; guardianes/fragmentos/nadie-llego.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda limpio.
// Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/nadie-llego.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'nadieLlego', L = 'apps/web/lib/', T = L + 'ayuda-etapa.ts', A = L + 'ayuda-cita.ts', N = L + 'citas-no-atendida.ts', S = L + 'citas-salidas.ts', C = 'apps/web/app/admin/acciones-colas.ts', E = 'apps/web/app/(app)/cita/[num]/ayuda/acciones.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [T, " and not o.details ? 'emer'\n", '\n', 'LLEGO_SIN_MAS: solo una visita'],
  [T, "and not exists (select 1 from estimates en where en.operation_id = o.id) and", 'and', 'LLEGO_SIN_MAS: solo una visita'],
  [T, "o.status_detail = 'in' and (o.details", "o.status_detail in ('in', 'work') and (o.details", 'LLEGO_SIN_MAS: solo una visita'],
  [T, '${SIN_EQUIPO} and ${NADIE_DESDE} <= now()', '${NADIE_DESDE} <= now()', 'PUEDE_NADIE_LLEGO: con su espera'],
  [T, "${NADIE_DESDE} <= now() and ", '', 'PUEDE_NADIE_LLEGO: con su espera'],
  [T, 'greatest(o.scheduled_at, coalesce((select max(ea.at)', 'least(o.scheduled_at, coalesce((select max(ea.at)', 'NADIE_DESDE: la espera'],
  [A, ' && !o.nadie && o.casa) {', ' && o.casa && false) {', 'pedirAyudaCita: el servidor mira'],
  [T, 'st = f?.avanzo ? undefined : f?.status;', 'st = f?.casa ? undefined : f?.status;', 'frenoPorReclamo: en «Llegó» frena'],
  [S, '  if (o.esperaba) return', '  if (o.esperaba && o.ayuda_viva) return', 'se quedaría el depósito con «No había nadie»'],
  [T, "case when ${RECLAMO_EN_CASA} then 'sin' when", 'case when', 'aceptar cancela, no rebaja'],
  [N, "and status = 'open' and not cita_en_disputa(operation_id) for update", "and status = 'open' for update", 'nunca con el banco decidiendo'],
  [L + 'ayuda.ts', '${NADIE_ATENDIO}', '${CITA_SIN_EMPEZAR}', 'pasaría además al equipo'],
  [L + 'cita-silencio.ts', " and not ${NADIE_POR_DECIDIR}", '', 'se abre otro caso en el equipo'],
  [L + 'cita-silencio.ts', "hn.status in ('open', 'escalated')", "hn.status <> 'resolved'", 'se queda sin salida'],
  [N, 'await (await import("./planes")).reponerVisita(c, opId, "nollego") : null, casa }', 'null : null, casa }', 'se repone en la misma transacción'],
  [L + 'cita-razones.ts', 'nadie_vino:  { vuelve: true, llave: "cx-", repone: true', 'nadie_vino:  { vuelve: true, llave: "cx-", repone: false', 'nadie_vino: vuelve todo'],
  ['packages/db/migrations/1472_nadie_llego.sql', "execute replace(f, viejo, $v$o.cancel_reason in ('no_llego', 'negocio', 'nadie_vino', 'silencio', 'lic_vencida')$v$);", "execute replace(f, viejo, $v$o.cancel_reason in ('no_llego', 'negocio', 'lic_vencida')$v$);", 'cuenta el mes con otras razones'],
  [A, " and h.widened_at is null and ${PUEDE_NADIE_LLEGO}", ' and h.widened_at is null', 'pasarANadie: solo quien reservó'],
  [N, 'o.user_id = $2 and ${LLEGO_SIN_MAS} for update of o', 'o.user_id = $2 for update of o', 'yaLlegaron: solo quien reservó'],
  [T, " and not o.details ? 'espero', false)", ', false)', 'PUEDE_NADIE_LLEGO: con su espera'],
  [S, "(o.details ? 'espero' or exists (select 1", '(exists (select 1', 'se quedaría el depósito con «No había nadie»'],
  [A, "first_version = ${ANTES_JSON} || jsonb_build_object('por', ", "first_version = ${ANTES_JSON} || jsonb_build_object('x', ", 'pasarANadie: solo quien reservó'],
  [N, '!(await volverALaDeAntes(c, opId, motivo)) && ', '', 'vuelve la Ayuda de antes'],
  [N, ' && h.antes !== "escalated")', ')', 'sigue en su cola'],
  [L + 'datos/exportar.ts', 'tabla === "help_requests" && k === "first_version" ? sinQuien(v) : ', '', 'el archivo de la persona'],
  [L + 'datos/exportar.ts', '[k, k === "previa" ? sinQuien(v) : v]', '[k, v]', 'el archivo de la persona'],
  [A, 'String(x.visto) !== h.visto : h.reason === "noatendio") return', 'String(x.visto) !== h.visto : false) return', 'el negocio contesta la solicitud que estaba viendo'],
  [A, 'if (x?.visto != null ? String(x.visto) !== h.visto : h.reason', 'if (x?.visto != null ? false : h.reason', 'el negocio contesta la solicitud que estaba viendo'],
  [A, '(widened_at is not null) = $8 and ${VISTO_AYUDA_SQL("help_requests")} = $9`', '(widened_at is not null) = $8`', 'el negocio contesta la solicitud que estaba viendo'],
  ['apps/web/app/panel/acciones-citas.ts', ', visto: visto == null ? null : String(visto) }', ' }', 'deja caer lo que se vio'],
  ['apps/web/app/panel/Citas.tsx', ': null, uuid(), a.visto);', ': null, uuid());', 'la respuesta no manda lo que se vio'],
  ['apps/web/app/panel/Citas.tsx', 'dec = c.ui.acV === a.visto ? (c.ui.acD as string | undefined) ?? "" : ""', 'dec = (c.ui.acD as string | undefined) ?? ""', 'guarda lo escogido para otra solicitud'],
  [L + 'garantia-reclamo.ts', "'previa', h.first_version - 'por'),", "'previa', h.first_version),", 'se copia sin quién contestó'],
  [A, "(h.first_version - 'por') || jsonb_build_object('fotos'", "h.first_version || jsonb_build_object('fotos'", 'no sale a la pantalla'],
  [C, 'if (dep.mueve && !s.puede("tx", "aprobar")) return', 'if (dep.mueve && false) return', '«Cancelar la visita» del equipo'],
  [C, '!== "sin" || q.reason !== "noatendio") return E2("Esta cita ya cambió', '!== "sin") return E2("Esta cita ya cambió', '«Cancelar la visita» del equipo'],
  [E, ', "llegaron"].includes(accion)', '].includes(accion)', '«Ya llegaron» no llega al servidor'],
  [S, "hn.reason = 'noatendio' and hn.status <> 'resolved') and ${DOM_SQL}", "hn.reason = 'noatendio' and hn.status = 'answered') and ${DOM_SQL}", 'NADIE_FRENA: dicho y sin retirar'],
  [S, ' and (${AYUDA_FRENA} or o.scheduled_at >= now() - ${ESPERA_H}))`', ' and ${AYUDA_FRENA})`', 'NADIE_FRENA: dicho y sin retirar'],
  [L + 'citas-flujo.ts', 'and ${NADIE_FRENA}`, [o.id])).rowCount) return', 'and ${NADIE_FRENA}`, [o.id])).rowCount && !o.id) return', '«Entregado» cerraría al momento'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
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
