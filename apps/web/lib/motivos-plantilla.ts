/* 23 dic (TAR-4) · Los motivos de plantilla de la moderación, en un solo sitio: el equipo los elige en el Super Admin (en el idioma de quien decide) y se guardan como un solo texto;
   quien los recibe los lee en el suyo. motivoBi() busca el texto EXACTO (en cualquiera de los dos idiomas) y devuelve el par; lo escrito a mano sale como se escribió.
   Sin base ni pantalla: lo usan el Super Admin, el servidor y las pantallas de la persona. Guardián sancionLevantada. */
import { PLANTILLAS_USR } from "./sanciones";
type Bi = { es: string; en: string };
type EF = (es: string, en: string) => string;

export const PLANT_COM = (E2: EF): Record<"ocultar" | "queda" | "usr" | "levantar" | "mantener" | "foto", string[]> => ({
  ocultar: [E2("Venta, spam o cadena", "Sales, spam or chain message"), E2("Datos de otra persona", "Someone else's personal info"), E2("Insulto o acoso", "Insult or harassment"), E2("Lenguaje discriminatorio", "Discriminatory language"), E2("Información falsa", "False information"), E2("Se recomienda a sí mismo", "Self-promotion")],
  queda: [E2("No rompe las reglas del barrio", "Doesn't break the neighborhood rules"), E2("Es una opinión", "It's an opinion"), E2("El reporte no trae evidencia", "The report has no evidence")],
  usr: PLANTILLAS_USR(E2),
  levantar: [E2("Tenía razón: no rompe las reglas", "They were right: it doesn't break the rules"), E2("El contexto lo justifica", "The context justifies it"), E2("Primera vez: basta con la advertencia", "First time: a warning is enough")],
  mantener: [E2("Rompe las reglas del barrio", "Breaks the neighborhood rules"), E2("Reincidente", "Repeat offender"), E2("La evidencia lo sostiene", "The evidence supports it")],
  foto: [E2("Desnudez", "Nudity"), E2("Violencia", "Violence"), E2("Muestra a otra persona sin permiso", "Shows another person without permission"), E2("Es publicidad", "It's advertising")]
});

/* Los que escribe el servidor: la publicación que se ocultó sola por reportes, y la apelación que se cerró porque lo apelado ya volvió por otro camino. */
export const MOTIVO_AUTO_BI: Bi = { es: "Varios vecinos la reportaron. Queda oculta mientras una persona de To'Latino la revisa.", en: "Several neighbors reported it. It stays hidden while a person from To'Latino reviews it." };
export const MOTIVO_VOLVIO: Bi = { es: "Lo volvimos a revisar y ya se ve otra vez.", en: "We reviewed it again and it is visible again." };
export const MOTIVO_ORG_VOLVIO: Bi = { es: "Lo volvimos a revisar y ya puedes publicar eventos otra vez.", en: "We reviewed it again and you can publish events again." };

const PARES: Bi[] = (() => { const L: Bi[] = [MOTIVO_AUTO_BI, MOTIVO_VOLVIO, MOTIVO_ORG_VOLVIO]; PLANT_COM((es, en) => { L.push({ es, en }); return es; }); return L; })();

/* Sin el punto final (para «…: {motivo}. Puedes apelar.»); los puntos suspensivos se quedan. */
export const sinPunto = (t: string) => { const x = t.trim(); return x.endsWith(".") && !x.endsWith("..") ? x.slice(0, -1) : x; };

/* El motivo en los dos idiomas. `mas`: otras plantillas del sitio que llama (los motivos de Eventos), que además se guardan como «plantilla: nota». */
export function motivoBi(t: string, mas: readonly Bi[] = []): Bi {
  const x = sinPunto(t);
  const p = [...PARES, ...mas].find((y) => sinPunto(y.es) === x || sinPunto(y.en) === x);
  if (p) return { es: p.es, en: p.en };
  const q = mas.find((y) => t.startsWith(`${y.es}: `));
  return q ? { es: t, en: `${q.en}${t.slice(q.es.length)}` } : { es: t, en: t };
}
