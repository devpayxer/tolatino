import "server-only";
import { db } from "../db";
import { pasarela, type Cartera } from "./pasarela";

/* C-7b (BT; docs/diseno/plan/comida-parte-4.md, W1 y W2; 1509) · Apple Pay, Google Pay y Cash App en un pedido de Comida. El mismo cobro de la tarjeta: se
   retiene al pedir y se cobra al aceptar, con la misma comisión y el mismo cargo. Aquí se decide cuáles se ofrecen y si la que llegó vale:
   · Cada una con su interruptor, en la ciudad del negocio.
   · Cuál es lo dice la pasarela (el método de pago), no la pantalla: si no coinciden, no se retiene nada.
   · Cash App retiene 7 días: solo para un pedido de hoy. Con alcohol tampoco: ese cobro sale a nombre del negocio y su cuenta tendría que tenerla activada.
   · Vale para ese pago y no se guarda. Cash App se aprueba en su app: es la misma verificación pendiente del banco (payment_actions); si la persona no la
     termina no hay pedido, y el barrido suelta lo que hubiera (verificacion › vencerVerificaciones). Guardián carteraSinPedidoSuelto. */
type Bi = { es: string; en: string };
export type { Cartera };
export type Para = { hoy: boolean; alcohol: boolean };
export const CARTERAS: Record<Cartera, { flag: string; n: string }> = {
  apple: { flag: "pagos.apple_pay", n: "Apple Pay" }, google: { flag: "pagos.google_pay", n: "Google Pay" }, cashapp: { flag: "pagos.cash_app", n: "Cash App" },
};
export const esCartera = (x: unknown): x is Cartera => typeof x === "string" && Object.hasOwn(CARTERAS, x);
const cabe = (k: Cartera, p: Para) => k !== "cashapp" || (p.hoy && !p.alcohol);

/* Las que se ofrecen para este pedido (la pantalla enseña además solo las que el teléfono tiene). Sin cobro con tarjeta en el negocio, ninguna. */
export async function carterasDe(negocio: string, p: Para): Promise<{ k: Cartera; n: string }[]> {
  const T = await (await import("../cobros")).tarjetaDe(negocio);
  if (!T.on) return [];
  const f = (await db().query<Record<Cartera, boolean>>(
    `select flag_en_ciudad('pagos.apple_pay', b.city_id) as apple, flag_en_ciudad('pagos.google_pay', b.city_id) as google, flag_en_ciudad('pagos.cash_app', b.city_id) as cashapp
       from businesses b where b.id = $1`, [negocio])).rows[0];
  return (Object.keys(CARTERAS) as Cartera[]).filter((k) => f?.[k] === true && cabe(k, p)).map((k) => ({ k, n: CARTERAS[k].n }));
}

/* Antes de retener: con qué se paga lo dice la pasarela (el método de pago). Si es una cartera, está encendida y sirve para este pedido, la haya dicho la pantalla o no; si la pantalla dijo una,
   es esa. Devuelve la de verdad, que es la que queda en el cobro; nula = una tarjeta. */
export async function carteraVale(negocio: string, dicha: unknown, pm: string, p: Para): Promise<{ ok: true; cartera: Cartera | null } | { ok: false; msg: Bi }> {
  const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
  if (dicha != null && !esCartera(dicha)) return no("Elige con qué pagas.", "Choose how you pay.");
  const real = await pasarela.carteraDe(pm);
  if (real === "sin_respuesta") return no("No pudimos comprobar el pago. Prueba de nuevo en un momento.", "We could not check the payment. Try again in a moment.");
  const mira = real ?? (esCartera(dicha) ? dicha : null);
  if (mira && !(await carterasDe(negocio, p)).some((x) => x.k === mira)) return no(`${CARTERAS[mira].n} no está disponible para este pedido. Elige otra forma de pago.`, `${CARTERAS[mira].n} is not available for this order. Choose another way to pay.`);
  if (dicha != null) { if (real !== dicha) return no("Ese pago no es válido. Vuelve a elegir con qué pagas.", "That payment is not valid. Choose how you pay again."); }
  return { ok: true, cartera: real };
}
export const APRUEBA_CASHAPP: Bi = { es: "Aprueba el pago en Cash App y seguimos; no se cobró nada todavía.", en: "Approve the payment in Cash App and we continue; nothing was charged yet." };
