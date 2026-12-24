import "server-only";
import { idioma, type Lang } from "./idioma";

/* S-46 · Lo que lee el negocio cuando el equipo frena algo por seguridad: una frase fija y neutra de esta lista, y qué puede hacer. Lo que escribe el equipo queda interno (la
   auditoría y el Super Admin). Nunca dice cuántos reportes hay ni de dónde vienen. Con «otra cosa» el negocio sigue leyendo el motivo que escribió el equipo. Todo el que le enseñe al
   negocio un motivo del equipo pasa por aquí. Guardián frenarPorSeguridad. */
export type QueFrenado = "pagina" | "anuncio" | "persona" | "vacante" | "evento";
type Bi = { es: string; en: string };
/* Los que también van dentro de una consulta, como constantes sueltas (así sql9u las enumera): la frase y qué hacer. Sin comillas simples. */
export const ANUNCIO_ES = "Estamos revisando este anuncio por seguridad. Si crees que es un error, escribe a Soporte";
export const ANUNCIO_EN = "We are reviewing this listing for safety. If you think it is a mistake, contact Support";
export const VACANTE_ES = "Estamos revisando esta vacante por seguridad. Si crees que es un error, escribe a Soporte";
export const VACANTE_EN = "We are reviewing this job opening for safety. If you think it is a mistake, contact Support";
export const EVENTO_ES = "Estamos revisando tu evento por seguridad";
export const EVENTO_EN = "We are reviewing your event for safety"; // qué hacer: el botón «Apelar» va a su lado
/* La frase y qué hacer. */
export const MOTIVO: Record<QueFrenado, Bi> = {
  pagina: { es: "Estamos revisando tu página por seguridad. Si crees que es un error, escribe a Soporte", en: "We are reviewing your page for safety. If you think it is a mistake, contact Support" },
  persona: { es: "Estamos revisando su perfil por seguridad. Si crees que es un error, escribe a Soporte", en: "We are reviewing their profile for safety. If you think it is a mistake, contact Support" },
  anuncio: { es: ANUNCIO_ES, en: ANUNCIO_EN }, vacante: { es: VACANTE_ES, en: VACANTE_EN }, evento: { es: EVENTO_ES, en: EVENTO_EN },
};
/* Solo la frase, para el aviso de la página, que ya dice qué hacer. */
export const FRASE_PAGINA: Bi = { es: "Estamos revisando tu página por seguridad", en: "We are reviewing your page for safety" };

/* Las marcas de una revisión por posible estafa (lib/ayuda-estafa.ts), que llevan el número de la solicitud. */
const MARCAS = ["Pausa por revisión de To'Latino", "Retirado por To'Latino"];
const deRevision = (motivo: string | null | undefined) => !!motivo && MARCAS.some((m) => motivo.startsWith(m));

/* El idioma de quien mira (español fuera de una petición). */
export const lenguaDe = (): Promise<Lang> => idioma().catch(() => "es" as Lang);
/* El motivo que lee el negocio, ya leído de la base. */
export const motivoParaNegocio = <T extends string | null | undefined>(q: QueFrenado, motivo: T, causa: string | null | undefined, lang: Lang): T | string =>
  causa === "seguridad" || deRevision(motivo) ? MOTIVO[q][lang] : motivo;
/* Lo mismo dentro de una consulta: `motivo` y `causa` son columnas escritas en el código y `frase` una de las constantes de arriba, nunca algo que llega de fuera. */
export const motivoNegocioSql = (motivo: string, causa: string, frase: string): string =>
  `case when ${causa} = 'seguridad' or ${motivo} like 'Pausa por revisión de To''Latino%' or ${motivo} like 'Retirado por To''Latino%' then '${frase}' else ${motivo} end`;
