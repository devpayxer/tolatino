// Prueba al revés de planSoloMensual (23 dic, Hogar H-1b, P3; guardianes/fragmentos/plan-solo-mensual.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y
// al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/hogar-promesas.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'planSoloMensual', L = 'apps/web/lib/', V = L + 'visible-publico.ts', P = L + 'planes.ts', S = L + 'solicitudes.ts', O = 'apps/web/app/panel/acciones-oficios.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [V, " and tp.plan_cada <> 'mes')))`;", " and tp.plan_cada = 'nevada')))`;", 'la regla del plan de cada mes cambió'],
  [V, ' and ${PLAN_OFRECIDO(i)} and ${i}.sell', ' and ${i}.sell', 'la ficha y Buscar ofrecen'],
  [P, ' and ${PLAN_MENSUAL("i")} and b.status', ' and b.status', 'opcionesPlan da días'],
  [P, 'and u.id = $2 and ${PLAN_MENSUAL("i")}`', 'and u.id = $2`', 'empezarPlan contrata sin volver a mirar'],
  [L + 'catalogo-sub.ts', "(status = 'on' and ${PLANTILLA_MENSUAL(\"service_templates\")})", "status = 'on'", 'el panel sugiere un plan'],
  [L + 'onb/alta-catalogo.ts', "t.status = 'on' and ${PLANTILLA_MENSUAL(\"t\")} and", "t.status = 'on' and", 'el alta sugiere un plan'],
  ['apps/web/app/panel/acciones-servicios.ts', "i.svc_kind = 'plan' and not coalesce(${PLAN_OFRECIDO(\"i\")}, false)", 'false', '«Mostrar» enciende'],
  ['packages/db/migrations/1324_perfil_fuerza_junta.sql', " or i.svc_attrs->>'fr' = 'temp')", " or true)", 'perfil_fuerza cuenta planes'],
  [O, ' && v.v.a.fr !== antes?.fr) return no(', ' && false) return no(', 'se guarda un plan nuevo'],
  [S, "t.status in ('rng', 'see') and r.status = 'answered' and r.valid_until > now() and ${MISMO_SERVICIO} for update", "t.status in ('rng', 'see') and r.status = 'answered' and ${MISMO_SERVICIO} for update", 'usarPre deja reservar'],
  [S, "t.business_id = $3 and ${PRECIO_VALE} and t.status in ('rng', 'see') and r.status = 'answered' and r.valid_until > now() and ${MISMO_SERVICIO} for update", "t.business_id = $3 and t.status in ('rng', 'see') and r.status = 'answered' and r.valid_until > now() and ${MISMO_SERVICIO} for update", 'usarPre no mira la fecha'],
  [L + 'fotos-privadas.ts', "export const PRECIO_VALE = `coalesce((t.reply->>'hasta')::timestamptz > now(), true)`", "export const PRECIO_VALE = `true`", 'PRECIO_VALE: un precio'],
  [S, 'actorId, que !== "no"]', 'actorId, false]', 'cada precio guarda sus 7 días'],
  [S, " and status in ('sent', 'rng', 'see') and business_id <> all($2::text[])", " and status = 'sent' and business_id <> all($2::text[])", 'cierra a quien quedó fuera'],
  [S, "'respuesta', t.reply, ", '', 'guarda la respuesta anterior'],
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
