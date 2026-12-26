// Prueba al revés de saludSinDatosAlEquipo (23 dic, Doctores · S-77; guardianes/fragmentos/salud-sin-datos-al-equipo.mjs): un defecto por regla; el guardián tiene que fallar
// con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/sal-equipo.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'saludSinDatosAlEquipo', CP = 'apps/web/lib/citas-panel.ts', AY = 'apps/web/lib/ayuda-cita.ts', AC = 'apps/web/app/panel/acciones-citas.ts', M = 'packages/db/migrations/1076_avisos_de_salud_sin_seguro.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [CP, ', nos: "done" }', ' }', 'no tapa el servicio'],
  [CP, 'eta_ymd: null, falto: null });', 'eta_ymd: null });', 'solo su rubro'],
  [CP, " and coalesce(o.details->>'rubro', '') <> 'salud')\"", ")\"", 'el filtro de la lista'],
  ['apps/web/lib/admin-tx.ts', "case when o.details->>'rubro' = 'salud' or b.category_id = 'NEG-SALUD' then null else ${FALTO_CON(", "case when false then null else ${FALTO_CON(", 'quién no llegó'],
  ['apps/web/lib/admin-negocio-oper.ts', "case when o.details->>'rubro' = 'salud' or (o.kind", "case when (o.kind", 'Negocios 360'],
  [CP, 'svc: { es: "Cita", en: "Visit" }, st: PASO_TAPADO[x.st]', 'st: x.st', 'no tapa el servicio'],
  [CP, '.rows.map(paraEquipo);', '.rows;', 'citasVivas pasa'],
  [CP, '=> paraEquipo(x)), mas', '=> x), mas', 'citasLista pasa'],
  [CP, '  Object.assign(r, paraEquipo(r));\n', '', 'citaPanel pasa'],
  [CP, 'det: r.salud ? { rubro: "salud" } : {}, nota: null', 'nota: null', 'solo su rubro'],
  [CP, 'sal: d.rubro === "salud" && !soloLectura() ?', 'sal: d.rubro === "salud" ?', 'intérprete'],
  [CP, '(r.tapada ? null : ((soloLectura() || (!r.viva && e.kind === "accepted")) && r.salud ? null : e.note)) ??', 'e.note ??', 'sin sus frases'],
  [AY, '((r.cat === "NEG-SALUD" || r.reservada) && soloLectura())', 'false', 'no se abre en la vista del equipo'],
  [AY, '{ ...x, reason: "otro" as const }', 'x', 'no dice el motivo'],
  ['apps/web/lib/admin-tx.ts', "case when o.details->>'rubro' = 'salud' or ${OPERACION_DELICADA(\"o\")} then null else o.details->'svc'->>'es' end as svc", "o.details->'svc'->>'es' as svc", 'Transacciones no dice el servicio'],
  ['apps/web/lib/admin-tx.ts', "case when o.details->>'rubro' = 'salud' or ${OPERACION_DELICADA(\"o\")} then", "case when ${OPERACION_DELICADA(\"o\")} then", 'Transacciones no dice el servicio'],
  ['apps/web/lib/admin-tx.ts', "o.details->>'rubro' as rub,", "o.details->>'rubro' as rub, o.details->'seguro'->>'kind' as seg,", 'nada del seguro'],
  ['apps/web/lib/admin-colas.ts', "case when o.details->>'rubro' = 'salud' or ${OPERACION_DELICADA(\"o\")} then null else coalesce(o.details->'svc'->>'es', o.details#>>'{item,es}', o.details#>>'{title,es}') end as svc", "coalesce(o.details->'svc'->>'es', o.details#>>'{item,es}', o.details#>>'{title,es}') as svc", 'la ficha del caso'],
  [AC, 'noseguro: "Espera la decisión del paciente"', 'noseguro: "No aceptan su seguro"', 'espera por el seguro'],
  [AC, '{} : { respuesta: String(texto)', '{ respuesta: "" } : { respuesta: String(texto)', 'no va a la auditoría'],
  ['apps/web/lib/admin-tx.ts', "case when o.details->>'rubro' = 'salud' or b.category_id = 'NEG-SALUD' then 0 when o.kind = 'appointment'", "case when o.kind = 'appointment'", 'Transacciones y su archivo'],
  ['apps/web/lib/admin-colas.ts', "case when o.details->>'rubro' = 'salud' or ${AYUDA_SALUD} then null else o.total_cents end as total", 'o.total_cents as total', 'no lleva el importe'],
  ['apps/web/app/admin/acciones-colas.ts', 'rebaja: usd(cents), desde: "Colas › Ayuda" }, reason: await enAuditoria(c) }', 'rebaja: usd(cents), desde: "Colas › Ayuda" }, reason: m }', 'en la Ayuda de un consultorio'],
  ['apps/web/lib/admin-buscar.ts', "case when o.details->>'rubro' = 'salud' or b.category_id = 'NEG-SALUD' then null when o.kind = 'enrollment' then coalesce(o.deposit_cents, 0) else case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end end as total", "case when o.kind = 'enrollment' then coalesce(o.deposit_cents, 0) else case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end end as total", 'el buscador del equipo'],
  [AC, 'category_id === "NEG-SALUD" ? {} : { total_cents: q.total }', 'category_id === "" ? {} : { total_cents: q.total }', 'no guarda el importe'],
  [CP, 'r.tapada && e.kind === "declined" && r.st', 'r.tapada && e.kind === "" && r.st', 'el «no» del seguro'],
  [M, 'Tu cita necesita una decisión tuya.', 'Tu consultorio no acepta tu seguro.', 'no nombra el seguro'],
  ['apps/web/app/(app)/cita/[num]/Estado.tsx', '`SUMMARY:${prof ? c.negocio.nombre : E2("Cita", "Booking")}`', '`SUMMARY:${nm(c.svc)} · ${c.negocio.nombre}`', 'dice solo «Cita»'],
  ['apps/web/app/(app)/cita/[num]/Estado.tsx', 'const reservada = !!sal || !!prof;', 'const reservada = !!prof;', 'dice solo «Cita»'],
  ['apps/web/app/(app)/cita/[num]/Estado.tsx', '`URL:${location.origin}/cita/${c.numero}`, `DESCRIPTION', '`LOCATION:${c.negocio.direccion}`, `DESCRIPTION', 'dice solo «Cita»'],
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
