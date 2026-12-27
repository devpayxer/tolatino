// Prueba al revés de avisosComunidadAgrupados (18 dic, 0483): se inyecta el defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const AC = 'apps/web/lib/avisos-comunidad.ts', AV = 'apps/web/lib/avisos.ts', RT = 'apps/web/app/api/avisos/vivo/route.ts', M = 'packages/db/migrations/0483_avisos_comunidad_agrupados.sql';
const G = 'avisosComunidadAgrupados';
const casos = [
  [G, AC, '    if (!para || para === actor) return;', '    if (!para) return;'], // lo propio avisa
  [G, AC, '    if (!(await visible(x.ref))) return;', ''], // lo oculto avisa
  [G, AC, '    if (ub) return;', ''], // con un bloqueo avisa
  [G, AC, '    let sinPush = tpl === "com_react" && !!prev;', '    let sinPush = false;'], // un push por cada Me gusta
  [G, AV, 'n.read_at is null and n.seen_at is null and not n.held_digest and ${AVISO_SUYO} and ${SIN_BLOQUEO_AVISO} and ${SIN_BLOQUEO_GRUPO} and ${VISIBLE_AVISO}', 'n.read_at is null and n.seen_at is null and not n.held_digest and ${AVISO_SUYO} and ${SIN_BLOQUEO_AVISO} and ${SIN_BLOQUEO_GRUPO}'], // cuenta lo oculto
  [G, AV, ' and ${VISIBLE_AVISO} and ${SIN_BLOQUEO_GRUPO} and ${SIN_BLOQUEO_AVISO}', ' and ${VISIBLE_AVISO} and ${SIN_BLOQUEO_AVISO}'], // la lista nombra a alguien bloqueado del grupo
  [G, AV, 'ub.target_user_id = any(n.actor_ids)) or (ub.target_user_id = n.user_id and ub.user_id = any(n.actor_ids))', 'ub.target_user_id = any(n.actor_ids)))'], // solo en un sentido
  [G, AC, "              when 'c' then exists (select 1 from com_comments c where c.post_id = $5::bigint and c.author_user_id = a and c.status = 'visible')", "              when 'c' then true"], // nombra un comentario moderado
  [G, AC, 'p.status = \'pendiente\'`, [para, x.grupo])', 'p.status = \'pendiente\' and false`, [para, x.grupo])'], // el push del anterior sale igual
  [G, AV, 'not n.held_digest and n.merged_into is null and', 'not n.held_digest and'], // la lista muestra lo unido
  [G, AV, 'where n.id = $2::bigint and n.user_id = $1 and ${AVISO_SUYO} returning n.href', 'where n.id = $2::bigint and ${AVISO_SUYO} returning n.href'], // abre el de otra persona
  [G, RT, '  if (!u) return NO();\n  if (!(await dentroDelTope(', '  if (!u) return NO();\n  if (!(true || await dentroDelTope('], // sin tope
  [G, RT, 'data: ${JSON.stringify({ n })}', 'data: ${JSON.stringify({ n, u: u.id })}'], // manda de quién
  [G, M, "perform pg_notify('avisos', new.user_id::text);", "perform pg_notify('avisos', new.user_id::text || ':' || new.body);"], // manda el texto
];
let bien = 0;
for (const [g, f, a, b] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (falla) bien++;
}
let limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
