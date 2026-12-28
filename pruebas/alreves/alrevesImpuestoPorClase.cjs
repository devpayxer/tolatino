// Prueba al revés del guardián impuestoPorClase (22 dic, C-b1: el impuesto por clase de artículo; migración 0572).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([impuestoPorClase]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'impuestoPorClase';
const M = 'packages/db/migrations/0572_impuesto_por_clase.sql', E = 'packages/db/migrations/0782_estado_del_negocio.sql', A = 'apps/web/app/admin/acciones-planes.ts', D = 'apps/web/lib/dinero-comun.ts', MN = 'apps/web/lib/menu.ts';
const casos = [
  // Otro archivo lee la tabla, elige la tasa por la clase o convierte una nula en 0.
  [G, MN, 'import "server-only";', 'import "server-only";\nexport const otra = "select rate_pct from tax_class_rules where state = $1";'],
  [G, MN, 'import "server-only";', 'import "server-only";\nexport const otra = (i: { tax_class: string }) => (i.tax_class === "ropa" ? 0 : 6);'],
  [G, MN, 'import "server-only";', 'import "server-only";\nexport const otra = "select case i.tax_class when \'ropa\' then 0 else 6 end from items i";'],
  [G, MN, 'import "server-only";', 'import "server-only";\nexport const otra = "select coalesce(tasa_articulo_o_nula(i.id, $1), 0) from items i";'],
  [G, MN, 'import "server-only";', 'import "server-only";\nexport const otra = "select tasa_articulo_o_nula(i.id, $1) as tax from items i", cero = (x: { tax: number | null }) => x.tax ?? 0;'],
  [G, A, '/* Ingresos · Exportar CSV', 'export const borrar = "delete from tax_class_rules where id = $1";\n/* Ingresos · Exportar CSV'],
  // La función: el orden, lo que aún no empieza, la plantilla en duda, un valor supuesto, el error.
  [G, E, 'where v.st = c.state and r.city_id = c.id and r.tax_class = e.clase', 'where r.state = c.state and r.city_id is null and r.tax_class = e.clase'],
  // 0782 · Manda el estado del negocio: sin él, un negocio de otro estado cobraría la tasa de la ciudad; lo que no tiene clase, igual; y el destino de un envío es el de su ciudad.
  [G, E, 'where v.st = c.state and r.city_id = c.id', 'where r.city_id = c.id'],
  [G, E, 'where r.state = v.st and', 'where r.state = c.state and'],
  [G, E, 'when v.st = c.state then round(c.tax_rate * 100, 3) end', 'else round(c.tax_rate * 100, 3) end'],
  [G, E, 'case when p_city = b.city_id then coalesce(b.state, c.state) else c.state end as st', 'coalesce(b.state, c.state) as st'],
  [G, E, 'where r.state = v.st and r.tax_class = e.clase and r.effective_from <= now()', 'where r.state = v.st and r.tax_class = e.clase'],
  [G, E, "      when e.clase is null and p.module in ('menu', 'shop') then null\n", ''],
  [G, E, 'coalesce(i.tax_class, p.tax_class) as clase', 'i.tax_class as clase'],
  [G, E, 'where r.state = v.st and r.tax_class = e.clase and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1))', 'where r.state = v.st and r.tax_class = e.clase and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1), 6)'],
  [G, M, "if t is null then raise exception 'tasa_articulo: sin tasa de impuesto para el artículo % en la ciudad %', p_item, p_city using hint = 'sin_tasa'; end if;", 'if t is null then t := 0; end if;'],
  // La tabla.
  [G, M, 'create trigger tax_class_rules_no_cambia before update or delete on', 'create trigger tax_class_rules_no_cambia before update on'],
  [G, M, 'numeric(6, 3) not null', 'numeric(5, 2) not null'],
  [G, M, 'check (num_nonnulls(state, city_id) = 1)', 'check (num_nonnulls(state, city_id) >= 1)'],
  [G, M, 'select tolatino_privilegios();', 'create view otra_tasa as select rate_pct from tax_class_rules;\nselect tolatino_privilegios();'],
  // Programar: sin permiso, un estado desde una ciudad, otra ciudad, sin motivo, sin auditoría, sin tope.
  [G, A, 'if (s.ciudadesRol.length && estado) return', 'if (false) return'],
  [G, A, '!s.ciudadesRol.includes(ciudad!)) return', 'false) return'],
  [G, A, 'mil === null || mil > 20_000', 'mil === null'],
  [G, A, 'await auditar(c, { actor: s.id, action: "plan.impuesto_clase_programar"', 'if (0) await auditar(db(), { actor: s.id, action: "plan.impuesto_clase_programar"'],
  // La cuenta entera: una nula como 0.
  [G, D, 'return e === null ? null : redondearImpuesto(e);', 'return redondearImpuesto(e ?? 0);'],
  [G, D, 'return m === null || ', 'return '],
  // La tasa de la línea, el rechazo sin tasa en cada canal, lo visto en Mercado, las pantallas y el panel (porción C, cobro).
  [G, "apps/web/lib/pedir.ts", "tasa_de_linea(l)::float as tax", "l.tax_pct::float as tax"],
  [G, "apps/web/lib/pedir.ts", "round($7::numeric, 2), $7::numeric, $8::jsonb", "round($7::numeric, 2), null, $8::jsonb"],
  [G, "apps/web/lib/mercado.ts", "line_total_cents, tax_pct, tax_pct_exact, options, weight_est, instructions) values ($1, $2, $3::jsonb, $4, $5, $6, round($7::numeric, 2), $7::numeric, $8::jsonb, $9, $10)", "line_total_cents, tax_pct, options, weight_est, instructions) values ($1, $2, $3::jsonb, $4, $5, $6, $7, $8::jsonb, $9, $10)"],
  [G, "apps/web/lib/apartados.ts", "l.line_total_cents * tasa_de_linea(l) / 100", "l.line_total_cents * l.tax_pct_exact / 100"],
  [G, "packages/db/migrations/0585_tasa_de_la_linea.sql", "coalesce(l.tax_pct_exact, l.tax_pct)", "l.tax_pct"],
  [G, "packages/db/migrations/0585_tasa_de_la_linea.sql", "tax_pct = round(tax_pct_exact, 2)", "true"],
  [G, "apps/web/lib/dinero-comun.ts", "export const redondearImpuesto", "export const impuestoDe = (c: number, p: number) => Math.round((c * (p || 0)) / 100);\nexport const redondearImpuesto"],
  [G, "apps/web/lib/pedir.ts", " || i.tax === null", ""],
  [G, "apps/web/lib/pedir.ts", "if (fila.tax === null) {", "if (false) {"],
  [G, "apps/web/lib/mercado.ts", "puede: x.puede && x.tax !== null &&", "puede: x.puede &&"],
  [G, "apps/web/lib/mercado.ts", "if (it.tax === null) {", "if (false) {"],
  [G, "apps/web/lib/mercado.ts", "const vio = montoVisto({ total: V.total, deposito: V.retener }", "const vio = montoVisto({ total: est, deposito: retener }"],
  [G, "apps/web/lib/mercado.ts", "...(conTarjeta ? { deposito: retener } : {}) }", "}"],
  [G, "apps/web/lib/mercado.ts", "      await marcar();\n", "      await marcar(); await c.query(`update operation_lines set status = 'out' where id = $1::bigint`, [linea]);\n"],
  [G, "apps/web/lib/mercado.ts", "if (s.tax === null) return no(", "if (false) return no("],
  [G, "apps/web/lib/apartados.ts", "if (sin) return { ok: false, msg: sinTasa(sin.n) };", ""],
  [G, "apps/web/lib/apartados.ts", "if (x === null) throw new SinTasa();", ""],
  [G, "apps/web/lib/apartados-encargo.ts", "if (sin) { const t = sinTasa(sin.n); return", "if (!sin) { const t = sinTasa({ es: \"\" }); return"],
  [G, "apps/web/app/(app)/n/[id]/MenuCliente.tsx", "if (it.tax === null) { sin ??= it; continue; }", "if (it.tax === null) continue;"],
  [G, "apps/web/app/(app)/n/[id]/MenuCliente.tsx", "taxAlc = impuestoDeGrupo(A) ?? 0", "taxAlc = Math.round(A.reduce((a, x) => a + (x.c * x.pct) / 100, 0))"],
  [G, "apps/web/app/(app)/n/[id]/pagar/Pagar.tsx", "cuponPago(biz, cupIn, C.subCupon)", "cuponPago(biz, cupIn, C.sub)"],
  [G, "apps/web/app/(app)/n/[id]/mercado/PedidoMercado.tsx", "visto: { envio, total, retener },", ""],
  [G, "apps/web/app/panel/Menu.tsx", "  } else out.push({ type: \"chips\", k: E2(\"IMPUESTO\", \"TAX\")", "  }\n  out.push({ type: \"chips\", k: E2(\"IMPUESTO\", \"TAX\")"],
  [G, "apps/web/app/panel/Menu.tsx", "`Con impuesto · ${pct(M.tasaCiudad)}`, `Taxed", "`6 % · comida preparada`, `Taxed"],
  [G, "apps/web/app/panel/acciones-menu.ts", "if (clase === null && !tienda && !prev?.tpl", "if (false && !tienda && !prev?.tpl"],
  // C-10 · semana_tasa solo vale con su forma exacta (ciudad y después estado).
  [G, 'packages/db/migrations/1432_comida_por_semana.sql', "r where v.st = c.state and r.city_id = c.id and r.tax_class = p.tax_class", "r where r.city_id = c.id and r.tax_class = p.tax_class"],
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
