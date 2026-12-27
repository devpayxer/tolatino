// 24 dic (S-88) · Guardián avisoSinHueco: ningún aviso sale con un hueco vacío. El caso visto: «Mantenimiento de la casa con : primera visita…» (plan_activo mandaba el negocio en "").
//   Una variable de una plantilla es obligatoria si va suelta en la frase («con {negocio}:», o al empezar); la que va pegada al texto («.{dinero}») se puede quedar vacía a propósito.
//   Quien manda un aviso con su plantilla escrita no le pasa "" a una obligatoria, ni un dato que puede faltar con «?? ""» o «|| ""».
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesPlanRepone.cjs. Lo que pasa de verdad: pruebas/e2e/plan-visita-repuesta.cjs (0).
const G = "avisoSinHueco";
export const NOMBRE = G;
const M = "packages/db/migrations";

export function avisoSinHueco({ falla, sinComent, readdirSync, readFileSync }) {
  // La última forma escrita de cada plantilla: ('llave', …, '{"es": …}', '{"es": …}').
  const cuerpo = new Map();
  for (const f of readdirSync(M).filter((x) => x.endsWith(".sql")).sort()) {
    const q = readFileSync(`${M}/${f}`, "utf8");
    if (!q.includes("notif_templates")) continue;
    for (const m of q.matchAll(/\(\s*'([a-z][a-z0-9_]+)',[^{;]*?('(?:\{(?:[^']|'')*\}|(?:[^']|'')*)'(?:::jsonb)?\s*,\s*)?'(\{(?:[^']|'')*\})'(?:::jsonb)?\s*(?:,\s*'(\{(?:[^']|'')*\})'(?:::jsonb)?)?/g)) if (m[4] ?? m[3]) cuerpo.set(m[1], [m[2] ?? "", m[3], m[4] ?? ""].join(" "));
  }
  if (cuerpo.size < 200 || !cuerpo.has("plan_activo")) return falla(G, M, 0, `solo se leyeron ${cuerpo.size} plantillas de avisos: el guardián no está mirando`);
  const obliga = (tpl, k) => [...(cuerpo.get(tpl) ?? "").matchAll(new RegExp(`(.)\\{${k}\\}`, "g"))].some((m) => /[\s"]/.test(m[1]) && !/[.!?] $/.test(m.input.slice(0, m.index + 1)));
  const NOMBRES = new Set(["cliente", "negocio", "evento", "quien"]); // quién o de qué: nunca vacíos, aunque la plantilla se elija al mandar
  let vistas = 0;
  const mira = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) {
    const f = `${d}/${e.name}`;
    if (e.isDirectory()) { if (e.name !== "node_modules" && !e.name.startsWith(".")) mira(f); continue; }
    if (!/\.tsx?$/.test(e.name)) continue;
    const t = sinComent(f);
    for (const m of t.matchAll(/\bavisar(?:Negocio|Telefono|Muchos)?\(/g)) {
      let n = 0, i = m.index + m[0].length - 1; const ini = i;
      do { if (t[i] === "(") n++; else if (t[i] === ")") n--; i++; } while (n && i < t.length && i - ini < 3000);
      const s = t.slice(ini, i), a = s.search(/,\s*\{/), tpls = [...s.slice(0, a < 0 ? s.length : a).matchAll(/"([a-z][a-z0-9_]+)"/g)].map((x) => x[1]).filter((x) => cuerpo.has(x));
      if (a < 0) continue;
      if (tpls.length) vistas++;
      for (const v of s.slice(a).matchAll(/\b([a-zA-Z_]\w*):\s*((?:[^,{}()"]|\([^()]*\)|"[^"]+")*?(?:\?\?|\|\|)\s*)?""/g)) for (const tpl of tpls.length ? tpls : ["(la que toque)"]) if (NOMBRES.has(v[1]) || obliga(tpl, v[1]))
        falla(G, f, t.slice(0, m.index).split("\n").length, `«${tpl}» sale con el hueco {${v[1]}} vacío: pásale el dato (o cómo se dice cuando falta)`);
    }
  } };
  mira("apps/web/lib"); mira("apps/web/app");
  if (vistas < 60) falla(G, "apps/web/lib", 0, `solo se miraron ${vistas} avisos: el guardián no está mirando`);
}
