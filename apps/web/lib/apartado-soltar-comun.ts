/* TIE-0 · S4 (24 dic) · Los motivos con que la TIENDA suelta un apartado que ya había confirmado (lista cerrada, ES/EN) y qué pasa con la unidad. Como Shopify
   («cancelar» pide motivo y si las unidades vuelven al inventario) y Target (lo que no se entrega no se cobra: se suelta la retención y se avisa). Sin
   «server-only»: la hoja del panel arma sus opciones con esto y el servidor (lib/apartado-soltar.ts) vuelve a validar con lo MISMO. */
type Bi = { es: string; en: string };
export const MOTIVOS_SOLTAR = ["danado", "vendido", "no_aparece", "cliente_pidio", "otro"] as const;
export type MotivoSoltar = (typeof MOTIVOS_SOLTAR)[number];
export const MOTIVO_SOLTAR_L: Record<MotivoSoltar, Bi> = {
  danado: { es: "Se dañó", en: "It was damaged" },
  vendido: { es: "Ya se vendió", en: "It was already sold" },
  no_aparece: { es: "No aparece en la tienda", en: "It cannot be found in the store" },
  cliente_pidio: { es: "Lo pidió el cliente", en: "The customer asked for it" },
  otro: { es: "Otro motivo", en: "Other reason" },
};
/* Con estos la unidad ya no está: no vuelve a las existencias (la app vendería algo que no hay). Con varios artículos, la tienda dice cuáles; los demás vuelven. */
export const SIN_UNIDAD: readonly string[] = ["danado", "vendido", "no_aparece"];
/* Los del equipo de To'Latino que valen para un apartado (de MOTIVOS_CX_EQ). Con «el negocio no puede» no se sabe si la unidad está: tampoco vuelve sola. */
export const MOTIVOS_SOLTAR_EQ: readonly string[] = ["negocio_no_puede", "cliente_pidio", "error", "otro"];
export const UNIDAD_DUDOSA = "negocio_no_puede";

/* Lo que pasa con el dinero de un plan de pagos soltado: vuelve TODO lo abonado, sin el cargo de cancelación. Lo de la app, a la tarjeta; lo pagado en la tienda,
   en la tienda. Sale siempre de los cobros, nunca de lo que se quiso devolver. */
export type PlanSoltado = { devuelto: number; camino: number; disputa: number; banco: number; retenido: number; tienda: number };
export function dineroPlanSoltado(p: PlanSoltado, para: "cliente" | "tienda", f: (c: number) => string): Bi {
  const T: Bi[] = [], cli = para === "cliente";
  if (p.devuelto) T.push(cli ? { es: `Te devolvimos ${f(p.devuelto)} a tu tarjeta; tu banco lo muestra en 3–5 días hábiles.`, en: `We refunded ${f(p.devuelto)} to your card; your bank shows it in 3–5 business days.` }
    : { es: `Se devolvieron ${f(p.devuelto)} a su tarjeta.`, en: `${f(p.devuelto)} was refunded to their card.` });
  if (p.camino) T.push(cli ? { es: `La devolución de ${f(p.camino)} a tu tarjeta va en camino: la seguimos mandando sola.`, en: `The ${f(p.camino)} refund to your card is on its way: we keep sending it automatically.` }
    : { es: `La devolución de ${f(p.camino)} va en camino.`, en: `The ${f(p.camino)} refund is on its way.` });
  if (p.disputa) T.push(cli ? { es: `Los ${f(p.disputa)} que reclamaste a tu banco los decide tu banco.`, en: `The ${f(p.disputa)} you disputed with your bank is decided by your bank.` }
    : { es: `Los ${f(p.disputa)} que reclamó a su banco los decide el banco.`, en: `The ${f(p.disputa)} they disputed is decided by their bank.` });
  if (p.banco) T.push(cli ? { es: `Tu banco ya te devolvió los ${f(p.banco)} que le reclamaste.`, en: `Your bank already gave you back the ${f(p.banco)} you disputed.` }
    : { es: `Su banco ya le devolvió los ${f(p.banco)} que reclamó.`, en: `Their bank already gave them back the ${f(p.banco)} they disputed.` });
  if (p.retenido) T.push(cli ? { es: `La retención de ${f(p.retenido)} todavía no se soltó de tu tarjeta: la seguimos soltando sola.`, en: `The ${f(p.retenido)} hold has not come off your card yet: we keep releasing it automatically.` }
    : { es: `La retención de ${f(p.retenido)} todavía no se soltó: se sigue soltando sola.`, en: `The ${f(p.retenido)} hold has not been released yet: it keeps being released automatically.` });
  if (p.tienda) T.push(cli ? { es: `La tienda te devuelve los ${f(p.tienda)} que pagaste allí.`, en: `The store gives you back the ${f(p.tienda)} you paid there.` }
    : { es: `Devuélvele tú los ${f(p.tienda)} que pagó en la tienda.`, en: `Give them back the ${f(p.tienda)} they paid at the store.` });
  if (!T.length) return { es: "No se cobró nada.", en: "Nothing was charged." };
  return { es: T.map((t) => t.es).join(" "), en: T.map((t) => t.en).join(" ") };
}
