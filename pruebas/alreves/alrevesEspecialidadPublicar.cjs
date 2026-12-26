// Prueba al revés de especialidadAntesDePublicar (24 dic, Seguridad · S-91): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda
// limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/especialidad-publicar.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'especialidadAntesDePublicar', W = 'apps/web/', M = 'packages/db/migrations/1263_especialidad_de_cada_servicio.sql', L = W + 'lib/especialidad-servicio.ts',
  AS = W + 'app/panel/acciones-servicios.ts', AO = W + 'app/panel/acciones-oficios.ts', AC = W + 'lib/onb/alta-catalogo.ts', AA = W + 'lib/onb/alta-auto.ts', VP = W + 'lib/visible-publico.ts';
// [archivo, texto, defecto, mensaje que tiene que salir]
const casos = [
  [M, 'p_subcategory is null or p_subcategory <> all (p_subs)', 'p_subcategory is null', 'servicio_sin_especialidad ya no es'],
  [M, "(tg_op = 'INSERT' or not old.sell or old.removed_at is not null)", "tg_op = 'INSERT'", 'se publica sin su especialidad'],
  [M, 'then new.sell := false; end if;', 'then null; end if;', 'se publica sin su especialidad'],
  [M, "  if (tg_op = 'INSERT' or new.subcategory_id is null or new.subcategory_id is not distinct from old.subcategory_id) and especialidad_se_cambia(new.business_id, new.template_id, new.subcategory_id, new.created_at) then\n", "  if current_user = 'tolatino_app' then return new; end if;\n  if (tg_op = 'INSERT' or new.subcategory_id is null or new.subcategory_id is not distinct from old.subcategory_id) and especialidad_se_cambia(new.business_id, new.template_id, new.subcategory_id, new.created_at) then\n", 'exime a alguien más'],
  [M, 'before insert or update of sell, removed_at,', 'before insert or update of removed_at,', 'no corre en todo lo que publica'],
  [M, 'then perform especialidad_marcar(new.id); end if;', 'then null; end if;', 'no empieza el plazo'],
  [M, 'case when f.falta then coalesce(i.falta_especialidad_at, now()) else', 'case when f.falta then now() else', 'el plazo se reinicia'],
  [M, "if (tg_op = 'INSERT' or new.subcategory_id is null or new.subcategory_id is not distinct from old.subcategory_id) and especialidad_se_cambia(new.business_id, new.template_id, new.subcategory_id, new.created_at) then", 'if true then', 'se cambia por otra sin cumplir'],
  [M, '\n     and especialidad_se_cambia(p_business, p_template, p_antes, p_creado)', '', 'se cambia por otra sin cumplir'],
  [M, 'p_antes <> all (subcategorias_en_permiso()) or articulo_permitido(', 'p_antes <> all (subcategorias_en_permiso()) or true or articulo_permitido(', 'se cambia por otra sin cumplir'],
  [L, 'if (!x.cambia) return x.revision ? FIJA_REVISION : FIJA;', '', 'escoger acepta'],
  [M, " and exists (select 1 from business_members d where d.business_id = m.id and d.status = 'active' and d.kind = 'owner')", '', 'negocio sin dueño'],
  [W + 'app/panel/Especialidad.tsx', 'if (sale && !o.vale)', 'if (false)', 'sin decirlo antes'],
  [M, "cfg_int('especialidad_plazo_dias')", '30', 'no sale de Configuración'],
  [M, 'else coalesce(now() >= especialidad_vence(i.falta_especialidad_at), false) end', 'else false end', 'ya no vence'],
  ['packages/db/migrations/1388_novedad_con_todas_sus_reglas.sql', '     and especialidad_a_tiempo(p_item)\n', '', 'la oferta de un servicio sale'], // la 1388 la vuelve a escribir entera
  [M, ' and not especialidad_por_escoger(old.business_id, old.template_id, old.subcategory_id, new.subcategory_id, old.created_at)', ' and false', 'cambia de especialidad aunque'],
  [VP, '=>\n  `(not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((', '=>\n  `(((', 'no pregunta por la especialidad pendiente'],
  [AS, 'if (visible && (await faltaEscoger(c, a.negocio.id, itemId))) return', 'if (false) return', 'no dice que falta su especialidad'],
  [AO, '(await faltaEscoger(c, a.negocio.id, idG))', 'false', 'no dice que falta su especialidad'],
  [AC, 'sub: f.sinSub ? null : f.sub,', 'sub: f.sub,', 'sin preguntarle'],
  [AA, 'filas.push({ sinSub, sub: conPerfil', 'filas.push({ sub: conPerfil', 'sin preguntarle'],
  [M, "(tg_op = 'INSERT' or new.subcategory_id is null or new.subcategory_id is not distinct from old.subcategory_id) and ", '', 'se cambia por otra sin cumplir'],
  [L, 'and i.business_id = $2 and not i.sell', 'and $2 = $2 and not i.sell', 'de otro negocio'],
  [L, 'if (!x.tiene) return', 'if (false) return', 'escoger acepta'],
  [L, 'if (!(await sinAbogado([sub], c)).length) return', 'if (false) return', 'escoger acepta'],
  [W + 'lib/noche.ts', null, '\nexport const alreves = `update items set falta_especialidad = false`;\n', 'la app mueve el plazo'],
  [L, 'await db().query(`update items set falta_especialidad_aviso_at = now()', 'await db().query(`update items set updated_at = now()', 'más de una vez'],
  [W + 'lib/noche.ts', null, '\nexport const alreves = `insert into items (business_id) values ($1)`;\n', 'anótalo en CREAN'],
  [W + 'lib/noche.ts', null, '\nexport const alreves = `update items set falta_especialidad_at = now()`;\n', 'la app mueve el plazo'],
];
// Una migración posterior que la pisa sin la condición: el guardián mira la última definición, no la 1263.
const DESPUES = 'packages/db/migrations/9999_alreves_especialidad.sql', FN = (n, a, r, l) => `create or replace function ${n}(${a}) returns ${r} language ${l} stable as $$ select true $$;\n`;
casos.push([DESPUES, null, FN('novedad_permitida', 'p_item bigint', 'boolean', 'sql'), 'la oferta de un servicio sale'], [DESPUES, null, FN('perfil_fuerza', 'bid text', 'smallint', 'sql'), 'la fuerza del perfil cuenta'],
  [DESPUES, null, 'drop trigger if exists items_origen_fijo on items;\ncreate trigger items_origen_fijo before update of template_id, subcategory_id on items for each row when (old.template_id is not null) execute function items_origen_fijo();\n', 'cambia de especialidad aunque']);
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), nace = f === DESPUES, orig = nace ? '' : fs.readFileSync(ruta, 'utf8'), n = a === null ? 1 : orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, a === null ? orig + b : orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { if (nace) fs.unlinkSync(ruta); else fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
