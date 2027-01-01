// 22 dic (CA-7a, porción C, C-b1; plan docs/diseno/plan/ca7a-c.md, reglas 10 a 15) · Guardián impuestoPorClase: el impuesto por clase de artículo (dinero: CE, nace con su
// «al revés»). Reglas:
//   - La tasa la da la base: solo tasa_articulo_o_nula lee tax_class_rules para calcular. En el código la nombran dos archivos: admin-impuestos.ts (la lista del Super Admin)
//     y acciones-planes.ts (programar una regla). Nadie más la lee ni elige una tasa mirando la clase.
//   - Una tasa nula nunca se convierte en 0 (ni en otra): ni en SQL (coalesce) ni en el código (??, ||), ni en la cuenta entera de dinero-comun.ts.
//   - tasa_articulo da error (P0001, hint sin_tasa) donde la otra da nula; la regla de la ciudad va antes que la del estado, solo cuenta la que ya empezó, y un plato o
//     producto de plantilla sin clase no tiene tasa.
//   - tax_class_rules solo inserta; programarla pide permiso, motivo y auditoría en la misma transacción, y la de un estado, todas las ciudades.
//   - La tasa con que se cobró una línea se lee por UN sitio, tasa_de_linea(l) (0585: la de tres decimales y, en lo de antes, la de dos): nadie calcula con l.tax_pct. Quien
//     escribe una línea con tasa escribe las dos columnas con el mismo dato; sin tasa, el insert falla (nunca 0).
//   - La cuenta del impuesto es la de dinero-comun.ts en el servidor y en las pantallas (impuestoDeLinea, impuestoDeGrupo): nadie la escribe a mano, y impuestoDe no vuelve.
//   - Un artículo sin tasa se rechaza en cada canal con su mensaje (comida, mercado, sustituto, apartado, encargo) y se ve sin botón de compra.
//   - Mercado compara lo que se vio con lo que se cobra ANTES de retener; un sustituto que no vale no deja la línea marcada.
//   - En el panel hay un solo selector de impuesto a la vez, y la tasa sale de la ciudad (ningún porcentaje escrito a mano).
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
  // 1431 · medida_tasa: lo mismo para un pastel a la medida, que no es un artículo del menú: su clase, la regla de su ciudad y después la de su estado. Con esa forma exacta.
  const MEDIDA = /create or replace function medida_tasa\(p_pastel bigint\) returns numeric language sql stable as \$\$\s+select case when p\.tax_class = 'exento' then 0::numeric else coalesce\(\s+\(select r\.rate_pct from tax_class_rules r where v\.st = c\.state and r\.city_id = c\.id and r\.tax_class = p\.tax_class and r\.effective_from <= now\(\) order by r\.effective_from desc, r\.id desc limit 1\),\s+\(select r\.rate_pct from tax_class_rules r where r\.state = v\.st and r\.tax_class = p\.tax_class and r\.effective_from <= now\(\) order by r\.effective_from desc, r\.id desc limit 1\)\) end\s+from medida_pasteles p join[^$]*\$\$/g;
  // 1432 · semana_tasa: igual, para un plan de comida por semana.
  const SEMANA = /create or replace function semana_tasa\(p_plan bigint\) returns numeric language sql stable as \$\$\s+select case when p\.tax_class = 'exento' then 0::numeric else coalesce\(\s+\(select r\.rate_pct from tax_class_rules r where v\.st = c\.state and r\.city_id = c\.id and r\.tax_class = p\.tax_class and r\.effective_from <= now\(\) order by r\.effective_from desc, r\.id desc limit 1\),\s+\(select r\.rate_pct from tax_class_rules r where r\.state = v\.st and r\.tax_class = p\.tax_class and r\.effective_from <= now\(\) order by r\.effective_from desc, r\.id desc limit 1\)\) end\s+from semana_planes p join[^$]*\$\$/g;
  // 1480 · catering_tasa: igual, para la comida preparada de un evento donde es el evento, solo en el estado del negocio.
  const CATERING = /create or replace function catering_tasa\(p_business text, p_estado text, p_ciudad text\) returns numeric language sql stable as \$\$\s+select case when p_estado = coalesce\(b\.state, c\.state\) then coalesce\(\s+\(select r\.rate_pct from tax_class_rules r join cities x on x\.id = r\.city_id where x\.state = p_estado and lower\(x\.name\) = lower\(btrim\(p_ciudad\)\) and r\.tax_class = 'comida_preparada' and r\.effective_from <= now\(\) order by r\.effective_from desc, r\.id desc limit 1\),\s+\(select r\.rate_pct from tax_class_rules r where r\.state = p_estado and r\.city_id is null and r\.tax_class = 'comida_preparada' and r\.effective_from <= now\(\) order by r\.effective_from desc, r\.id desc limit 1\)\) end\s+from businesses b join cities c on c\.id = b\.city_id where b\.id = p_business \$\$/g;
  for (const f of [...readdirSync(DM).filter((x) => x.endsWith(".sql")).map((x) => `${DM}/${x}`), ...codigo.filter((x) => /^infra\/.*\.sql$/.test(x))]) {
    const t = readFileSync(f, "utf8").replace(/--[^\n]*/g, "");
    if (NULA_A_CERO.test(t)) no(f, "una tasa nula es «sin tasa», no 0: no se envuelve en coalesce");
    if (!/tax_class_rules/.test(t)) continue;
    const fuera = t.replace(/create or replace function tasa_articulo_o_nula\([\s\S]*?\$\$[\s\S]*?\$\$/g, "").replace(MEDIDA, "").replace(SEMANA, "").replace(CATERING, "");
    if (/\b(?:from|join)\s+tax_class_rules\b/i.test(fuera)) no(f, "tax_class_rules la lee solo tasa_articulo_o_nula");
    if (/\b(?:update|delete\s+from|truncate(?:\s+table)?)\s+tax_class_rules\b|disable trigger/i.test(fuera)) no(f, "tax_class_rules es solo de inserción");
  }
  const o = ultimaFn("tasa_articulo_o_nula").replace(/\s+/g, " "), ta = ultimaFn("tasa_articulo").replace(/\s+/g, " ");
  const ciu = o.indexOf("where v.st = c.state and r.city_id = c.id and r.tax_class = e.clase and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1"), est = o.indexOf("where r.state = v.st and r.tax_class = e.clase and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1");
  if (ciu < 0 || est < 0 || ciu > est) no(M, "tasa_articulo_o_nula: primero la regla vigente de la ciudad y después la de su estado (la última que ya empezó)");
  if (!/when e\.clase is null and p\.module in \('menu', 'shop'\) then null when e\.clase is null then/.test(o) || !/coalesce\(i\.tax_class, p\.tax_class\) as clase/.test(o)) no(M, "tasa_articulo_o_nula: un plato o producto de plantilla sin clase (la suya o la de su plantilla) no tiene tasa");
  // 0782 · Qué estado manda: en la ciudad del negocio, el del negocio; en la del destino de un envío, el de esa ciudad. Lo que no tiene clase, tampoco con el de otro estado.
  if (!o.includes("(select case when p_city = b.city_id then coalesce(b.state, c.state) else c.state end as st) v") || !o.includes("when i.tax_pct = 0 then 0::numeric when v.st = c.state then round(c.tax_rate * 100, 3) end")) no(M, "tasa_articulo_o_nula: manda el estado del negocio en su ciudad y el de la ciudad en la del destino; nunca la tasa de otro estado");
  if (!/order by r\.effective_from desc, r\.id desc limit 1\)\) end/.test(o)) no(M, "tasa_articulo_o_nula: sin regla de la ciudad ni del estado el resultado es nulo, nunca un valor supuesto");
  if (!/t numeric := tasa_articulo_o_nula\(p_item, p_city\)/.test(ta) || !/if t is null then raise exception [^;]*using hint = 'sin_tasa'; end if; return t;/.test(ta)) no(M, "tasa_articulo: donde la otra da nula, error con hint sin_tasa");
  const m = readFileSync(M, "utf8").replace(/--[^\n]*/g, "");
  if (!/create trigger tax_class_rules_no_cambia before update or delete on tax_class_rules for each row/.test(m)) no(M, "falta el disparador de solo inserción de tax_class_rules");
  if (!/rate_pct\s+numeric\(6, 3\) not null/.test(m) || !/num_nonnulls\(state, city_id\) = 1/.test(m)) no(M, "una regla lleva su tasa con tres decimales y un solo ámbito (estado o ciudad)");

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

  // (5) La tasa de la línea ya cobrada.
  const TL = `${DM}/0585_tasa_de_la_linea.sql`, tl = existsSync(TL) ? readFileSync(TL, "utf8").replace(/--[^\n]*/g, "") : "";
  if (!/select coalesce\(l\.tax_pct_exact, l\.tax_pct\)/.test(ultimaFn("tasa_de_linea").replace(/\s+/g, " "))) no(TL, "tasa_de_linea: la de tres decimales y, si la línea es de antes, la de dos");
  if (!/tax_pct = round\(tax_pct_exact, 2\)/.test(tl) || !/tax_pct_exact = round\(tax_pct_exact, 3\)/.test(tl)) no(TL, "las dos tasas de una línea son la misma (la base lo revisa)");
  const MANO = /(?:\btax|\.tax|\bpct)\)?\s*\/\s*100\b|\*\s*0\.06\b/;
  const CUENTAS = ["pedir", "mercado", "apartados", "apartados-encargo", "alcohol-entrega", "cupon-seguidores", "mayoreo", "mayoreo-comun"].map((x) => `apps/web/lib/${x}.ts`).concat(["MenuCliente", "pagar/Pagar", "mercado/PedidoMercado", "mercado/PedidoMayoreo"].map((x) => `apps/web/app/(app)/n/[id]/${x}.tsx`));
  for (const f of codigo) {
    if (!/^(apps|services|scripts|packages)\/.*\.(tsx?|jsx?|mjs|cjs)$/.test(f)) continue;
    const crudo = readFileSync(f, "utf8");
    if (/\bimpuestoDe\b/.test(crudo)) no(f, "impuestoDe daba 0 sin tasa: usa impuestoDeLinea o impuestoDeGrupo");
    if (/^scripts\//.test(f)) continue; // la semilla de pruebas escribe sus ejemplos con dos decimales; aquí no se cobra nada
    if (!/operation_lines|tax_pct/.test(crudo) && !CUENTAS.includes(f)) continue;
    const s = sinComent(f);
    for (const x of s.matchAll(/`[^`]*\boperation_lines\b[^`]*`/g)) {
      const q = x[0], lee = q.replace(/insert into operation_lines \([^)]*\)/gi, ""), n = linea(s, x.index), alias = [...lee.matchAll(/\b(?:from|join)\s+operation_lines\s+(?:as\s+)?(\w+)/gi)].map((m) => m[1]);
      if (alias.some((a) => new RegExp(`\\b${a}\\.tax_pct(?:_exact)?\\b`).test(lee)) || (/\b(?:from|join)\s+operation_lines\b/i.test(lee) && /(?<![.\w])tax_pct(?:_exact)?\b/.test(lee))) no(f, "la tasa de una línea se lee con tasa_de_linea(l), nunca de una de las dos columnas", n);
      const ins = /insert into operation_lines \(([^)]*)\)\s*values \((.*)\)/is.exec(q);
      if (ins && /\btax_pct\b/.test(ins[1])) {
        const cols = ins[1].split(",").map((c) => c.trim()), val = []; let prof = 0, act = "";
        for (const ch of ins[2]) { if (ch === "(") prof++; if (ch === ")") { if (!prof) break; prof--; } if (ch === "," && !prof) { val.push(act.trim()); act = ""; } else act += ch; }
        val.push(act.trim());
        const t = val[cols.indexOf("tax_pct")], e = val[cols.indexOf("tax_pct_exact")];
        if (t !== "0" && !(cols.includes("tax_pct_exact") && /^\$\d+::numeric$/.test(e) && t === `round(${e}, 2)`)) no(f, "una línea con tasa se escribe con las dos columnas y el mismo dato: round($n::numeric, 2) y $n::numeric", n);
      }
    }
    if (CUENTAS.includes(f)) { const z = MANO.exec(s.replace(/tasa_de_linea\(l\) \/ 100/g, "")); if (z) no(f, "el impuesto se calcula con impuestoDeLinea o impuestoDeGrupo (dinero-comun.ts), no a mano", linea(s, z.index)); }
  }

  // (6) Sin tasa no se vende, en cada canal; y Mercado compara lo visto.
  const W = "apps/web/lib/", C = (x) => sinComent(W + x);
  const pe = C("pedir.ts"), me = C("mercado.ts"), ap = C("apartados.ts"), en = C("apartados-encargo.ts");
  const antes = (f, t, a, b, m) => { const i = t.indexOf(a), j = t.indexOf(b, Math.max(0, i)); if (i < 0 || j < 0) no(W + f, m); };
  if (!pe.includes("|| i.tax === null")) no(W + "pedir.ts", "la carta enseña un plato sin tasa sin su botón de compra (nosell)");
  antes("pedir.ts", pe, "if (fila.tax === null) {", "impuestoDeGrupo(L.filter(", "crearPedido rechaza un plato sin tasa, con su mensaje, antes de la cuenta");
  if (!me.includes("puede: x.puede && x.tax !== null &&")) no(W + "mercado.ts", "la lista del mercado: lo que no tiene tasa no se puede pedir");
  antes("mercado.ts", me, 'if (it.tax === null) { await c.query("rollback"); const t = sinTasa(it.name); return no(t.es, t.en); }', "impuestoDeLinea(unit * q, it.tax)", "crearPedidoMercado rechaza un producto sin tasa antes de la cuenta");
  antes("mercado.ts", me, "const vio = montoVisto({ total: V.total, deposito: V.retener }, { total: est,", "await retenerPedido(", "crearPedidoMercado compara lo que se vio (total y lo que se retiene) antes de retener");
  if (!/\.\.\.\(conTarjeta \? \{ deposito: retener \} : \{\}\) \}, \{ deposito: [^\n]*\n\s*if \(!vio\.vale\) \{ await c\.query\("rollback"\); return /.test(me)) no(W + "mercado.ts", "lo que se retiene también se compara con lo que se vio");
  antes("mercado.ts", me, "if (s.tax === null) return no(", "await marcar();", "noHay: el sustituto se revisa antes de marcar la línea");
  if ((me.match(/set status = 'out'/g) ?? []).length !== 1 || !/const marcar = \(\) => c\.query\(`update operation_lines set status = 'out'/.test(me)) no(W + "mercado.ts", "la línea se marca «no hay» solo con marcar(), cuando el cambio sigue");
  if (!/if \(sin\) return \{ ok: false, msg: sinTasa\(sin\.n\) \};/.test(ap) || !/if \(sin\) return \{ ok: false, msg: sinTasa\(sin\) \};/.test(ap) || !/if \(x === null\) throw new SinTasa\(\);/.test(ap)) no(W + "apartados.ts", "un artículo sin tasa no se aparta ni se cotiza (con su mensaje)");
  if (!/if \(sin\) \{ const t = sinTasa\(sin\.n\); return/.test(en)) no(W + "apartados-encargo.ts", "un artículo sin tasa no se encarga (con su mensaje)");

  // (7) Las pantallas y el panel.
  const app = "apps/web/app/(app)/n/[id]/", mc = sinComent(app + "MenuCliente.tsx"), pg = sinComent(app + "pagar/Pagar.tsx"), pm = sinComent(app + "mercado/PedidoMercado.tsx");
  if (!/if \(it\.tax === null\) \{ sin \?\?= it; continue; \}/.test(mc) || !/taxBase = impuestoDeGrupo\(G\)/.test(mc) || !/taxAlc = impuestoDeGrupo\(A\)/.test(mc)) no(app + "MenuCliente.tsx", "la cuenta del carrito: los dos grupos del servidor (lo que no es alcohol y el alcohol); lo que no tiene tasa se dice, no cuenta como 0");
  if (!/impuestoConDescuento\(C\.taxBase, C\.subCupon, cupOff\) \+ C\.taxAlc/.test(pg) || !/cuponPago\(biz, cupIn, C\.subCupon\)/.test(pg)) no(app + "pagar/Pagar.tsx", "el cupón, en pantalla, no toca el alcohol ni su impuesto (como el servidor)");
  if (!/impuestoDeLinea\(est\(x\), x\.p\.tax\)/.test(pm) || !/visto: \{ envio, total, retener \}/.test(pm) || !/\.\.\.sinT\.map\(/.test(pm)) no(app + "mercado/PedidoMercado.tsx", "el mercado: el impuesto por línea, lo que se vio va con el pedido, y lo que no tiene tasa no deja enviar");
  const PM = "apps/web/app/panel/Menu.tsx", pn = sinComent(PM), i1 = pn.indexOf("if (M.cat || T) {"), i2 = pn.indexOf('k: E2("QUÉ ES, PARA EL IMPUESTO"'), i3 = pn.indexOf("} else out.push({ type: \"chips\", k: E2(\"IMPUESTO\", \"TAX\")");
  if (i1 < 0 || i2 < i1 || i3 < i2 || (pn.match(/k: E2\("IMPUESTO", "TAX"\)/g) ?? []).length !== 1 || /["`]\d+ ?%/.test(pn)) no(PM, "un solo selector de impuesto a la vez, con la tasa de la ciudad (nunca un porcentaje escrito a mano)");
  const AM = "apps/web/app/panel/acciones-menu.ts";
  if (!/if \(clase === null && !tienda && !prev\?\.tpl && \(nuevo \|\| prev!\.clase !== null \|\| prev!\.tienda\) && \(await catalogoOn\(c, a\.negocio\.category_id\)\)\)\s*return no\(/.test(sinComent(AM))) no(AM, "con la categoría encendida, lo nuevo dice qué es para el impuesto antes de venderse");
}
