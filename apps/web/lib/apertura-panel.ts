import "server-only";
import { ajustesApertura } from "./apertura";
import { db } from "./db";
import { momentoTexto } from "./encargos-comun";
import { agendaEncargos, type AgendaEncargos } from "./encargos-panel";
import { fechasOtroDia } from "./pedir";

/* F-1 (plan docs/diseno/plan/fogon-f1.md) · Lo que el panel del negocio lee de sus pedidos para otro día: el ajuste guardado, cómo queda hoy, cuántos hay y la agenda por fecha.
   Solo lee. Escribe app/panel/acciones-apertura.ts; aceptar, «Listo», «Entregado» y cancelar son los de un pedido. */
type Bi = { es: string; en: string };
export type ApePanel = {
  ciudad: boolean; pausado: string | null /* el motivo del equipo de To'Latino */; dias: number; cierreMin: number; capDia: number | null; capMedia: number | null;
  pend: number; futuros: number; // los que esperan respuesta y los aceptados que todavía no se preparan
  desde: { dia: Bi; abre: Bi; cierra: Bi; van: number } | null; // el primer día que hoy se puede pedir
  paraHoy: boolean; // con «Próxima apertura», todavía se puede pedir para hoy: se ofrece al cerrar
  agenda?: AgendaEncargos;
};
export async function aperturaPanel(negocio: string, x: { agenda: boolean; ajuste: boolean }): Promise<ApePanel | null> {
  const a = await ajustesApertura(db(), negocio);
  if (!a) return null;
  const n = (await db().query<{ pend: number; futuros: number }>(
    `select count(*) filter (where o.status = 'pending' and o.respond_by > now())::int as pend, count(*) filter (where o.status = 'confirmed' and o.stage = 'accepted')::int as futuros
       from operation_encargos e join operations o on o.id = e.operation_id where e.business_id = $1 and e.clase = 'apertura' and o.status in ('pending', 'confirmed')`, [negocio])).rows[0]!;
  let desde: ApePanel["desde"] = null, paraHoy = false;
  if (x.ajuste && a.on) {
    const r = await fechasOtroDia(negocio, []), d = r.ok ? r.dias.find((y) => !y.lleno) : undefined;
    paraHoy = !r.ok && r.paraHoy === true;
    if (d) desde = { dia: d.dia, abre: momentoTexto(d.abre), cierra: momentoTexto(d.cierra), van: (await db().query<{ n: number }>(`select aperturas_del_dia($1, $2::date) as n`, [negocio, d.fecha])).rows[0]!.n };
  }
  return { ciudad: a.ciudad, pausado: a.pausado, dias: a.dias, cierreMin: a.cierreMin, capDia: a.capDia, capMedia: a.capMedia, ...n, desde, paraHoy, ...(x.agenda ? { agenda: await agendaEncargos(negocio, null, "apertura") } : {}) };
}
