// Prueba al revés de saludEspera (24 dic, Doctores · DO-3; guardianes/fragmentos/salud-espera.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura
// y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/doc-espera.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'saludEspera', L = 'apps/web/lib/salud-espera.ts', M = 'packages/db/migrations/1091_doctores_lista_de_espera.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L, "qAcceso({ usuario: userId }, `delete from health_waits where id = $1::bigint and user_id = $2`, [id, userId])", "qAcceso(SISTEMA, `delete from health_waits where id = $1::bigint`, [id])", 'la lee y la quita solo la persona'],
  [L, 'case when u.health_hidden then null else b.name end', 'b.name', 'sin el nombre del consultorio'],
  [L, 'select w.day::text as ymd, count(*)::int as n from', "select w.day::text as ymd, count(*)::int as n, string_agg(w.user_id::text, ',') as q from", 'solo cuántas esperan'],
  [L, '  if (h.libres) return no("Ese', '  if (false) return no("Ese', 'de verdad está lleno'],
  [L, 'if (n >= ESPERAS_MAX) return', 'if (n >= 5000) return', 'hasta ESPERAS_MAX días'],
  [L, 'where health_waits.notified_at is not null or health_waits.item_id', 'where true or health_waits.item_id', 'no pierde el turno'],
  [L, 'if (!libres || turno >= libres) continue;', '', 'sin una hora libre'],
  [L, 'w.notified_at is null order by w.asked_at, w.id`', 'w.notified_at is null order by w.id desc`', 'en el orden'],
  [L, ') < $5::int`', ') < $5::int + 50`', 'nunca más avisados'],
  [L, 'between 8 and 19', 'between 0 and 23', 'de día en su ciudad'],
  [L, 'if (!(await puedeEmpezarNuevo({ negocio: g.biz })).ok) return;', '', 'no puede pedir la cita en línea'],
  [L, 'if (await topeSolicitudes(db(), w.uid, { id: g.biz, name: "" })) continue;', '', 'no puede pedir la cita en línea'],
  [L, 'o.sent_at > w.asked_at or', 'true or', 'no ocupa un turno'],
  [L, 'if (!(await puedePedir(w.uid, g.biz))) continue;', '', 'no puede pedir la cita en línea'],
  ['apps/web/lib/citas-salud.ts', ' || !P.x.mods.includes("citas") || P.x.off.citas || P.x.off.svc) return null;', ') return null;', 'no puede pedir la cita en línea'],
  [L, 'await qAcceso(SISTEMA, `delete from health_waits w where ${CON_CITA}`);', '', 'no ocupa un turno'],
  [L, "u.status not in ('deleted_pending', 'deleted', 'merged')", 'true', 'nunca a una cuenta borrada'],
  [L, '{ href: "/cuenta/avisos" }', '{ href: `/n/${g.biz}` }', 'tampoco en el enlace'],
  [M, 'Se liberó una hora el día que esperabas.', 'Se liberó una hora en tu consultorio.', 'no dice que es de un consultorio'],
  [L, 'and w.day < (now() at time zone ci.timezone)::date`', 'and w.day < (now() at time zone ci.timezone)::date - 90`', 'se borra al pasar el día'],
  ['apps/web/lib/barrido.ts', '(await import("./salud-espera")).barrerEsperas()', 'undefined', 'se borra al pasar el día'],
  ['apps/web/lib/citas-salud.ts', 'delete from health_waits where user_id = $1 and', 'select 1 from health_waits where user_id = $1 and', 'deja de esperar'],
  [M, 'alter table health_waits force row level security;\n', '', 'lleva RLS'],
  ['packages/db/mapa-de-datos.json', '"health_waits": { "reglas": [ { "col": "user_id", "accion": "borrar"', '"health_waits": { "reglas": [ { "col": "user_id", "accion": "conservar"', 'borrar la cuenta borra'],
  ['apps/web/lib/salud-faltas.ts', 'import "server-only";', 'import "server-only";\nexport const otra = "select user_id from health_waits";', 'solo se toca en lib/salud-espera.ts'],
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
