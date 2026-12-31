/* «Lo que más nos preguntan»: la lista del diseño (Centro de ayuda; las cuatro primeras, también en Ayuda), cada pregunta con el artículo que ya la contesta.
   Si ese artículo no está a la vista, la pregunta no sale. Lo comprueba pruebas/e2e/ayuda-negocio-limpio.cjs. */
type Bi = { es: string; en: string };
export const PREGUNTAN: { slug: string; t: Bi; d: Bi }[] = [
  { slug: "pagar-con-tarjeta", t: { es: "Cuándo se cobra mi pedido", en: "When am I charged" }, d: { es: "Al pedir, tu tarjeta queda apartada. Se cobra cuando el negocio acepta.", en: "Your card is held when you order. It is charged when the business accepts." } },
  { slug: "pedido-delivery", t: { es: "Cancelar un pedido", en: "Cancel an order" }, d: { es: "Cancelas gratis mientras el negocio no lo acepte.", en: "It’s free until the business accepts it." } },
  { slug: "pagos-y-movimientos", t: { es: "Cuánto tarda una devolución", en: "How long a refund takes" }, d: { es: "Vuelve a la misma tarjeta en 3 a 5 días hábiles.", en: "It goes back to the same card in 3 to 5 business days." } },
  { slug: "tu-cita", t: { es: "Cancelar o cambiar una cita", en: "Cancel or change an appointment" }, d: { es: "Si el negocio todavía no la confirma, no pagas nada.", en: "If the business hasn’t confirmed it, you pay nothing." } },
  { slug: "mis-boletos-y-el-qr", t: { es: "Mis boletos", en: "My tickets" }, d: { es: "Están en Boletos y sirven sin señal. Se escanean en la puerta.", en: "They’re in Tickets and work offline. They get scanned at the door." } },
  { slug: "privacidad-de-el-compa", t: { es: "Qué ve El Compa y quién lo lee", en: "What El Compa sees and who reads it" }, d: { es: "El Compa es una IA y puede equivocarse. Lo que mueve dinero o cambia tu cuenta lo revisa una persona.", en: "El Compa is an AI and can make mistakes. Anything about money or your account is reviewed by a person." } },
];
