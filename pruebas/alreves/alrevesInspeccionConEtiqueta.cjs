// Prueba al revés de inspeccionConEtiqueta (24 dic; guardianes/fragmentos/inspeccion-con-etiqueta.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/inspeccion-estado.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'inspeccionConEtiqueta', M = 'packages/db/migrations/0792_inspeccion_con_etiqueta.sql', PN = 'apps/web/lib/permisos-negocio.ts', AO = 'apps/web/app/panel/acciones-oficios.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [M, "('inspeccion_estado', 'US', 'inspector_estatal')", "('inspeccion_estado', 'PA', 'inspector_estatal')", 'en todo estado sin comprobar'],
  [M, " and not (kind = 'inspeccion_sin_programa' and scope = 'US')", '', 'estado por estado y solo de este permiso'],
  [M, '    new.template_id := v_tpl;\n', '', 'se liga a su sugerido'],
  [M, "raise exception 'La inspección del estado va como un servicio aparte, no como extra.' using errcode = 'check_violation', hint = 'inspeccion_aparte';", 'null;', 'ni un extra ni otro servicio'],
  [AO, 'if (z.es && tpl && !z.suya) return no(', 'if (false) return no(', 'se dice por qué no se vuelve'],
  [M, 'elsif b.etiqueta and coalesce(b.declara, true) then', 'elsif b.etiqueta or b.declara then', 'solo con la etiqueta verificada'],
  [M, ' for no key update of x;', ';', 'se bloquea el negocio'],
  [M, 'create trigger inspeccion_negocio after update on businesses', 'create trigger inspeccion_negocio after insert on businesses', 'falta el disparador inspeccion_negocio'],
  [M, 'create trigger inspeccion_otro_estado before update of city_id on businesses', 'create trigger inspeccion_otro_estado before insert on businesses', 'falta el disparador inspeccion_otro_estado'],
  [M, 'create trigger inspeccion_regla after insert or update', 'create trigger inspeccion_regla after insert', 'falta el disparador inspeccion_regla'],
  [M, "new.status in (old.status, 'not_found') then", "new.status in (old.status, 'not_found', 'valid') then", 'la app no puede dar por buena'],
  [PN, 'if (!k || k.alcohol || esInspeccion(kind)) return null;', 'if (!k || k.alcohol) return null;', 'no se manda como las demás'],
  ['apps/web/app/admin/acciones-colas.ts', 'if (esInspeccion(l.kind) && accion !== "not_found") return', 'if (false) return', 'en Colas no se da por buena'],
  ['apps/web/app/admin/acciones-negocios.ts', 'if (esInspeccion(l.kind)) return', 'if (false) return', 'es «Lo que declara»'],
  ['apps/web/app/admin/acciones-permisos.ts', 'if ((clase === CLASE_INSPECCION) !== esInspeccion(kind)) return', 'if (false) return', 'solo se cumple con lo suyo'],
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
