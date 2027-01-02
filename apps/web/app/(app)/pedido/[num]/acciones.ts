"use server";
import { avisarNegocio } from "@/lib/avisos";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { repetirPedido } from "@/lib/repetir-pedido";
import { aprobarCambioCliente, cancelarDelCliente, lineasComoCarrito, personalizarOtraVez } from "@/lib/pedidos";
import { avisarAyuda, pedirAyuda, pedirRevisionAyuda, type AyudaIn } from "@/lib/ayuda";

/* El cliente sobre su pedido (APP-NEG-PEDIDO): cancelar gratis mientras el negocio no lo acepta, y traer las líneas para
   «Volver a pedir» o «Cancelar y editar». Solo quien hizo el pedido. */
type Bi = { es: string; en: string };
export type ResCli = { ok: true; devolucion?: import("@/lib/devolucion-cancelar").DevCancelar } | { ok: false; msg: Bi };

export async function cancelarPedido(numero: string, motivo: string): Promise<ResCli> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo cancelar.", en: "Could not cancel." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para cancelar.", en: "Sign in to cancel." } };
  return cancelarDelCliente(u.id, String(numero ?? ""), String(motivo ?? ""));
}

/* C-6 · El negocio propuso un cambio por la petición de alergia: quien pidió lo aprueba y el pedido queda aceptado (y ahí se cobra). No aprobarlo es cancelar, sin cobro. */
export async function aprobarCambio(numero: string): Promise<ResCli> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra otra vez.", en: "Sign in again." } };
  const num = String(numero ?? ""), r = await aprobarCambioCliente(u.id, num);
  if (!r.ok) return r;
  await avisarNegocio(r.negocio, "biz_cambio_ok", { num }, { href: `/panel/${r.negocio}/hoy?det=ped:${num}`, ref: ["order", num] }).catch((e) => console.error(`[alergia] ${num}: el aviso al negocio no salió: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  return { ok: true };
}

/* S-89 · El pedido pasó su hora sin estar listo: seguir esperando, aceptar la otra hora que propuso el negocio (visto: la que tenía en la pantalla) o cancelarlo con todo de
   vuelta. Cada una vuelve a mirar el reloj en el servidor. */
export async function pedidoTarde(numero: string, que: "esperar" | "aceptar" | "cancelar", visto: string | null): Promise<ResCli> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra otra vez.", en: "Sign in again." } };
  const num = String(numero ?? "");
  if (que === "cancelar") {
    const r = await (await import("@/lib/pedido-cancelar")).cancelarTardeCliente(u.id, num);
    return r.ok ? { ok: true } : { ok: false, msg: r.msg };
  }
  const T = await import("@/lib/pedido-tarde"), r = que === "aceptar" ? await T.aceptarHora(u.id, num, visto) : await T.seguirEsperando(u.id, num);
  return r.ok ? { ok: true } : r;
}

export async function lineasDelPedido(numero: string) {
  if (!(await mismoOrigen())) return [];
  const u = await yo();
  if (!u || !/^\d{1,12}$/.test(String(numero))) return [];
  return lineasComoCarrito(u.id, String(numero));
}

/* R1 · «Volver a pedir» con el dibujo nuevo: el carrito con los precios de hoy y lo que cambió (lib/repetir-pedido.ts, que solo responde por un pedido de quien pregunta). No guarda ni cobra nada. */
export async function repetirElPedido(numero: string): ReturnType<typeof repetirPedido> {
  const no = { ok: false as const, msg: { es: "Ese pedido no se puede repetir.", en: "That order can’t be repeated." } };
  if (!(await mismoOrigen())) return no;
  const u = await yo();
  return u ? repetirPedido(u.id, String(numero ?? ""), await idioma()) : no;
}

/* P-2 · «Volver a pedir» un encargo: qué productos hay que personalizar otra vez (lineasDelPedido no los copia). null = ninguno. */
export async function encargoOtraVez(numero: string): Promise<{ negocio: string; items: string[] } | null> {
  if (!(await mismoOrigen())) return null;
  const u = await yo();
  return u ? personalizarOtraVez(u.id, String(numero ?? "")) : null;
}

/* Ayuda con el pedido: abrir la solicitud y, después de la respuesta del negocio, pedir que To'Latino la revise. */
export async function ayudaPedir(numero: string, p: AyudaIn): Promise<ResCli> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para pedir ayuda.", en: "Sign in to ask for help." } };
  const r = await pedirAyuda(u.id, String(numero ?? ""), p && typeof p === "object" ? p : { reason: "" });
  if (r.ok) await avisarAyuda(String(numero), "biz_help");
  return r.ok ? { ok: true } : r;
}
export async function ayudaRevision(numero: string): Promise<ResCli> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra otra vez.", en: "Sign in again." } };
  const r = await pedirRevisionAyuda(u.id, String(numero ?? ""));
  return r.ok ? { ok: true } : r;
}
/* C-9 · «Sí, recojo ahí»: el camión cambió de lugar. Decir que no es cancelar, por el camino de siempre. */
export async function aceptarLugarNuevo(numero: string): Promise<ResCli> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra otra vez.", en: "Sign in again." } };
  return (await import("@/lib/camion")).aceptarLugar(u.id, String(numero ?? ""));
}
/* Conectar Comida, 5 · La propina de después. visto: los centavos que enseñó la pantalla; clave: la del toque (repetirla no cobra otra vez). Cuánto, si se puede y para quién lo decide lib/propina-despues.ts. */
export async function dejarPropinaDespues(numero: string, x: { k: string; texto?: string; pm: string; clave: string; visto: number }): Promise<{ ok: true; centavos: number } | { ok: false; msg: Bi; tarjeta?: true; verificar?: import("@/lib/pagos/pasarela").Verificar }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra otra vez.", en: "Sign in again." } };
  return (await import("@/lib/propina-despues")).dejarPropina(u.id, { numero: String(numero ?? ""), propina: { k: String(x?.k ?? ""), ...(typeof x?.texto === "string" ? { texto: x.texto } : {}) }, pm: String(x?.pm ?? ""), clave: String(x?.clave ?? ""), visto: Number(x?.visto) });
}
