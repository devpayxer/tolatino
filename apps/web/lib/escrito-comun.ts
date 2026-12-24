/* 1146 (IX) · Lo que el dueño lee cuando algo que escribió a mano se guarda oculto hasta revisarlo. Texto puro: lo usan el servidor (lib/escrito-a-mano.ts), los editores del
   panel y Colas. items.hidden_reason guarda la clave (MARCA_MANO + control); la pantalla la dice en su idioma. */
export type ControlMano = "abogado" | "permiso" | "licencia";
/* Lo que se le dice: el control, salvo que lo suelte su licencia de licor o que no tenga nada que subir (lo mira el equipo). */
export type TextoMano = ControlMano | "licor" | "espera";
export const textoMano = (k: ControlMano | null, camino: string | null): TextoMano => (camino === "licor" ? "licor" : camino === "nada" && k !== "abogado" ? "espera" : k ?? "espera");
export const MARCA_MANO = "Revisión de lo escrito a mano: ";
type Bi = { es: string; en: string };
const QUE: Record<TextoMano, Bi> = {
  licencia: { es: "Pide una licencia. Súbela en Tu página › Licencias y lo revisamos.", en: "It needs a license. Upload it in Your page › Licenses and we’ll review it." },
  permiso: { es: "Pide un permiso o una licencia. Súbelo en Tu página › Licencias y lo revisamos.", en: "It needs a permit or a license. Upload it in Your page › Licenses and we’ll review it." },
  licor: { es: "Pide tu licencia de licor. Agrégala en Entrega › Alcohol y sale al verificarla.", en: "It needs your liquor license. Add it in Delivery › Alcohol and it shows once verified." },
  espera: { es: "Pide un permiso y lo estamos revisando. No tienes que hacer nada: te avisamos.", en: "It needs a permit and we are reviewing it. You don’t need to do anything: we’ll let you know." },
  abogado: { es: "Sus reglas cambian por estado y las estamos revisando. No tienes que hacer nada.", en: "Its rules change by state and we are reviewing them. You don’t need to do anything." },
};
const OTRA: Bi = { es: "Si es otra cosa, cámbiale el nombre.", en: "If it is something else, rename it." };
const controlDe = (motivo: string | null | undefined): TextoMano | null => { const k = motivo?.startsWith(MARCA_MANO) ? motivo.slice(MARCA_MANO.length) : ""; return Object.hasOwn(QUE, k) ? (k as TextoMano) : null; };
/* La nota del editor: null si lo ocultó otra cosa (esa nota sigue como era). */
export function notaMano(motivo: string | null | undefined): Bi | null {
  const k = controlDe(motivo);
  return k ? { es: `En revisión: no sale en tu página todavía. ${QUE[k].es} ${OTRA.es}`, en: `Under review: it is not on your page yet. ${QUE[k].en} ${OTRA.en}` } : null;
}
/* Lo que se dice al guardar. */
export const avisoMano = (k: TextoMano): Bi => ({ es: `Guardado, pero no sale todavía. ${QUE[k].es}`, en: `Saved, but it is not showing yet. ${QUE[k].en}` });
/* La etiqueta de una fila oculta: en revisión (esto) u oculta por el equipo. */
export const etiquetaOculto = (motivo: string | null | undefined): [string, string] => (controlDe(motivo) ? ["EN REVISIÓN", "UNDER REVIEW"] : ["OCULTO POR TO’LATINO", "HIDDEN BY TO’LATINO"]);
/* La nota de arriba de la lista cuando hay algo en revisión. */
export const enRevision = (n: number): [string, string] => (n === 1 ? ["1 está en revisión: no sale todavía. Ábrelo para ver cómo seguir.", "1 is under review: it is not showing yet. Open it to see what’s next."] : [`${n} están en revisión: no salen todavía. Ábrelos para ver cómo seguir.`, `${n} are under review: they are not showing yet. Open them to see what’s next.`]);
export const esMano = (motivo: string | null | undefined): boolean => controlDe(motivo) != null;
