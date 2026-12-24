/* 24 dic (carril Confianza, pieza 2) · Derechos de autor: lo que comparten el formulario, Mi cuenta y el Super Admin (sin servidor). */
export type Bi = { es: string; en: string };
export type CosaD = "com_post" | "com_comment" | "post_comment" | "review" | "media" | "post" | "job" | "event" | "item";
export const COSA_D: Record<CosaD | "page", Bi> = {
  com_post: { es: "Publicación", en: "Post" }, com_comment: { es: "Comentario", en: "Comment" }, post_comment: { es: "Comentario de una novedad", en: "Comment on an update" }, review: { es: "Reseña", en: "Review" },
  media: { es: "Foto", en: "Photo" }, post: { es: "Novedad", en: "Update" }, job: { es: "Vacante", en: "Job opening" }, event: { es: "Evento", en: "Event" }, item: { es: "Producto, plato o propiedad", en: "Product, dish or property" },
  page: { es: "Página de un negocio", en: "Business page" },
};
export const MAX_ENLACES = 10;
/* Las tres frases van aparte: cada una es una casilla. */
export const FRASES: Record<"buenaFe" | "exacto" | "perjurio", Bi> = {
  buenaFe: { es: "Creo de buena fe que el dueño de la obra, su agente o la ley no autorizaron este uso.", en: "I believe in good faith that the owner of the work, their agent or the law did not authorize this use." },
  exacto: { es: "Lo que digo en este aviso es exacto.", en: "What I say in this notice is accurate." },
  perjurio: { es: "Bajo pena de perjurio: soy el dueño de los derechos o estoy autorizado para actuar por él.", en: "Under penalty of perjury: I am the owner of the rights or I am authorized to act for them." },
};
export const FRASES_CONTRA: Record<"error" | "corte" | "notificar", Bi> = {
  error: { es: "Bajo pena de perjurio: creo de buena fe que lo quitaron por un error o porque lo confundieron con otra cosa.", en: "Under penalty of perjury: I believe in good faith that it was removed by mistake or because it was mistaken for something else." },
  corte: { es: "Acepto la corte federal del distrito de mi dirección. Si vivo fuera de EE. UU., la del distrito de To’Latino.", en: "I accept the federal court of the district of my address. If I live outside the U.S., the one for To’Latino’s district." },
  notificar: { es: "Acepto que quien mandó el aviso, o su agente, me notifique una demanda.", en: "I accept that the person who sent the notice, or their agent, may serve me with a lawsuit." },
};
export type EntradaAviso = { nombre: string; direccion: string; telefono: string; correo: string; obra: string; enlaces: { url: string; detalle: string }[]; buenaFe: boolean; exacto: boolean; perjurio: boolean; firma: string; web?: string };
export type EntradaContra = { nombre: string; direccion: string; telefono: string; error: boolean; corte: boolean; notificar: boolean; firma: string };
export type CampoAviso = "nombre" | "direccion" | "telefono" | "correo" | "obra" | "enlaces" | "frases" | "firma";
export type Datos = { nombre: string; direccion: string; telefono: string; correo: string; firma: string };
