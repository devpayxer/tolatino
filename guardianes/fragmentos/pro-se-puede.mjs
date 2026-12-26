/* proSePuede (24 dic, Profesionales · PR-2a A y B; permisos) · Se puede pedir solo lo que alguien puede tomar, y cada pantalla dice lo mismo:
   1. Quién toma un servicio lo decide UNA función (citas-salud › quienToma): el motor que reserva, la ficha y el aviso del panel. Con licencia verificada en el equipo, solo quien la tiene; en
      Profesionales, si nadie de los marcados puede, nadie.
   2. La ficha y la página de pedir ofrecen un servicio solo si alguien lo toma; si no, se llama.
   3. La licencia se dice con una sola función (pro-comun › licenciaDice), en la ficha y al pedir: en revisión nunca se lee como verificada.
   4. Los extras que marca el cliente son de la versión que está mirando: con otra versión empiezan sin marcar.
   Al revés: pruebas/alreves/alrevesProSePuede.cjs. Lo que pasa de verdad: pruebas/e2e/pro-se-puede.cjs. */
export const NOMBRE = "proSePuede";
export function proSePuede({ existsSync, falla, sinComent }) {
  const lee = (f) => (existsSync(f) ? sinComent(f).replace(/\s+/g, " ") : "");
  const S = "apps/web/lib/citas-salud.ts", U = "apps/web/lib/pro-publico.ts", C = "apps/web/lib/pro-comun.ts", V = "apps/web/lib/servicios.ts", N = "apps/web/app/(app)/n/[id]/";
  const F = `${N}Pro.tsx`, T = `${N}tramite/Tramite.tsx`, G = `${N}tramite/page.tsx`, K = "apps/web/app/(app)/cita/[num]/CasoPro.tsx", mal = (f, m) => falla(NOMBRE, f, 0, m);
  const s = lee(S), q = s.slice(s.indexOf("function quienToma"), s.indexOf("function tomanSP"));
  if (!q.includes("const R = G.filter((p) => p.recibe), W = R.filter((p) => who.includes(p.id));") || !q.includes('who.length && (cat === "NEG-PRO" || W.some((p) => p.lic == null || p.lic >= 0)) ? W : R;') || !q.includes("G: T.filter((p) => p.lic == null || p.lic > 0)")) mal(S, "toma un servicio quien recibe citas, con su licencia si el equipo la tiene, y en Profesionales nadie más que los marcados");
  if (!s.includes("const { G, sinLic } = quienToma(await gente(c, x, s.id), s.who, cat);") || !s.includes("who, cat).G.map((p) => p.id)")) mal(S, "el motor y la ficha usan la misma regla de quién atiende (quienToma)");
  if (!s.includes('if (!x || !x.mods.includes("citas") || x.off.citas || x.off.svc) return null;')) mal(S, "con las citas apagadas o pausadas no se ofrece pedir");
  if (!s.slice(s.indexOf("function tomanSP")).includes('if (x.plan !== "pro" && !citasSinTope(cat) && (await mesLleno(negocio, x.mes))) return null;') || !/mesLleno = async [^;]*cfg_int\('free_ops_cap'\)[^;]*free_quota_month = \$2/.test(sinComent("apps/web/lib/citas-tope.ts"))) mal(S, "con el tope del mes lleno no se ofrece pedir");
  const u = lee(U);
  if (!u.includes("toman(s.id, s.who)") || !u.includes("booking: hay.size > 0")) mal(U, "la página ofrece pedir solo lo que alguien puede tomar");
  if (!lee(G).includes("if (!s || !s.toma.length) redirect(")) mal(G, "sin quien lo tome, la página de pedir vuelve a la ficha");
  if (!lee(F).includes("const llamar = !walk && !s.toma.length;")) mal(F, "sin quien lo tome, la hoja del servicio dice que se llame");
  if (!lee(V).includes("!toman(s.id, hacen(s.id)).length")) mal(V, "el panel avisa lo que nadie puede tomar, con la misma regla");
  if (!lee(C).includes("dice: p.licRev ? { es: \"En revisión")) mal(C, "una licencia en revisión se dice en revisión");
  for (const f of [F, T]) if (!lee(f).includes("licenciaDice(pp") || /declaró licencia/.test(lee(f))) mal(f, "la licencia se dice con una sola función (licenciaDice)");
  if (!lee(K).includes("xOk = marca.v === verV ? marca.l : []")) mal(K, "los extras marcados son de la versión que se está mirando");
}
