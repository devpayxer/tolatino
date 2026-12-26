/* proRespuestas (24 dic, Profesionales · PR-2b H1; datos personales) · Lo que la persona contesta a las preguntas de su trámite («¿ya tienes fecha de audiencia?») es tan privado como la nota.
   1. Las preguntas salen del catálogo en el servidor, y pasan los filtros de la nota (sin teléfonos ni números de caso).
   2. Van cifradas a op_private.answers_enc, y solo las leen citas-pro (crear) y citas-panel (la oficina de esa cita); la vista del equipo no.
   3. Se borran con la nota: en el barrido, también si solo hay respuestas, y al borrar la cuenta (mapa de datos y su semilla).
   4. Un total que no incluye la tarifa del gobierno lo dice también en el aviso y en la reseña.
   Al revés: pruebas/alreves/alrevesProCaminos.cjs. Lo que pasa de verdad: pruebas/e2e/pro-catalogo.cjs y pro-alta.cjs. */
export const NOMBRE = "proRespuestas";
export function proRespuestas({ existsSync, readFileSync, codigo, falla, sinComent }) {
  const lee = (f) => (existsSync(f) ? sinComent(f).replace(/\s+/g, " ") : ""), mal = (f, m) => falla(NOMBRE, f, 0, m), L = "apps/web/lib/";
  const c = lee(`${L}citas-pro.ts`), p = lee(`${L}citas-panel.ts`), f = lee(`${L}citas-flujo.ts`);
  if (!c.includes("respuestasDe(f.resp, (await askServicio(negocio, String(f.svc), c))?.preguntas ?? [])") || !c.includes("CASO_R.test(z.a)")) mal(`${L}citas-pro.ts`, "las preguntas salen del catálogo y las respuestas pasan los filtros de la nota");
  if (!c.includes("R.v ? cifrar(JSON.stringify(R.v)) : null") || /customer_answers/.test(c)) mal(`${L}citas-pro.ts`, "las respuestas se guardan cifradas, nunca en operations");
  if (!p.includes("resp: priv ? respuestasPro(descifrar(p?.answers_enc)) : []")) mal(`${L}citas-panel.ts`, "la vista del equipo no abre las respuestas");
  if (!f.includes("set note_enc = null, answers_enc = null,") || !f.includes("or p.answers_enc is not null")) mal(`${L}citas-flujo.ts`, "las respuestas se borran con la nota, también si no hay nota");
  for (const x of ["packages/db/mapa-de-datos.json", "packages/db/seeds/mapa_datos.sql"]) if (!existsSync(x) || !readFileSync(x, "utf8").includes('"answers_enc"')) mal(x, "al borrar la cuenta se borran las respuestas");
  const DE = [`${L}citas-pro.ts`, `${L}citas-panel.ts`, `${L}citas-flujo.ts`];
  for (const x of codigo) if (/^apps\/web\/.*\.tsx?$/.test(x) && !DE.includes(x) && /answers_enc/.test(readFileSync(x, "utf8"))) mal(x, "las respuestas del trámite no se leen desde aquí");
  const CA = lee(`${L}pro-camino.ts`), TE = lee(`${L}total-escrito.ts`), dos = (f, k, ...X) => { const t = lee(f); return t.includes(k) && X.every((y) => t.includes(y)); };
  const ES1 = [" más la tarifa del gobierno", " plus the government fee"], EN1 = [", incluye la tarifa del gobierno", ", includes the government fee"], N = "apps/web/app/(app)/n/[id]/";
  if (!TE.includes("conGob(gobDe({ gov, como, gobIn }, lleva), usd)") || !TE.includes("{ total: g.es ?") || !TE.includes("...gobHecho(gobDe(t, llevaGob(o.det)))") || !lee(`${L}resenas.ts`).includes("...gobHecho(gobDe(o.gob ??")
    || !dos(`${N}resena/Escribir.tsx`, "sinGob = Hs.sinGob ?", ...ES1, ...EN1) || !lee(`${N}resena/Escribir.tsx`).includes("gobIn != null ?")
    || /F\.tot\b/.test(lee(`${N}Resenas.tsx`)) /* S-36: junto a un nombre no sale ningún total */) mal(`${L}total-escrito.ts`, "el aviso y la reseña dicen si ese total no incluye la tarifa del gobierno, o si ya la incluye");
  // 1188 · La marca de la oficina (aparte, ya incluida, no lleva) se lee en un solo sitio y lo incluido nunca se suma.
  if (!CA.includes('t.como === "incluida" ? { k: "incluida", cents: t.gobIn } : t.como === "no" ? { k: "no", cents: 0 } : t.gov > 0 ? { k: "monto", cents: t.gov } : { k: t.como === "aparte" || lleva ? "aparte" : null, cents: 0 }')) mal(`${L}pro-camino.ts`, "lo que se dice de la tarifa del gobierno sale de gobDe; sin marca, lo que diga el trámite");
  if (!TE.includes('if (gov > 0 && dijo && dijo !== "aparte") return no(') || !TE.includes('(gobPuso > 0 && dijo !== "incluida")) return no(') || !TE.includes("if (gobPuso > fee) return no(")) mal(`${L}total-escrito.ts`, "la tarifa se suma solo si va aparte, y la incluida nunca pasa del honorario");
  if (!lee("apps/web/app/panel/Citas.tsx").includes('gov: como === "aparte" ? n : 0, como, gobIn: como === "incluida" ? n : 0') || !["CasoPro.tsx", "Estado.tsx"].every((x) => lee(`apps/web/app/(app)/cita/[num]/${x}`).includes("gobDe(")) || !lee("apps/web/app/(app)/cita/[num]/Estado.tsx").includes("prof.total ? gobDe(prof.total, prof.gx) : null")) mal(`${L}total-escrito.ts`, "el panel y la cita dicen lo mismo que se guardó de la tarifa");
}
