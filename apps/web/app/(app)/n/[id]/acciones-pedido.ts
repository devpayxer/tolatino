"use server";
import { avisarNegocio } from "@/lib/avisos";
import { after } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { ENTORNO } from "@/lib/entorno";
import { contexto, evento } from "@/lib/eventos";
import { crearPedido, fechasEncargo, type FechasEncargo, type PedidoIn, type PedidoOut } from "@/lib/pedir";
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
  // P-2 · Un encargo avisa con su fecha y su plazo para contestar (hasta 24 h), no con los 10 minutos de un pedido.
  if (r.ok && p.encargo) after(async () => (await import("@/lib/encargos-ciclo")).avisarEncargoNuevo(r.numero));
  else if (r.ok) after(() => avisarNegocio(String(p.negocio), "biz_req", { tipo: { es: "pedido", en: "order" }, cliente: u.first_name ?? "", min: 10 }, { href: `/panel/${p.negocio}/hoy?det=ped:${r.numero}`, ref: ["order", r.numero] }));
  // C-6 · Un reintento puede devolver el pedido de un envío anterior, hecho sin esta alergia: la pantalla lo dice.
  if (r.ok && p.alergia && !(await llevaLaPeticion(r.numero, u.id, p.alergia))) return { ...r, sinAlergia: true };
  return r;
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
