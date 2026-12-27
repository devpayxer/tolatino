"use server";
import { avisarMesa } from "@/lib/avisos";
import { mismoOrigen } from "@/lib/cuenta";
import type { PoolClient } from "pg";
import { db, tx } from "@/lib/db";
import { usd } from "@/lib/dinero-comun";
import { montoDe } from "@/lib/monto";
import { accesoPanel, puedeParte, type Acceso } from "@/lib/panel";
import { MOTIVOS_CX_MESA, proponerMesa, rsvCambio, rsvPaso, type MotivoCxMesa, type PasoMesa } from "@/lib/reservas";
import type { Res } from "./acciones";
import { mirando, type ResHorario } from "./mirando";

/* Reservaciones desde el panel (Panel v2 · Hoy, Clientes y Lo que vendes › Reservaciones). Responder y marcar llegadas
   pide «Hoy y pedidos» (ord); los ajustes, «Lo que vendes» (cat). Todo queda en la auditoría. */
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const PASOS = new Set<PasoMesa>(["confirmar", "otra", "nohay", "llegaron", "nollegaron", "sefueron", "cancelar", "sivinieron"]);
const PASO_L: Record<PasoMesa, string> = { confirmar: "Confirmada", otra: "Otra hora propuesta", nohay: "Sin mesa", llegaron: "Llegaron", nollegaron: "No llegaron", sefueron: "Se fueron", cancelar: "La canceló el restaurante", sivinieron: "Corregido: sí vinieron" };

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

/* Responder al cambio que pidió el cliente en una reservación confirmada. */
export async function mesaCambio(id: string, numero: string, que: "aceptar" | "rechazar"): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (que !== "aceptar" && que !== "rechazar") return no("Esa acción no existe.", "That action does not exist.");
  const r = await rsvCambio(a.negocio.id, String(numero ?? ""), que, a.yo.id, (c) => auditar(c, a, `reserva.cambio.${que}`, { reservacion: numero }, { reservacion: numero, cambio: que === "aceptar" ? "Aceptado" : "No se pudo" }));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await avisarMesa(String(numero), que === "aceptar" ? "rsv_chg_ok" : "rsv_chg_no");
  return { ok: true };
}
/* C-11a · Otro día u otra hora: en una mesa ya confirmada, que sigue en pie hasta que el cliente contesta, o en una solicitud. proponerMesa guarda y avisa al cliente. */
export async function mesaProponer(id: string, numero: string, f: { ymd: string; m: number }): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const ymd = String(f?.ymd ?? ""), m = Number(f?.m ?? NaN);
  const r = await proponerMesa(a.negocio.id, String(numero ?? ""), { ymd, m }, a.yo.id, (c) => auditar(c, a, "reserva.proponer", { reservacion: numero }, { reservacion: numero, dia: ymd, minutos: m }));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
export async function mesaPaso(id: string, numero: string, paso: PasoMesa, motivo?: string): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (!PASOS.has(paso)) return no("Esa acción no existe.", "That action does not exist.");
  // C-11a · «Sí vinieron» con la garantía ya cobrada devuelve dinero: lo hace quien maneja Cobros.
  if (paso === "sivinieron") { const M = await import("@/lib/mesa-garantia"); if ((await M.garantiaCobrada(a.negocio.id, String(numero ?? ""))) && !(await accesoPanel(a.negocio.id, "pay"))) return { ok: false, mensaje: M.SOLO_COBROS.msg }; }
  const r = await rsvPaso(a.negocio.id, String(numero ?? ""), paso, a.yo.id, async (c) => {
    await auditar(c, a, `reserva.${paso}`, { reservacion: numero }, { reservacion: numero, paso: PASO_L[paso], ...(paso === "cancelar" ? { motivo } : {}) });
    // C-11a · «Ese día cerramos»: el día queda cerrado para reservar en la misma transacción (si no, la página lo seguiría ofreciendo). Los cierres son de «Lo que vendes».
    if (paso === "cancelar" && motivo === "cierre" && puedeParte(a.partes, "cat")) {
      const z = await c.query<{ dia: string }>(
        `insert into reservation_blocks (business_id, day, period, area, created_by)
         select o.business_id, (o.scheduled_at at time zone ci.timezone)::date, 'all', 'all', $3 from operations o join cities ci on ci.id = o.city_id where o.business_id = $1 and o.number = $2 and o.kind = 'table'
            and not exists (select 1 from reservation_blocks b where b.business_id = o.business_id and b.day = (o.scheduled_at at time zone ci.timezone)::date and b.period = 'all' and b.area = 'all' and b.removed_at is null) returning day::text as dia`,
        [a.negocio.id, numero, a.yo.id]);
      if (z.rows[0]) await auditar(c, a, "reservas.cerrar_dia", null, { dia: z.rows[0].dia, turno: "Todo el día", area: "Todas" });
    }
  }, motivo);
  if (!r.ok) return { ok: false, mensaje: r.msg };
  // C-11a · Con tarjeta en garantía, lo que sigue (el aviso del cargo, soltarla o devolverla) sale ahora; «No llegaron» ya se dice en el aviso del cargo.
  const G = await import("@/lib/mesa-garantia"), debe = paso === "nollegaron" && (await G.debeGarantia(String(numero)));
  await G.seguirNumero(String(numero));
  if (debe) return { ok: true };
  const AV = { confirmar: "rsv_ok", otra: "rsv_alt", nohay: "rsv_no", nollegaron: "rsv_noshow", sivinieron: "rsv_noshow_fix" } as const;
  if (paso in AV) await avisarMesa(String(numero), AV[paso as keyof typeof AV]);
  if (paso === "cancelar") await avisarMesa(String(numero), "rsv_biz_cx", undefined, MOTIVOS_CX_MESA[motivo as MotivoCxMesa]);
  if (paso === "confirmar") await (await import("@/lib/correo/recibos")).reciboMesa(String(numero)); // 2q: confirmación por correo
  return { ok: true };
}

/* C-11a · «Quitar el cargo»: el restaurante perdona la garantía. Antes de cobrarse queda sin cargo; ya cobrada, se devuelve entera. */
export async function mesaPerdonar(id: string, numero: string): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (!/^R-\d{1,10}$/.test(String(numero ?? ""))) return no("Esa reservación no existe.", "That reservation does not exist.");
  const r = await (await import("@/lib/mesa-garantia")).perdonarGarantia(a.negocio.id, numero, a.yo.id, !!(await accesoPanel(a.negocio.id, "pay")), (c) => auditar(c, a, "reserva.garantia.quitar", { reservacion: numero }, { reservacion: numero, cargo: "Quitado por el restaurante" }));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}

export async function reservasModulo(id: string, on: boolean): Promise<ResHorario> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  return (await mirando(a, async (c) => {
    await c.query(
      `update businesses set modules_on = case when $2 then array(select distinct x from unnest(modules_on || array['rsv']) x) else array_remove(modules_on, 'rsv') end, updated_at = now() where id = $1`,
      [a.negocio.id, !!on]);
    await auditar(c, a, on ? "reservas.encender" : "reservas.apagar", null, { modulo: "Reservaciones", estado: on ? "Encendido" : "Apagado" });
  })).res;
}

export type AjustesIn = {
  ar: Record<string, { on: boolean; t: Record<string, number> }>; join: boolean; joinMax: number; walk: number; dur: number; days: number[];
  sv: Record<string, { on: boolean; f: number; t: number }>; auto: boolean; tol: number; cxH: number; minH: number; maxD: number; resp: number;
  gOn?: boolean; gMonto?: number; gDesde?: number; // C-11a · tarjeta en garantía; sin ellos (una pestaña de antes) se queda como estaba
};
const AREAS = ["salon", "terraza", "barra"], TURNOS = ["almuerzo", "cena"];
export async function reservasAjustes(id: string, d: AjustesIn): Promise<ResHorario> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  const ar = Object.fromEntries(AREAS.map((k) => {
    const x = d?.ar?.[k], t = Object.fromEntries([2, 4, 6, 8].map((z) => [z, Math.max(0, Math.min(40, Math.round(Number(x?.t?.[z]) || 0)))]));
    return [k, { on: !!x?.on, t }];
  }));
  const conMesas = AREAS.some((k) => ar[k]!.on && Object.values(ar[k]!.t).some((n) => n > 0));
  const sv = Object.fromEntries(TURNOS.map((k) => { const x = d?.sv?.[k]; return [k, { on: !!x?.on, f: Math.round(Number(x?.f)), t: Math.round(Number(x?.t)) }]; }));
  const days = Array.isArray(d?.days) ? [...new Set(d.days.map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort() : [];
  const faltan = [!conMesas ? ["mesas en al menos un área", "tables in at least one area"] : null, !TURNOS.some((k) => sv[k]!.on) ? ["al menos un turno", "at least one shift"] : null, !days.length ? ["al menos un día", "at least one day"] : null].filter(Boolean) as string[][];
  if (faltan.length) return no(`Para guardar falta: ${faltan.map((x) => x[0]).join(" · ")}.`, `To save, add: ${faltan.map((x) => x[1]).join(" · ")}.`);
  for (const k of TURNOS) { const x = sv[k]!; if (x.on && !(x.f >= 0 && x.t <= 1410 && x.f % 30 === 0 && x.t % 30 === 0 && x.t >= x.f)) return no("Revisa las horas de los turnos.", "Check the shift times."); }
  if (sv.almuerzo!.on && sv.cena!.on && sv.cena!.f <= sv.almuerzo!.t) return no("Los turnos se cruzan: la cena empieza antes de la última mesa del almuerzo.", "Shifts overlap: dinner starts before the last lunch table.");
  const pick = (v: number, ok: number[], def: number) => (ok.includes(Math.round(Number(v))) ? Math.round(Number(v)) : def);
  const vals = {
    join: !!d.join, joinMax: Math.max(2, Math.min(40, Math.round(Number(d.joinMax) || 8))), walk: Math.max(0, Math.min(40, Math.round(Number(d.walk) || 0))),
    dur: pick(d.dur, [60, 90, 120], 90), auto: !!d.auto, tol: pick(d.tol, [10, 15, 20, 30], 15), cxH: pick(d.cxH, [1, 2, 4, 24], 2), minH: pick(d.minH, [1, 2, 24], 1),
    maxD: pick(d.maxD, [7, 14, 30], 14), resp: pick(d.resp, [5, 10, 15, 30], 10),
  };
  // C-11a · La garantía solo se activa si To'Latino la abrió en su ciudad y el negocio ya cobra con tarjeta. Apagarla se puede siempre. Las reservaciones ya hechas no cambian.
  const gar = typeof d.gOn === "boolean" ? { on: d.gOn, monto: montoDe(d.gMonto, 1_000_000) || 0, desde: montoDe(d.gDesde, 100) || 0 } : null;
  if (gar?.on) {
    const G = await import("@/lib/mesa-garantia");
    if (!(gar.monto >= 100 && gar.monto <= G.GARANTIA_TOPE) || !(gar.desde >= 1 && gar.desde <= 20)) return no("La garantía es de $1 a $25 por persona.", "The guarantee is $1 to $25 per person.");
    if (!(await G.garantiaEncendida(db(), a.negocio.id))) return no("La tarjeta en garantía todavía no está disponible.", "Card guarantees are not available yet.");
    if (!(await (await import("@/lib/cobros")).tarjetaDe(a.negocio.id)).on) return no("Para pedir una tarjeta en garantía, primero activa el pago con tarjeta en Cobros.", "To ask for a card as a guarantee, first turn on card payments in Payments.");
  }
  const g = await mirando(a, async (c) => {
    if (gar) await c.query(`insert into reservation_settings (business_id, guarantee_on, guarantee_cents, guarantee_from) values ($1, $2, $3, $4)
        on conflict (business_id) do update set guarantee_on = $2, guarantee_cents = case when $2 then $3 else reservation_settings.guarantee_cents end, guarantee_from = case when $2 then $4 else reservation_settings.guarantee_from end`,
      [a.negocio.id, gar.on, gar.on ? gar.monto : 1000, gar.on ? gar.desde : 6]);
    await c.query(
      `insert into reservation_settings (business_id, areas, join_tables, join_max, walk_in, dur_min, days, periods, auto_confirm, hold_min, cancel_free_h, min_ahead_h, max_days, reply_min)
       values ($1, $2::jsonb, $3, $4, $5, $6, $7::smallint[], $8::jsonb, $9, $10, $11, $12, $13, $14)
       on conflict (business_id) do update set areas = $2::jsonb, join_tables = $3, join_max = $4, walk_in = $5, dur_min = $6, days = $7::smallint[], periods = $8::jsonb, auto_confirm = $9,
         hold_min = $10, cancel_free_h = $11, min_ahead_h = $12, max_days = $13, reply_min = $14, updated_at = now()`,
      [a.negocio.id, JSON.stringify(ar), vals.join, vals.joinMax, vals.walk, vals.dur, days, JSON.stringify(sv), vals.auto, vals.tol, vals.cxH, vals.minH, vals.maxD, vals.resp]);
    const mesas = AREAS.filter((k) => ar[k]!.on).map((k) => `${k === "salon" ? "Salón" : k === "terraza" ? "Terraza" : "Barra"}: ${Object.entries(ar[k]!.t).filter(([, n]) => n > 0).map(([z, n]) => `${n} de ${z}`).join(", ")}`).join(" · ");
    await auditar(c, a, "reservas.ajustes", null, { mesas, dura: `${vals.dur} min`, confirmar_al_instante: vals.auto ? "Sí" : "No", guardan_la_mesa: `${vals.tol} min`, cancelar_gratis: `${vals.cxH} h antes`, ...(gar ? { garantia: gar.on ? `${usd(gar.monto)} por persona, desde ${gar.desde}` : "Apagada" } : {}) });
  });
  return g.res;
}

/* Días sin reservaciones: cerrar un día, un turno o un área (y quitar el cierre). */
export async function reservasBloqueo(id: string, p: { dia?: string; turno?: string; area?: string; quitar?: string }): Promise<ResHorario> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  if (p?.quitar) {
    if (!/^\d{1,18}$/.test(p.quitar)) return no("Ese cierre no existe.", "That closure does not exist.");
    const q = p.quitar;
    await tx(async (c) => {
      await c.query(`update reservation_blocks set removed_at = now() where id = $1::bigint and business_id = $2 and removed_at is null`, [q, a.negocio.id]);
      await auditar(c, a, "reservas.abrir_dia", { cierre: q }, null);
    });
    return { ok: true };
  }
  const dia = String(p?.dia ?? ""), turno = String(p?.turno ?? "all"), area = String(p?.area ?? "all");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !["all", "almuerzo", "cena"].includes(turno) || !["all", ...AREAS].includes(area)) return no("Elige el día, el turno y el área.", "Pick the day, shift and area.");
  const g = await mirando(a, async (c) => {
    const ok = await c.query(
      `insert into reservation_blocks (business_id, day, period, area, created_by)
       select $1, $2::date, $3, $4, $5 from businesses b join cities c on c.id = b.city_id where b.id = $1 and $2::date >= (now() at time zone c.timezone)::date returning id`,
      [a.negocio.id, dia, turno, area, a.yo.id]);
    if (ok.rowCount) await auditar(c, a, "reservas.cerrar_dia", null, { dia, turno: turno === "all" ? "Todo el día" : turno === "almuerzo" ? "Almuerzo" : "Cena", area: area === "all" ? "Todas" : area === "salon" ? "Salón" : area === "terraza" ? "Terraza" : "Barra" });
    return ok;
  });
  if (g.r && !g.r.rowCount) return no("Ese día ya pasó.", "That day has passed.") as ResHorario;
  return g.res;
}
