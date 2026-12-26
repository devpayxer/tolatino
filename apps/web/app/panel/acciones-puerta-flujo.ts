"use server";
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { entregar, deshacerLlegada, historial, exportarNegocio, llegadaMesa, ponerEntrega, cambiarReglasAforo, responderIncidencia, subirAforo, subirIncidenciaATolatino, type ConteoHist, type FilaHistorial, type Porteros, type TipoEntrega, type TipoExport } from "@/lib/puerta-flujo";
import { desdeFuera } from "@/lib/puerta-aparatos";
import { fechaPropia } from "@/lib/puerta-panel";
import type { Res } from "./acciones";

/* 9a · Panel › Eventos › PUERTA (pantallas 36 a 41: reglas de aforo, escalar, historial, mesas, exportar). El mismo control de acceso de las demás
   acciones de la puerta (acciones-puerta.ts): mismo origen + accesoPanel(negocio, "evt") (el dueño siempre, o el equipo con «evt»). El negocio sale de
   ahí, nunca de lo que mande la pantalla, y la base vuelve a comprobar que cada evento, fecha, incidencia o sesión sea de ESE negocio. Los cambios
   dejan su rastro en la base (audit_entries en la misma transacción, door_incident_events, table_handouts, door_exports: solo inserción). */
type Mal = { ok: false; mensaje: { es: string; en: string } };
const no = (es: string, en: string): Mal => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
async function entrar(id: unknown): Promise<Acceso | null> {
  if (!(await mismoOrigen()) || typeof id !== "string") return null;
  return accesoPanel(id, "evt");
}
const bi = (m: { es: string; en: string }): Mal => ({ ok: false, mensaje: m });

/* Aviso al X % (encendido o APAGADO: apagado no hay ámbar ni push) y freno al 100 %: el aforo y la hora de cerrar quedan como están (cambiar el aforo pide
   motivo: evtPuertaSubirAforo). Llega solo el que se tocó. */
export async function evtPuertaAvisoFreno(negocio: string, evento: string, x: { aviso?: boolean; freno?: boolean }): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const fuera = await desdeFuera(a.negocio.id, a.yo.id);
  if (fuera) return bi(fuera.msg);
  const cambio = { ...(typeof x?.aviso === "boolean" ? { aviso: x.aviso } : {}), ...(typeof x?.freno === "boolean" ? { freno: x.freno } : {}) };
  const r = await cambiarReglasAforo(negocio, a.yo.id, String(evento ?? ""), cambio, null);
  return r.ok ? { ok: true } : bi(r.msg);
}
/* «Subir el aforo» (o bajarlo): pide motivo y queda en el registro del negocio con el antes y el después. */
export async function evtPuertaSubirAforo(negocio: string, evento: string, nuevo: number, motivo: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const fuera = await desdeFuera(a.negocio.id, a.yo.id);
  if (fuera) return bi(fuera.msg);
  const r = await subirAforo(negocio, a.yo.id, String(evento ?? ""), Math.floor(Number(nuevo)), String(motivo ?? ""));
  return r.ok ? { ok: true } : bi(r.msg);
}
export async function evtPuertaEscalar(negocio: string, incidencia: string, motivo: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const fuera = await desdeFuera(a.negocio.id, a.yo.id);
  if (fuera) return bi(fuera.msg);
  const r = await subirIncidenciaATolatino(negocio, a.yo.id, String(incidencia ?? ""), String(motivo ?? ""));
  return r.ok ? { ok: true } : bi(r.msg);
}
export async function evtPuertaResponder(negocio: string, incidencia: string, texto: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const fuera = await desdeFuera(a.negocio.id, a.yo.id);
  if (fuera) return bi(fuera.msg);
  const r = await responderIncidencia(negocio, a.yo.id, String(incidencia ?? ""), String(texto ?? ""));
  return r.ok ? { ok: true } : bi(r.msg);
}
/* Lo que se entrega en la puerta a las mesas (crear, cambiar o apagar; nunca se borra). */
export async function evtEntregaPoner(negocio: string, evento: string, x: TipoEntrega): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const fuera = await desdeFuera(a.negocio.id, a.yo.id);
  if (fuera) return bi(fuera.msg);
  const r = await ponerEntrega(negocio, a.yo.id, String(evento ?? ""), {
    id: x?.id == null ? undefined : String(x.id), nombre: { es: String(x?.nombre?.es ?? ""), en: String(x?.nombre?.en ?? "") }, por: x?.por === "mesa" ? "mesa" : "persona",
    cantidad: Number(x?.cantidad), mesas: Array.isArray(x?.mesas) ? x.mesas.map(String) : [], tipos: Array.isArray(x?.tipos) ? x.tipos.map(String) : [], activo: x?.activo !== false });
  return r.ok ? { ok: true } : bi(r.msg);
}

/* El historial de check-ins: la página siguiente (cursor) o con otro filtro (qué pasó, puerta, portero) o la búsqueda (en el servidor, sobre toda la fecha).
   Solo lectura; la fecha tiene que ser de este negocio. Vuelven también las cifras de cada chip. */
export async function evtPuertaHistorial(negocio: string, evento: string, fecha: string, f: { res?: string | null; puerta?: string | null; portero?: string | null; q?: string | null; antes?: string | null }, es: boolean):
  Promise<{ ok: true; filas: FilaHistorial[]; siguiente: string | null; conteo: ConteoHist; porteros: Porteros } | { ok: false; mensaje: { es: string; en: string } }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const fuera = await desdeFuera(a.negocio.id, a.yo.id);
  if (fuera) return bi(fuera.msg);
  if (!(await fechaPropia(negocio, String(evento ?? ""), String(fecha ?? "")))) return no("Esa fecha no es de tu negocio.", "That date is not yours.");
  const r = await historial({ negocio: negocio }, String(fecha), String(evento), { res: f?.res ?? null, puerta: f?.puerta ?? null, portero: f?.portero ?? null, q: typeof f?.q === "string" ? f.q.slice(0, 60) : null, antes: f?.antes ?? null }, es === true);
  return { ok: true, ...r };
}
/* Exportar CSV (asistencia, cierre o historial): sin teléfonos, correos ni montos; la descarga queda en door_exports con quién y cuándo. */
export async function evtPuertaExportar(negocio: string, evento: string, fecha: string, tipo: string): Promise<{ ok: true; csv: string; filas: number } | { ok: false; mensaje: { es: string; en: string } }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const fuera = await desdeFuera(a.negocio.id, a.yo.id);
  if (fuera) return bi(fuera.msg);
  const r = await exportarNegocio(negocio, a.yo.id, String(evento ?? ""), String(fecha ?? ""), String(tipo ?? "") as TipoExport);
  return r.ok ? r : bi(r.msg);
}

/* Mesas: el negocio también marca la llegada y las entregas (la base revisa que la fecha sea de su negocio). */
export async function evtMesaLlegada(negocio: string, fecha: string, ticket: string, llego: boolean, motivo: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const fuera = await desdeFuera(a.negocio.id, a.yo.id);
  if (fuera) return bi(fuera.msg);
  const r = llego
    ? await llegadaMesa({ negocio: negocio, actorId: a.yo.id, fecha: String(fecha ?? "") }, String(ticket ?? ""), null)
    : await deshacerLlegada({ negocio: negocio, actorId: a.yo.id, fecha: String(fecha ?? "") }, String(ticket ?? ""), String(motivo ?? "") || "Desde el panel");
  return r.ok ? { ok: true } : bi(r.msg);
}
export async function evtMesaEntregar(negocio: string, fecha: string, ticket: string, tipo: string, delta: number, opId: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const fuera = await desdeFuera(a.negocio.id, a.yo.id);
  if (fuera) return bi(fuera.msg);
  const r = await entregar({ negocio: negocio, actorId: a.yo.id, fecha: String(fecha ?? "") }, String(opId ?? ""), String(ticket ?? ""), String(tipo ?? ""), Number(delta));
  return r.ok ? { ok: true } : bi(r.msg);
}
