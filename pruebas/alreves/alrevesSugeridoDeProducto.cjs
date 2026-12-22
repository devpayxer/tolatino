// Prueba al revés de sugeridoDeProducto (22 dic, CA-7a, porción C, C-a; guardianes/fragmentos/sugerido-de-producto.mjs): un defecto por regla; el guardián tiene que
// fallar con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/sugerido-de-producto.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'sugeridoDeProducto', AC = 'apps/web/lib/onb/alta-catalogo.ts', AL = 'apps/web/app/panel/acciones-alcohol.ts', AM = 'apps/web/app/panel/acciones-menu.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [AC, "else t.alcohol_class is null and t.restricted is distinct from 'alcohol' end)", 'else true end)', 'sugiere alcohol o algo que está en espera'],
  [AC, "and t.hold_reason is null and", 'and', 'sugiere alcohol o algo que está en espera'],
  [AC, 'coalesce(r.edad, 0), coalesce(r.tienda, false), r.restr,', 'coalesce(r.edad, 0), false, r.restr,', 'no escribe la edad, la tienda'],
  [AC, "coalesce(r.ebt, false), '{}'::text[], r.label,", "coalesce(r.ebt, false), coalesce(r.tags, '{}'::text[]), r.label,", 'como si la hubiera declarado el negocio'],
  [AC, 't.ebt, t.opts,', 't.ebt, t.marks, t.opts,', 'como si la hubiera declarado el negocio'],
  [AC, "coalesce(r.unit, 'u'), r.sk, false,", "'u', r.sk, false,", 'a la venta o sin su unidad'],
  [AC, 'sk: t.sk, reglas: t.reglas }', 'sk: t.sk }', 'no lleva las reglas de su plantilla'],
  [AC, 'edad: 21, tienda: true, restr: "alcohol"', 'edad: 21, tienda: false, restr: "alcohol"', 'no nace 21+, solo en la tienda'],
  [AC, 'and (t.alcohol_class is not null) = $3::boolean', '', 'contesta por una bebida'],
  [AL, 'if (!(await licenciaAlcoholVigente(c, a.negocio.id))) return SIN_LICENCIA;\n    const r = await agregarSugerido', 'const r = await agregarSugerido', 'sin mirar la licencia vigente'],
  ['apps/web/app/panel/acciones-sugeridos.ts', 'mod, String(tpl ?? ""))', 'mod, String(tpl ?? ""), { ml: 750, abv: null })', 'puede crear alcohol'],
  [AM, 'const p = prev ? completar(entra, prev) : entra;', 'const p = entra;', 'un campo que no llega borra lo guardado'],
  [AM, 'undefined : prev?.t_restr === "tabaco" ? "tabaco" : ', 'undefined : ', 'quitarle la marca de tabaco'],
  [AM, 'let edad = tabaco ? 21 : ', 'let edad = ', 'un tabaco se guarda sin 21+'],
  [AM, 'edad = tabaco || Number(S?.edad)', 'edad = Number(S?.edad)', 'un producto de tabaco se guarda sin 21+'],
  [AM, 'edad = Math.max(edad, prev?.t_edad ?? 0);', '', 'baja la edad o la tienda'],
  [AM, 'const vende = tienda && !(prev?.alc && !sh) ? false : sell;', 'const vende = sell;', 'queda «se pide en línea»'],
  [AM, 'prev && prev.unit !== "lb" ? prev.unit : "u") : prev?.unit ?? "u";', '"u") : "u";', 'lo pasa a por unidad'],
  [AM, ' && !(await catalogoOn(c, a.negocio.category_id))) return no("Esa opción', ' && false) return no("Esa opción', 'con la categoría apagada'],
  ['packages/db/migrations/0574_unidad_en_la_linea.sql', 'before insert on operation_lines for each row', 'before update on operation_lines for each row', 'no guarda su unidad'],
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
