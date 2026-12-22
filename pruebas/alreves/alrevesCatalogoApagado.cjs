// Prueba al revés de catalogoApagadoInvisible (22 dic, CA-7a, porción H; guardianes/fragmentos/catalogo-apagado-invisible.mjs): un defecto por regla; el guardián tiene
// que fallar con SU mensaje; se restaura y al final todo queda limpio. Un caso con texto original null crea el archivo (una migración nueva) y después lo quita.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'catalogoApagadoInvisible';
const M = 'packages/db/migrations/0528_plantillas_control.sql', NUEVA = 'packages/db/migrations/9999_alreves_apagado.sql', OF = 'apps/web/lib/oficios.ts', OP = 'apps/web/lib/oficios-publico.ts', CS = 'apps/web/lib/catalogo-sub.ts',
  AO = 'apps/web/app/panel/acciones-oficios.ts', AS = 'apps/web/app/admin/acciones-catalogo-sub.ts', BP = 'apps/web/lib/buscar-platos.ts';
const TX = (s) => `begin;\n${s}\ncommit;\n`, ENC = 'una migración enciende la experiencia', CHK = 'quita el check que mantiene apagado', MP = 'packages/db/migrations/0533_control_por_subcategoria.sql', DIS = 'falta el disparador service_templates_encender';
// [archivo, texto a cambiar (una vez) o null, por qué, qué defecto, mensaje que tiene que salir]
const casos = [
  [NUEVA, null, TX("update categories set catalog_on = true where id = 'NEG-HOGAR';"), 'una migración enciende Hogar', ENC],
  [NUEVA, null, TX('alter table categories alter column catalog_on set default true;'), 'las categorías nacen encendidas', ENC],
  [NUEVA, null, TX('update categories set catalog_on = not catalog_on;'), 'una migración les da la vuelta', ENC],
  [NUEVA, null, TX('alter table service_templates drop constraint service_templates_control_motivo;'), 'quitar un check del control', CHK],
  [NUEVA, null, TX('drop trigger service_templates_encender on service_templates;'), 'quitar el disparador del control', DIS],
  [NUEVA, null, TX('drop function service_templates_encender() cascade;'), 'quitar la función del disparador del control', DIS],
  [MP, "create trigger service_templates_encender before insert or update of status,", "create trigger service_templates_encender before insert or update of", 'quitar el check de la 0528 sin el disparador entero', CHK],
  [MP, "where r.license_class = new.license_need and r.status = 'on')) or", "where r.license_class = new.license_need)) or", 'encender con una regla apagada', DIS],
  [M, "$c$control = 'normal' or status = 'off'$c$", "$c$control in ('normal', 'permiso') or status = 'off'$c$", 'lo que pide permiso se puede encender', 'falta service_templates_control_apagado'],
  [AS, 'if (encender && x.control === "permiso" && !(', 'if (encender && x.control === "permiso" && false && !(', 'el Super Admin enciende lo que pide permiso sin regla', 'plantillaEstado enciende un sugerido'],
  [AS, 'if (encender && x.control === "abogado" && !s.puede("cat", "encender")) return', 'if (encender && x.control === "abogado" && !s.puede("cat", "editar")) return', 'lo de abogado lo enciende quien solo edita', 'plantillaEstado enciende un sugerido'],
  [CS, '.rows[0]?.on !== true) return new Map();', '.rows[0]?.on === undefined) return new Map();', 'los perfiles de una categoría apagada', 'perfilesEncendidosDe da perfiles'],
  [OF, 'const perfiles = await perfilesEncendidosDe(cat, V.map((v) => v.id));', 'const perfiles = await perfilesDe(V.map((v) => v.id));', 'el panel sugiere con la categoría apagada', 'el panel enseña los sugeridos'],
  [OP, 'on p.subcategory_id = s.id and k.catalog_on where', 'on p.subcategory_id = s.id where', 'la ficha enseña las especialidades', 'la ficha enseña las especialidades'],
  [AO, '      if (!(await perfilesEncendidosDe(cat, [t.sub], c)).size) return no(', '      if (false) return no(', 'ligar a un sugerido con la petición a mano', 'se liga a un sugerido de una categoría apagada'],
  [AO, 'const perfil = (await perfilesEncendidosDe(cat, [sub], c)).get(sub);', 'const perfil = (await perfilesDe([sub], c)).get(sub);', 'un perfil apagado limita las formas de cobrar', 'limita las formas de cobrar'],
  [BP, 'join n on n.id = i.business_id join categories ak on ak.id = n.cat and ak.catalog_on', 'join n on n.id = i.business_id', 'los alias cuentan con la categoría apagada', 'Buscar por alias va en tres sitios'],
  [BP, "              where i.search_doc @@ to_tsquery('simple', ${q}) and ${REGLA}\n             union all", "              left join service_templates al on al.id = i.template_id where (al.alias_doc @@ to_tsquery('simple', ${q}) or i.search_doc @@ to_tsquery('simple', ${q})) and ${REGLA}\n             union all", 'los alias en un «or»', 'nunca en un «or»'],
];
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
let bien = 0;
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = a === null ? null : fs.readFileSync(ruta, 'utf8');
  if (a !== null && orig.split(a).length !== 2) { console.log(`  ✗ «${que}»: el texto a cambiar aparece ${orig.split(a).length - 1} veces en ${f}`); continue; }
  let l; fs.writeFileSync(ruta, a === null ? b : orig.replace(a, () => b));
  try { l = correr(); } finally { if (a === null) fs.rmSync(ruta); else fs.writeFileSync(ruta, orig); }
  const suya = l.find((x) => x.includes(msg));
  if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${que}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
