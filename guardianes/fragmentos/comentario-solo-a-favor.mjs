// 23 dic (Confianza · pieza 5) · Guardián comentarioSoloAFavor: en comentarios y respuestas no hay voto en contra.
//   (1) comVotarCm rechaza lo que no sea 1 (antes convertía cualquier cosa en -1) y manda un 1 fijo;
//   (2) votar() lo rechaza también para un comentario;
//   (3) la base lo exige (1232: la regla en com_votes y fuera los que había) y nada posterior la quita.
// Al revés: pruebas/alreves/alrevesVotosFoto.cjs. Prueba: pruebas/e2e/votos-y-foto.cjs.
const G = "comentarioSoloAFavor";
export const NOMBRE = G;
const A = "apps/web/app/(app)/comunidad/acciones.ts", H = "apps/web/lib/comunidad-hilo.ts", DM = "packages/db/migrations", M = `${DM}/1232_comentarios_solo_a_favor.sql`;
const u = (t) => t.replace(/\s+/g, " ");

export function comentarioSoloAFavor({ readFileSync, readdirSync, existsSync, falla, sinComent }) {
  for (const f of [A, H, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del voto en comentarios");
  const t = u(sinComent(A)), i = t.indexOf("export async function comVotarCm("), c = i < 0 ? "" : t.slice(i, t.indexOf("export async function ", i + 10));
  const corta = c.indexOf("if (v !== 1) return"), llama = c.indexOf('return votar(q.u.id, "comment", texto(id, 20), 1,');
  if (corta < 0 || llama < 0 || corta > llama) falla(G, A, 0, "comVotarCm no rechaza lo que no sea «a favor» antes de votar");
  const h = u(sinComent(H)), j = h.indexOf("export async function votar("), v = j < 0 ? "" : h.slice(j, h.indexOf("com_votar(", j));
  if (!v.includes('if (kind === "comment" && v !== 1) return')) falla(G, H, 0, "votar() deja pasar un voto en contra en un comentario");
  const sql = (f) => u(readFileSync(f, "utf8").replace(/--.*$/gm, ""));
  if (!sql(M).includes("add constraint com_votes_comentario_a_favor check (target_kind <> 'comment' or v = 1)")) falla(G, M, 0, "la base acepta un voto en contra en un comentario");
  if (!sql(M).includes("delete from com_votes where target_kind = 'comment' and v = -1;")) falla(G, M, 0, "los votos en contra que había en comentarios siguen contando");
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x) && x > "1232_z")) if (/drop constraint[^;]*com_votes_comentario_a_favor/i.test(sql(`${DM}/${f}`)))
    falla(G, `${DM}/${f}`, 0, "una migración posterior quita la regla del voto en comentarios");
}
