// 24 dic · Guardián unVotoPorAparato (docs/diseno/plan/carril-confianza.md §5): en una encuesta (Comunidad y Novedades) cuenta un voto por aparato.
//   (1) quién comparte aparato lo decide pts_mismo_dispositivo, la regla de los puntos: no hay otra;
//   (2) la pregunta va con el candado de esa encuesta, en la transacción del voto y antes de escribirlo; ningún otro sitio de la app escribe un voto de encuesta;
//   (3) el aparato sale de la petición (cookie del servidor), no de la pantalla;
//   (4) quien ya no puede votar no ve los resultados hasta que cierre (con pocos votos dirían qué votó la otra persona), y el mensaje no dice quién ni qué.
// Al revés: pruebas/alreves/alrevesVotoAparatoLicencia.cjs. Prueba: pruebas/e2e/encuesta-un-voto.cjs.
const G = "unVotoPorAparato";
export const NOMBRE = G;
const L = "apps/web/lib", V = `${L}/voto-aparato.ts`, H = `${L}/comunidad-hilo.ts`, N = `${L}/novedades.ts`, C = `${L}/comunidad.ts`, AP = "apps/web/app/(app)";
export function unVotoPorAparato({ codigo, existsSync, falla, sinComent }) {
  if (!existsSync(V)) return falla(G, V, 0, "falta la regla de un voto por aparato");
  const js = (f) => sinComent(f).replace(/\s+/g, " "), fn = (t, n) => t.slice(t.indexOf(`function ${n}(`)).split("export async function ")[0], v = js(V);
  if (!v.includes("and pts_mismo_dispositivo(${yo}, ${otra}, ${dev}))`") || !v.includes("`(${otra} <> ${yo} and")) falla(G, V, 0, "quién comparte aparato ya no lo decide la regla de los puntos");
  if (!v.includes("await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`encuesta:${donde}:${post}`])")) falla(G, V, 0, "el candado ya no es de su encuesta");
  for (const [f, t, d, si] of [[H, "com_poll_votes", "comunidad", "if (!v.aparato) {"], [N, "post_poll_votes", "novedad", "if (v.aparato) return no(YA_VOTO_APARATO.es, YA_VOTO_APARATO.en);"]]) {
    const b = fn(js(f), "votarEncuesta"), k = b.indexOf(`await candadoEncuesta(c, "${d}", id);`), i = b.indexOf(`from ${t} va where va.post_id = $1::bigint and \${DE_SU_APARATO_SQL("va.user_id", "$2::uuid", "$3::uuid")}`), s = b.indexOf(si), w = b.indexOf(`insert into ${t}`);
    if (k < 0 || i < k) falla(G, f, 0, "la pregunta del aparato va sin el candado de su encuesta: dos a la vez contarían dos");
    if (i < 0 || s < i || w < s) falla(G, f, 0, "el voto se escribe aunque ya se votó desde ese aparato");
    if (!b.includes("no(YA_VOTO_APARATO.es, YA_VOTO_APARATO.en)")) falla(G, f, 0, "a quien ya no puede votar no se le dice por qué");
  }
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && f !== H && f !== N && /insert into (?:com|post)_poll_votes/.test(sinComent(f))) falla(G, f, 0, "un voto de encuesta se escribe fuera de votarEncuesta");
  for (const [f, t] of [[`${AP}/comunidad/acciones.ts`, "Number(opt), await dispositivo(true), await dondeEsta(q.u))"], [`${AP}/n/[id]/acciones-novedades.ts`, "Number(opt), await dispositivo(true))"]]) if (!js(f).includes(t)) falla(G, f, 0, "el voto ya no lleva el aparato de la petición");
  if (!js(C).includes('from com_poll_votes va where va.post_id = x.id and ${DE_SU_APARATO_SQL(') || !js(C).includes("const ver = mio != null || cerrada, n") || !js(N).includes("n: x.poll_mine != null ? x.poll_n[i] ?? 0 : 0") || !js(N).includes('from post_poll_votes va where va.post_id = p.id and ${DE_SU_APARATO_SQL(')) falla(G, C, 0, "los resultados salen antes de votar: a otra cuenta del mismo aparato le dirían qué se votó");
}
