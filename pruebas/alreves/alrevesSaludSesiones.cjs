// Prueba al revés de saludSesiones (24 dic, Doctores · DO-7; guardianes/fragmentos/salud-sesiones.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura
// y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/doc-sesiones.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'saludSesiones', L = 'apps/web/lib/salud-sesiones.ts', AC = 'apps/web/app/panel/acciones-citas.ts', CS = 'apps/web/lib/citas-salud.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L, 'where o.user_id = $1::uuid and', 'where $1 <> \'\' and', 'solo las citas de esa persona'],
  [L, "coalesce(o.details->>'para', 'yo') = $4", "$4 <> ''", 'para el mismo paciente'],
  [L, " and coalesce(o.status_detail, '') <> 'noshow'", '', 'no llegar no la gasta'],
  ['apps/web/lib/citas.ts', 'sesionDe({ userId, negocio: r.biz', "sesionDe({ userId: '', negocio: r.biz", 'sus propias citas'],
  [L, 'where o.business_id = $1 and o.number = $2', "where $1 <> '' and o.number = $2", 'solo el consultorio de esa cita'],
  [L, " or o.done_at > now() - interval '30 days')", ' or o.done_at is not null)', 'hasta 30 días después'],
  [L, " and $3::int <= (o.details->>'ses')::int", '', 'entre la 1 y el total'],
  [AC, 'sesionPoner(a.negocio.id,', 'sesionPoner(String(id),', 'pide el permiso del panel'],
  [AC, '"cita.sesion", { cita: numero }', '"cita.sesion", { cita: numero, n }', 'no cuántas sesiones van'],
  ['apps/web/lib/citas-panel.ts', 'sal: d.rubro === "salud" && !soloLectura() ?', 'sal: d.rubro === "salud" ?', 'no ve la sesión'],
  ['apps/web/lib/salud-faltas.ts', 'import "server-only";', 'import "server-only";\nexport const otra = "details->>sesEs";', 'solo se toca en lib/salud-sesiones.ts'],
  [L, 's.n > 1 && sinSeguro ?', 's.n > 1 ?', 'solo a quien paga sin seguro'],
  [CS, 'const sinSeg = sigue ? null : sinSeguroDe(it)', 'const sinSeg = sinSeguroDe(it)', 'no lo suman otra vez'],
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
