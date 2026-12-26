// 22 dic · Guardián cambiarHoraSuPagina: «Cambiar» en una cita de Auto u Hogar abría un 404 porque Tu cita armaba a mano la dirección de la reserva de Belleza.
//   (1) la dirección se arma en UN sitio (lib/cambio-cita.ts › paginaCambiar): nadie más lleva a «/cita?cambiar=» o «/visita?cambiar=», salvo la vuelta de «Entrar» de esas dos páginas;
//   (2) paginaCambiar manda Auto y Hogar a su propia reserva (/visita) y Doctores a la suya (/consulta);
//   (3) quien cambia la hora toma el candado del negocio y la fila, solo de la cita propia y de ese negocio, y no guarda dinero (es permisos y carreras).
//   (4) Doctores (DO-3): los tres avisos del cambio salen en su versión neutra, y la hora solo se mueve con quien la podría tomar hoy (la misma regla que al pedirla).
// Al revés: pruebas/alreves/alrevesCambiarHora.cjs. Pruebas: pruebas/e2e/visita-cambiar.cjs y doc-cambiar.cjs.
const G = "cambiarHoraSuPagina";
export const NOMBRE = G;
const P = "apps/web/lib/cambio-cita.ts", V = "apps/web/lib/visitas-cambio.ts", A = "apps/web/app/(app)";
const PAGS = [`${A}/n/[id]/cita/page.tsx`, `${A}/n/[id]/visita/page.tsx`, `${A}/n/[id]/consulta/page.tsx`], F = "apps/web/lib/citas-flujo.ts";
const u = (t) => t.replace(/\s+/g, " ");

export function cambiarHoraSuPagina({ readdirSync, existsSync, falla, sinComent }) {
  for (const f of [P, V, F, ...PAGS]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del cambio de hora de una cita");
  for (const raiz of ["apps/web/app", "apps/web/lib"]) for (const r of readdirSync(raiz, { recursive: true })) {
    const f = `${raiz}/${r}`;
    if (!/\.tsx?$/.test(f) || f === P) continue;
    sinComent(f).split("\n").forEach((l, i) => {
      const t = PAGS.includes(f) ? l.replace(/\/entrar\?volver=\$\{encodeURIComponent\(`[^`]*`\)\}/g, "") : l;
      if (/\/(cita|visita|consulta)\?cambiar=/.test(t)) falla(G, f, i + 1, "arma a mano la página de cambiar la hora: usa paginaCambiar (lib/cambio-cita.ts), que sabe a cuál va cada rubro");
    });
  }
  if (!u(sinComent(P)).includes('`/n/${negocio}/${rubro === "salud" ? "consulta" : rubro ? "visita" : "cita"}?cambiar=')) falla(G, P, 0, "paginaCambiar no manda Auto y Hogar a su propia reserva (/visita) y Doctores a la suya (/consulta)");
  const v = u(sinComent(V)), i = v.indexOf("export async function cambiarVisita("), e = v.slice(i);
  const candado = e.indexOf("pg_advisory_xact_lock(hashtext('cita:' || $1))"), fila = e.indexOf("await suya(c, userId, negocio, numero, true)"), escribe = e.search(/update operations|insert into change_proposals/);
  if (i < 0 || candado < 0 || fila < candado || escribe < fila || !v.includes('bloquear ? " for update of o"')) falla(G, V, 0, "cambia la hora sin tomar antes el candado del negocio y la fila de la cita");
  if (!v.includes("where o.number = $1 and o.user_id = $2 and o.business_id = $3")) falla(G, V, 0, "no comprueba que la cita sea de quien la cambia y de ese negocio");
  if (/(_cents|pay_mode|deposit)\w*\s*=|(update|insert into) payments/.test(v)) falla(G, V, 0, "cambiar la hora toca el dinero de la cita");
  const fl = u(sinComent(F));
  for (const [de, a] of [["cita_chg_ok", "sal_cita_chg_ok"], ["cita_chg_no", "sal_cita_chg_no"], ["biz_cita_chg", "biz_sal_chg"]]) if (!fl.includes(`${de}: "${a}"`)) falla(G, F, 0, `Doctores: el aviso ${de} no sale en su versión neutra (${a})`);
  if (/contexto\(c, negocio, undefined/.test(fl)) falla(G, F, 0, "aceptar el cambio deja fuera a Doctores: el contexto va con CON_CITA");
  if (!fl.includes("con = p.con ?? o.mid, per = G.find((z) => z.id === con)") || !fl.includes("if (per.lic != null && i >= per.lic) return no(") || !v.includes("(await gente(c, x, salud ? enteroONulo(o.det.svcId) : null)).find((p) => p.id === o.mid && p.recibe && (p.lic == null || p.lic > 0))")) falla(G, V, 0, "Doctores: mueve la hora con alguien que hoy no podría tomar la cita");
}
