/* proAlta (24 dic, Profesionales · PR-2a F) · Lo que la oficina dijo en el alta llega a donde se lee, y nada sale sin que lo revise (S1: publicaba con cinco servicios y la ficha no tenía ninguno).
   1. El alta con el catálogo apagado crea servicios de verdad con pro_servicios_de_alta (1185): sin vender, solo si no tiene ninguno, y sin heredar el camino «de una vez».
   2. «Publicada» y el panel dicen que faltan por poner en su página.
   3. La Ayuda de un trámite contratado sigue abierta los meses de Configuración; una consulta sola o una cita de una vez, no.
   Al revés: pruebas/alreves/alrevesProCaminos.cjs. Lo que pasa de verdad: pruebas/e2e/pro-alta.cjs. */
export const NOMBRE = "proAlta";
export function proAlta({ existsSync, falla, sinComent }) {
  const lee = (f) => (existsSync(f) ? sinComent(f).replace(/\s+/g, " ") : "");
  const M = "packages/db/migrations/1185_pro_alta_sin_decidir.sql", P = "apps/web/app/(app)/publica/acciones.ts", C = "apps/web/lib/onb/alta-catalogo.ts", A = "apps/web/lib/ayuda-cita.ts";
  const mal = (f, m) => falla(NOMBRE, f, 0, m), m = lee(M), a = lee(A);
  if (!m.includes("else '{\"alta\":true}'::jsonb end, false, x.unidad = 'gratis', (x.o - 1)::int, sub")) mal(M, "lo del alta se guarda sin vender: nada sale sin que la oficina lo revise");
  if (!m.includes("or exists (select 1 from items i where i.business_id = bid and i.module = 'svc') then return 0;")) mal(M, "solo si la oficina no tiene ningún servicio");
  if (!m.includes("where coalesce(p.path, 'caso') <> 'una_vez' and cardinality(subs) = 1;")) mal(M, "la subcategoría no se adivina, y un trámite de la lista nunca hereda el camino «de una vez»");
  if (!lee(P).includes('if (deAlta) { creados = (await c.query<{ n: number }>(`select pro_servicios_de_alta($1, $2::jsonb) as n`')) mal(P, "el alta de Profesionales crea servicios de verdad");
  if (!lee(C).includes('i.cat === "NEG-PRO" && !i.sell && i.alta && !sin.includes(i)')) mal(C, "se dice cuántos servicios faltan por poner en su página");
  if (!a.includes("o.status_detail in ('done', 'sinterminar') and b.category_id = 'NEG-PRO' and not ${ES_UNA_SQL(\"o\")})") || !a.includes('(${PRO_TERMINADO} and coalesce(o.done_at, o.updated_at) > now() - make_interval(months => ${cfgSql("pro_ayuda_meses")}))')) mal(A, "la Ayuda de un trámite contratado sigue los meses de Configuración, y solo esa");
}
