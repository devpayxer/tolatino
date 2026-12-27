// Prueba al revés de inspeccionConEtiqueta (24 dic; guardianes/fragmentos/inspeccion-con-etiqueta.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/inspeccion-estado.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'inspeccionConEtiqueta', M = 'packages/db/migrations/0792_inspeccion_con_etiqueta.sql', PN = 'apps/web/lib/permisos-negocio.ts', AO = 'apps/web/app/panel/acciones-oficios.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const M2 = 'packages/db/migrations/0798_inspeccion_del_estado_del_negocio.sql';
const casos = [
  [M2, 'as declara, estado_negocio(x.id) as state', 'as declara, (select c.state from cities c where c.id = x.city_id) as state', 'la de la 0792 con el estado del negocio'],
  [M2, "elsif b.etiqueta and coalesce(b.declara, true) then", "elsif b.etiqueta then", 'la de la 0792 con el estado del negocio'],
  [M2, 'or estado_negocio(x.id) = new.scope', 'or false', 'los talleres cuyo estado es ese'],
  [M2, 'before update of city_id, state on businesses', 'before update of city_id on businesses', 'si la dirección pasa a otro estado'],
  [M, "hasta := case when est = 'valid' then (", "hasta := case when false then (", 'la fecha de volver a comprobarla'],
  [M, 'expires_on = hasta, recomprobar = hasta is not null, next_review = hasta where id', 'expires_on = expires_on where id', 'la fecha de volver a comprobarla'],
  ['apps/web/lib/licencias.ts', " and l.expires_on < fecha_en_ciudad(l.city_id, now()) - 1)", ')', 'la etiqueta con su fecha pasada se quita'],
  ['apps/web/app/admin/acciones-colas.ts', 'if (esInspeccion(l.kind) && q.business_id) await', 'if (false) await', 'la etiqueta también se quita'],
  [M, "('inspeccion_estado', 'US', 'inspector_estatal')", "('inspeccion_estado', 'NY', 'inspector_estatal')", 'en todo estado sin comprobar'],
  [M, " and not (kind = 'inspeccion_sin_programa' and scope = 'US')", '', 'estado por estado y solo de este permiso'],
  [M, '    new.template_id := v_tpl;\n', '', 'se liga a su sugerido'],
  [M, "raise exception 'La inspección del estado va como un servicio aparte, no como extra.' using errcode = 'check_violation', hint = 'inspeccion_aparte';", 'null;', 'ni un extra ni otro servicio'],
  [AO, 'if (z.es && tpl && !z.suya) return no(', 'if (false) return no(', 'se dice por qué no se vuelve'],
  [M, "  select coalesce(p_kind, '') = 'insp'\n", '  select false\n', 'cuenta el tipo «inspección»'],
  [M, 'if not inspeccion_en_servicio(new.svc_kind, new.name, new.svc_opts) then return new;', "if not es_inspeccion_estado(new.svc_kind, new.name->>'es', new.name->>'en') then return new;", 'cuenta el tipo «inspección»'],
  [M, "and i.template_id is null and i.removed_at is null and inspeccion_en_servicio(", "and false and inspeccion_en_servicio(", 'lo que ya estaba guardado'],
  [M, "and coalesce(b.pide <= coalesce(l.checked_at, '-infinity'), true) then return;", 'then return;', 'la devuelve a la cola'],
  [AO, "then jsonb_build_object('inspector_pide', now())", "then '{}'::jsonb", 'la devuelve a la cola'],
  [M, '  if sin_decir then', '  if false then', 'le llega al equipo'],
  ['apps/web/app/admin/acciones-colas.ts', 'if (q.queue !== "lic" || q.subject_kind !== "license") return', 'if (q.queue !== "lic") return', 'no se decide como una licencia'],
  ['apps/web/lib/licencias.ts', " and l.kind <> 'inspeccion_sin_programa'", '', 'la página pública de licencias'],
  [PN, 'suyo.has(clase) ? {} : { sinComprobar: true as const }', '{}', 'en todo estado sin comprobar'],
  [M, 'elsif b.etiqueta and coalesce(b.declara, true) then', 'elsif b.etiqueta or b.declara then', 'solo con la etiqueta verificada'],
  [M, "if l.kind = 'inspector_estatal' then update businesses", 'if false then update businesses', 'no la da por buena sola'],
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
