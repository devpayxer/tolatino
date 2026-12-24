// Prueba al revés de licenciaConFecha (23 dic, 1235): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda limpio.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/licencia-con-fecha.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'licenciaConFecha', L = 'apps/web/lib/', A = 'apps/web/app/admin/', M = 'packages/db/migrations/1235_licencia_con_fecha.sql', M9 = 'packages/db/migrations/1239_licencia_una_sola_verdad.sql', AC = 'apps/web/app/panel/acciones.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [M, "if current_user = 'tolatino_app' and new.status = 'valid' and new.expires_on is null", "if false and new.status = 'valid' and new.expires_on is null", 'la base deja a la app dar por buena'],
  [M, '(k.no_vence or k.alcohol)', '(true)', 'la base deja a la app dar por buena'],
  [M, "if current_user = 'tolatino_app' and new.sin_fecha_hasta is distinct", "if false and new.sin_fecha_hasta is distinct", 'poner, mover o alargar el plazo'],
  [M, 'new.sin_fecha_hasta := null;', '', 'ya no borra el plazo'],
  [M, ' and l.sin_fecha_hasta is null and b.status', ' and b.status', 'el plazo se reinicia'],
  [M, 'if not new.no_vence then perform licencias_dar_plazo(new.key); end if;', '', 'ya no da el plazo'],
  [M, 'if licencias_dar_plazo() > 0 then', 'if false then', 'se queda sin su plazo'],
  [M, 'create trigger licenses_vencimiento_fecha before insert or update on licenses', 'create trigger licenses_vencimiento_fecha before update of number on licenses', 'falta un disparador'],
  [M9, 'al.license_id is not null or k.no_vence or l.sin_fecha_hasta >= fecha_en_ciudad(l.city_id, p_at))', 'true)', 'sin fecha para siempre'],
  [M, 'al.expires_on is not null or k.no_vence))', 'al.expires_on is not null or k.no_vence or l.sin_fecha_hasta is not null))', 'acepta una que no tiene fecha'],
  [A + 'acciones-colas.ts', 'if (accion === "valid" && !l.no_vence && !vence && l.sin_fecha) return', 'if (false) return', 'la cola da por buena'],
  [A + 'acciones-negocios.ts', 'if (accion === "valid" && l.pide && !hasta) return', 'if (false) return', 'la ficha 360 da por buena'],
  [L + 'licencias-comun.ts', ' and not licencia_vale(${l}.id))`', ')`', 'ya no sale de la fecha'],
  [AC, 'update licenses set fecha_dicha = $2::date, updated_at', 'update licenses set fecha_dicha = $2::date, expires_on = $2::date, updated_at', 'cambia algo más que su palabra'],
  [L + 'licencias.ts', '.rows.map(publica)', '.rows', 'la página pública lleva'],
  [L + 'licencias.ts', "'lic_fecha:' || e.id || ':' || e.plazo || ':' || e.marca", "'lic_fecha:' || e.id || ':' || e.plazo", 'una vez por umbral'],
  [AC, "issued_by = $3, expires_on = null, status = 'review', fecha_dicha = null", "issued_by = $3, expires_on = null, status = 'review', sin_fecha_hasta = current_date + 30, fecha_dicha = null", 'lo pone solo la base'],
  [A + 'acciones-permisos.ts', 'if (noVence && k.local) return', 'if (false) return', '«no vence» se cambia sin permiso'],
  [L + 'transporte.ts', 'licencia_con_fecha(l.id, ${momento})', 'licencia_vale(l.id, ${momento})', 'una salida nueva se abre sin'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${G} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
