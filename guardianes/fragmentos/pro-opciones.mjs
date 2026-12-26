/* proOpciones (24 dic, Profesionales · PR-2b H2; dinero) · Lo que cuesta y lo que dura un servicio con sus opciones sale de UNA cuenta, lib/pro-opciones.ts.
   1. El servidor la hace con el servicio leído dentro del candado, y la compara con lo que la persona vio: si cambió, no reserva.
   2. Lo que se guarda (minutos, honorario, gobierno y total) es lo de esa cuenta, no lo del catálogo.
   3. Las horas que se enseñan son las del tiempo elegido. 4. Solo un precio fijo cambia con la opción, y si cambia, la tarifa del gobierno va aparte.
   Al revés: pruebas/alreves/alrevesProCaminos.cjs. Lo que pasa de verdad: pruebas/e2e/pro-catalogo.cjs y pro-alta.cjs. */
export const NOMBRE = "proOpciones";
export function proOpciones({ existsSync, falla, sinComent }) {
  const lee = (f) => (existsSync(f) ? sinComent(f).replace(/\s+/g, " ") : ""), mal = (f, m) => falla(NOMBRE, f, 0, m), L = "apps/web/lib/";
  const o = lee(`${L}pro-opciones.ts`), c = lee(`${L}citas-pro.ts`), h = lee(`${L}citas-salud.ts`), e = lee("apps/web/app/panel/acciones-servicios.ts");
  const orden = [c.indexOf("pg_advisory_xact_lock"), c.indexOf("const O = conOpciones(B, elige)"), c.indexOf("!vioLoMismo(O, V?.opc)"), c.indexOf("insert into operations")];
  if (orden.some((x, i) => x < 0 || (i && x < orden[i - 1])) || !c.includes("O.falta !== null && !sinPedir")) mal(`${L}citas-pro.ts`, "las opciones se calculan dentro del candado y se comparan con lo que vio, antes de guardar");
  if (!["const dur = O.dur;", "honorario: O.cents, gov: O.gov", "A.una ? O.cents : 0", "cents: O.cents, gratis: s.gratis, gov: O.gov, gx: O.gx"].every((x) => c.includes(x))) mal(`${L}citas-pro.ts`, "la cita guarda el precio, el gobierno y los minutos de esa cuenta");
  if (!h.includes('cat === "NEG-PRO" ? conOpciones({ ...P.s, gov: 0 }, elige) : null') || !h.includes("dur = O?.dur ??")) mal(`${L}citas-salud.ts`, "las horas libres son las del tiempo elegido");
  if (!o.includes('s.k === "fijo" && !s.gratis ?') || !o.includes("totalSinRecorte(s.cents,") || !o.includes("gov: aparte ? 0 : s.gov")) mal(`${L}pro-opciones.ts`, "solo el precio fijo cambia con la opción, nunca a $0, y la tarifa del gobierno va aparte si cambia");
  if (!e.includes('rub === "pro" && k !== "fijo" && opts.some(')) mal("apps/web/app/panel/acciones-servicios.ts", "el editor no guarda una opción con precio en lo que no es precio fijo");
  if (!lee("apps/web/app/(app)/cita/[num]/Estado.tsx").includes('[E2("SERVICIO", "SERVICE"), `${nm(c.svc)}${optL ? ` · ${optL}` : ""}`], [E2("CUÁNDO"')) mal("apps/web/app/(app)/cita/[num]/Estado.tsx", "el cliente ve en su cita lo que eligió");
  for (const x of ["Pro.tsx", "tramite/Tramite.tsx"]) if (!lee(`apps/web/app/(app)/n/[id]/${x}`).includes("desdeOpciones(s0)")) mal(`apps/web/app/(app)/n/[id]/${x}`, "sin elegir, la pantalla dice «Desde» con esa misma cuenta");
}
