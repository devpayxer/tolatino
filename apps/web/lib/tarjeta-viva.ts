import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";

/* 23 dic (TAR-1, dinero) · LA puerta de la tarjeta antes de cobrar, retener o guardarla para cobrar después: todos los sitios preguntan aquí, justo antes de
   llamar a la pasarela (guardián tarjetaVivaAlCobrar). La pantalla de pago pudo abrirse antes de que la persona quitara la tarjeta en otra pestaña (Mi
   cuenta › Pagos): el servidor vuelve a mirar y dice «elige otra», sin cobrar y sin gastar el apartado ni la clave del envío.
     · viva y de quien paga → sigue;
     · quitada, o guardada por otra persona → no;
     · nunca guardada (recién escrita con «Guardar para la próxima» apagado, Apple Pay, Google Pay) → sigue: la decide la pasarela, como siempre.
   Cada pregunta va en su transacción corta, a nombre de quien paga (RLS): contesta lo último confirmado aunque el cobro esté dentro de otra transacción, y
   no cambia lo que esa declaró. Fuera de sesión se pregunta solo la PRIMERA vez que la intención sale: un reintento con la misma llave puede ser de un cobro
   que ya se hizo y no contestó, y ese lo cierra lo que diga la pasarela. */
type Bi = { es: string; en: string };
export type TarjetaNo = { ok: false; codigo: "tarjeta_quitada" | "tarjeta_ajena"; mensaje: Bi };
export const TARJETA_QUITADA: Bi = { es: "Esa tarjeta ya no está guardada: elige otra.", en: "That card is no longer saved: choose another." };
// En el sandbox, la recién escrita llega sin su sufijo (pm_sim_visa_4242): la misma para cualquiera. La guardada siempre lleva el suyo (pago/acciones.ts).
const RECIEN_ESCRITA_SIM = /^pm_sim_(visa|mc|amex|disc)_\d{4}$/;

export async function tarjetaParaCobrar(userId: string, pm: string): Promise<{ ok: true } | TarjetaNo> {
  const t = (await qAcceso<{ viva: boolean; propia: boolean; guardada: boolean }>({ usuario: userId },
    `select tarjeta_viva($1::uuid, $2) as viva, exists (select 1 from payment_methods m where m.user_id = $1::uuid and m.stripe_pm_id = $2) as propia,
            exists (select 1 from tarjeta_resumen($2)) as guardada`, [userId, pm])).rows[0]!;
  if (t.viva) return { ok: true };
  if (t.propia) return { ok: false, codigo: "tarjeta_quitada", mensaje: TARJETA_QUITADA };
  // El mismo texto: a quien prueba con la tarjeta de otra persona no se le confirma que existe.
  if (t.guardada && !RECIEN_ESCRITA_SIM.test(pm)) return { ok: false, codigo: "tarjeta_ajena", mensaje: TARJETA_QUITADA };
  return { ok: true };
}
/* ¿El «no» lo dijo esta puerta? Entonces el banco no la rechazó: la pantalla no dice «tu banco la rechazó» ni cambia la clave del envío. */
export const noEstaGuardada = (codigo: string | undefined): boolean => codigo === "tarjeta_quitada" || codigo === "tarjeta_ajena";

/* POR-2 · La misma pregunta DENTRO de la transacción que guarda la tarjeta para después (un plan, una renta, Pro, un patrocinio, un Mandao), con su fila tomada
   (for share): quitarla (tarjeta-depende.ts › quitarLaTarjeta, for update) espera a que esa transacción termine y entonces ya ve lo que depende de ella; si la
   quitaron primero, aquí es «no» y no se guarda. Es SIEMPRE el último candado, justo antes de escribir. Guardián tarjetaDepende. */
export async function fijarTarjeta(c: PoolClient, userId: string, pm: string): Promise<{ ok: true } | TarjetaNo> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId });
  const m = (await c.query<{ st: string }>(`select status as st from payment_methods where user_id = $1::uuid and stripe_pm_id = $2 for share`, [userId, pm])).rows[0];
  if (m) return m.st === "active" ? { ok: true } : { ok: false, codigo: "tarjeta_quitada", mensaje: TARJETA_QUITADA };
  if (!RECIEN_ESCRITA_SIM.test(pm) && (await c.query(`select 1 from tarjeta_resumen($1)`, [pm])).rowCount) return { ok: false, codigo: "tarjeta_ajena", mensaje: TARJETA_QUITADA };
  return { ok: true };
}
