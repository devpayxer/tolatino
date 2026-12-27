// Seguridad · S-97 (24 dic) · Guardián avisoNeutro: el aviso de un mensaje en una categoría con aviso neutro (lib/aviso-neutro.ts › NEUTRAS) no lleva ningún dato.
//   (1) Doctores está en la lista; los tres avisos de mensaje tienen su neutro; sin saber de qué negocio es, o si la base falla, sale el neutro;
//   (2) avisar() lo decide antes de buscar la plantilla y sin ninguna variable;
//   (3) todo el que manda uno de esos avisos dice de qué negocio es la conversación;
//   (4) las plantillas neutras no tienen huecos para datos, y ninguna migración se los pone.
// Al revés: pruebas/alreves/alrevesAvisoNeutro.cjs. Prueba: pruebas/e2e/aviso-neutro.cjs.
const G = "avisoNeutro";
export const NOMBRE = G;
const L = "apps/web/lib/aviso-neutro.ts", A = "apps/web/lib/avisos.ts", MIG = "packages/db/migrations", M = `${MIG}/1090_aviso_neutro.sql`;
const u = (t) => t.replace(/\s+/g, " ");

export function avisoNeutro({ readFileSync, readdirSync, existsSync, falla, sinComent, codigo }) {
  for (const f of [L, A, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del aviso neutro");
  const l = u(sinComent(L)), a = u(sinComent(A));
  if (!/NEUTRAS: readonly string\[\] = \[[^\]]*"NEG-SALUD"/.test(l)) falla(G, L, 0, "Doctores va en la lista de categorías con aviso neutro");
  if (!l.includes('msg_user: { tpl: "msg_user_neutro" }') || !l.includes('biz_msg: { tpl: "biz_msg_neutro" }') || !l.includes('compa_te_paso: { tpl: "biz_msg_neutro", sinSms: true }')) falla(G, L, 0, "los tres avisos de mensaje tienen su neutro");
  if (!l.includes("if (!negocio) return n;") || !l.includes("() => undefined); return !cat || NEUTRAS.includes(cat) ? n : null;")) falla(G, L, 0, "sin saber de quién es la conversación, sale el neutro");
  const i = a.indexOf("export async function avisar("), c = a.slice(i, a.indexOf("export async function", i + 10)), n = c.indexOf("const nt = await neutroDe(tpl, o.negocio); if (nt) { tpl = nt.tpl; v = {}; o = { ...o, sinSms: o.sinSms || nt.sinSms }; }");
  if (i < 0 || n < 0 || n > c.indexOf("from notif_templates")) falla(G, A, 0, "avisar() decide el neutro antes de buscar la plantilla, y sin ninguna variable");
  if (!/export async function avisarNegocio\(negocio: string, [^{]*\{[^}]*\} = \{\}\): Promise<boolean> \{ const \{ asignada, tambien, \.\.\.resto \} = o;[^]*?const mas = \{ \.\.\.resto, [^;]*\bnegocio, deNegocio: negocio \};[^]*?avisar\(u\.id, laDe\(u\.id, u\.cobros\), u\.cobros \? v : sinCobros\(v\), \{ \.\.\.mas, equipo: [^]*?avisar\(tambien, tpl, sinCobros\(v\), mas\)/.test(a) || !/export async function avisarHilo\(negocio: string, [^]*?return avisarNegocio\(negocio, tpl, v, /.test(a)) falla(G, A, 0, "el aviso al equipo dice siempre de qué negocio es la conversación (avisarNegocio)");
  for (const f of codigo) {
    if (!/^apps\/web\/(lib|app)\/.+\.tsx?$/.test(f)) continue;
    const t = sinComent(f);
    for (const m of t.matchAll(/["'`](msg_user|biz_msg|compa_te_paso)["'`]/g)) {
      const antes = t.slice(Math.max(0, m.index - 90), m.index), resto = t.slice(m.index, t.indexOf(";", m.index) + 1);
      if (/\b(?:avisarNegocio|avisarHilo)\([^;]*$/.test(antes)) continue; // los del equipo: avisarNegocio dice siempre de qué negocio es (se mira abajo)
      if (!/\bavisar\([^;]*$/.test(antes) || !/\bref: \[[^\]]*\], negocio(?:: [\w.]+)? \}\)/.test(resto)) falla(G, f, t.slice(0, m.index).split("\n").length, "un aviso de mensaje se manda con avisar() y dice de qué negocio es ({ …, negocio })");
    }
    if (f !== L && /(?:msg_user|biz_msg)_neutro/.test(t)) falla(G, f, 0, "el neutro lo elige lib/aviso-neutro.ts, nadie más");
  }
  const fila = /\('(?:msg_user|biz_msg)_neutro'[\s\S]*?\}'\)/g, m0 = readFileSync(M, "utf8");
  if ((m0.match(fila) ?? []).length !== 2) falla(G, M, 0, "faltan las dos plantillas neutras");
  for (const f of readdirSync(MIG).filter((x) => x.endsWith(".sql"))) {
    const t = readFileSync(`${MIG}/${f}`, "utf8");
    if (!t.includes("_neutro'")) continue;
    for (const s of [...(t.match(fila) ?? []), ...t.split(";").filter((x) => /update notif_templates/.test(x) && /_neutro'/.test(x))]) if (/\{[a-z_]+\}/.test(s)) falla(G, `${MIG}/${f}`, 0, "una plantilla neutra no lleva huecos para datos");
  }
}
