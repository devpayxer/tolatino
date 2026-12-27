/* MER-0b · La Ayuda es una sola para citas y pedidos (lib/ayuda-cita.ts): en un pedido del mercado (M-…) se dice «pedido» / «order», nunca «cita» / «booking». Sin importaciones: la
   usan la pantalla, el panel y las acciones, sobre el texto ya escogido en su idioma. */
const CAMBIOS: [RegExp, string][] = [
  [/Te dan otra cita para arreglarlo/g, "Te lo reponen"], [/They give you a new booking to fix it/g, "They replace it for you"],
  [/la cita quedó cancelada/g, "el pedido quedó cancelado"], [/La cita quedó cancelada/g, "El pedido quedó cancelado"],
  [/\bde la cita\b/g, "del pedido"], [/\ba la cita\b/g, "al pedido"], [/\bla cita\b/g, "el pedido"], [/\bLa cita\b/g, "El pedido"], [/\besa cita\b/g, "ese pedido"], [/\bEsa cita\b/g, "Ese pedido"],
  [/\besta cita\b/g, "este pedido"], [/\bEsta cita\b/g, "Este pedido"], [/\buna cita\b/g, "un pedido"], [/\botra cita\b/g, "otro pedido"], [/\bcita\b/g, "pedido"],
  [/\b(?:booking|appointment)\b/g, "order"], [/\bBooking\b/g, "Order"], [/\ba order\b/g, "an order"],
];
export const dePedido = (s: string) => CAMBIOS.reduce((t, [de, a]) => t.replace(de, a), s);
type Bi = { es: string; en: string };
/* La respuesta de una acción de la Ayuda, con sus mensajes en palabras del mercado si el pedido es suyo. */
export function respuestaDePedido<T extends object>(numero: string, r: T): T {
  if (!numero.startsWith("M-")) return r;
  const bi = (x: Bi): Bi => ({ es: dePedido(x.es), en: dePedido(x.en) }), y = r as { msg?: Bi; mensaje?: Bi };
  return { ...r, ...(y.msg ? { msg: bi(y.msg) } : {}), ...(y.mensaje ? { mensaje: bi(y.mensaje) } : {}) };
}
