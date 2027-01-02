"use server";
import { horasDelCarrito, type HorasParada } from "@/lib/camion";
import { avisarNegocio } from "@/lib/avisos";
import { after } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { ENTORNO } from "@/lib/entorno";
import { contexto, evento } from "@/lib/eventos";
import { PEDIDO_MIN, venceDeAviso, type PlazoPedido } from "@/lib/plazo-negocio";
import { crearPedido, fechasEncargo, fechasOtroDia, plazoAntesDePedir, type FechasEncargo, type FechasOtroDia, type PedidoIn, type PedidoOut } from "@/lib/pedir";
import { conSiglasDe } from "@/lib/zona-servidor";
import { revisarCupon } from "@/lib/cupon-seguidores";
import { ACEPTABLES, aceptar, contextoAceptar } from "@/lib/legal";
import { edad21Vigente } from "@/lib/alcohol-edad";
import { llevaLaPeticion } from "@/lib/alergia-pedido";

/* Enviar el pedido (APP-NEG-CHECKOUT · Enviar pedido). Sin sesión → entrar y volver con el carrito igual; sin nombre →
   completar «Tú». El servidor vuelve a calcular precios, opciones, inventario, horario y el techo Free. */
export async function enviarPedido(p: PedidoIn): Promise<PedidoOut> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo enviar. Recarga la página.", en: "Could not send. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, entrar: true, msg: { es: "Entra para pedir.", en: "Sign in to order." } };
  if (!u.first_name) return { ok: false, perfil: true, msg: { es: "Dinos tu nombre para el pedido.", en: "Tell us your name for the order." } };
  const ctx = await contexto();
  const r = await crearPedido(u.id, p, ENTORNO);
  // 9e · El primer pedido: «Al enviar el pedido aceptas los Términos y la Privacidad» queda anotado (la versión vigente; una vez por versión).
  if (r.ok) { const a = await contextoAceptar(); await aceptar(u.id, ACEPTABLES, { via: "primer_pedido", app: a.app, ipHash: a.ipHash }).catch(() => 0); }
  if (r.ok) after(() => evento("pedir", { ref: r.numero, userId: u.id, props: { negocio: p.negocio } }, ctx));
  // P-2 · Un encargo avisa con su fecha y su plazo. Un pedido, con la hora límite que guardó la base (0704, body_plazo): con el local cerrado, después de abrir.
  if (r.ok && (p.encargo || p.apertura /* F-1 */ || p.parada /* C-9 · solo si espera a una persona */)) after(async () => (await import("@/lib/encargos-ciclo")).avisarEncargoNuevo(r.numero));
  else if (r.ok) after(async () => avisarNegocio(String(p.negocio), "biz_req", { tipo: { es: "Nuevo pedido", en: "New order" }, cliente: u.first_name ?? { es: "un cliente", en: "a customer" }, min: PEDIDO_MIN, ...(await venceDeAviso(r.numero)) }, { href: `/panel/${p.negocio}/hoy?det=ped:${r.numero}`, ref: ["order", r.numero] }));
  // C-6 · Un reintento puede devolver el pedido de un envío anterior, hecho sin esta alergia: la pantalla lo dice.
  if (r.ok && p.alergia && !(await llevaLaPeticion(r.numero, u.id, p.alergia))) return { ...r, sinAlergia: true };
  return r;
}

/* Antes de enviar: hasta cuándo contesta el negocio un pedido de hoy (y cuándo abre, si está cerrado). No dice nada de nadie. */
// solo lectura
export async function plazoDelPedido(negocio: string, cuando: string, modo: "pickup" | "delivery", extra: number): Promise<PlazoPedido | null> {
  if (typeof negocio !== "string" || !/^[a-z0-9-]{1,80}$/.test(negocio) || (cuando !== "asap" && !/^\d{2}:\d{2}$/.test(String(cuando)))) return null;
  return conSiglasDe(await plazoAntesDePedir(negocio, cuando, modo === "delivery" ? "delivery" : "pickup", Math.max(0, Math.min(240, Math.floor(Number(extra)) || 0))), negocio, (await yo())?.id);
}

/* P-2 · Las fechas y horas posibles de un carrito con algo por encargo, con su plazo para cancelar (lead días antes, a la misma hora). Sin cuenta también:
   no dice nada de nadie. x (P-2b): recoger o entrega y, con sesión, a qué dirección SUYA (la zona se dice al elegirla). Al enviar se decide otra vez, con el cupo bajo candado. */
export async function fechasDelEncargo(negocio: string, lineas: { item: string; q: number }[], x?: { modo?: "pickup" | "delivery"; direccion?: string }): Promise<FechasEncargo> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "Recarga la página.", en: "Reload the page." } };
  const L = Array.isArray(lineas) ? lineas.slice(0, 41) : [];
  if (!L.length || L.length > 40) return { ok: false, msg: { es: "Revisa tu pedido.", en: "Check your order." } };
  return fechasEncargo(String(negocio ?? ""), L.map((l) => ({ item: String(l?.item ?? ""), q: Number(l?.q) })),
    { modo: x?.modo === "delivery" || x?.modo === "pickup" ? x.modo : undefined, direccion: typeof x?.direccion === "string" ? x.direccion : null, userId: x ? (await yo())?.id ?? null : null });
}

/* F-1 · Los días y las horas de un carrito para otro día (vacío: los del negocio, para la ficha). Sin cuenta también: no dice nada de nadie. Al enviar se decide otra vez, con candado. */
export async function fechasParaOtroDia(negocio: string, lineas: { item: string; q: number }[], modo?: "pickup" | "delivery"): Promise<FechasOtroDia> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "Recarga la página.", en: "Reload the page." } };
  const L = Array.isArray(lineas) ? lineas.slice(0, 41) : [];
  if (L.length > 40) return { ok: false, msg: { es: "Revisa tu pedido.", en: "Check your order." } };
  return fechasOtroDia(String(negocio ?? ""), L.map((l) => ({ item: String(l?.item ?? ""), q: Number(l?.q) })), modo === "delivery" ? "delivery" : "pickup");
}

/* C-9 · Las horas de una parada para este carrito; si ya no recibe, cuál sigue. Sin cuenta también: no dice nada de nadie. */
export async function horasDeParada(negocio: string, parada: string, items: string[]): Promise<HorasParada> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "Recarga la página.", en: "Reload the page." }, sigue: null };
  return horasDelCarrito(String(negocio ?? ""), String(parada ?? ""), Array.isArray(items) ? items.map(String) : []);
}

/* 9n-21 · «Aplicar» un cupón para seguidores en el pago: el servidor revisa (sin apartar nada); el pedido lo vuelve a revisar con el candado puesto. */
export async function cuponPago(negocio: string, codigo: string, sub: number): Promise<{ ok: true; code: string; off: number } | { ok: false; msg: { es: string; en: string }; entrar?: true }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "Recarga la página.", en: "Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, entrar: true, msg: { es: "Entra para usar un cupón.", en: "Sign in to use a coupon." } };
  const r = await revisarCupon(String(negocio ?? ""), String(codigo ?? "").slice(0, 20), u.id, Number(sub));
  return r.ok ? { ok: true, code: r.code, off: r.off } : { ok: false, msg: r.msg };
}

/* 9al-8 · ¿Ya confirmó 21+ (la base lo recuerda alcohol_edad_recordar_dias)? Solo decide si el pago vuelve a pedir la fecha: quién puede pedir alcohol lo decide la
   base al enviar. Sin sesión, null (la pantalla pide la fecha). Nunca devuelve ni guarda la fecha. */
export async function edadAlcohol(): Promise<boolean | null> {
  if (!(await mismoOrigen())) return null;
  const u = await yo();
  if (!u) return null;
  return edad21Vigente(u.id).catch(() => null);
}
