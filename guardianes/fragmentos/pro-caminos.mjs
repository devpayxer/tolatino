/* proCaminos (24 dic, Profesionales · PR-2a D) · El camino de un servicio de Profesionales se decide en un solo sitio, y una cita de una vez nunca pasa por el total por escrito.
   1. Lista blanca (lib/pro-camino.ts): precio fijo, que no sea por mes, de una subcategoría «una_vez», con la categoría encendida. Nadie más compara el dato.
   2. Al reservar se lee dentro de la transacción, con el candado puesto; el precio y lo del gobierno son los que la persona vio, o no se reserva. La cita guarda su camino.
   3. Los pasos del caso la rechazan; «Ya se hizo» es solo suyo, desde su hora y sin una Ayuda abierta. «Sí pasó» y «Sí estuve» la terminan, no la reabren.
   4. En la base, el camino es de Profesionales; vacío es «caso».
   5. No cuenta como contratada en la Analítica, y la reseña enseña el precio reservado.
   Al revés: pruebas/alreves/alrevesProCaminos.cjs. Lo que pasa de verdad: pruebas/e2e/pro-caminos.cjs. */
export const NOMBRE = "proCaminos";
export function proCaminos({ archivos, existsSync, falla, sinComent }) {
  const lee = (f) => (existsSync(f) ? sinComent(f).replace(/\s+/g, " ") : "");
  const K = "apps/web/lib/pro-camino.ts", R = "apps/web/lib/citas-pro.ts", T = "apps/web/lib/total-escrito.ts", M = "packages/db/migrations/1183_pro_camino.sql";
  const mal = (f, m) => falla(NOMBRE, f, 0, m), k = lee(K), r = lee(R), t = lee(T);
  for (const x of [`coalesce(\${i}.svc_kind, '') = 'fijo'`, `coalesce(\${i}.svc_attrs->>'mes', '') <> 'true'`, "sp.subcategory_id = ${i}.subcategory_id", "sp.path = 'una_vez'", "ck.id = 'NEG-PRO' and ck.catalog_on"]) if (!k.includes(x)) mal(K, `de una vez es una lista blanca: falta «${x}»`);
  for (const f of archivos) if (f.startsWith("apps/web/") && f !== K && f !== "apps/web/lib/catalogo-kinds.ts" && /\.tsx?$/.test(f) && /['"]una_vez['"]/.test(sinComent(f)) && !(f === R && r.split('"una_vez"').length === 2 && r.includes('camino: A.una ? "una_vez" : "caso"'))) mal(f, "el camino se pregunta con lib/pro-camino.ts (UNA_VEZ_SQL, ES_UNA_SQL, esUna), no comparando el dato");
  const i = r.indexOf("pg_advisory_xact_lock"), a = r.indexOf("const A = await attrs(negocio, String(f.svc), c)");
  if (i < 0 || a < i) mal(R, "el camino y lo del gobierno se leen dentro de la transacción, con el candado");
  if (!r.includes("(A.una ? !V || V.una !== true || Number(V.total) !== s.cents : V?.una === true) || (V && ((V.gov !== undefined && Number(V.gov) !== A.gov) || (V.gx !== undefined && V.gx !== A.gx)))")) mal(R, "de una vez se reserva solo al precio que la persona vio");
  // PR-2a G · Un servicio que lleva tarifa del gobierno lo dice siempre: con su cantidad, o que va aparte (condición para encender la categoría).
  if (!k.includes("coalesce(${i}.svc_attrs->>'gx', '') = 'true' or exists (select 1 from service_templates tg where tg.id = ${i}.template_id and 'gobierno' = any(tg.marks))")) mal(K, "la tarifa del gobierno va aparte si lo dijo la oficina o si su sugerido trae la marca del catálogo");
  if (!r.includes('${GOV_APARTE_SQL("items")} as gx') || !r.includes("...(O.gx ? { gx: true } : {})")) mal(R, "la cita guarda que la tarifa del gobierno va aparte");
  for (const [f, x] of [["apps/web/lib/pro-publico.ts", '${GOV_APARTE_SQL("i")} as gx'], ["apps/web/app/(app)/n/[id]/Pro.tsx", '{s.gx && <Nota ic="law"'], ["apps/web/app/(app)/n/[id]/tramite/Tramite.tsx", "...(s.gx ? [[E2("], ["apps/web/app/(app)/cita/[num]/CasoPro.tsx", ': g.k === "aparte" ? [[k, E2("Aparte", "Separate"), E2("No está en este total.'], ["apps/web/app/(app)/cita/[num]/CasoPro.tsx", "const g = gobDe(z, p.gx)"], ["apps/web/app/panel/Citas.tsx", ': gobDe(z, p.gx).k === "aparte" ? [{ icon: "law", t: E2("Gobierno: no está en este total"']]) if (!lee(f).includes(x)) mal(f, "donde se ve el precio se dice que la tarifa del gobierno va aparte");
  if (!r.includes('s.k === "walk" || A.una ? O.cents : 0')) mal(R, "una cita de una vez guarda su precio completo");
  if (!t.includes('if (una && paso !== "hecha" && paso !== "sipaso") return ES_UNA;') || !/if \(!o\) return NO_ES; if \(esUna\(o\.det\)\) return ES_UNA;/.test(t.slice(t.indexOf("function mandarTotal"), t.indexOf("function decidirTotal")))) mal(T, "los pasos del caso rechazan una cita de una vez");
  if (!/if \(!o\) return NO_ES; if \(esUna\(o\.det\)\) return ES_UNA; const cambio/.test(t) || !t.includes(`o.details->>'rubro' = 'pro' and not \${ES_UNA_SQL("o")}`)) mal(T, "ni aceptar un total ni el barrido de «falta su total» tocan una cita de una vez");
  const h = t.slice(t.indexOf('if (paso === "hecha")'), t.indexOf('if (paso === "consulta")'));
  if (!h.includes('if (!una || !conf || (d && d !== "consulted" && d !== "quote")) return YA;') || !h.includes("if (!o.paso_hora) return no(") || !h.includes("if (o.ayuda_at) return EN_AYUDA;")) mal(T, "«Ya se hizo» es solo de una cita de una vez, desde su hora y sin una Ayuda abierta");
  if ((t.match(/await terminarUna\(c, o\.id/g) ?? []).length !== 3 || !t.includes("await terminarUna(c, o.id, { disputa: true });")) mal(T, "«Sí pasó» y «Sí estuve» terminan una cita de una vez, y «Sí estuve» deja escrito que no coinciden");
  const m = existsSync(M) ? sinComent(M).replace(/\s+/g, " ") : "";
  if (!m.includes("if cat = 'NEG-PRO' then new.path := coalesce(new.path, 'caso');") || !m.includes("elsif new.path is not null then raise exception") || !m.includes("before insert or update of path, subcategory_id")) mal(M, "el camino es solo de Profesionales y vacío es «caso»");
  if (!lee("apps/web/lib/admin-analitica.ts").includes(`o.rubro = 'pro' and not \${ES_UNA_CIFRA_SQL("o")}`)) mal("apps/web/lib/admin-analitica.ts", "una cita de una vez no entra en el embudo de contratos");
  if (!lee("apps/web/lib/resenas.ts").includes('case when ${ES_UNA_SQL("o")} then o.total_cents else ${TOTAL_VIGENTE_SQL} end as tot')) mal("apps/web/lib/resenas.ts", "la reseña de una cita de una vez enseña el precio reservado");
}
