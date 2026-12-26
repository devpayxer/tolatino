"use server";
/* 9n · Super Admin › Repartidores (ADM-DLV): resolver una incidencia (también desde Colas, cola «entrega»), abrir una, sancionar y levantar.
   El permiso se revisa aquí (dlv:editar para las incidencias, dlv:retirar para sancionar; el baneo, solo un Admin, lo revisa lib/repartidor-admin.ts)
   y la ciudad del rol, en el servidor. Todo queda en la auditoría con su motivo. */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { pagosAlSaldo, pausarPagos } from "@/lib/repartidor-dinero";
import { seguirRevision } from "@/lib/repartidor-freno";
import { abrirIncidencia, levantarSancion, resolverIncidencia, sancionar } from "@/lib/repartidor-admin";
import type { ResAdm } from "./acciones-colas";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { enteroDe, leerEntero, primerMal } from "@/lib/dinero-comun";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const listo = () => { revalidatePath("/admin/repartidores"); revalidatePath("/admin/colas"); };

export async function dlvResolver(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("dlv", "editar")) return no(E2("Tu rol solo puede ver Repartidores.", "Your role can only view Couriers."));
  // 30 nov (0260) · el texto de lo suyo, en su idioma
  const r = await resolverIncidencia(s, String(id ?? ""), String(motivo ?? ""), E2);
  if (r.ok) listo();
  return r;
}
export async function dlvAbrir(uid: string, numero: string, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("dlv", "editar")) return no(E2("Tu rol solo puede ver Repartidores.", "Your role can only view Couriers."));
  const r = await abrirIncidencia(s, String(uid ?? ""), String(numero ?? ""), String(nota ?? ""));
  if (r.ok) listo();
  return r;
}
export async function dlvSancionar(uid: string, kind: string, dias: string, motivo: string, incidente: string | null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("dlv", "retirar")) return no(E2("Tu rol no sanciona repartidores.", "Your role does not sanction couriers."));
  const mal = primerMal([dias, leerEntero]);
  if (mal) return no(E2(mal.es, mal.en));
  // 30 nov (0258) · el texto de «su propia persona», en su idioma
  const r = await sancionar(s, String(uid ?? ""), String(kind ?? ""), enteroDe(dias, 0), String(motivo ?? ""), incidente ? String(incidente) : null, E2);
  if (r.ok) listo();
  return r;
}
export async function dlvLevantar(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("dlv", "retirar")) return no(E2("Tu rol no sanciona repartidores.", "Your role does not sanction couriers."));
  // 30 nov (0258) · el texto de «su propia persona», en su idioma
  const r = await levantarSancion(s, String(id ?? ""), String(motivo ?? ""), E2);
  if (r.ok) listo();
  return r;
}

/* 0829 · Un cobro en efectivo que subió tarde, decidido por el equipo (también los que llevan alcohol y los que el repartidor no aceptó). Decidir pide además el
   permiso de dinero (tx:aprobar). La ciudad del rol, su propia persona y su propio negocio los revisa lib/cobro-tardio.ts. */
export async function dlvCobros(o: { decididos?: boolean; numero?: string; antes?: string } = {}): Promise<{ filas: Array<import("@/lib/cobro-tardio").CobroTardio>; mas: string | null } | null> {
  const s = await staff();
  if (!s || !s.puede("dlv", "editar")) return null;
  return (await import("@/lib/cobro-tardio")).listarCobros({ equipo: s }, { decididos: o?.decididos === true, numero: typeof o?.numero === "string" ? o.numero : null, antes: typeof o?.antes === "string" ? o.antes : null });
}
export async function dlvCobroDecidir(cobro: string, decision: "cobro" | "no_cobro" | "sin_efecto", motivo: string, monto: number | null): Promise<ResAdm & { devolver?: number }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("dlv", "editar")) return no(E2("Tu rol solo puede ver Repartidores.", "Your role can only view Couriers."));
  if (!s.puede("tx", "aprobar")) return no(E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money."));
  const r = await (await import("@/lib/cobro-tardio")).resolverCobro({ equipo: s }, String(cobro ?? ""), decision, { motivo: String(motivo ?? ""), monto: typeof monto === "number" ? monto : null });
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true, ...(r.devolver ? { devolver: r.devolver } : {}) };
}
/* REP-1 · Lo que falta devolverle al cliente y el efectivo que el repartidor entrega al negocio, marcados por el equipo (dlv:editar y tx:aprobar). */
export async function dlvCobrosDevolver(o: { numero?: string; antes?: string } = {}): Promise<{ filas: Array<import("@/lib/cobro-tardio").CobroTardio>; mas: string | null } | null> {
  const s = await staff();
  if (!s || !s.puede("dlv", "editar")) return null;
  return (await import("@/lib/cobro-tardio")).listarPorDevolver({ equipo: s }, { numero: typeof o?.numero === "string" ? o.numero : null, antes: typeof o?.antes === "string" ? o.antes : null });
}
export async function dlvCobroDevuelto(cobro: string, monto: number): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("dlv", "editar")) return no(E2("Tu rol solo puede ver Repartidores.", "Your role can only view Couriers."));
  if (!s.puede("tx", "aprobar")) return no(E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money."));
  const r = await (await import("@/lib/cobro-tardio")).marcarDevuelto({ equipo: s }, String(cobro ?? ""), Number(monto));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true };
}
export async function dlvCobroRecibido(cobro: string, monto: number): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("dlv", "editar")) return no(E2("Tu rol solo puede ver Repartidores.", "Your role can only view Couriers."));
  if (!s.puede("tx", "aprobar")) return no(E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money."));
  const r = await (await import("@/lib/cobro-tardio")).marcarRecibido({ equipo: s }, String(cobro ?? ""), Number(monto));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true };
}

/* 9w-9 · Pausar o reanudar los pagos de un repartidor: dinero, así que pide el motivo y queda en la auditoría (pausarPagos exige Transacciones › aprobar). */
/* S-114 · Lo apartado en pagos que esperan y nunca se mandaron vuelve a su saldo, para revisarlo entero. */
export async function dlvPagosAlSaldo(uid: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no mueve el saldo de un repartidor.", "Your role does not change a driver’s balance."));
  const r = await pagosAlSaldo(s, String(uid ?? ""), String(motivo ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true };
}
/* S-114 (1350) · Pasados los 7 días de la revisión de sus pagos: seguir revisando, con el motivo escrito. */
export async function dlvSeguirRevision(uid: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no decide pagos.", "Your role does not decide payouts."));
  const r = await seguirRevision(s, String(uid ?? ""), String(motivo ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true };
}
export async function dlvPausarPagos(uid: string, pausar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no pausa pagos.", "Your role does not pause payouts."));
  const r = await pausarPagos(s, String(uid ?? ""), pausar === true, String(motivo ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true };
}
