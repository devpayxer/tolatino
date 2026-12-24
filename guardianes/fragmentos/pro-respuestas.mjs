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
  if (!lee(`${L}total-escrito.ts`).includes("const aparte = !gov && llevaGob(o.det);") || !lee(`${L}resenas.ts`).includes("!o.conGob && llevaGob(o.det) ? { sinGob: true } : {}") || !["sinGob = Hs.sinGob ?", " más la tarifa del gobierno", " plus the government fee"].every((y) => lee("apps/web/app/(app)/n/[id]/resena/Escribir.tsx").includes(y)) || /F\.tot\b/.test(lee("apps/web/app/(app)/n/[id]/Resenas.tsx")) /* S-36: junto a un nombre no sale ningún total */) mal(`${L}total-escrito.ts`, "el aviso y la reseña dicen si ese total no incluye la tarifa del gobierno");
}
