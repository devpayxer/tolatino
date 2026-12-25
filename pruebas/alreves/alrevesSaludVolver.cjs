// Prueba al revés de saludVolver (24 dic, Doctores · DO-3; guardianes/fragmentos/salud-volver.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura
// y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/doc-volver.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'saludVolver', L = 'apps/web/lib/salud-proxima.ts', M = 'packages/db/migrations/1082_doctores_proxima_cita.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L, " and coalesce(o.status_detail, '') <> 'noshow'`;", "`;", 'solo se marca en una cita que terminó'],
  [L, " and o.done_at > now() - interval '30 days'`;", "`;", 'solo se marca en una cita que terminó'],
  [L, 'where o.business_id = $1 and o.number = $2 and ${PUEDE_MARCAR}', 'where $1 <> \'\' and o.number = $2 and ${PUEDE_MARCAR}', 'solo el consultorio de esa cita'],
  [L, ' where op_private.follow_sent_at is null`', '`', 'ya no lo vuelve a poner'],
  [L, "where o.id = p.operation_id and o.user_id = $1 and o.number = $2 and o.kind = 'appointment'", "where o.id = p.operation_id and $1 <> '' and o.number = $2 and o.kind = 'appointment'", 'solo la persona de esa cita'],
  [L, 'where o.user_id = $1 and o.number = $2 and ${TERMINADA}', "where $1 <> '' and o.number = $2 and ${TERMINADA}", 'solo la persona de esa cita'],
  [L, '        and p.follow_sent_at is null\n', '', 'un solo aviso por cita'],
  [L, "           and not exists (select 1 from operations x where x.user_id = o.user_id", "           and not exists (select 1 from operations x where x.user_id is null", 'ya tiene otra cita ahí'],
  [L, " or (x.status = 'done' and coalesce(x.status_detail, '') <> 'noshow' and x.id <> o.id and x.scheduled_at > o.scheduled_at)", '', 'o ya volvió'],
  [L, " and u.status not in ('deleted_pending', 'deleted', 'merged')", '', 'a una cuenta borrada no se le avisa'],
  ['packages/db/mapa-de-datos.json', ', "follow_on": "null"', '', 'borrar la cuenta borra la fecha'],
  [L, 'set follow_sent_at = null where operation_id = $1::bigint', 'set follow_sent_at = now() where operation_id = $1::bigint', 'vuelve a intentarse'],
  [L, 'avisar(x.uid, "sal_cita_volver", {}, ', 'avisar(x.uid, "sal_cita_volver", { n: x.number }, ', 'el aviso de volver es neutro'],
  [L, 'set follow_on = null, follow_sent_at = coalesce(p.follow_sent_at, now())', 'set follow_on = null', 'quitarlo borra la fecha y apaga'],
  [M, 'Es momento de pedir tu próxima cita.', 'Tu consultorio te pide volver.', 'no dice que es de un consultorio'],
  ['apps/web/app/panel/acciones-citas.ts', 'auditar(c, a, "cita.volver", { cita: numero })', 'auditar(c, a, "cita.volver", { cita: numero, cuando })', 'la auditoría, que no se borra'],
  [L, 'where follow_on < ${HOY} - 30`', 'where follow_on < ${HOY} - 3000`', 'se borra 30 días después'],
  ['apps/web/lib/barrido.ts', '(await import("./salud-proxima")).barrerProximas()', 'undefined', 'se borra 30 días después'],
  ['apps/web/lib/salud-faltas.ts', 'import "server-only";', 'import "server-only";\nexport const otra = "select follow_on from op_private";', 'solo se toca en lib/salud-proxima.ts'],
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
