// 24 dic (Hogar H-3) · Guardián licenciaVenceAvisa: la marca que deja cancelar sin costo (details.lic_vencida) solo la pone y la quita el servidor cuando de verdad toca.
//   (1) solo lib/cita-licencia.ts la escribe o la borra (leerla sí se puede: la regla de cancelar vive en lib/citas-salidas.ts);
//   (2) se pone solo a una cita del hogar, confirmada, futura, sin empezar y con licencia_para = 'vencida'; se quita solo con 'vale' (una renovación en revisión no quita nada);
//   (3) este archivo no cancela, no cobra y no devuelve;
//   (5) lo que promete el aviso se cumple: alCancelar da 'lic_vencida' antes que «en camino» y «tarde», no se pierde nada, y citaCliente la guarda y repone la visita de un plan;
//   (4) 'vencida' sale de una licencia que existió y venció, y 'vale' de permiso_vigente.
// Al revés: pruebas/alreves/alrevesLicenciaVence.cjs. Prueba: pruebas/e2e/hogar-licencia-vence.cjs.
const G = "licenciaVenceAvisa";
export const NOMBRE = G;
const L = "apps/web/lib/cita-licencia.ts", DM = "packages/db/migrations", M = `${DM}/1260_permiso_vigente_una_sola.sql`;
const u = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
const ESCRIBE = /('lic_(vencida|renovada)'\s*,|-\s*'lic_(vencida|renovada)'|\{lic_(vencida|renovada)\}|\blic_(vencida|renovada)\s*:|[{,]\s*["']lic_(vencida|renovada)["']\s*:)/;
const ROTULO = 'lic_vencida: ["El cliente canceló: venció la licencia del negocio", '; // el nombre del motivo en Super Admin (admin-tx › MOTIVO_CITA): no es la marca
const TABLA = ['"lic_vencida": { vuelve: true, llave: "cx-", repone: true, garantia: true, cuenta: "negocio", sinAyuda: true },', 'lic_vencida: { es: "La licencia del negocio venció", en: "The business license expired" },']; // la razón en la lista de razones (cita-razones, sin sql): tampoco

export function licenciaVenceAvisa({ readFileSync, readdirSync, existsSync, falla, sinComent, codigo }) {
  for (const f of [L, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la licencia que vence con citas");
  for (const f of codigo.filter((x) => /^apps\/web\/(lib|app)\/.+\.tsx?$/.test(x) && x !== L && !x.startsWith("apps/web/lib/datos/"))) if (ESCRIBE.test((f === "apps/web/lib/cita-razones.ts" ? TABLA : [ROTULO]).reduce((t, z) => t.replace(z, ""), sinComent(f)))) falla(G, f, 0, "la marca de licencia vencida de una cita se escribe solo en lib/cita-licencia.ts");
  const s = u(sinComent(L)), m = u(readFileSync(M, "utf8"));
  if (!s.includes("o.status = 'confirmed' and coalesce(o.status_detail, '') in ('', 'road') and o.details->>'rubro' = 'hogar'") || (s.match(/where o\.kind = 'appointment' and \$\{SIN_EMPEZAR\} and /g) ?? []).length !== 3 || (s.match(/o\.scheduled_at > now\(\)/g) ?? []).length !== 3) falla(G, L, 0, "se marca, se desmarca o se avisa una cita que no es del hogar, no está confirmada, ya empezó o ya pasó");
  if (!s.includes("licencia_para(o.business_id, ${ITEM}) = 'vencida' order by") || !s.includes("licencia_para(o.business_id, ${ITEM}) = 'vale' order by")) falla(G, L, 0, "la marca no sale de licencia_para: se pone sin que venciera o se quita sin que vuelva a valer");
  if (/set status\b|cancelar\w*\(|devolver\w*\(|capturar\w*\(|payments\b|_cents\b/.test(s)) falla(G, L, 0, "el barrido de licencias cancela o mueve dinero: solo marca y avisa");
  if (!s.includes("n.key = c.tpl || ':' || c.id || ':' || c.marca || ':' || c.user_id)")) falla(G, L, 0, "la llave de «ya se avisó» no es la que guarda avisar(): los avisos se vuelven a intentar cada minuto y las últimas citas se quedan sin el suyo");
  if (!m.includes("case when permiso_vigente(p_business, n.clase) then 'vale'") || !m.includes("(l.status = 'expired' or (l.status = 'valid' and not licencia_vale(l.id) and coalesce(l.expires_on, l.sin_fecha_hasta) < fecha_en_ciudad(l.city_id, now())) or (l.verified_at is not null and (l.status in ('revoked', 'not_found', 'withdrawn') or (l.status = 'review' and l.updated_at < now() - interval '3 days'))))) then 'vencida'")) falla(G, M, 0, "licencia_para da por vencida o por buena una licencia que no lo está");
  const cs = u(sinComent("apps/web/lib/citas-salidas.ts")), cf = u(sinComent("apps/web/lib/citas-flujo.ts"));
  if (!cs.includes('? "no_llego" : conf && (!d || road) && o.det.lic_vencida ? "lic_vencida" : road ? "camino"') || !cs.includes('const pierde = (razon === "tarde" || razon === "camino") && ')) falla(G, "apps/web/lib/citas-salidas.ts", 0, "con la licencia vencida, cancelar cuesta: el aviso promete que no y que vuelve todo");
  if (!cf.includes('lic = S.razon === "lic_vencida"') || !cf.includes('nadie ? "no_llego" : lic ? "lic_vencida" : conf ?') || !cf.includes('if (!nadie && !lic && typeof o.det?.plan === "string"') || !cf.includes('reponerVisita(c, o.id, lic ? "licencia" : "nollego")')) falla(G, "apps/web/lib/citas-flujo.ts", 0, "la cita cancelada por la licencia vencida no lo guarda, o no repone la visita de un plan");
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x) && x > "0850" && !M.endsWith(x))) if (/function licencia_para\(/.test(u(readFileSync(`${DM}/${f}`, "utf8")))) falla(G, `${DM}/${f}`, 0, "otra migración cambia licencia_para: revisa este guardián con ella");
}
