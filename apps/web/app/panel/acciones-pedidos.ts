"use server";
import { respuestaSegunCobros } from "@/lib/sin-cobros";
import { avisarAyuda } from "@/lib/ayuda";
import { VENTA_DE_HOY } from "@/lib/de-quien-sql";
import { avisarPedido } from "@/lib/avisos";
import { mismoOrigen } from "@/lib/cuenta";
import type { PoolClient } from "pg";
import { db, tx } from "@/lib/db";
import { qAcceso, txAcceso } from "@/lib/acceso-db";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { cambiarPaso, guardarSeguimiento, type Paso } from "@/lib/pedidos";
import { responderAyuda } from "@/lib/ayuda";
import { pedirMinutos } from "@/lib/pedido-minutos";
import type { Res } from "./acciones";
import { conTelefono } from "@/lib/mensajes";
import { ENLACE } from "@/lib/enlaces";
import { centavosEnteros, MONTO_MAL, motivoDinero, MOTIVO_DEVOLUCION_MAX, usd } from "@/lib/dinero-comun";
import type { DevCancelar, DevCuenta, SoltadaVista } from "@/lib/devolucion-cancelar";
import { leerMotivoCxNeg } from "@/lib/pedido-cancelar-comun";
import type { PruebaNadie } from "@/lib/encargo-no-entregado-comun";

/* Pedidos desde el panel (Panel v2 · Hoy, Clientes y Lo que vendes › Pedidos en línea). Responder y mover un pedido
   pide acceso a «Hoy y pedidos» (ord); los ajustes de Pedidos en línea, a «Lo que vendes» (cat). Cada paso queda en la
   línea de tiempo del pedido y en la auditoría. */
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const PASOS = new Set<Paso>(["aceptar", "rechazar", "listo", "encamino", "entregado"]);
const ACCION: Record<Paso, string> = { aceptar: "pedido.aceptar", rechazar: "pedido.rechazar", listo: "pedido.listo", encamino: "pedido.en_camino", entregado: "pedido.entregado" };
const PASO_L: Record<Paso, string> = { aceptar: "Aceptado", rechazar: "Rechazado", listo: "Listo para recoger", encamino: "Salió en camino", entregado: "Entregado" };

async function entrar(id: unknown, parte: string): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, parte) : null;
}
/* 9n · La auditoría va con el cliente de la transacción del cambio: entran juntos o ninguno (guardián auditoriaEnLaTransaccion). */
async function auditar(c: PoolClient, a: Acceso, action: string, before: unknown, after: unknown) {
  await c.query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
}

/* Aceptar · Rechazar (con su motivo) · Listo para recoger · Entregado. */
export async function pedidoPaso(id: string, numero: string, paso: Paso, conPeticion = false, porQue?: { m: string; t: string } | null, recoge?: { codigo?: string; identificacion?: boolean } /* F-3 · al entregar uno del Fogón: su código o su identificación */, min?: number /* al aceptar: en cuánto está listo */): Promise<Res & { soltada?: SoltadaVista; cobro?: "cobrado" | "pendiente" | "efectivo" | "nodicho"; codigo?: "pide" | "agotado" }> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (!PASOS.has(paso)) return no("Esa acción no existe.", "That action does not exist.");
  // dueno-7 · El motivo del rechazo, de la lista de siempre. Sin él (una pantalla abierta desde antes) se rechaza igual: nunca se deja a un cliente esperando por eso.
  const mo = paso === "rechazar" && porQue ? leerMotivoCxNeg(porQue.m, porQue.t) : null;
  if (mo && !mo.ok) return { ok: false, mensaje: mo.msg };
  // 9al-7 · Un pedido con alcohol para recoger no se entrega sin una revisión de identificación en regla: lo decide la base (operations_alcohol_mostrador,
  // 0444, hint sin_revision; y operations_alcohol_entregado, 0443, hint alcohol_entrega, que además la pide reciente).
  const deRecoger = recoge && paso === "entregado" ? { recoge: { codigo: typeof recoge.codigo === "string" ? recoge.codigo : undefined, identificacion: recoge.identificacion === true } } : {};
  const r = await cambiarPaso(a.negocio.id, String(numero ?? ""), paso, a.yo.id, (c) => auditar(c, a, ACCION[paso], { pedido: `#${numero}` }, { pedido: `#${numero}`, paso: PASO_L[paso], ...(mo ? { motivo: mo.m } : {}), ...(min != null ? { listo_en: min } : {}) }), Object.assign(deRecoger, min != null ? { min } : {}, { peticion: conPeticion === true, motivo: mo && { m: mo.m, t: mo.t } }))
    .catch((e: unknown) => { if (["sin_revision", "alcohol_entrega"].includes((e as { hint?: string })?.hint ?? "")) return null; throw e; });
  if (r === null) return no("Antes de entregarlo, revisa la identificación de quien recoge.", "Before handing it over, check the pickup person’s ID.");
  if (!r.ok && "codigo" in r) return { ok: false, mensaje: r.msg, codigo: r.codigo as "pide" | "agotado" };
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg }, "neutro" in r ? (r.neutro as { es: string; en: string }) : undefined);
  const AV = { aceptar: "ord_ok", rechazar: "ord_no", listo: "ord_ready", encamino: "ord_way" } as const;
  if (paso in AV) await avisarPedido(String(numero), AV[paso as keyof typeof AV]);
  // 9v (sexta tanda) · retenida: la pasarela no soltó todavía la retención de «Rechazar» (cobros › soltarRetencion): el panel no dice «se liberó».
  // 26 nov (LAUNCH (2)) · soltada: también la que Stripe ya había cobrado (devolucion-cancelar › vistaSoltada); el panel la dice con notaAlSoltar.
  // P-2 · cobro: solo al aceptar un encargo (cobrado, pendiente porque el banco no contestó, o en efectivo al recoger).
  // 25 dic · Lo que pasó con la tarjeta, solo a quien lleva Cobros; a los demás, que quedó aceptado o que el cliente ya lo sabe.
  const conCobros = a.kind === "owner" || a.partes.includes("all") || a.partes.includes("pay");
  if (r.cobro) return { ok: true, cobro: conCobros || r.cobro === "efectivo" ? r.cobro : "nodicho" };
  if (r.soltada && !conCobros) return { ok: true }; // el aviso dice que el cliente ya lo sabe, nunca que se liberó
  const r2 = (r.soltada ? { ok: true, soltada: r.soltada } : { ok: true }) satisfies Res & { soltada?: SoltadaVista };
  return r2;
}

/* C-4a (K1) · «Más minutos» en un pedido aceptado y no listo, de Comida (#) o Mercados (M-). lib/pedido-minutos.ts lo decide y avisa al cliente. */
export async function pedidoMinutos(id: string, numero: string, min: number): Promise<Res & { hora?: string; extra?: number }> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const r = await pedirMinutos({ negocio: a.negocio.id, numero: String(numero ?? ""), min: Number(min), actorId: a.yo.id },
    (c) => auditar(c, a, "pedido.mas_minutos", { pedido: String(numero) }, { pedido: String(numero), minutos: `+${Number(min)}` }));
  return r.ok ? { ok: true, hora: r.hora, extra: r.extra } : { ok: false, mensaje: r.msg };
}

/* C-6 · «Proponer un cambio» a un pedido con petición de alergia: el cliente lo ve en su pedido y lo aprueba o lo cancela sin que se le cobre. La auditoría no lleva el texto. */
export async function pedidoAjuste(id: string, numero: string, texto: string): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const num = String(numero ?? ""), r = await (await import("@/lib/alergia-pedido")).proponerAjuste(a.negocio.id, num, a.yo.id, String(texto ?? ""), (c) => auditar(c, a, "pedido.cambio_propuesto", { pedido: `#${num}` }, { pedido: `#${num}` }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await avisarPedido(num, "ord_cambio");
  return { ok: true };
}

/* BX (12 dic) · «Cancelar pedido» de un pedido YA ACEPTADO (aceptado, en cocina o listo), con motivo de la lista cerrada: devolución completa al cliente,
   rastro, auditoría y la tasa del Super Admin (lib/pedido-cancelar.ts decide todo lo demás). Mueve dinero: el dueño, «todo el panel» o quien tiene «Hoy y
   pedidos» Y «Cobros» (como «Devolver dinero»); con DoorDash vivo, solo el dueño o «todo el panel» (lo que DoorDash cobre lo paga el negocio). */
export async function pedidoCancelar(id: string, numero: string, motivo: string, texto: string): Promise<Res & { devolucion?: DevCuenta; soporte?: boolean }> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const dueno = a.kind === "owner" || a.partes.includes("all");
  if (!dueno && !a.partes.includes("pay")) return no("Cancelar un pedido aceptado devuelve dinero: lo hace el dueño o quien tiene «Cobros».", "Cancelling an accepted order refunds money: the owner or someone with “Payouts” does it.");
  const r = await (await import("@/lib/pedido-cancelar")).cancelarAceptadoNegocio({ negocio: a.negocio.id, numero: String(numero ?? ""), userId: a.yo.id, motivo, texto, puedeDrive: dueno });
  if (!r.ok) return { ok: false, mensaje: r.msg, ...(r.soporte ? { soporte: true } : {}) };
  return { ok: true, devolucion: r.devolucion };
}

/* 25 dic · La tarjeta no se dejó cobrar y el cliente no puso otra a tiempo: se cobra en persona (lib/otra-tarjeta.ts decide). Suelta la retención: el mismo permiso que cancelar. */
export async function pedidoEnPersona(id: string, numero: string): Promise<Res & { monto?: number }> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (a.kind !== "owner" && !a.partes.includes("all") && !a.partes.includes("pay")) return no("Cobrar en persona quita el pago con tarjeta: lo hace el dueño o quien tiene «Cobros».", "Charging in person removes the card payment: the owner or someone with “Payouts” does it.");
  const num = String(numero ?? ""), r = await (await import("@/lib/otra-tarjeta")).cobrarEnPersona(a.negocio.id, num, a.yo.id, (c) => auditar(c, a, "pedido.en_persona", { pedido: `#${num}`, pago: "tarjeta" }, { pedido: `#${num}`, pago: "en persona" }));
  return r.ok ? { ok: true, monto: r.monto } : { ok: false, mensaje: r.msg };
}

/* S-89 · Un pedido que va tarde: proponer otra hora (la elige de las que da el servidor; no mueve dinero). El cliente puede decir que no y cancelar. */
export async function pedidoOtraHora(id: string, numero: string, min: number, visto: string): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const num = String(numero ?? ""), r = await (await import("@/lib/pedido-tarde")).proponerHora(a.negocio.id, num, a.yo.id, min, visto, (c) => auditar(c, a, "pedido.otra_hora", { pedido: `#${num}` }, { pedido: `#${num}`, minutos: Number(min) }));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
/* S-89 · Listo y sin recoger: guardarlo un día más. */
export async function pedidoGuardarMas(id: string, numero: string): Promise<Res & { hora?: { es: string; en: string } }> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const num = String(numero ?? ""), r = await (await import("@/lib/pedido-tarde")).guardarMas(a.negocio.id, num, a.yo.id, (c) => auditar(c, a, "pedido.guardar_mas", { pedido: `#${num}` }, { pedido: `#${num}` }));
  return r.ok ? { ok: true, hora: r.hora } : { ok: false, mensaje: r.msg };
}
/* S-89 · «Nadie lo recogió»: cierra uno listo que nadie vino a buscar. Lo cobrado se queda: el mismo permiso que cancelar un pedido aceptado. */
export async function pedidoNoRecogido(id: string, numero: string): Promise<Res & { dinero?: { es: string; en: string } }> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (a.kind !== "owner" && !a.partes.includes("all") && !a.partes.includes("pay")) return no("Cerrar un pedido que nadie recogió decide qué pasa con el dinero: lo hace el dueño o quien tiene «Cobros».", "Closing an uncollected order decides what happens to the money: the owner or someone with “Payouts” does it.");
  const r = await (await import("@/lib/pedido-tarde")).cerrarNoRecogido({ negocio: a.negocio.id, userId: a.yo.id }, String(numero ?? ""));
  return r.ok ? { ok: true, dinero: r.dinero } : { ok: false, mensaje: r.msg };
}

/* P-2b · «No se pudo entregar»: cierra un encargo con entrega que ya salió (lib/encargo-no-entregado.ts decide si se puede y cuánto vuelve). Mueve dinero: el
   mismo permiso que cancelar un pedido aceptado. visto: el monto que se confirmó en la pantalla. */
export async function encargoNoEntregado(id: string, numero: string, motivo: string, visto: number): Promise<Res & { devolucion?: DevCancelar; cambio?: number }> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (a.kind !== "owner" && !a.partes.includes("all") && !a.partes.includes("pay")) return no("Cerrar un encargo que no se entregó devuelve dinero: lo hace el dueño o quien tiene «Cobros».", "Closing an undelivered special order refunds money: the owner or someone with “Payouts” does it.");
  const r = await (await import("@/lib/encargo-no-entregado")).noEntregado({ negocio: a.negocio.id, numero: String(numero ?? ""), userId: a.yo.id, motivo, visto });
  return r.ok ? { ok: true, devolucion: r.devolucion } : { ok: false, mensaje: r.msg, ...(r.cambio != null ? { cambio: r.cambio } : {}) };
}

/* A-1 · Lo mismo en un pedido de comida normal: «No pudimos llevarlo» (vuelve todo) o «Nadie lo recibió» (con las tres pruebas del repartidor; faltan dice
   cuáles no están). dinero: la frase de lo que pasó, ya escrita por el servidor. */
export type ResNoEntregadoPanel = Res & { devolucion?: DevCancelar; dinero?: { es: string; en: string }; cambio?: number; faltan?: PruebaNadie[] };
export async function pedidoNoEntregado(id: string, numero: string, motivo: string, visto: number): Promise<ResNoEntregadoPanel> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (a.kind !== "owner" && !a.partes.includes("all") && !a.partes.includes("pay")) return no("Cerrar un pedido que no se entregó mueve dinero: lo hace el dueño o quien tiene «Cobros».", "Closing an undelivered order moves money: the owner or someone with “Payouts” does it.");
  if (!/^\d{1,12}$/.test(String(numero ?? ""))) return no("Ese pedido no existe.", "That order does not exist.");
  const r = await (await import("@/lib/encargo-no-entregado")).noEntregado({ negocio: a.negocio.id, numero: String(numero), userId: a.yo.id, motivo, visto });
  return r.ok ? { ok: true, devolucion: r.devolucion, dinero: r.dinero } : { ok: false, mensaje: r.msg, ...(r.cambio != null ? { cambio: r.cambio } : {}), ...(r.faltan ? { faltan: r.faltan } : {}) };
}

/* 9n-2 · «Pedir reseña» (L248) en un pedido entregado: el cliente recibe «¿Cómo estuvo?» (campana y, si no abre la app, SMS). Una vez por pedido. */
export async function pedidoPedirResena(id: string, numero: string): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const r = await (await import("@/lib/resena-pedir")).pedirResena(a.negocio.id, String(numero ?? ""), a.yo.id);
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}

/* Delivery con una app externa: el enlace de seguimiento del pedido (el cliente lo ve en su pedido). */
export async function pedidoSeguimiento(id: string, numero: string, url: string): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const r = await guardarSeguimiento(a.negocio.id, String(numero ?? ""), String(url ?? ""), a.yo.id, (c) => auditar(c, a, "pedido.seguimiento", { pedido: `#${numero}` }, { pedido: `#${numero}`, enlace: String(url).slice(0, 300) }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}

/* Encender o apagar el módulo Pedidos en línea (la página sigue con su menú). Los que ya entraron se terminan igual en su pantalla (belleza-cierre.md, regla 11): `vivos` dice cuántos son, sin decidir nada. */
export async function pedidosModulo(id: string, on: boolean): Promise<Res & { vivos?: number }> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  const vivos = await tx(async (c) => {
    await c.query(
      `update businesses set modules_on = case when $2 then array(select distinct x from unnest(modules_on || array['pedidos']) x) else array_remove(modules_on, 'pedidos') end, updated_at = now() where id = $1`,
      [a.negocio.id, !!on]);
    await auditar(c, a, on ? "pedidos.encender" : "pedidos.apagar", null, { modulo: "Pedidos en línea", estado: on ? "Encendido" : "Apagado" });
    return on ? 0 : (await c.query<{ n: number }>(`select count(*)::int as n from operations where business_id = $1 and kind in ('order', 'market_order', 'hold') and status in ('pending', 'change_proposed', 'confirmed')`, [a.negocio.id])).rows[0]!.n;
  });
  return vivos ? { ok: true, vivos } : { ok: true };
}

/* MER-0b (S1) · Un mercado enciende o apaga la tarjeta en la app. Encenderla pide la cuenta de cobro activa; sin tarjeta su envío no se ofrece (lib/merc-publico › sinEnvioMerc). */
export async function pedidosTarjeta(id: string, on: boolean): Promise<Res> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  if (a.negocio.category_id !== "NEG-MERC") return SIN_ACCESO;
  const si = on === true;
  return txAcceso({ negocio: a.negocio.id }, async (c): Promise<Res> => {
    if (si && !(await c.query(`select 1 from stripe_accounts where business_id = $1 and charges_enabled`, [a.negocio.id])).rowCount) return no("Para cobrar con tarjeta, conecta tu cuenta en Cobros.", "To take cards, connect your account in Payouts.");
    await c.query(`insert into delivery_settings (business_id, pay_card) values ($1, $2) on conflict (business_id) do update set pay_card = excluded.pay_card, updated_at = now()`, [a.negocio.id, si]);
    await auditar(c, a, "pedidos.tarjeta", null, { modulo: "Pedidos en línea", tarjeta: si ? "Sí" : "No" });
    return { ok: true };
  });
}

/* Pedidos en línea: tiempo de preparación, programados, aceptar al instante y efectivo al recoger. */
export async function pedidosAjustes(id: string, p: { prep: number; sched: boolean; auto: boolean; cashP: boolean; cashD?: boolean; tip?: boolean; card?: boolean }): Promise<Res> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  const prep = Math.round(Number(p?.prep));
  if (!(prep >= 5 && prep <= 120 && prep % 5 === 0)) return no("El tiempo de preparación va de 5 a 120 minutos.", "Prep time goes from 5 to 120 minutes.");
  // La tarjeta llega con los cobros: cada forma de entrega encendida necesita su efectivo, o nadie podría pagar.
  const e = (await qAcceso<{ pickup: boolean; delivery: boolean; who: string; cargos: boolean }>({ negocio: a.negocio.id },
    `select coalesce(d.pickup, true) as pickup, coalesce(d.delivery, false) as delivery, coalesce(d.who, 'team') as who, coalesce((select charges_enabled from stripe_accounts where business_id = $1), false) as cargos
       from (select $1::text as id) x left join delivery_settings d on d.business_id = x.id`, [a.negocio.id])).rows[0] ?? { pickup: true, delivery: false, who: "team", cargos: false };
  const cashD = !!p.cashD && e.who !== "external"; // con una app externa no se cobra en efectivo al entregar
  // La tarjeta pide la cuenta de cobro activa (Cobros); sin ella, cada forma de entrega necesita su efectivo.
  if (p.card && !e.cargos) return no("Para cobrar con tarjeta, conecta tu cuenta en Cobros.", "To take cards, connect your account in Payouts.");
  const card = !!p.card && e.cargos;
  if (e.pickup && !p.cashP && !card) return no("Para guardar falta: cómo te pagan al recoger.", "To save, add: how they pay for pickup.");
  if (e.delivery && !cashD && !card) return no("Para guardar falta: cómo te pagan en delivery.", "To save, add: how they pay for delivery.");
  const si = (v: boolean | undefined) => (v === undefined ? null : v ? "Sí" : "No");
  await tx(async (c) => {
    const antes = (await c.query<{ prep: number; sched: boolean; auto: boolean; cash: boolean; cashd: boolean; tip: boolean; card: boolean }>(
      `select prep_min as prep, scheduled_orders as sched, auto_accept as auto, pay_cash_pickup as cash, pay_cash_delivery as cashd, ask_tip as tip, pay_card as card from delivery_settings where business_id = $1`, [a.negocio.id])).rows[0] ?? null;
    await c.query(
      `insert into delivery_settings (business_id, prep_min, scheduled_orders, auto_accept, pay_cash_pickup, pay_cash_delivery, ask_tip, pay_card) values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (business_id) do update set prep_min = $2, scheduled_orders = $3, auto_accept = $4, pay_cash_pickup = $5, pay_cash_delivery = $6, ask_tip = $7, pay_card = $8, updated_at = now()`,
      [a.negocio.id, prep, !!p.sched, !!p.auto, !!p.cashP, cashD, p.tip !== false, card]);
    await auditar(c, a, "pedidos.ajustes",
      antes ? { preparacion: `${antes.prep} min`, programados: si(antes.sched), aceptar_al_instante: si(antes.auto), efectivo_al_recoger: si(antes.cash), efectivo_al_entregar: si(antes.cashd), propina: si(antes.tip), tarjeta: si(antes.card) } : null,
      { preparacion: `${prep} min`, programados: si(!!p.sched), aceptar_al_instante: si(!!p.auto), efectivo_al_recoger: si(!!p.cashP), efectivo_al_entregar: si(cashD), propina: si(p.tip !== false), tarjeta: si(card) });
  });
  return { ok: true };
}

/* Entrega (DASH-ENTREGA): cómo entregas, zona y costo, tiempos y quién lleva. Pide el permiso «Entrega» (dlv). */
export type EntregaIn = { delivery: boolean; pickup: boolean; pkNote: string; zone: number; fee: number; free: number; min: number; travel: number; dEnd: number; who: "team" | "external"; ext: string | null; autoMax?: number };
/* C-4a (regla 13) · Lo que cobra por llevarlo: cualquier valor de $0 a $15 en centavos enteros. */
const ENVIO_MAX = 1500, AUTO_MAX = { min: 100, max: 1_000_000 };
const ZONAS = [1, 3, 5, 10], GRATIS = [0, 2500, 4000, 6000], MINIMOS = [0, 1000, 1500, 2000, 2500], CAMINO = [10, 15, 20], ULTIMO = [0, 30, 60];
/* La línea para quien viene a recoger: hasta 200 letras, sin teléfonos ni enlaces. */
const NOTA_MAX = 200;
const notaRecoger = (t: unknown) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, NOTA_MAX);
const notaMala = (t: string) => conTelefono(t) || ENLACE.test(t);
const NOTA_NO = ["Sin teléfonos ni enlaces: para eso tienen el botón de llamarte.", "No phone numbers or links: they have a button to call you."] as const;
export async function recogidaNota(id: string, texto: string): Promise<Res> {
  const a = await entrar(id, "dlv");
  if (!a) return SIN_ACCESO;
  const nota = notaRecoger(texto);
  if (notaMala(nota)) return no(...NOTA_NO);
  await tx(async (c) => {
    const antes = (await c.query<{ nota: string | null }>(`select pickup_note->>'es' as nota from delivery_settings where business_id = $1`, [a.negocio.id])).rows[0]?.nota ?? "";
    await c.query(`insert into delivery_settings (business_id, pickup_note) values ($1, $2::jsonb) on conflict (business_id) do update set pickup_note = excluded.pickup_note, updated_at = now()`, [a.negocio.id, nota ? JSON.stringify({ es: nota, en: nota }) : null]);
    await auditar(c, a, "entrega.ajustes", { nota: antes }, { nota });
  });
  return { ok: true };
}
export async function entregaAjustes(id: string, p: EntregaIn): Promise<Res> {
  const a = await entrar(id, "dlv");
  if (!a) return SIN_ACCESO;
  if (!p?.delivery && !p?.pickup) return no("Para guardar falta: una forma de entrega.", "To save, add: a delivery method.");
  const n = (v: unknown, ok: number[]) => ok.includes(Number(v));
  if (!n(p.zone, ZONAS) || !n(p.free, GRATIS) || !n(p.min, MINIMOS) || !n(p.travel, CAMINO) || !n(p.dEnd, ULTIMO) || !["team", "external"].includes(p.who))
    return no("Revisa la zona, el costo y los tiempos.", "Check the area, fee and times.");
  // Lo que ya estaba guardado (de antes, o puesto por el equipo) se puede volver a guardar aunque pase de $15.
  const guardado = (await qAcceso<{ fee: number; nota: string | null }>({ negocio: a.negocio.id }, `select fee_cents as fee, pickup_note->>'es' as nota from delivery_settings where business_id = $1`, [a.negocio.id])).rows[0], ya = guardado?.fee;
  if (!(Number.isSafeInteger(p.fee) && p.fee >= 0 && (p.fee <= ENVIO_MAX || p.fee === ya))) return no("Lo que cobras por llevarlo va de $0 a $15.", "Your delivery fee goes from $0 to $15.");
  if (p.autoMax !== undefined && !(Number.isSafeInteger(p.autoMax) && p.autoMax >= AUTO_MAX.min && p.autoMax <= AUTO_MAX.max)) return no("El monto para decidir tú va de $1 a $10,000.", "The amount to decide yourself goes from $1 to $10,000.");
  const ext = p.who === "external" && ["doordash", "uber_eats", "other"].includes(String(p.ext)) ? String(p.ext) : null;
  if (p.who === "external" && !ext) return no("Elige cuál app externa lleva tus pedidos.", "Pick which external app delivers your orders.");
  const nota = notaRecoger(p.pkNote);
  if (notaMala(nota) && nota !== (guardado?.nota ?? "")) return no(...NOTA_NO); // lo que ya estaba guardado no frena los demás cambios
  const usdN = (c: unknown) => (Number(c) ? usd(Number(c)) : "—");
  const L = (x: Record<string, unknown> | null) => x && { pickup: x.pickup ? "Sí" : "No", delivery: x.delivery ? "Sí" : "No", zona: `${x.zone_mi} mi`, envio: usdN(x.fee_cents), gratis_desde: usdN(x.free_over_cents),
    minimo: usdN(x.min_order_cents), camino: `${x.travel_min} min`, quien: x.who === "external" ? `App externa (${x.external_app})` : "Mi equipo", decide_desde: usdN(x.auto_max_cents), nota: x.nota ?? "" };
  await tx(async (c) => {
    const antes = (await c.query<Record<string, unknown>>(
      `select pickup, delivery, zone_mi, fee_cents, free_over_cents, min_order_cents, travel_min, last_delivery_min, who, external_app, auto_max_cents, pickup_note->>'es' as nota from delivery_settings where business_id = $1`, [a.negocio.id])).rows[0] ?? null;
    await c.query(
      `insert into delivery_settings (business_id, pickup, delivery, pickup_note, zone_mi, fee_cents, free_over_cents, min_order_cents, travel_min, last_delivery_min, who, external_app, auto_max_cents)
       values ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9, $10, $11, $12, coalesce($13::int, 15000))
       on conflict (business_id) do update set pickup = $2, delivery = $3, pickup_note = $4::jsonb, zone_mi = $5, fee_cents = $6, free_over_cents = $7, min_order_cents = $8,
         travel_min = $9, last_delivery_min = $10, who = $11, external_app = $12, auto_max_cents = coalesce($13::int, delivery_settings.auto_max_cents),
         pay_cash_delivery = case when $11 = 'external' then false else delivery_settings.pay_cash_delivery end, updated_at = now()`,
      [a.negocio.id, !!p.pickup, !!p.delivery, nota ? JSON.stringify({ es: nota, en: nota }) : null, Number(p.zone), Number(p.fee), Number(p.free), Number(p.min), Number(p.travel), Number(p.dEnd), p.who, ext, p.autoMax ?? null]);
    await auditar(c, a, "entrega.ajustes", L(antes), L({ pickup: p.pickup, delivery: p.delivery, zone_mi: p.zone, fee_cents: p.fee, free_over_cents: p.free, min_order_cents: p.min, travel_min: p.travel, who: p.who, external_app: ext, auto_max_cents: p.autoMax ?? antes?.auto_max_cents ?? 15000, nota }));
  });
  return { ok: true };
}

/* Ayuda con el pedido: el negocio responde la solicitud del cliente (24 h). Pide acceso a «Hoy y pedidos». */
export async function ayudaResponder(id: string, numero: string, texto: string): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const r = await responderAyuda(a.negocio.id, String(numero ?? ""), String(texto ?? ""), a.yo.id, (c) => auditar(c, a, "pedido.ayuda.responder", { pedido: String(numero) }, { respuesta: String(texto).trim().slice(0, 120) }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await avisarAyuda(String(numero), "help_reply");
  return { ok: true };
}

/* 9n-4 · «Reponer sin costo»: responder la ayuda con un pedido nuevo de $0 que entra aceptado a la cocina (y al Repartidor si es delivery). */
export async function ayudaReponer(id: string, numero: string, texto: string): Promise<Res & { nuevo?: string }> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const { reponerPedido, avisarRepuesto } = await import("@/lib/ayuda");
  const r = await reponerPedido(a.negocio.id, String(numero ?? ""), String(texto ?? ""), a.yo.id, (c, x) => auditar(c, a, "pedido.ayuda.reponer", { pedido: String(numero), nuevo: `#${x.nuevo}` }, { respuesta: String(texto).trim().slice(0, 120) }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await avisarAyuda(String(numero), "help_reply");
  if (r.nuevo) await avisarRepuesto(r.nuevo).catch(() => undefined);
  return { ok: true, nuevo: r.nuevo };
}

/* Devolver dinero de un pedido pagado con tarjeta (total o parcial, con motivo). Solo el dueño (Cobros): mueve dinero.
   La comisión de To'Latino baja en proporción; el cliente recibe el aviso. Idempotente por la clave del intento. */
export async function pedidoDevolver(id: string, numero: string, centavos: number, motivo: string, clave: string, visto: number): Promise<Res> {
  const a = await entrar(id, "pay");
  if (!a) return no("Solo el dueño puede devolver dinero.", "Only the owner can refund money.");
  if (!/^\d{1,12}$/.test(String(numero ?? "")) || !/^[0-9a-f-]{36}$/.test(String(clave ?? ""))) return no("Ese pedido no existe.", "That order does not exist.");
  // 11 dic (QA6) · El motivo (lo ve el cliente) y el monto con la regla de lib/dinero-comun: 3 letras o más, sin caracteres de control y hasta lo que guarda
  // la devolución (nunca recortado en silencio); los centavos, un entero mayor que cero (antes 500.4 se redondeaba). Guardián dineroEntradaEstricta.
  const mo = motivoDinero(motivo, { min: 3, max: MOTIVO_DEVOLUCION_MAX });
  if (!mo.ok) return no(mo.msg.es, mo.msg.en);
  const m = mo.m, cents = centavosEnteros(centavos);
  if (cents === null) return no(MONTO_MAL.es, MONTO_MAL.en);
  const p = (await qAcceso<{ id: string; vivo: boolean; queda: number; suyo: boolean }>({ negocio: a.negocio.id },
    `select p.id::text, ${VENTA_DE_HOY("p")} as suyo, encargo_vivo(o.id) as vivo, (p.amount_cents - p.refunded_cents)::int as queda from payments p join operations o on o.id = p.operation_id where o.business_id = $1 and o.number = $2 and o.kind = 'order' and p.kind = 'full'`, [a.negocio.id, String(numero)])).rows[0];
  if (!p) return no("Este pedido no se pagó con tarjeta.", "This order was not paid by card.");
  if (!p.suyo) return no("Este pedido lo vendió el dueño anterior y el dinero es suyo: si el cliente pide ayuda, lo decide To'Latino.", "The previous owner sold this order and the money is theirs: if the customer asks for help, To'Latino decides.");
  if (!Number.isInteger(visto) || visto < 0) return no("Actualiza la pantalla antes de devolver.", "Refresh the screen before refunding.");
  // P-2 · Devolver todo un encargo que sigue en pie es cancelarlo: por ahí se devuelve completo, se avisa con su fecha y se libera su lugar.
  if (p.vivo && cents >= p.queda) return no("Este encargo sigue en pie. Para devolver todo, cancélalo.", "This special order is still on. To refund everything, cancel it.");
  const { devolverPago } = await import("@/lib/cobros");
  // La devolución va a Stripe; lo devuelto y esta auditoría entran juntos en la transacción que lo anota.
  const r = await devolverPago({ paymentId: p.id, centavos: cents, por: "business", actorId: a.yo.id, motivo: m, idem: `neg-${clave}`, visto: { devuelto: visto, kinds: ["full"] } },
    (c) => auditar(c, a, "pedido.devolver", { pedido: `#${numero}` }, { pedido: `#${numero}`, monto: usd(cents), motivo: m.slice(0, 120) }));
  if (!r.ok) return { ok: false, mensaje: r.msg, ...(r.otra ? { otra: true as const } : {}) };
  return { ok: true };
}
