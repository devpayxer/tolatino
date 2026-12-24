// Prueba al revés de saludFila (24 dic, Doctores · DO-4; guardianes/fragmentos/salud-fila.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura
// y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/doc-fila.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'saludFila', L = 'apps/web/lib/salud-fila.ts', M = 'packages/db/migrations/1092_doctores_fila_de_hoy.sql', AP = 'apps/web/app/panel/acciones-fila-salud.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L, 'where q.user_id = $2 and q.business_id = $1', 'where q.id > 0 and q.business_id = $1', 've solo su lugar'],
  [L, "and user_id = $2 and status = 'coming' returning", "and status = 'coming' returning", 'mueve solo su lugar'],
  [L, 'case when u.health_hidden then null else b.name end', 'b.name', 'sin el nombre del consultorio'],
  [L, 'L: soloLectura() ? [] : L }', 'L }', 'solo cuántas hay'],
  [L, "|| left(coalesce(u.last_name, ''), 1))", "|| coalesce(u.last_name, '') || u.phone)", 'el nombre y una inicial'],
  [AP, 'accesoPanel(id, "ord")', 'accesoPanel(id, "gen")', 'pide el permiso de Hoy'],
  [AP, 'a.negocio.category_id === "NEG-SALUD" ? a : null', 'a', 'pide el permiso de Hoy'],
  [L, 'where id = $2::bigint and business_id = $1 and day =', 'where id = $2::bigint and $1 <> \'\' and day =', 've y marca solo su fila'],
  [L, "and coalesce(negocio_abierto(b.id, (now() at time zone ci.timezone)::timestamp), false)", '', 'con la clínica abierta'],
  [L, '&& (await esProNegocio(db(), negocio)) && (await puede', '&& (await puede', 'con la clínica abierta'],
  [L, 'if (!(await encendida(negocio))) return no("La fila', 'if (false) return no("La fila', 'miran que la fila esté encendida'],
  [L, "and i.svc_kind = 'walk' and", 'and', 'solo un servicio sin cita'],
  [L, 'if (k.vivos >= FILA_MAX) return', 'if (k.vivos >= 5000) return', 'los topes se cuentan'],
  [M, "on health_queue (user_id) where status in ('coming', 'here', 'called');", "on health_queue (user_id) where status = 'coming';", 'un lugar a la vez'],
  ['apps/web/app/panel/acciones-salud-pro.ts', 'if (p?.fila === true && !(await esProNegocio(c, a.negocio.id))) return', 'if (false) return', 'se enciende solo con Pro'],
  [L, 'llamar: [["here"], "called"]', 'llamar: [["here", "called"], "called"]', 'no se llama dos veces'],
  [L, '"sal_turno", {}, { href: "/cuenta/avisos" }', '"sal_turno", {}, { href: `/n/${negocio}/fila` }', 'tampoco en el enlace'],
  [M, 'Te están llamando. Pasa al mostrador.', 'Te llaman en tu consultorio.', 'no dicen que es de un consultorio'],
  [L, 'select q.n, q.status as st from', 'select q.n, q.user_id, q.status as st from', 'recibe solo números'],
  [L, "where h.screen_key = $1 and", "where h.business_id = lower($1) and", 'solo con su código'],
  ['apps/web/app/api/sala/[llave]/route.ts', 'await conexionFallo(ip); ', '', 'tiene tope por conexión'],
  ['apps/web/app/sala/[llave]/page.tsx', 'const [{ llave }, lang, ip] =', 'const u = await yo(); const [{ llave }, lang, ip] =', 'no usa la cuenta de nadie'],
  [AP, 'JSON.stringify({ numero: n })', 'JSON.stringify({ numero: n, quien: a.yo })', 'nunca quién ni para qué'],
  [L, 'and ${SIGUE("q")} order by q.status <>', 'order by q.status <>', 'una cuenta que se fue'],
  [L, 'and q.day < ${DE_HOY("ci.timezone")}`)).rowCount', 'and q.day < ${DE_HOY("ci.timezone")} - 90`)).rowCount', 'se borra al pasar el día'],
  ['apps/web/lib/barrido.ts', '(await import("./salud-fila")).barrerFila()', 'undefined', 'se borra al pasar el día'],
  [M, 'alter table health_queue force row level security;\n', '', 'lleva RLS'],
  ['packages/db/mapa-de-datos.json', '"health_queue": { "reglas": [ { "col": "user_id", "accion": "borrar"', '"health_queue": { "reglas": [ { "col": "user_id", "accion": "conservar"', 'borrar la cuenta borra'],
  ['apps/web/lib/salud-faltas.ts', 'import "server-only";', 'import "server-only";\nexport const otra = "select user_id from health_queue";', 'solo se toca en lib/salud-fila.ts'],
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
