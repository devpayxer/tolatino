/* C-2a (19 dic) · Cerrar una cotización o una pregunta por una pieza desde el Super Admin: los motivos que ve la persona y los negocios (lista cerrada, ES/EN)
   y las palabras del aviso. Sin dependencias de servidor: lo leen la acción y la pantalla. La nota interna (3 a 300) solo queda en la auditoría. */
export const MOTIVOS_CIERRE: Record<string, { es: string; en: string }> = {
  reglas: { es: "No cumple las reglas de la plataforma", en: "It does not follow the platform rules" },
  datos: { es: "Pide o comparte datos que no van aquí", en: "It asks for or shares details that do not belong here" },
  repetida: { es: "Está repetida", en: "It is a duplicate" },
  error: { es: "Se mandó por error", en: "It was sent by mistake" },
};
export const NUM_COT = /^[QZ]-\d{1,10}$/;
export const avisoCierrePersona = (num: string, m: { es: string; en: string }) => ({ es: `To'Latino cerró tu solicitud ${num}. Motivo: ${m.es}.`, en: `To'Latino closed your request ${num}. Reason: ${m.en}.` });
export const avisoCierreNegocio = (num: string, m: { es: string; en: string }) => ({ es: `To'Latino cerró la solicitud ${num}: ya no hay nada que responder. Motivo: ${m.es}.`, en: `To'Latino closed request ${num}: there is nothing left to reply to. Reason: ${m.en}.` });
