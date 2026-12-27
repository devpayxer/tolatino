"use server";
import { mismoOrigen } from "@/lib/cuenta";
import type { PoolClient } from "pg";
import { db, tx } from "@/lib/db";
import { enviarEvento, guardarEvento, repetirEvento, type Envio } from "@/lib/evt";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { desdeFuera, noDesdeFuera } from "@/lib/puerta-aparatos";
import { SinTraductor, traducirTexto } from "@/lib/traductor";
import type { Res } from "./acciones";
import { type CambioPrecio } from "@/lib/dinero-comun";

/* 6a · Panel › Eventos (DASH-EVENTOS, parte «evt» del equipo; el dueño siempre). Guardar, enviar a revisión, repetir otro día y
   «Traducir» (traductor propio, 5h). Eventos es Pro (fase6 §6 #5): con Free se ve el candado y nada se guarda. El servidor valida
   todo (lib/evt.ts) y cada cambio queda en la auditoría. */
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
async function entrar(id: unknown): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  if (typeof id !== "string") return null;
  return accesoPanel(id, "evt");
}
/* S-147 · Toda acción que toque a un cliente o dinero empieza por aquí: desde un aparato que está fuera de la puerta no se hace, y se dice. */
async function cerradaAqui(a: Acceso): Promise<(Res & { ok: false }) | null> { const f = await noDesdeFuera(a.negocio.id, a.yo.id); return f && { ok: false, mensaje: f.msg }; }
/* Un evento publicado, desde fuera de la puerta: «todo» (solo textos y fotos) o «quien» (el dueño sin llave en su teléfono nuevo: todo menos lo que decide quién entra). */
async function puertaFija(a: Acceso): Promise<"todo" | "quien" | null> { return (await noDesdeFuera(a.negocio.id, a.yo.id)) ? "todo" : (await desdeFuera(a.negocio.id, a.yo.id)) ? "quien" : null; }
async function esPro(negocio: string) {
  return (await db().query<{ pro: boolean }>(`select coalesce(s.plan, 'free') = 'pro' as pro from businesses b left join business_stats_cache s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0]?.pro ?? false;
}
/* 9n · La auditoría va con el cliente de la transacción del cambio: entran juntos o ninguno (guardián auditoriaEnLaTransaccion). */
async function auditar(c: PoolClient, a: Acceso, action: string, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(after ?? null)]);
}

export async function evtGuardar(negocio: string, id: string | null, d: unknown, enviar: boolean, confirmado?: CambioPrecio[] | null): Promise<Res & { id?: string; envio?: Envio }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  if (!(await esPro(a.negocio.id))) return no("Eventos no está en tu plan.", "Events is not in your plan.");
  const r = await guardarEvento({ userId: a.yo.id, negocio: a.negocio.id }, id === null ? null : String(id), d, { enviar: !!enviar, origen: "panel", confirmado, puertaFija: await puertaFija(a) },
    (c, g) => auditar(c, a, id ? "evento.editar" : "evento.crear", { evento: g.id, envio: g.envio }));
  if (!r.ok) return { ok: false, mensaje: r.msg, confirma: r.confirma };
  return { ok: true, id: r.id, envio: r.envio };
}

export async function evtEnviar(negocio: string, id: string): Promise<Res & { envio?: Envio }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  if (!(await esPro(a.negocio.id))) return no("Eventos no está en tu plan.", "Events is not in your plan.");
  const r = await enviarEvento({ userId: a.yo.id, negocio: a.negocio.id }, String(id), await puertaFija(a), (c, g) => auditar(c, a, "evento.enviar", { evento: String(id), envio: g.envio }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, envio: r.envio };
}

export async function evtRepetir(negocio: string, id: string): Promise<Res & { id?: string; aviso?: { es: string; en: string } }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  if (!(await esPro(a.negocio.id))) return no("Eventos no está en tu plan.", "Events is not in your plan.");
  const r = await repetirEvento({ userId: a.yo.id, negocio: a.negocio.id }, String(id), (c, g) => auditar(c, a, "evento.repetir", { de: String(id), evento: g.id }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, id: r.id, ...(r.aviso ? { aviso: r.aviso } : {}) };
}

/* «Traducir» (hasta El Compa, Fase 7): una sugerencia del traductor propio que el negocio revisa antes de guardar. */
export async function evtTraducir(negocio: string, textos: string[]): Promise<Res & { en?: string[] }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const L = (Array.isArray(textos) ? textos : []).slice(0, 16).map((t) => String(t ?? "").slice(0, 400));
  try {
    const en: string[] = [];
    for (const t of L) en.push(t.trim() ? (await traducirTexto(t, "es", "en")).texto : "");
    return { ok: true, en };
  } catch (e) {
    if (e instanceof SinTraductor) return no("La traducción no está disponible ahora. Escríbelo tú.", "Translation is not available right now. Type it yourself.");
    throw e;
  }
}

/* 6b · El interruptor del módulo Eventos (Lo que vendes / Panel › Eventos): apagado, ninguno de tus eventos sale al público (la base vuelve a
   calcular `listable`); los eventos no cambian de estado y vuelven a salir al encenderlo. La pausa de To'Latino (modules_off) manda. */
/* 9n-2 · «Ver más» en Pasados y cancelados (L972): la página siguiente con cursor. Solo de este negocio. */
export async function evtPasadosMas(negocio: string, antes: string): Promise<Res & { filas?: Array<import("@/lib/evt").FilaPanelEvt>; mas?: boolean }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await (await import("@/lib/evt")).pasadosPagina(a.negocio.id, String(antes ?? ""));
  return r ? { ok: true, filas: r.filas, mas: r.mas } : no("No se pudo seguir la lista.", "Could not continue the list.");
}

export async function evtModulo(negocio: string, on: boolean): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  await tx(async (c) => {
    const r = await c.query(
      `update businesses set modules_on = case when $2 then array(select distinct x from unnest(modules_on || array['eventos']) x) else array_remove(modules_on, 'eventos') end, updated_at = now()
        where id = $1 and (('eventos' = any(modules_on)) <> $2)`, [a.negocio.id, !!on]);
    if (r.rowCount) await auditar(c, a, on ? "eventos.encender" : "eventos.apagar", { modulo: "Eventos", estado: on ? "Encendido" : "Apagado" });
  });
  return { ok: true };
}

/* 6c · CÓDIGOS DE DESCUENTO (evCodeDet): crear (porcentaje o monto fijo, usos) y apagar / encender. El descuento sale de lo del
   organizador; la base no deja pasar del tope de usos. */
export async function evtCodigoCrear(negocio: string, eventoId: string, x: { code: string; kind: "pct" | "amount"; value: number; usos: number }): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  if (!(await esPro(a.negocio.id))) return no("Eventos no está en tu plan.", "Events is not in your plan.");
  const r = await (await import("@/lib/codigos-evt")).crearCodigo(a.negocio.id, a.yo.id, String(eventoId), x ?? {},
    (c) => auditar(c, a, "eventos.codigo.crear", { codigo: String(x?.code ?? "").toUpperCase().slice(0, 16), usos: Number(x?.usos) || 0 }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
export async function evtCodigoCambiar(negocio: string, id: string, on: boolean): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  const r = await (await import("@/lib/codigos-evt")).cambiarCodigo(a.negocio.id, String(id), !!on, (c) => auditar(c, a, on ? "eventos.codigo.encender" : "eventos.codigo.apagar", { codigo: String(id), estado: on ? "Encendido" : "Apagado" }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
/* «Reenviar boletos» a quien compró (un aviso en su cuenta; el negocio nunca ve su teléfono ni su correo). */
export async function evtReenviar(negocio: string, numero: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  const ok = await (await import("@/lib/boletos")).reenviarDesdePanel(a.negocio.id, String(numero));
  return ok ? { ok: true } : no("Esa orden no existe.", "That order does not exist.");
}

/* 6d · Después de comprar (Panel › Eventos › la ficha): DAR CORTESÍA (evCompDet: nombre, teléfono opcional, cuántas; con tope por fecha de
   Configuración; toman existencia; nunca se venden), quitar una cortesía, «Devolver» a un comprador (total o por boleto, 100 %: pide la
   parte de Cobros, como devolver un pedido) y «Avisar a la lista» de espera (solo si hay lugar). El servidor decide y audita. */
export async function evtCortesia(negocio: string, eventoId: string, x: { nombre: string; tel: string; q: number; tipo: string | null }): Promise<Res & { numero?: string; ya?: true }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  if (!(await esPro(a.negocio.id))) return no("Eventos no está en tu plan.", "Events is not in your plan.");
  const fuera = await desdeFuera(a.negocio.id, a.yo.id); // S-67
  if (fuera) return { ok: false, mensaje: fuera.msg };
  const r = await (await import("@/lib/boletos-despues")).darCortesia(a.negocio.id, a.yo.id, String(eventoId), x ?? {},
    (c, g) => auditar(c, a, "eventos.cortesia.dar", { evento: String(eventoId), orden: g.numero, entradas: Math.floor(Number(x?.q)) || 0, sms: g.sms ? "Sí" : "No" }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, numero: r.numero, ...(r.ya ? { ya: true as const } : {}) };
}
export async function evtQuitarCortesia(negocio: string, numero: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  const r = await (await import("@/lib/boletos-despues")).quitarCortesia(a.negocio.id, a.yo.id, String(numero), (c) => auditar(c, a, "eventos.cortesia.quitar", { orden: String(numero) }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
export async function evtBoletosOrden(negocio: string, numero: string) {
  const a = await entrar(negocio);
  // Seguridad · S-69 · Es la hoja de «Devolver» (lleva lo que pagó cada boleto): pide también la parte de Cobros.
  if (!a || !(await accesoPanel(a.negocio.id, "pay"))) return [];
  if (!a || (await desdeFuera(a.negocio.id, a.yo.id))) return []; // S-67
  if (!(await accesoPanel(a.negocio.id, "pay"))) return []; // S-151 · solo se abre para devolver
  return (await import("@/lib/boletos-despues")).boletosOrdenPanel(a.negocio.id, String(numero));
}
export async function evtDevolver(negocio: string, numero: string, codes: string[], clave: string): Promise<Res & { monto?: number; devolucion?: "hecha" | "en_camino" | "fallida" }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  // Devolver dinero pide la parte de Cobros (el dueño siempre), como devolver un pedido.
  if (!(await accesoPanel(a.negocio.id, "pay"))) return no("Solo quien maneja Cobros puede devolver dinero.", "Only someone who manages Payouts can refund money.");
  const r = await (await import("@/lib/boletos-despues")).devolverDesdePanel(a.negocio.id, a.yo.id, String(numero), Array.isArray(codes) ? codes : [], String(clave),
    (c, g) => auditar(c, a, "eventos.devolver", { orden: String(numero), boletos: (Array.isArray(codes) ? codes : []).length, monto: (g.monto / 100).toFixed(2) }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  // 9v · Lo que hizo la pasarela (hecha, en camino o fallida): el panel no dice «Devuelto» si no salió.
  return { ok: true, monto: r.monto, devolucion: r.devolucion };
}
export async function evtAvisarLista(negocio: string, eventoId: string): Promise<Res & { n?: number }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  const r = await (await import("@/lib/espera")).avisarLista(a.negocio.id, String(eventoId), (c, n) => auditar(c, a, "eventos.espera.avisar", { evento: String(eventoId), ofertas: n }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, n: r.n };
}

/* 6e · Cambios del evento (Panel › la ficha): VENTA (pausar / reanudar), cambiar fecha u hora (avisa por SMS; quien compró elige quedarse o la
   devolución total), cancelar una fecha o el evento (devolución total en lote: pide también la parte de Cobros, como devolver) y AVISOS A
   LOS QUE VAN (push y en la app). Todo pasa por la parte «evt» de ESTE negocio y lib/evt-cambios.ts vuelve a filtrar por el dueño del evento. */
const yoNegocio = (a: Acceso) => ({ tipo: "business" as const, negocio: a.negocio.id, userId: a.yo.id });
export async function evtPausar(negocio: string, eventoId: string, pausar: boolean): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  const r = await (await import("@/lib/evt-cambios")).pausarVenta(yoNegocio(a), String(eventoId), !!pausar, (c) => auditar(c, a, pausar ? "eventos.venta.pausar" : "eventos.venta.reanudar", { evento: String(eventoId), venta: pausar ? "Pausada" : "Vendiendo" }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
export async function evtMover(negocio: string, fechaId: string, x: { dia: string; h0: number; h1: number }): Promise<Res & { avisados?: number }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  const r = await (await import("@/lib/evt-cambios")).moverFecha(yoNegocio(a), String(fechaId), x ?? { dia: "", h0: -1, h1: -1 }, (c, g) => auditar(c, a, "eventos.fecha.mover", { fecha: String(fechaId), dia: String(x?.dia ?? ""), avisados: g.avisados }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, avisados: r.avisados };
}
export async function evtCancelar(negocio: string, eventoId: string, alcance: "date" | "event", fechaId: string | null, motivo: string, nota: string): Promise<Res & { devueltas?: number; pendientes?: number }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  // Cancelar devuelve el dinero de todos: pide la parte de Cobros (el dueño siempre), como «Devolver».
  if (!(await accesoPanel(a.negocio.id, "pay"))) return no("Solo quien maneja Cobros puede cancelar con devolución.", "Only someone who manages Payouts can cancel with refunds.");
  const M = ["clima", "artista", "local", "planes"] as const;
  const m = M.find((x) => x === motivo);
  if (!m) return no("Elige el motivo.", "Pick the reason.");
  // 9n · La auditoría entra con la cancelación; las devoluciones corren después en lotes y su avance queda en la cancelación misma.
  const r = await (await import("@/lib/evt-cambios")).cancelarEvento(yoNegocio(a), String(eventoId), alcance === "date" ? "date" : "event", fechaId ? String(fechaId) : null, m, String(nota ?? ""),
    (c, g) => auditar(c, a, alcance === "date" ? "eventos.fecha.cancelar" : "eventos.cancelar", { evento: String(eventoId), fecha: fechaId, motivo: m, por_devolver: g.porDevolver }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, devueltas: r.devueltas, pendientes: r.pendientes };
}
export async function evtAvisar(negocio: string, eventoId: string, texto: string): Promise<Res & { n?: number }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  const r = await (await import("@/lib/evt-cambios")).avisarAsistentes(a.negocio.id, a.yo.id, String(eventoId), texto, (c, g) => auditar(c, a, "eventos.aviso", { evento: String(eventoId), personas: g.n }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, n: r.n };
}

/* 6f · Series: saltar una fecha (o volver a ponerla) y cambiar el artista solo de una fecha. Parte «evt» de ESTE negocio; lib/evt-series.ts
   vuelve a filtrar por el dueño del evento (IDOR) y decide si se puede (una fecha con gente no se salta: se cancela con devolución). */
export async function evtSaltar(negocio: string, eventoId: string, fechaId: string, saltar: boolean): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  // Volver a poner una fecha la abre con todo su cupo: desde un aparato fuera de la puerta, no (tampoco el dueño sin llave).
  const fuera = saltar ? null : await desdeFuera(a.negocio.id, a.yo.id);
  if (fuera) return { ok: false, mensaje: fuera.msg };
  const r = await (await import("@/lib/evt-series")).saltarFecha(a.negocio.id, a.yo.id, String(eventoId), String(fechaId), !!saltar, (c) => auditar(c, a, saltar ? "eventos.fecha.saltar" : "eventos.fecha.volver", { evento: String(eventoId), fecha: String(fechaId) }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
export async function evtArtista(negocio: string, fechaId: string, quien: string | null): Promise<Res & { avisados?: number }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const cerrada = await cerradaAqui(a); if (cerrada) return cerrada; // S-147
  const r = await (await import("@/lib/evt-series")).artistaDeFecha(a.negocio.id, a.yo.id, String(fechaId), quien == null ? null : String(quien), (c, g) => auditar(c, a, "eventos.fecha.artista", { fecha: String(fechaId), artista: quien ?? "el de siempre", avisados: g.avisados }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, avisados: r.avisados };
}
