"use server";
import { randomBytes } from "node:crypto";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { pasarela } from "@/lib/pagos/pasarela";
import { stripe } from "@/lib/pagos/stripe";
import { qAcceso } from "@/lib/acceso-db";
import { quitarLaTarjeta, soltarDeLaTarjeta, usarEstaEnSuLugar, verLoQueDepende, type Dep, type QuitarR } from "@/lib/tarjeta-depende";

/* Guardar una tarjeta para la próxima (PaymentMethod): solo la referencia de Stripe, la marca, los últimos 4 y el
   vencimiento. El número completo nunca llega a To'Latino: lo toma Stripe (o, en el sandbox, se queda en el navegador). */
type Bi = { es: string; en: string };
export type TarjetaG = { pm: string; marca: string; ultimos4: string; vence: string; def: boolean };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });

export async function guardarTarjeta(pm: string, vence: string): Promise<{ ok: true; tarjeta: TarjetaG } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return no("No se pudo. Recarga la página.", "Could not do it. Reload the page.");
  const u = await yo();
  if (!u) return no("Entra para guardar tu tarjeta.", "Sign in to save your card.");
  // 8i · Una cuenta de revisión no guarda tarjetas (la base tampoco lo deja).
  if (await (await import("@/lib/tiendas/revision")).esCuentaRevision(u.id)) return no("Esta es una cuenta de revisión: no guarda tarjetas ni paga con tarjeta.", "This is a review account: it does not save cards or pay by card.");
  const n = (await qAcceso<{ n: number }>({ usuario: u.id }, `select count(*)::int as n from payment_methods where user_id = $1 and status = 'active'`, [u.id])).rows[0]!.n;
  if (n >= 10) return no("Tienes 10 tarjetas guardadas. Quita una en Mi cuenta.", "You have 10 saved cards. Remove one in My account.");
  // C-7b · Una cartera (Apple Pay, Google Pay, Cash App) sirve para un solo pago: no se guarda. Lo dice la pasarela, no la pantalla, y antes de adjuntar nada.
  const cartera = await pasarela.carteraDe(String(pm ?? ""));
  if (cartera === "sin_respuesta") return no("No pudimos comprobar la tarjeta. Prueba otra vez.", "We couldn’t check the card. Try again.");
  if (cartera) return no("Ese pago no se puede guardar. Guarda una tarjeta.", "That payment can’t be saved. Save a card instead.");
  let t: { pm: string; marca: string; l4: string; vence: string; sim: boolean; huella: string | null };
  // 9 dic (modo por cuenta) · El modo es el de la tarjeta que llega: la hoja de un negocio con cuenta simulada manda pm_sim_ aunque haya clave de Stripe
  // (va al simulador); la de Stripe.js, una real (va a Stripe). Nunca una simulada hacia Stripe ni una real al simulador.
  const modo = pasarela.modoDe(String(pm ?? "")) === "simulador" || pasarela.modo() === "simulador" ? "simulador" : pasarela.modoDe(String(pm ?? ""));
  if (modo === "simulador") {
    const m = /^pm_sim_(visa|mc|amex|disc)_(\d{4})$/.exec(String(pm ?? ""));
    if (!m || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(String(vence ?? ""))) return no("Revisa la tarjeta.", "Check the card.");
    t = { pm: `${m[0]}_${randomBytes(4).toString("hex")}`, marca: m[1]!, l4: m[2]!, vence: String(vence), sim: true, huella: await pasarela.huella(m[0]) };
  } else if (modo === "stripe") {
    if (!/^pm_[A-Za-z0-9]{6,60}$/.test(String(pm ?? ""))) return no("Revisa la tarjeta.", "Check the card.");
    try {
      const cliente = await pasarela.cliente(u.id, String(pm));
      const x = await stripe<{ id: string; card: { brand: string; last4: string; exp_month: number; exp_year: number; fingerprint?: string } }>("POST", `/v1/payment_methods/${pm}/attach`, { customer: cliente });
      t = { pm: x.id, marca: x.card.brand, l4: x.card.last4, vence: `${String(x.card.exp_month).padStart(2, "0")}/${String(x.card.exp_year).slice(-2)}`, sim: false, huella: x.card.fingerprint ?? null };
    } catch { return no("Stripe no pudo guardar la tarjeta. Úsala sin guardar o prueba otra.", "Stripe could not save the card. Use it without saving or try another."); }
  } else return no("El pago con tarjeta no está disponible.", "Card payment is not available.");
  const ya = (await qAcceso<{ pm: string }>({ usuario: u.id }, `select stripe_pm_id as pm from payment_methods where user_id = $1 and status = 'active' and brand = $2 and last4 = $3 and exp = $4`, [u.id, t.marca, t.l4, t.vence])).rows[0];
  if (ya) return { ok: true, tarjeta: { pm: ya.pm, marca: t.marca, ultimos4: t.l4, vence: t.vence, def: n === 0 } };
  // 9k · La huella de la tarjeta (card.fingerprint): la misma tarjeta en otra cuenta da la misma (máximo por persona y la señal de Confianza).
  await qAcceso({ usuario: u.id }, `insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, card_fingerprint) values ($1, $2, $3, $4, $5, $6, $7, $8)
    on conflict (stripe_pm_id) do update set status = 'active', is_default = excluded.is_default, brand = excluded.brand, last4 = excluded.last4, exp = excluded.exp, detach_due_at = null, detach_tries = 0
      where payment_methods.user_id = excluded.user_id and payment_methods.status = 'removed'`,
    [u.id, t.pm, t.marca, t.l4, t.vence, n === 0, t.sim, t.huella && /^[A-Za-z0-9_]{6,64}$/.test(t.huella) ? t.huella : null]);
  return { ok: true, tarjeta: { pm: t.pm, marca: t.marca, ultimos4: t.l4, vence: t.vence, def: n === 0 } };
}

/* 9k · Quitar una tarjeta guardada (L360) desde Mi cuenta › Pagos: queda «removed» (nada se borra) y, con Stripe, se desliga del cliente. POR-2 · La que paga algo que
   sigue en pie no se quita: vuelve `depende` con cada cosa y la hoja ofrece usar otra en su lugar (lib/tarjeta-depende.ts decide). */
const RECARGA = () => no("No se pudo. Recarga la página.", "Could not do it. Reload the page.");
const ENTRA = () => no("Entra para ver tus tarjetas.", "Sign in to see your cards.");
const esPm = (x: unknown): x is string => typeof x === "string" && /^pm_[A-Za-z0-9_]{3,200}$/.test(x);
export async function quitarTarjeta(pm: string): Promise<QuitarR> {
  if (!(await mismoOrigen())) return RECARGA();
  const u = await yo();
  if (!u) return ENTRA();
  if (!esPm(pm)) return no("Esa tarjeta no existe.", "That card does not exist.");
  return quitarLaTarjeta(u.id, pm);
}
/* Lo que depende de una tarjeta suya, para la hoja «Quitar». */
export async function dependeDeTarjeta(pm: string): Promise<{ ok: true; depende: Dep[] } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return RECARGA();
  const u = await yo();
  if (!u) return ENTRA();
  return { ok: true, depende: esPm(pm) ? await verLoQueDepende(u.id, pm) : [] };
}
/* «Usar esta en su lugar»: lo que pagaba `de` pasa a `a` y, si no queda nada, `de` se quita. No cobra nada. */
export async function usarOtraTarjeta(de: string, a: string): Promise<QuitarR> {
  if (!(await mismoOrigen())) return RECARGA();
  const u = await yo();
  if (!u) return ENTRA();
  return usarEstaEnSuLugar(u.id, String(de ?? ""), String(a ?? ""));
}
/* Apagar la renovación de un patrocinio, terminar un «cada semana» o dejar de pagar un Pro al que ya no se entra. */
export async function soltarTarjeta(pm: string, tipo: string, id: string): Promise<{ ok: true; msg?: Bi } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return RECARGA();
  const u = await yo();
  if (!u) return ENTRA();
  return soltarDeLaTarjeta(u.id, String(pm ?? ""), String(tipo ?? ""), String(id ?? ""));
}

/* 23 dic (TAR-1) · De las tarjetas que la hoja «Método de pago» enseña, las que la persona ya quitó (en otra pestaña): la hoja las saca de la lista. */
export async function tarjetasQuitadas(pms: string[]): Promise<string[]> {
  if (!(await mismoOrigen())) return [];
  const u = await yo();
  const L = (Array.isArray(pms) ? pms : []).filter((x) => typeof x === "string" && /^pm_[A-Za-z0-9_]{3,200}$/.test(x)).slice(0, 20);
  if (!u || !L.length) return [];
  return (await qAcceso<{ pm: string }>({ usuario: u.id }, `select stripe_pm_id as pm from payment_methods where user_id = $1 and stripe_pm_id = any($2::text[]) and status = 'removed'`, [u.id, L])).rows.map((x) => x.pm);
}

/* 9k · 3-D Secure: después de la hoja, el servidor mira la respuesta del banco (Stripe) y, si se confirmó, la verificación queda hecha y la pantalla
   vuelve a enviar lo mismo. En el sandbox, la hoja contesta por el «banco» simulado. Solo la verificación de quien está en la sesión. */
export async function verificarPago(pi: string): Promise<{ ok: true; listo: boolean } | { ok: false; msg: Bi; fin?: true }> {
  if (!(await mismoOrigen())) return no("No se pudo. Recarga la página.", "Could not do it. Reload the page.");
  const u = await yo();
  if (!u) return no("Entra para seguir.", "Sign in to continue.");
  return (await import("@/lib/pagos/verificacion")).confirmarVerificacion(u.id, String(pi ?? ""));
}
export async function bancoSimulado(pi: string, aprobar: boolean): Promise<{ ok: true; listo: boolean } | { ok: false; msg: Bi; fin?: true }> {
  if (!(await mismoOrigen())) return no("No se pudo. Recarga la página.", "Could not do it. Reload the page.");
  const u = await yo();
  if (!u) return no("Entra para seguir.", "Sign in to continue.");
  return (await import("@/lib/pagos/verificacion")).simularBanco(u.id, String(pi ?? ""), !!aprobar);
}
