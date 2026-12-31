/* 31 dic (ML) · Las frases del dibujo aprobado para lo que llega ya escrito del archivo de siempre (menús, hojas y avisos) o de la base (cómo se ganan los puntos). Solo se cambian al
   pintar en la app nueva: lo que no está aquí (errores del servidor, plazos, seguridad, bloquear) sale tal cual. */
const FIJAS: Record<string, string> = {
  // Menús: lo de una publicación, un comentario y una conversación
  "Desde Sargento Mayor, una al mes: sale 7 días en «Recomendados por vecinos». El muro no cambia.": "Desde Sargento Mayor, una al mes", "From Sergeant Major, one a month: it shows 7 days in «Recommended by neighbors». The feed does not change.": "From Sergeant Major, one a month",
  "Tendrás 10 segundos para deshacerlo.": "Tienes 10 segundos para deshacerlo", "You will have 10 seconds to undo it.": "You have 10 seconds to undo it",
  "Deja de verse en la Comunidad. Puedes deshacerlo en los siguientes 10 segundos.": "Deja de verse en Comunidad.", "It stops showing in the Community. You can undo it in the next 10 seconds.": "It stops showing in Community.",
  "Copia el enlace. Solo lo abren vecinos con cuenta.": "", "Copies the link. Only neighbors with an account can open it.": "",
  "No verás lo que publica. No se entera.": "No verás lo que publica. No se entera", "You won't see their posts. They won't know.": "You won't see their posts. They won't know",
  "No te ve ni te puede escribir.": "No te ve ni te puede escribir", "They can't see you or message you.": "They can't see you or message you",
  "Ya no la verás. Lo revisamos en 48 h.": "Ya no la verás. La revisamos en 48 horas", "Ya no lo verás. Lo revisamos en 48 h.": "Ya no lo verás. Lo revisamos en 48 horas", "You won't see it anymore. We review it within 48 h.": "You won't see it anymore. We review it within 48 hours",
  "Dejas de ver lo que publica. Lo revisamos en 48 h.": "Dejas de ver lo que publica. Lo revisamos en 48 horas", "You stop seeing their posts. We review it within 48 h.": "You stop seeing their posts. We review it within 48 hours",
  "Editar comentario": "Editar", "Edit comment": "Edit", "Borrar comentario": "Borrar", "Delete comment": "Delete", "Reportar comentario": "Reportar", "Report comment": "Report",
  "Deja de verse en el hilo.": "", "It stops showing in the thread.": "", "Pasa a ser la respuesta que te sirvió.": "", "It becomes the answer that helped you.": "",
  "Si tiene respuestas, queda «Comentario eliminado».": "Deja de verse en la conversación.", "If it has replies, it shows as «Comment deleted».": "It stops showing in the conversation.",
  "Te siguen llegando sus mensajes, sin aviso. No se entera.": "Te siguen llegando, sin aviso", "Their messages still arrive, without a notice. They won't know.": "They still arrive, without a notice",
  "¿Algo más que debamos saber?": "¿Algo más?", "Anything else we should know?": "Anything else?",
  // Avisos de abajo
  "La quitaste de guardados.": "Quitada de guardados", "Guardada en Mi cuenta.": "Guardada en Mi cuenta", "Removed from saved.": "Removed from saved", "Saved to My account.": "Saved to My account",
  "Enlace copiado. Solo lo abren vecinos con cuenta.": "Enlace copiado. Solo lo abren vecinos con cuenta", "Link copied. Only neighbors with an account can open it.": "Link copied. Only neighbors with an account can open it",
  "Publicación borrada.": "Publicación borrada", "Post deleted.": "Post deleted", "Comentario borrado.": "Comentario borrado", "Comment deleted.": "Comment deleted",
  "Comentario publicado.": "Comentario publicado", "Comment posted.": "Comment posted", "Respuesta publicada.": "Respuesta publicada", "Reply posted.": "Reply posted",
  "Cambios guardados.": "Cambios guardados", "Changes saved.": "Changes saved", "Guardado.": "Guardado", "Saved.": "Saved",
  "Lo tuyo lo votan los demás.": "Lo tuyo lo votan los demás", "Others vote on yours.": "Others vote on yours", "Others vote on your posts.": "Others vote on yours",
  "Esta la recomendaste tú.": "Esta la recomendaste tú", "You recommended this one.": "You recommended this one",
  // Rango: cómo se ganan los puntos y qué pide cada uno
  "Voto + en tu publicación": "Voto a favor en tu publicación", "Voto + en tu comentario": "Voto a favor en tu comentario", "Reseña verificada de un negocio": "Reseña verificada", "Verified business review": "Verified review",
  "«Yo también» o «Sumar mi voto» en tu recomendación": "Un vecino suma su voto a tu recomendación", "«Me too» or «Add my vote» on your recommendation": "A neighbor adds their vote to your recommendation",
  "Top de la ciudad · 3 plazas": "Los 3 primeros de la ciudad", "Top of the city · 3 seats": "The top 3 in the city", "Por invitación del equipo": "Lo invita el equipo", "By team invitation": "Invited by the team",
  // Monedas
  "Quedar entre los 3 primeros de la Tabla del Barrio del mes": "Quedar entre los 3 primeros del mes", "Finishing in the top 3 of the monthly Neighborhood Table": "Finishing in the month's top 3",
};
/* Las que llevan un nombre dentro. */
const CON_NOMBRE: [RegExp, string][] = [
  [/^(Silenciaste a .+)\. No se entera\.$/, "$1"], [/^(You muted .+)\. They won't know\.$/, "$1"], [/^(Bloqueaste a .+|You blocked .+)\.$/, "$1"],
  [/^(Sigues a .+)\. Lo que publique sale en Siguiendo\.$/, "$1"], [/^(You follow .+)\. Their posts show in Following\.$/, "$1"], [/^(Dejaste de seguir a .+|You unfollowed .+)\.$/, "$1"],
  [/^(Sumaste tu voto a .+|You added your vote to .+)\.$/, "$1"], [/^Quitaste tu voto a .+\.$/, "Quitaste tu voto"], [/^You removed your vote from .+\.$/, "You removed your vote"],
  [/^Marcaste que te sirvió\. (Le avisamos a .+)\.$/, "$1"], [/^Marked as helpful\. (We let .+ know)\.$/, "$1"],
];
export function delDibujo(s: string): string {
  const f = FIJAS[s];
  if (f !== undefined) return f;
  for (const [r, x] of CON_NOMBRE) if (r.test(s)) return s.replace(r, x);
  return s;
}
/* Lo que pide un rango: «5 comentarios con votos +» → «5 comentarios con votos». */
export const sinMas = (s: string) => delDibujo(s).replace(/(votos?) \+/g, "$1");
/* «Se restó · Voto + en tu publicación (borrado)» se lee como una frase: «Se restó: voto a favor en tu publicación». Lo que se quitó por las reglas lo sigue diciendo. */
export const delPunto = (s: string) => s.replace(/ \((borrado|deleted)\)$/, "").replace(/^([^·]+) · (.+?)( \([^)]*\))?$/, (_, a: string, b: string, c: string | undefined) => { const f = delDibujo(b); return `${a}: ${f.charAt(0).toLowerCase()}${f.slice(1)}${c ?? ""}`; });
