// 22 dic (CA-7a, porción C, C-b1; plan docs/diseno/plan/ca7a-c.md, reglas 10 a 15) · Guardián impuestoPorClase: el impuesto por clase de artículo (dinero: CE, nace con su
// «al revés»). Reglas:
//   - La tasa la da la base: solo tasa_articulo_o_nula lee tax_class_rules para calcular. En el código la nombran dos archivos: admin-impuestos.ts (la lista del Super Admin)
//     y acciones-planes.ts (programar una regla). Nadie más la lee ni elige una tasa mirando la clase.
//   - Una tasa nula nunca se convierte en 0 (ni en otra): ni en SQL (coalesce) ni en el código (??, ||), ni en la cuenta entera de dinero-comun.ts.
//   - tasa_articulo da error (P0001, hint sin_tasa) donde la otra da nula; la regla de la ciudad va antes que la del estado, solo cuenta la que ya empezó, y un plato o
//     producto de plantilla sin clase no tiene tasa.
//   - tax_class_rules solo inserta; programarla pide permiso, motivo y auditoría en la misma transacción, y la de un estado, todas las ciudades.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesImpuestoPorClase.cjs.
const G = "impuestoPorClase";
export const NOMBRE = G;

export function impuestoPorClase({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent, codigo }) {
  const DM = "packages/db/migrations", M = `${DM}/0572_impuesto_por_clase.sql`, L = "apps/web/lib/admin-impuestos.ts", A = "apps/web/app/admin/acciones-planes.ts", D = "apps/web/lib/dinero-comun.ts";
  for (const f of [M, L, A, D]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del impuesto por clase");
  const no = (f, m, n = 0) => falla(G, f, n, m);
  const linea = (s, i) => s.slice(0, i).split("\n").length;
  // «coalesce(tasa_articulo(…», «(select tasa_articulo(…» dentro de un coalesce, y lo leído de ella con ?? o ||.
  const NULA_A_CERO = /coalesce\s*\(\s*(?:\(\s*select\s+)?tasa_articulo(?:_o_nula)?\s*\(/i;

  // (1) El código: quién nombra la tabla, quién elige una tasa por la clase y quién convierte una nula.
  for (const f of codigo) {
    if (!/^(apps|services|scripts|packages)\/.*\.(tsx?|jsx?|mjs|cjs)$/.test(f)) continue;
    const crudo = readFileSync(f, "utf8");
    if (!/tax_class|tasa_articulo/.test(crudo)) continue;
    const s = sinComent(f);
    if (/\btax_class_rules\b/.test(s) && f !== L && f !== A) no(f, "tax_class_rules la lee solo la base (tasa_articulo); en el código, solo la lista y la acción del Super Admin");
    const q = /\b(?:update|delete\s+from|truncate(?:\s+table)?)\s+tax_class_rules\b/i.exec(s);
    if (q) no(f, "tax_class_rules es solo de inserción: un cambio es una regla nueva desde una fecha", linea(s, q.index));
    const n = NULA_A_CERO.exec(s);
    if (n) no(f, "una tasa nula es «sin tasa», no 0: no se envuelve en coalesce", linea(s, n.index));
    if (/tasa_articulo_o_nula/.test(s)) { const z = /\b(?:tax|tasa)\w*\s*(?:\?\?|\|\|)\s*\d/i.exec(s); if (z) no(f, "una tasa nula es «sin tasa», no 0: no se le pone un valor con ?? ni ||", linea(s, z.index)); }
    const t = /\btax_?class\b[^\n;]{0,40}?={2,3}\s*["'`]\w+["'`]\s*\?\s*[\d.]+|case\s+(?:\w+\.)?tax_class\s+when\s+'\w+'\s+then\s+[\d.]+|(?:\w+\.)?tax_class\s*=\s*'\w+'\s+then\s+[\d.]+/i.exec(s);
    if (t) no(f, "una tasa elegida por la clase del artículo: la da tasa_articulo", linea(s, t.index));
  }

  // (2) La base: en las migraciones y la semilla, solo tasa_articulo_o_nula lee la tabla.
  for (const f of [...readdirSync(DM).filter((x) => x.endsWith(".sql")).map((x) => `${DM}/${x}`), ...codigo.filter((x) => /^infra\/.*\.sql$/.test(x))]) {
    const t = readFileSync(f, "utf8").replace(/--[^\n]*/g, "");
    if (NULA_A_CERO.test(t)) no(f, "una tasa nula es «sin tasa», no 0: no se envuelve en coalesce");
    if (!/tax_class_rules/.test(t)) continue;
    const fuera = t.replace(/create or replace function tasa_articulo_o_nula\([\s\S]*?\$\$[\s\S]*?\$\$/g, "");
    if (/\b(?:from|join)\s+tax_class_rules\b/i.test(fuera)) no(f, "tax_class_rules la lee solo tasa_articulo_o_nula");
    if (/\b(?:update|delete\s+from|truncate(?:\s+table)?)\s+tax_class_rules\b|disable trigger/i.test(fuera)) no(f, "tax_class_rules es solo de inserción");
  }
  const o = ultimaFn("tasa_articulo_o_nula").replace(/\s+/g, " "), ta = ultimaFn("tasa_articulo").replace(/\s+/g, " ");
  const ciu = o.indexOf("where r.city_id = c.id and r.tax_class = e.clase and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1"), est = o.indexOf("where r.state = c.state and r.tax_class = e.clase and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1");
  if (ciu < 0 || est < 0 || ciu > est) no(M, "tasa_articulo_o_nula: primero la regla vigente de la ciudad y después la de su estado (la última que ya empezó)");
  if (!/when e\.clase is null and p\.module in \('menu', 'shop'\) then null when e\.clase is null then/.test(o) || !/coalesce\(i\.tax_class, p\.tax_class\) as clase/.test(o)) no(M, "tasa_articulo_o_nula: un plato o producto de plantilla sin clase (la suya o la de su plantilla) no tiene tasa");
  if (!/order by r\.effective_from desc, r\.id desc limit 1\)\) end/.test(o)) no(M, "tasa_articulo_o_nula: sin regla de la ciudad ni del estado el resultado es nulo, nunca un valor supuesto");
  if (!/t numeric := tasa_articulo_o_nula\(p_item, p_city\)/.test(ta) || !/if t is null then raise exception [^;]*using hint = 'sin_tasa'; end if; return t;/.test(ta)) no(M, "tasa_articulo: donde la otra da nula, error con hint sin_tasa");
  const m = readFileSync(M, "utf8").replace(/--[^\n]*/g, "");
  if (!/create trigger tax_class_rules_no_cambia before update or delete on tax_class_rules for each row/.test(m)) no(M, "falta el disparador de solo inserción de tax_class_rules");
  if (!/rate_pct\s+numeric\(6, 3\) not null/.test(m) || !/num_nonnulls\(state, city_id\) = 1/.test(m)) no(M, "una regla lleva su tasa con tres decimales y un solo ámbito (estado o ciudad)");
  if (!/check \(tax_pct between 0 and 100 and tax_pct = round\(tax_pct, 3\)\)/.test(m)) no(M, "la línea guarda la tasa con hasta tres decimales, sin redondearla en silencio");

  // (3) Programar una regla.
  const a = readFileSync(A, "utf8"), fn = /export async function impuestoClaseProgramar[\s\S]*?\n\}/.exec(a)?.[0] ?? "";
  if (!fn) return no(A, "falta impuestoClaseProgramar (Planes › Impuestos)");
  if (!/if \(!s \|\| !s\.puede\("plan", "aprobar"\)\) return \{ ok: false/.test(fn)) no(A, "impuestoClaseProgramar sin el permiso plan:aprobar");
  if (!/if \(s\.ciudadesRol\.length && estado\) return \{ ok: false/.test(fn) || !/if \(s\.ciudadesRol\.length && !s\.ciudadesRol\.includes\(ciudad!\)\) return \{ ok: false/.test(fn)) no(A, "impuestoClaseProgramar: la de una ciudad, solo de su rol; la de un estado, solo con todas las ciudades");
  const tx = fn.indexOf("await tx(async (c) => {"), ins = fn.indexOf("insert into tax_class_rules"), au = fn.indexOf("await auditar(c, {");
  if (!/m\.length < 3/.test(fn) || tx < 0 || ins < tx || au < ins) no(A, "impuestoClaseProgramar sin motivo, o sin la auditoría en la misma transacción que la regla");
  if (!/mil === null \|\| mil > 20_000/.test(fn)) no(A, "impuestoClaseProgramar: la tasa se lee estricta (milesimasDeTexto), de 0 a 20 %");

  // (4) La cuenta entera.
  const d = sinComent(D), cuenta = d.slice(d.indexOf("export const tasaEnMilesimas"), d.indexOf("export const milesimasDeTexto"));
  if (!/if \(pct === null \|\| pct === undefined \|\| [^\n]*\) return null;/.test(cuenta) || !/return m === null \|\|[^\n]*\? null : centavos \* m;/.test(cuenta) || !/return e === null \? null : redondearImpuesto\(e\);/.test(cuenta) || /(?:\?\?|\|\|)\s*0\b/.test(cuenta)) no(D, "la cuenta del impuesto: sin tasa da null, nunca 0");
}
