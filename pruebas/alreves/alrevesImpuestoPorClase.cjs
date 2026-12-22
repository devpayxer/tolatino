// Prueba al revés del guardián impuestoPorClase (22 dic, C-b1: el impuesto por clase de artículo; migración 0572).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([impuestoPorClase]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'impuestoPorClase';
const M = 'packages/db/migrations/0572_impuesto_por_clase.sql', A = 'apps/web/app/admin/acciones-planes.ts', D = 'apps/web/lib/dinero-comun.ts', MN = 'apps/web/lib/menu.ts';
const casos = [
  // Otro archivo lee la tabla, elige la tasa por la clase o convierte una nula en 0.
  [G, MN, 'import "server-only";', 'import "server-only";\nexport const otra = "select rate_pct from tax_class_rules where state = $1";'],
  [G, MN, 'import "server-only";', 'import "server-only";\nexport const otra = (i: { tax_class: string }) => (i.tax_class === "ropa" ? 0 : 6);'],
  [G, MN, 'import "server-only";', 'import "server-only";\nexport const otra = "select case i.tax_class when \'ropa\' then 0 else 6 end from items i";'],
  [G, MN, 'import "server-only";', 'import "server-only";\nexport const otra = "select coalesce(tasa_articulo_o_nula(i.id, $1), 0) from items i";'],
  [G, MN, 'import "server-only";', 'import "server-only";\nexport const otra = "select tasa_articulo_o_nula(i.id, $1) as tax from items i", cero = (x: { tax: number | null }) => x.tax ?? 0;'],
  [G, A, '/* Ingresos · Exportar CSV', 'export const borrar = "delete from tax_class_rules where id = $1";\n/* Ingresos · Exportar CSV'],
  // La función: el orden, lo que aún no empieza, la plantilla en duda, un valor supuesto, el error.
  [G, M, 'where r.city_id = c.id and r.tax_class = e.clase', 'where r.state = c.state and r.city_id is null and r.tax_class = e.clase'],
  [G, M, 'where r.state = c.state and r.tax_class = e.clase and r.effective_from <= now()', 'where r.state = c.state and r.tax_class = e.clase'],
  [G, M, "      when e.clase is null and p.module in ('menu', 'shop') then null\n", ''],
  [G, M, 'coalesce(i.tax_class, p.tax_class) as clase', 'i.tax_class as clase'],
  [G, M, 'where r.state = c.state and r.tax_class = e.clase and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1))', 'where r.state = c.state and r.tax_class = e.clase and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1), 6)'],
  [G, M, "if t is null then raise exception 'tasa_articulo: sin tasa de impuesto para el artículo % en la ciudad %', p_item, p_city using hint = 'sin_tasa'; end if;", 'if t is null then t := 0; end if;'],
  // La tabla y la línea.
  [G, M, 'create trigger tax_class_rules_no_cambia before update or delete on', 'create trigger tax_class_rules_no_cambia before update on'],
  [G, M, 'numeric(6, 3) not null', 'numeric(5, 2) not null'],
  [G, M, 'check (num_nonnulls(state, city_id) = 1)', 'check (num_nonnulls(state, city_id) >= 1)'],
  [G, M, 'and tax_pct = round(tax_pct, 3))', ')'],
  [G, M, 'select tolatino_privilegios();', 'create view otra_tasa as select rate_pct from tax_class_rules;\nselect tolatino_privilegios();'],
  // Programar: sin permiso, un estado desde una ciudad, otra ciudad, sin motivo, sin auditoría, sin tope.
  [G, A, 'if (s.ciudadesRol.length && estado) return', 'if (false) return'],
  [G, A, '!s.ciudadesRol.includes(ciudad!)) return', 'false) return'],
  [G, A, 'mil === null || mil > 20_000', 'mil === null'],
  [G, A, 'await auditar(c, { actor: s.id, action: "plan.impuesto_clase_programar"', 'if (0) await auditar(db(), { actor: s.id, action: "plan.impuesto_clase_programar"'],
  // La cuenta entera: una nula como 0.
  [G, D, 'return e === null ? null : redondearImpuesto(e);', 'return redondearImpuesto(e ?? 0);'],
  [G, D, 'return m === null || ', 'return '],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
