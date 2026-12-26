/* 22 dic · «Cambiar» y «Cambiar hora» de Tu cita: a qué página lleva cada rubro y qué citas de Auto y Hogar no cambian de hora desde la app (y por qué). Sin servidor:
   lo leen la pantalla (cita/[num]/Estado.tsx) y el motor (lib/visitas-cambio.ts), así lo que se ofrece y lo que se acepta son la misma regla. */
type Bi = { es: string; en: string };
/* Con la cita confirmada y ya dentro del plazo de cancelar tarde del negocio, la hora nueva no queda sola aunque confirme al instante: la acepta el negocio. Si no, mover la cita y
   cancelarla después devolvería un depósito que la regla le deja al negocio. La usan los dos motores (visitas-cambio y citas) y sus pantallas. */
export const cambioTarde = (o: { status: string; mins: number }, cxh: number): boolean => o.status === "confirmed" && o.mins < cxh * 60;
export type NoCambia = "plan" | "urgencia" | "traslado" | "flota";
/* · plan: la visita la paga y la pone el plan mensual (tiene su propio «saltar la próxima»). La que repone a una que no se dio sí cambia de hora, y la de un plan
     con registro por mes (details.mes) también: su cobro va con ella.
   · urgencia: ya van para allá; no hay hora que mover.
   · traslado: recoge en un lugar y entrega en otro, con el precio de esa solicitud.
   · flota: el presupuesto es por varios vehículos y cada cuánto.
   La visita de garantía sin cargo y la que nació de un pre-estimado o un presupuesto de un solo vehículo SÍ cambian (solo se mueve la hora: el precio y lo aprobado no se
   tocan). Con el trabajo empezado (en camino, recibido, con un estimado mandado o aprobado) ninguna cambia: lo dice status_detail. */
export function noCambia(det: { k?: unknown; plan?: unknown; repone?: unknown; mes?: unknown; fija?: unknown; emer?: unknown } | null | undefined, o: { dos: boolean; flota: boolean }): NoCambia | null {
  if (det?.emer) return "urgencia";
  if (det?.fija) return "plan"; // meses fijos: se cambia de día en su hoja, con su tope (plan-botones › cambiarFija)
  if ((det?.plan || det?.k === "plan") && !det?.repone && !det?.mes) return "plan"; // 24 dic (S-88) · la que repone a otra sí: la persona escoge la hora. KG + JP · y toda la de un plan con registro por mes: su cobro va con ella
  if (o.dos) return "traslado";
  return o.flota ? "flota" : null;
}
export const noCambiaTxt = (k: NoCambia, negocio: string): Bi => ({
  plan: { es: "Esta visita es de tu plan. Para moverla, escríbele al negocio.", en: "This visit is part of your plan. To move it, message the business." },
  urgencia: { es: `Una urgencia no cambia de hora. Si algo cambió, llama a ${negocio}.`, en: `An emergency does not change time. If something changed, call ${negocio}.` },
  traslado: { es: `La hora de un traslado no se cambia desde aquí, porque recogen en un lugar y entregan en otro. Llama o escríbele a ${negocio}.`, en: `A transport time is not changed here, because they pick up in one place and deliver in another. Call or message ${negocio}.` },
  flota: { es: `La hora de una visita de flota no se cambia desde aquí, porque son varios vehículos. Llama o escríbele a ${negocio}.`, en: `A fleet visit time is not changed here, because it covers several vehicles. Call or message ${negocio}.` },
}[k]);
/* HGR-56 · Cómo se mueve de verdad una visita desde su pantalla (cita/[num]/Estado.tsx). La pantalla y El Compa leen estas mismas condiciones
   (con lib/como-cambia.ts): no se ofrece «otra hora» donde no hay botón. */
export type Vp = { fijos: boolean; puede: boolean; conFilas: boolean; tarde: string | null; estado: string | null; pagada: boolean } | null;
export const vpTardeDe = (vp: Vp) => !!vp?.conFilas && vp.puede && (vp.tarde === "tarde" || vp.tarde === "camino");
/* La visita ya pagada que se puede cambiar de día (o usar el mes que viene) desde «Cancelar cita». `pagada` = como-cambia.ts › planPagadaDe. */
export const vpDosDe = (vp: Vp, pagada: boolean) => pagada && !!vp?.puede && !vp.fijos && !vpTardeDe(vp) && vp.estado !== "review";
/* La página donde se cambia la hora: Auto y Hogar en su reserva (/visita); Doctores en la suya (/consulta); Belleza en la suya (/cita). Guardián cambiarHoraSuPagina. */
export const paginaCambiar = (negocio: string, numero: string, rubro: "auto" | "hogar" | "salud" | null) => `/n/${negocio}/${rubro === "salud" ? "consulta" : rubro ? "visita" : "cita"}?cambiar=${encodeURIComponent(numero)}`;
