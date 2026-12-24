// 24 dic · Guardián noPudeEntrar (dinero y datos personales: CE, nace con su «al revés»). «No había nadie» cuando el cliente avisó que no estaría y dejó cómo entrar (lib/no-pude-entrar.ts).
//   (1) citaPaso pide la ausencia ANTES de escribir que nadie estaba, y sin ella no sigue.   (2) Hace falta todo: la llamada desde la app después de «Llegué», el motivo de la lista, qué pasó y la foto.   (3) La foto es
//   privada, de quien la manda, reciente y de ninguna otra cita; la ven las dos partes.   (4) El depósito se dice «en revisión».   (5) Contestar es la Ayuda de siempre, directa al equipo, también sin depósito.
//   (6) Esa foto no se pone después en otra cosa: ni la base la cambia de dueño ni tomarFotoNueva la da por libre.   (7) El tope de Ayudas del día no impide contestar dentro del plazo.
// Al revés: pruebas/alreves/alrevesNoPudeEntrar.cjs. De verdad: pruebas/e2e/no-pude-entrar.cjs.
export const NOMBRE = "noPudeEntrar";
const L = "apps/web/lib/", X = `${L}no-pude-entrar.ts`, T = `${L}no-pude-entrar-texto.ts`, F = `${L}citas-flujo.ts`, P = `${L}fotos-privadas.ts`, A = `${L}ayuda-cita.ts`, W = `${L}espera-respuesta.ts`, N = `${L}foto-nueva.ts`, M = "packages/db/migrations/0767_foto_de_una_ausencia.sql";
export function noPudeEntrar({ existsSync, falla, sinComent, ultimaFn }) {
  for (const f of [X, T, F, P, A, W, N, M]) if (!existsSync(f)) return falla(NOMBRE, f, 0, "falta una pieza de «No pude entrar»");
  const mal = (f, m) => falla(NOMBRE, f, 0, m), u = (f) => sinComent(f).replace(/\s+/g, " "), x = u(X), t = u(T), f = u(F), a = u(A);
  const orden = (z, ...p) => { let i = -1; for (const y of p) { i = z.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  if (!orden(f, 'llegadaPuede(o, "nadie")', "avisoAusente(o.det) ? await import", "await E.anotarAusencia(c, o.id, actorId, ausencia)", "if (aus && !aus.ok) return aus;", "status_detail = 'noshow'")) mal(F, "se pide por qué no se pudo entrar antes de marcarlo");
  if (!orden(x, "const falta = faltaParaEntrar(", "llamo: await llamoAlCliente(c, opId)", "if (falta) return { ok: false, msg: falta };", "if (!limpia.ok) return limpia;", "if (!m.rowCount) return no(", "esperaDeRespuesta(c,")) mal(X, "hace falta todo antes de anotarlo");
  for (const k of ["llamo", "motivo", "nota", "foto"]) if (!t.includes(`if (!x.${k}) F.push(`)) mal(T, `falta ${k}: se dice`);
  if (!/e\.kind = 'called' and e\.actor = 'member' and e\.at >= coalesce\(\(select max\(l\.at\) from operation_events l where l\.operation_id = o\.id and l\.kind = 'arrived'\), 'infinity'::timestamptz\)/.test(x)) mal(X, "cuenta la llamada hecha después de «Llegué»");
  if (!x.includes("m.uploaded_by = $2::uuid and m.private and m.owner_kind = 'user' and m.status = 'visible' and m.created_at > now() - interval '1 day'") || !x.includes("not exists (select 1 from operations o where o.kind = 'appointment' and o.details ? 'ausencia' and o.details #>> '{ausencia,foto}' = m.id::text)")) mal(X, "la foto es privada, de quien la manda y de ninguna otra cita");
  if (!u(P).includes("select o.user_id, o.business_id, o.id from m join operations o on m.owner_kind = 'user' and o.details ? 'ausencia' and o.details #>> '{ausencia,foto}' = m.id::text")) mal(P, "la foto la ven las dos partes de esa cita");
  if (!f.includes('"cita_noentro", E.avisoNoEntro(aus, queda)') || !x.includes("dinero: queda ? { es: ` Tu depósito de ${usd(queda)} está en revisión.`")) mal(F, "al cliente se le dice que el depósito está en revisión");
  if (!a.includes("const NO_ENTRO = `(o.status_detail = 'noshow' and o.details ? 'ausencia')`;") || !a.includes("(o.dep || o.aus)") || !a.includes("(conDep || o.aus)") || !orden(a, "alEquipo ||= o.aus;", "if (alEquipo) {")) mal(A, "contestar es la Ayuda, directa al equipo, con o sin depósito");
  if (!u(W).includes("and not o.details ? $2::text returning")) mal(W, "la hora límite se escribe una sola vez");
  if (!ultimaFn("media_foto_puesta").replace(/\s+/g, " ").includes("or exists (select 1 from operations o where o.details ? 'ausencia' and o.details #>> '{ausencia,foto}' = old.id::text) then raise exception")) mal(M, "la base no deja poner esa foto en otra cosa");
  if (!u(N).includes("and not exists (select 1 from operations a where a.details ? 'ausencia' and a.details #>> '{ausencia,foto}' = m.id::text)")) mal(N, "la foto de «No pude entrar» no está libre");
  if (!orden(x, "await c.query(`select 1 from media where id = $1::uuid for update`, [foto]);", "const m = await c.query(`select 1 from media m")) mal(X, "primero toma la fila de la foto y después mira dónde está puesta");
  if (!a.includes("${NO_ENTRO} and (o.details #>> '{ausencia,hasta}')::timestamptz > now() as plazo") || !a.includes("if (n >= tope && !directo(reason, rubro) && !o.plazo) return no(")) mal(A, "el tope del día no impide contestar dentro del plazo");
}
