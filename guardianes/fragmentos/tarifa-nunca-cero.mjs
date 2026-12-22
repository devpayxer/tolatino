// 22 dic (Citas · dinero, D1 de docs/diseno/plan/citas-dinero-salidas.md) · Guardián tarifaNuncaCero: la mano de obra por hora de un negocio (trade_settings.
// labor_rate_cents) para cobrar sale de UNA función, tarifaDe (apps/web/lib/tarifa.ts), que si falta la fila la crea con la de fábrica. El fallo real: un negocio
// recién publicado no tenía fila, su panel enseñaba $95 y el estimado cobraba 0 × horas, porque cada lector ponía un 0 de reserva.
//   (1) nadie más la lee, salvo la lista cerrada de abajo (enseñan o guardan la tarifa; no cobran);  (2) nadie, tampoco esos, la lee con un 0 de reserva;
//   (3) el estimado, «algo más» y el detalle de la cita usan tarifaDe, y horas a $0 no se mandan;  (4) la de fábrica es el default de la columna;
//   (5) publicar un negocio y cambiarlo de categoría dejan su fila.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesTarifaNuncaCero.cjs. Lo que pasa de verdad: pruebas/e2e/tarifa-citas.cjs.
const G = "tarifaNuncaCero";
export const NOMBRE = G;
const T = "apps/web/lib/tarifa.ts", E = "apps/web/lib/estimados.ts", P = "apps/web/lib/citas-panel.ts", O = "apps/web/lib/oficios-texto.ts", M = "packages/db/migrations/0048_hogar_auto_servicios.sql";
// Leen la fila para enseñarla o guardarla (Tu herramienta, la ficha, el Super Admin, las tarjetas): sin fila dan null o lo de fábrica, nunca 0.
const LECTORES = [T, "apps/web/lib/oficios.ts", "apps/web/lib/oficios-publico.ts", "apps/web/lib/admin-negocios.ts", "apps/web/lib/categoria.ts"];

export function tarifaNuncaCero({ readFileSync, existsSync, falla, sinComent, archivos }) {
  for (const f of [T, E, P, O, M]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo de la tarifa por hora");
  const linea = (t, i) => t.slice(0, i).split("\n").length;
  for (const f of archivos.filter((x) => /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x))) {
    const t = sinComent(f);
    if (!t.includes("labor_rate_cents")) continue;
    // Cada lectura es un texto entre acentos graves (así se escribe el SQL en el repo) que nombra la columna y la tabla.
    for (const m of t.matchAll(/labor_rate_cents/g)) {
      const a = t.lastIndexOf("`", m.index), z = t.indexOf("`", m.index), q = a >= 0 && z > 0 ? t.slice(a, z) : "";
      if (/\btrade_settings\b/.test(q) && !LECTORES.includes(f)) falla(G, f, linea(t, m.index), "lee la tarifa por hora de trade_settings: para cobrar se usa tarifaDe (lib/tarifa.ts)");
      const antes = t.slice(Math.max(0, m.index - 80), m.index), despues = t.slice(m.index, m.index + 60);
      const js = z > 0 ? t.slice(z, z + 160).split(/;|\n/)[0] : "";
      if ((/coalesce\(\s*(?:\(\s*select\s+)?[\w.]*$/i.test(antes) && /^labor_rate_cents[\s\S]{0,60}?,\s*0\s*\)/.test(t.slice(m.index, m.index + 400).replace(/ from [^)]*\)/, ")"))) || /^labor_rate_cents\s*,\s*0\s*\)/.test(despues) || /(?:\?\?|\|\|)\s*0\b/.test(js))
        falla(G, f, linea(t, m.index), "lee la tarifa por hora con un 0 de reserva: sin fila se cobraría $0 por hora");
    }
  }
  const fn = (t, n) => { const i = t.search(new RegExp(`export async function ${n}\\(`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  const t = sinComent(T), e = sinComent(E);
  if (!/category_id in \('NEG-AUTO', 'NEG-HOGAR'\) on conflict \(business_id\) do nothing/.test(fn(t, "asegurarTarifa"))) falla(G, T, 0, "asegurarTarifa: crea la fila de un negocio de Auto u Hogar, y repetirla no cambia nada");
  if (!/if \(!crear\) return TARIFA_FABRICA;\s*await asegurarTarifa\(c, negocio\);\s*return \(await leer\(\)\) \?\? TARIFA_FABRICA;/.test(fn(t, "tarifaDe"))) falla(G, T, 0, "tarifaDe: sin fila la crea y, si no puede, da la de fábrica");
  const me = fn(e, "mandarEstimado"), pe = fn(e, "pedirExtra");
  if (!/const rate = await tarifaDe\(c, negocio\);/.test(me)) falla(G, E, 0, "mandarEstimado: la tarifa sale de tarifaDe");
  if (!/const rate = ya \? ya\.r : await tarifaDe\(c, negocio\);/.test(pe)) falla(G, E, 0, "pedirExtra: la tarifa sale del estimado respondido o de tarifaDe");
  if (!/rate <= 0 && L\.some\(\(l\) => l\.horas > 0\)/.test(e) || !/if \(sinTarifa\(rate, lin\)\)/.test(me) || !/if \(sinTarifa\(rate, lin\)\)/.test(pe)) falla(G, E, 0, "horas con tarifa 0: el servidor las rechaza");
  if (!/const rate = oficio \? await tarifaDe\(db\(\), negocio, !soloLectura\(\)\) : 0;/.test(sinComent(P))) falla(G, P, 0, "el detalle de la cita enseña la misma tarifa que se cobra (tarifaDe)");
  const def = /labor_rate_cents\s+integer not null default (\d+)/.exec(readFileSync(M, "utf8"))?.[1], fab = /export const TARIFA_FABRICA = (\d+);/.exec(sinComent(O))?.[1];
  if (!def || def !== fab) falla(G, O, 0, "la tarifa de fábrica es el default de trade_settings.labor_rate_cents");
  for (const [f, re] of [["apps/web/app/(app)/publica/acciones.ts", /await asegurarTarifa\(c, slug\)/], ["apps/web/lib/negocio-cambios.ts", /await asegurarTarifa\(c, x\.id\)/]])
    if (!re.test(sinComent(f))) falla(G, f, 0, "un negocio que nace en Auto u Hogar, o que pasa a una de las dos, queda con su tarifa por hora");
}
