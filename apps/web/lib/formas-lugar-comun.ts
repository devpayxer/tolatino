/* Carril PAÍS, paquete E (decisión DI; 0787) · Las formas de vender que se abren o se cierran por estado y ciudad. Lo común de cliente y servidor. */
type Bi = { es: string; en: string };
export const FORMAS = ["renta_deposito", "auto_financiamiento", "mesa_deposito", "cita_video", "apartado_abonos", "fiesta_deposito"] as const;
export type Forma = (typeof FORMAS)[number];
export const FORMA_NOMBRE: Record<Forma, Bi & { nota: Bi }> = {
  renta_deposito: { es: "Rentas con depósito", en: "Rentals with a deposit", nota: { es: "Herramientas y equipos que retienen un depósito.", en: "Tools and equipment that hold a deposit." } },
  auto_financiamiento: { es: "Financiamiento de autos", en: "Car financing", nota: { es: "Precalificar, pago al mes y compre aquí pague aquí de un dealer.", en: "Prequalifying, monthly payments and buy here pay here at a dealer." } },
  mesa_deposito: { es: "Mesas y VIP con depósito", en: "Tables and VIP with a deposit", nota: { es: "Mesas de la noche con depósito y eventos privados.", en: "Nightlife tables with a deposit and private events." } },
  cita_video: { es: "Citas a distancia", en: "Remote visits", nota: { es: "Citas de salud a distancia y consultas profesionales por video.", en: "Remote health visits and professional consultations by video." } },
  apartado_abonos: { es: "Apartado con abonos", en: "Layaway", nota: { es: "Apartar en una tienda y pagar en partes.", en: "Holding an item at a store and paying in installments." } },
  fiesta_deposito: { es: "Fiestas con depósito", en: "Parties with a deposit", nota: { es: "Apartar la fecha de una fiesta con un depósito en la app.", en: "Holding a party date with a deposit in the app." } },
};
/* Lo que ve el cliente si la tenía abierta cuando se cerró, y el negocio en su panel. */
export const FORMA_CERRADA: Bi = { es: "Eso no está disponible en este estado por ahora. No se cobró nada.", en: "That is not available in this state right now. Nothing was charged." };
export const FORMA_CERRADA_PANEL: Bi = { es: "No disponible en tu estado por ahora. Lo que ya está en curso termina igual.", en: "Not available in your state right now. What is already in progress will finish as usual." };
/* La nota de su panel, donde se enciende: por qué su página no la enseña. */
export const FORMA_NOTA_PANEL: Record<Forma, Bi> = {
  renta_deposito: { es: "Rentar con depósito no está disponible en tu estado por ahora: lo que lo lleva no sale en tu página. Lo que ya está en curso termina igual.", en: "Renting with a deposit is not available in your state right now: items with one do not show on your page. What is already in progress will finish as usual." },
  auto_financiamiento: { es: "El financiamiento de autos no está disponible en tu estado por ahora: tu página no lo enseña. Lo que ya está en curso termina igual.", en: "Car financing is not available in your state right now: your page does not show it. What is already in progress will finish as usual." },
  mesa_deposito: { es: "Las mesas con depósito y los eventos privados no están disponibles en tu estado por ahora: tu página no los ofrece. Lo que ya está en curso termina igual.", en: "Tables with a deposit and private events are not available in your state right now: your page does not offer them. What is already in progress will finish as usual." },
  cita_video: { es: "Las citas por video no están disponibles en tu estado por ahora: tu página no las ofrece. Lo que ya está en curso termina igual.", en: "Video visits are not available in your state right now: your page does not offer them. What is already in progress will finish as usual." },
  apartado_abonos: { es: "Apartar con abonos no está disponible en tu estado por ahora: tu página no lo ofrece. Lo que ya está en curso termina igual.", en: "Layaway is not available in your state right now: your page does not offer it. What is already in progress will finish as usual." },
  fiesta_deposito: { es: "El depósito de fiestas en la app no está disponible en tu estado por ahora: las fechas se piden sin depósito. Lo que ya está en curso termina igual.", en: "Party deposits in the app are not available in your state right now: dates are requested without one. What is already in progress will finish as usual." },
};
