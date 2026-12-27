import { GRAVES, MOTIVO_TEXTO } from "./fotos-decision";

/* C-001 / Seguridad · S-47 · Los motivos para no aprobar u ocultar un video, en UN sitio: los botones del equipo (Colas › Medios y Negocios 360°), el código que
   guarda la base (motivo_codigo) y lo que lee el dueño. Los graves salen todos como «no cumple las reglas de To'Latino» (la misma regla de las fotos,
   lib/fotos-decision.ts); el motivo de verdad queda en la fila y en la auditoría, para el equipo. Sin base ni servidor: lo usa también la pantalla. */
type Bi = { es: string; en: string };
export type CodigoVideo = "desnudez" | "violencia" | "reglas" | "otro";
export const MOTIVOS_VIDEO: (Bi & { codigo: CodigoVideo })[] = [
  { es: "No se ve tu negocio ni tu trabajo.", en: "It doesn’t show your business or your work.", codigo: "otro" },
  { es: "Tiene música de otros artistas.", en: "It has music by other artists.", codigo: "otro" },
  { es: "Se ve mal: borroso, oscuro o de lado.", en: "It looks bad: blurry, dark or sideways.", codigo: "otro" },
  { es: "Tiene contenido que no se permite en To'Latino.", en: "It has content that isn’t allowed on To'Latino.", codigo: "reglas" },
  { es: "Tiene teléfonos, precios o enlaces escritos encima.", en: "It has phone numbers, prices or links written on it.", codigo: "otro" },
  { es: "Tiene desnudez o contenido sexual.", en: "It has nudity or sexual content.", codigo: "desnudez" },
  { es: "Tiene violencia gráfica.", en: "It has graphic violence.", codigo: "violencia" },
];
export function codigoVideo(motivo: string): CodigoVideo {
  const m = motivo.trim();
  return MOTIVOS_VIDEO.find((x) => x.es === m || x.en === m)?.codigo ?? "otro";
}
/* Lo que lee el dueño (su panel y su aviso). */
export function motivoParaDueno(codigo: string | null, motivo: string | null): Bi {
  if (codigo && GRAVES.includes(codigo)) return MOTIVO_TEXTO.reglas;
  if (motivo === MOTIVO_TEXTO.reglas.es) return MOTIVO_TEXTO.reglas;
  const m = (motivo ?? "").trim(), p = MOTIVOS_VIDEO.find((x) => x.es === m || x.en === m);
  return p ? { es: p.es, en: p.en } : { es: m, en: m };
}
/* El motivo dentro de una frase del aviso («…no se aprobó: {motivo}. Puedes…»). */
export const sinPunto = (m: Bi): Bi => ({ es: m.es.replace(/\.$/, ""), en: m.en.replace(/\.$/, "") });
