"use server";
import { headers } from "next/headers";
import { mismoOrigen } from "@/lib/cuenta";
import type { PoolClient } from "pg";
import { db, tx } from "@/lib/db";
import { ponerAcceso, qAcceso } from "@/lib/acceso-db";
import { actualizarCuenta } from "@/lib/cobros";
import { TARJETA_EN_COBROS } from "@/lib/cobros-modulos";
import { cuentaActiva } from "@/lib/cuenta-activa";
import { claveDeCuenta, mismoDueno } from "@/lib/cuenta-cobro-dueno";
import { avisarBancoAbierto, cuentaProtegida, cuentaSigueSinBanco, esElDueno, gastarCodigoBanco, pedirCodigoBanco, SOLO_DUENO } from "@/lib/banco-cobro";
import { pasarela } from "@/lib/pagos/pasarela";
import { PUEDE_PAGAR } from "@/lib/partes-vivas";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { Res } from "./acciones";

/* Cobros con tarjeta (Panel v2 · DASH-COBROS · stripe): conectar la cuenta de cobro de Stripe, ver su estado y abrir el
   panel de Stripe (banco, datos fiscales). La ve quien tiene «Cobros»; conectarla y completarla, solo el dueño (JT); el banco de una cuenta que ya
   recibe lo cambia solo el dueño, con un código a su teléfono (1147, lib/banco-cobro.ts). To'Latino nunca ve el SSN,
   el EIN ni los números del banco: los pide Stripe en su propia página. Todo queda en la auditoría. */
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a Cobros y plan.", "You don’t have access to Payouts and plan.");
async function entrar(id: unknown): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, "pay") : null;
}
/* 9n · La auditoría va con el cliente de la transacción del cambio: entran juntos o ninguno (guardián auditoriaEnLaTransaccion). */
async function auditar(c: PoolClient, a: Acceso, action: string, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(after ?? null)]);
}
async function origen() { const h = await headers(); return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`; }

/* «Conectar con Stripe»: crea la cuenta (una por negocio) y devuelve el enlace para completarla en Stripe. */
export async function cobrosConectar(id: string): Promise<Res & { url?: string }> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (!(await esElDueno(a))) return { ok: false, mensaje: SOLO_DUENO }; // JT · como en Square: quien lleva «Cobros y plan» ve el dinero, pero la cuenta la conecta solo el dueño
  if (pasarela.modo() === "apagado") return no("Los cobros con tarjeta todavía no están encendidos en To’Latino.", "Card payouts are not on in To’Latino yet.");
  try {
    // Solo si la cuenta es de quien pregunta: si el negocio cambia de dueño entre medias, nunca se abre la de otro.
    let acct = (await qAcceso<{ a: string }>({ negocio: a.negocio.id }, `select stripe_account_id as a from stripe_accounts where business_id = $1 and (owner_user_id is null or cuenta_que_queda(owner_user_id) = cuenta_que_queda($2::uuid))`, [a.negocio.id, a.yo.id])).rows[0]?.a ?? null;
    if (!acct) {
      // 24 dic · Después de un cambio de dueño, la cuenta es otra (lib/cuenta-cobro-dueno.ts): con la clave de la primera, Stripe devolvería la del dueño anterior.
      const k = await claveDeCuenta(a.negocio.id);
      // La primera cuenta después de un cambio de dueño la conecta el dueño nuevo: quien maneja Cobros desde antes no pone la suya.
      if (k.anterior && k.dueno !== a.yo.id) return no("El negocio cambió de dueño: la cuenta nueva la conecta el dueño.", "The business changed owners: the new account is connected by the owner.");
      acct = await pasarela.cuentaCrear(k.clave, a.negocio.name, { meta: { business_id: a.negocio.id }, idem: k.idem });
      const cuenta = acct;
      // 24 dic (CTA-2) · Stripe tarda: con el negocio bloqueado se vuelve a mirar que quien la abre sigue siendo quien maneja sus cobros y que el dueño es el mismo (ponerDueno bloquea la misma fila).
      acct = await tx(async (c) => {
        await ponerAcceso(c, { negocio: a.negocio.id });
        await c.query(`select 1 from businesses where id = $1 for update`, [a.negocio.id]);
        if (!(await c.query(`select 1 where ${PUEDE_PAGAR("$1::text", "$2::uuid")}`, [a.negocio.id, a.yo.id])).rowCount) return null;
        // El negocio cambió de dueño mientras Stripe contestaba: esta cuenta no es de quien manda ahora.
        if (!(await mismoDueno(c, a.negocio.id, k.dueno))) return null;
        await c.query(`insert into stripe_accounts (business_id, stripe_account_id, simulated) values ($1, $2, $3) on conflict (business_id) do nothing`, [a.negocio.id, cuenta, cuenta.startsWith("acct_sim_")]);
        await auditar(c, a, "cobros.conectar", { cuenta: "creada" });
        return (await c.query<{ a: string }>(`select stripe_account_id as a from stripe_accounts where business_id = $1 and (owner_user_id is null or cuenta_que_queda(owner_user_id) = cuenta_que_queda($2::uuid))`, [a.negocio.id, a.yo.id])).rows[0]?.a ?? null;
      });
      if (!acct) return SIN_ACCESO;
    }
    // 1147 · Este enlace también deja poner otro banco: con la cuenta ya activa o con su banco puesto, el camino es «Cambiar banco» (el dueño, con su código).
    // Se mira lo que Stripe dice ahora (si no contesta, no hay enlace): lo guardado puede ir atrás del aviso de Stripe.
    await actualizarCuenta(a.negocio.id);
    if (await cuentaProtegida(a.negocio.id)) return no("Tu cuenta ya está conectada. Para otro banco usa «Cambiar banco».", "Your account is already connected. To change your bank use “Change bank”.");
    if (!(await cuentaSigueSinBanco(a.negocio.id, acct))) return SIN_ACCESO;
    const base = pasarela.modoDe(acct) === "stripe" ? await origen() : ""; // 9 dic · el de SU cuenta: la simulada vuelve dentro del sandbox (relativa)
    const url = await pasarela.cuentaEnlace(acct, `${base}/panel/${a.negocio.id}/cobros?vuelta=1`, `${base}/panel/${a.negocio.id}/cobros?otra=1`);
    return { ok: true, url };
  } catch {
    return no("Stripe no respondió. Prueba de nuevo en un momento.", "Stripe did not respond. Try again in a moment.");
  }
}

/* Al volver de Stripe (o al abrir Cobros): lee el estado real de la cuenta y lo guarda. */
export async function cobrosActualizar(id: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  await actualizarCuenta(a.negocio.id).catch(() => undefined);
  return { ok: true };
}

/* 1147 · «Cambiar banco», paso 1: un código al teléfono del dueño. Nadie más lo pide, aunque maneje Cobros. */
export async function cobrosBancoCodigo(id: string): Promise<Res & { codigoPrueba?: string }> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (!(await esElDueno(a))) return { ok: false, mensaje: SOLO_DUENO };
  if (!(await cuentaProtegida(a.negocio.id))) return no("Primero conecta tu cuenta de cobro.", "Connect your payout account first.");
  return pedirCodigoBanco(a.yo.phone);
}
/* «Cambiar banco» / «Completar en Stripe», paso 2: con el código, el panel de Stripe de la cuenta (ahí se cambia el banco con su verificación). */
export async function cobrosStripe(id: string, codigo: string): Promise<Res & { url?: string; simulada?: true }> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  // La cuenta y quién es su dueño, en la misma lectura: si el negocio cambia de dueño entre medias, nunca se abre la de otro.
  const acct = (await qAcceso<{ a: string; on: boolean }>({ negocio: a.negocio.id }, `select stripe_account_id as a, charges_enabled as on from stripe_accounts where business_id = $1 and (owner_user_id is null or cuenta_que_queda(owner_user_id) = cuenta_que_queda($2::uuid))`, [a.negocio.id, a.yo.id])).rows[0];
  if (!(await esElDueno(a))) return { ok: false, mensaje: SOLO_DUENO };
  if (!acct) return no("Primero conecta tu cuenta de cobro.", "Connect your payout account first.");
  const mal = await gastarCodigoBanco(a, typeof codigo === "string" ? codigo : "");
  if (mal) return { ok: false, mensaje: mal };
  await avisarBancoAbierto(a);
  if (acct.a.startsWith("acct_sim_")) return { ok: true, simulada: true }; // en el sandbox la cuenta es simulada: no hay panel de Stripe que abrir
  try {
    const url = acct.on ? await pasarela.cuentaPanel(acct.a) : await pasarela.cuentaEnlace(acct.a, `${await origen()}/panel/${a.negocio.id}/cobros?vuelta=1`, `${await origen()}/panel/${a.negocio.id}/cobros?otra=1`);
    await tx((c) => auditar(c, a, "cobros.abrir_stripe", null)); // sin cambio en la base: la apertura misma es lo auditado
    return url ? { ok: true, url } : no("No se pudo abrir Stripe.", "Could not open Stripe.");
  } catch { return no("Stripe no respondió. Prueba de nuevo en un momento.", "Stripe did not respond. Try again in a moment."); }
}

/* «Tarjeta en la app» de un mercado o una tienda (Comida la enciende en Pedidos, con su efectivo). Encender pide la cuenta activa; apagar, no. */
export async function cobrosTarjeta(id: string, on: boolean): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (!TARJETA_EN_COBROS.includes(a.negocio.category_id)) return no("La tarjeta se enciende en Pedidos.", "Cards are turned on in Orders.");
  const va = on === true;
  return tx(async (c) => {
    if (va && !(await cuentaActiva(a.negocio.id, c))) return no("Para cobrar con tarjeta, conecta primero tu cuenta de cobro.", "To take cards, connect your payout account first.");
    const antes = (await c.query<{ on: boolean }>(`select pay_card as on from delivery_settings where business_id = $1 for update`, [a.negocio.id])).rows[0]?.on ?? false;
    if (antes === va) return { ok: true };
    await c.query(`insert into delivery_settings (business_id, pay_card) values ($1, $2) on conflict (business_id) do update set pay_card = $2, updated_at = now()`, [a.negocio.id, va]);
    await auditar(c, a, "cobros.tarjeta", { tarjeta: va ? "Sí" : "No" });
    return { ok: true };
  });
}

/* Plan Pro (Cobros y plan): seguir con Pro (o volver), pasar a Free y deshacer. Solo el dueño; paga con su tarjeta guardada. */
export async function planSeguir(id: string, pm: string, ciclo: "month" | "year", visto: number): Promise<Res & { cobrado?: boolean }> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  // 8i · Pro no se compra dentro de las apps de las tiendas (lo decide el servidor; guardián sinCompraDigitalEnApp).
  if (!(await (await import("@/lib/tiendas/reglas")).compraDigitalAqui())) return no("Esto no está disponible en la app.", "This is not available in the app.");
  const { seguirConPro } = await import("@/lib/suscripcion");
  const r = await seguirConPro(a.negocio.id, a.yo.id, String(pm ?? ""), ciclo === "year" ? "year" : "month", { total: visto },
    (c, cobrado) => auditar(c, a, "plan.seguir_pro", { ciclo: ciclo === "year" ? "anual" : "mensual", cobrado }));
  // 9n-4 · Si el banco pide confirmar, la pantalla abre la hoja (verificar) y no se cobra otra vez al confirmar.
  if (!r.ok) return { ok: false, mensaje: r.msg, ...("verificar" in r && r.verificar ? { verificar: r.verificar } : {}) };
  return { ok: true, cobrado: "cobrado" in r ? r.cobrado : undefined };
}
export async function planFree(id: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const { pasarAFree } = await import("@/lib/suscripcion");
  const r = await pasarAFree(a.negocio.id, a.yo.id, (c) => auditar(c, a, "plan.pasar_a_free", null));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
export async function planDeshacer(id: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  // 8i · Pro no se compra dentro de las apps de las tiendas (lo decide el servidor; guardián sinCompraDigitalEnApp).
  if (!(await (await import("@/lib/tiendas/reglas")).compraDigitalAqui())) return no("Esto no está disponible en la app.", "This is not available in the app.");
  const { deshacerFree } = await import("@/lib/suscripcion");
  const r = await deshacerFree(a.negocio.id, a.yo.id, (c) => auditar(c, a, "plan.deshacer", null));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
