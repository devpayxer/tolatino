// 23 dic · Seguridad · S-36 · Guardián loPrivadoDeLaCita (datos personales), Doctores y Profesionales:
//   (1) borrarNotas (lib/citas-flujo.ts) vacía JUNTOS la nota, el motivo o la situación, el nombre del paciente y su edad, y de los detalles «para quién» y el seguro
//       (queda solo si lo aceptaron); alcanza las filas sin motivo y las citas que no llegan a cerrarse; por tandas, con el índice 0806;
//   (2) el seguro, los 4 últimos y «para quién» llegan al panel solo con la cita viva y nunca en la vista del equipo, y la pantalla no deja filas vacías;
//   (4) S-121: pasada la cita, el panel recibe lo mismo con seguro que sin él;
//   (3) junto al nombre de quien escribe una reseña no salen lo que pagó, el total, el seguro ni los servicios que recomienda: toda tarjeta pasa por publicable.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesPrivadoCita.cjs. Prueba: pruebas/e2e/privado-cita.cjs.
const G = "loPrivadoDeLaCita";
export const NOMBRE = G;
const una = (t) => t.replace(/\s+/g, " ");

export function loPrivadoDeLaCita({ readFileSync, existsSync, falla, sinComent, codigo }) {
  const L = "apps/web/lib/", CF = `${L}citas-flujo.ts`, CP = `${L}citas-panel.ts`, R = `${L}resenas.ts`, RF = `${L}resenas-filtro.ts`, PC = "apps/web/app/panel/Citas.tsx",
    RT = "apps/web/app/(app)/n/[id]/Resenas.tsx", ES = "apps/web/app/(app)/n/[id]/resena/Escribir.tsx", M = "packages/db/migrations/1325_privado_de_la_cita_respuestas_idx.sql";
  for (const f of [CF, CP, R, RF, PC, RT, ES, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de lo privado de una cita");
  const pide = (t, f, trozo, msg) => { if (!t.includes(trozo)) falla(G, f, 0, msg); };

  // (1) El borrado.
  const cf = una(sinComent(CF)), i = cf.indexOf("async function borrarNotas() {"), b = i < 0 ? "" : cf.slice(i, cf.indexOf("const DIAS_ENTRADA", i));
  const FALTA = "(p.note_enc is not null or p.answers_enc is not null or p.patient_enc is not null or p.patient_age is not null or p.purge_at is null or coalesce(p.reason, 'destinatario') <> 'destinatario') and coalesce(p.reason, '') not in ('nino', 'fe', 'casa', 'otro')";
  pide(cf, CF, 'const DIAS_PRIVADO = cfgSql("sp_notas_purga_dias");', "los días de lo privado de una cita salen de Configuración (sp_notas_purga_dias)");
  pide(cf, CF, "await borrarNotas()", "el barrido de citas no borra lo privado");
  pide(b, CF, `where ${FALTA}`, "borrarNotas alcanza cualquier cita con algo privado, también sin motivo, y deja lo de los niños, la iglesia y la casa a su barrido");
  pide(b, CF, "set note_enc = null, answers_enc = null, near_enc = null, close_code = null, patient_enc = null, patient_age = null, interp = false, reason = case when p.reason = 'destinatario' then p.reason end, purge_at = now()", "borrarNotas vacía juntos la nota, las respuestas, el motivo, el nombre del paciente y su edad");
  pide(b, CF, "(o.details - 'para' - 'seguro') || case when jsonb_typeof(o.details->'seguro') = 'object' and coalesce(o.details->'seguro'->>'kind', '') <> 'none' then jsonb_build_object('seguro', jsonb_build_object('acepta',", "«para quién» y el seguro salen con la nota: queda solo si lo aceptaron");
  pide(b, CF, "o.status in ('done', 'cancelled', 'expired', 'declined') and coalesce(o.done_at, o.cancelled_at, o.updated_at) < now() - make_interval(days => ${DIAS_PRIVADO})", "el plazo corre desde que la cita termina");
  pide(b, CF, "o.kind = 'appointment' and o.status in ('pending', 'change_proposed', 'confirmed') and coalesce(o.scheduled_at, o.sent_at) < now() - make_interval(days => ${ESPERA_TOTAL_DIAS} + ${DIAS_PRIVADO})", "lo privado de una cita que no llega a cerrarse también vence, desde su fecha");
  pide(b, CF, "limit 500 for update of p, o skip locked", "el borrado va por tandas y sin esperar por una cita tomada");
  pide(una(readFileSync(M, "utf8")), M, `on op_private (operation_id) where ${FALTA.replaceAll("p.", "")};`, "el índice de lo que falta por borrar usa la misma condición que borrarNotas");

  // (2) El panel.
  const cp = una(sinComent(CP));
  pide(cp, CP, "o.status in ('pending', 'change_proposed', 'confirmed') as viva,", "el panel no sabe si la cita sigue viva");
  pide(cp, CP, "const viva = !soloLectura() && r.viva, seg = viva ? z.seguro ?? null : null,", "el seguro, solo con la cita viva y nunca en la vista del equipo");
  pide(cp, CP, 'return { seguro: seg?.nombre ?? null, acepta: !!seg?.acepta, ninguno: seg?.kind === "none", last4: seg?.last4 ?? null, para: viva ? z.para ?? null : null,', "el seguro, los 4 últimos y «para quién» salen de lo que se puede ver");
  pide(cp, CP, 'para: d.rubro === "salud" || d.rubro === "pro" ? "me" : d.para ?? "me",', "«para quién» de una cita de Doctores o Profesionales no sale por otro lado");
  if ((cp.match(/z\.seguro\b/g) ?? []).length !== 1 || (cp.match(/\.last4\b/g) ?? []).length !== 1) falla(G, CP, 0, "el panel lee el seguro de la cita sin pasar por «viva»");
  const pc = una(sinComent(PC));
  pide(pc, PC, '...(s.para !== "mascota" && (s.ninguno || s.seguro) ? [{ k: E2("SEGURO", "INSURANCE")', "sin seguro que enseñar, la fila SEGURO no sale");
  pide(pc, PC, '...(s.para ? [{ k: E2("PARA", "FOR")', "sin «para quién», la fila PARA no sale");
  // (4) S-121 · Pasada la cita, nada distinto con seguro que sin él: ni el texto del precio, ni el total, ni los pasos que lo cuentan.
  pide(cp, CP, 'S.precioDeSesion(viva || z.gratis ? { es: corto(z.precio?.es ?? ""), en: corto(z.precio?.en ?? "") } : { es: "", en: "" } , ses,', "pasada la cita, el texto del precio delata si usó un seguro");
  pide(cp, CP, "if (r.salud && !r.viva) r.total = 0;", "pasada la cita, el total delata si usó un seguro");
  pide(cp, CP, '!((soloLectura() || !r.viva) && r.salud && e.kind === "declined" && r.st !== "no")', "pasada la cita, la línea de tiempo cuenta que no aceptaron su seguro");
  pide(cp, CP, '((soloLectura() || (!r.viva && e.kind === "accepted")) && r.salud ? null : e.note)', "pasada la cita, la línea de tiempo cuenta que siguió sin seguro");
  const EX = "apps/web/lib/datos/exportar.ts", ex = sinComent(EX);
  if (!ex.includes("const DE_DOCTORES = `(coalesce(o.details->>'rubro', '') = 'salud' or exists (select 1 from businesses sb where sb.id = o.business_id and sb.category_id = 'NEG-SALUD'))`;")) falla(G, EX, 0, "el archivo del negocio no sabe cuál cita es de Doctores");
  if (!ex.includes("siD = (que: string, col: string) => siX(`case when ${DE_DOCTORES} then null else ${que} end`, col);") || !["subtotal_cents", "tax_cents", "discount_cents", "total_cents"].every((k) => new RegExp(`\\$\\{siD\\("[^"]*", "${k}"\\)\\}`).test(ex)) || !ex.includes("sum(case when ${SUYO} and not ${DE_DOCTORES} then")) falla(G, EX, 0, "el archivo del negocio trae el importe de una cita de Doctores");
  // Quién puede nombrar el seguro de una cita (details.seguro.last4): quien la crea y el panel.
  for (const f of codigo) if (/^apps\/web\/(lib|app)\/.*\.tsx?$/.test(f) && f !== CP && /details->'seguro'->>?'(?:last4|insurer|plan|nombre)'|seguro,(?:last4|insurer|plan|nombre)\}/.test(sinComent(f))) falla(G, f, 0, "lee de quién es el seguro de una cita: de una cita solo se lee si lo aceptaron");

  // (3) Las reseñas.
  const rf = una(sinComent(RF)), r = una(sinComent(R));
  pide(rf, RF, '{ "NEG-SALUD": "salud", "NEG-PRO": "pro" }', "Doctores y Profesionales son las categorías reservadas");
  pide(rf, RF, 'for (const k of ["pago", "tot", "seg", "segOk"]) delete facts[k]; delete answers.seguro; return { facts: facts as F, answers: answers as A, rec: [], sp };', "publicable quita lo que pagó, el total, el seguro y los servicios que recomienda");
  pide(r, R, "v = publicable(x.cat, todo), w = edita ? todo : v;", "toda tarjeta de reseña pasa por publicable");
  pide(r, R, "answers: w.answers, facts: w.facts, sp: v.sp,", "la tarjeta sale con lo que se puede publicar");
  pide(r, R, "rec: w.rec, reply:", "la tarjeta sale con lo que se puede publicar (los servicios que recomienda)");
  if ((r.match(/tarjeta\((?:\w|\.|\[|\])+, true\)/g) ?? []).length !== 1 || !r.includes("mia: mia ? { ...tarjeta(mia, true),") || /map\(tarjeta\)/.test(r)) falla(G, R, 0, "la reseña entera solo la recibe quien la escribió, al editarla (paraEscribir)");
  if (/\bx\.(?:facts|rec_names)\b/.test(r.replace("facts: x.facts ?? {}, answers: x.answers ?? {}, rec: x.rec_names ?? []", "").replace("x.facts?.late", ""))) falla(G, R, 0, "una reseña sale sin pasar por publicable");
  const rt = una(sinComent(RT)), k = rt.indexOf("if (c.sp) {"), sp = k < 0 ? "" : rt.slice(k, rt.indexOf("return f.slice(0, 6);", k));
  if (!sp || /F\.(?:seg|segOk|tot|pago)\b|A\.seguro/.test(sp)) falla(G, RT, 0, "la tarjeta de Doctores o Profesionales pinta el seguro o lo que costó");
  const es = una(sinComent(ES));
  if (!es.includes("rec: reservada ? [] :") || !es.includes("reservada ? { ...ans, seguro: undefined } : ans") || (es.match(/Esto lo ves solo tú\. Tu reseña no muestra/g) ?? []).length !== 2) falla(G, ES, 0, "«Así la van a ver» de Doctores o Profesionales enseña o promete algo que la reseña no publica");
}
