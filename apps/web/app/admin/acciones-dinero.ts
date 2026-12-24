"use server";
/* ADM-NEG · 360° › Dinero · acciones: pausar y reanudar los pagos al banco de un negocio (prototipo payHold). Permiso
   tx:aprobar, solo negocios de tus ciudades, con motivo y en la auditoría. Se sigue cobrando; lo cobrado no sale al banco
   hasta reanudar. Con Stripe real el calendario de pagos pasa a manual.
   21 nov (9t2) · La decisión se anota antes de llamar a Stripe; si Stripe no responde, el barrido (sincronizarPausas) se lo vuelve a pedir. */
import { auditar, staff } from "@/lib/admin";
import { avisarNegocio } from "@/lib/avisos";
import { db, tx } from "@/lib/db";
import { ponerAcceso, qAcceso } from "@/lib/acceso-db";
import type { ResAdm } from "./acciones-colas";
import { esSuNegocio } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";

export async function pagosPausar(negocio: string, pausar: boolean, motivo: string, igualA: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no pausa pagos.", "Your role does not pause payouts.") };
  const m = String(motivo ?? "").trim().slice(0, 300), id = String(negocio ?? "");
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  // 23 dic (0700) · La pausa del equipo es una causa más (payout_holds 'equipo'): se puede poner sin cuenta de cobro y con el negocio suspendido, y quitarla no suelta los
  // pagos de un negocio que sigue suspendido. Vale para la cuenta del negocio y las de sus sillas.
  const a = (await qAcceso<{ mia: boolean; otra: boolean; seg: boolean; sync: boolean; city: string; name: string }>({ equipo: s.id },
    `select exists (select 1 from payout_holds h where h.business_id = b.id and h.cause = 'equipo' and h.released_at is null) as mia,
            exists (select 1 from payout_holds h where h.business_id = b.id and h.cause <> 'equipo' and h.released_at is null) as otra,
            exists (select 1 from payout_holds h where h.business_id = b.id and h.cause = 'seguridad' and h.released_at is null) as seg,
            exists (select 1 from stripe_accounts a where a.business_id = b.id and a.payouts_sync_at is not null) or exists (select 1 from member_payout_accounts m where m.business_id = b.id and m.payouts_sync_at is not null) as sync,
            b.city_id as city, b.name from businesses b where b.id = $1 and b.status <> 'merged' and (cardinality($2::text[]) = 0 or b.city_id = any($2::text[]))`, [id, s.cities])).rows[0];
  if (!a) return { ok: false, mensaje: E2("Ese negocio no está en tus ciudades.", "That business is not in your cities.") };
  // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · Ni pausar ni reanudar los pagos de su propio negocio. Guardián equipoNoActuaSobreSuNegocio.
  if (await esSuNegocio(db(), s.id, id)) return { ok: false, mensaje: E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): another team member does it.") };
  if (!pausar && !a.mia && a.seg) return { ok: false, mensaje: E2("Los pagos están congelados por seguridad: se sueltan con «Soltar los pagos», aquí o en su caso en Colas.", "Payouts are frozen for safety: release them with “Release the payouts”, here or in their case in Queues.") };
  if (!pausar && !a.mia && a.otra) return { ok: false, mensaje: E2("Los pagos están en pausa porque el negocio está suspendido: vuelven solos al restaurarlo, si no le quedan devoluciones a clientes sin terminar.", "Payouts are paused because the business is suspended: they resume by themselves when you restore it, unless customer refunds are not finished.") };
  if (a.mia === !!pausar && !a.sync) return { ok: true, mensaje: pausar ? E2("Los pagos ya estaban en pausa.", "Payouts were already paused.") : E2("Los pagos ya estaban activos.", "Payouts were already active.") };
  // 21 nov (9t2) · (1) La decisión, ANTES de Stripe: la causa (una abierta por negocio, la base no deja dos), la marca «Stripe todavía no lo confirmó» que la base pone en
  // las cuentas, y la auditoría, en una transacción. Desde aquí lo nuestro ya respeta la pausa (las liquidaciones de eventos y el simulador miran payouts_paused).
  let hecho = false;
  if (a.mia !== !!pausar) {
    const r = await tx(async (c): Promise<{ hecho: boolean; err?: string; confirma?: import("@/lib/frenar").Confirma }> => {
      // Seguridad · S-96 · Reanudar pasa por el mismo control que soltar lo congelado, con el negocio bloqueado (lib/frenar.ts › quitarPausa).
      const F = pausar ? null : await import("@/lib/frenar");
      if (F) await c.query(`select 1 from businesses where id = $1 for update`, [id]);
      if (await esSuNegocio(c, s.id, id)) return { hecho: false, err: E2("Este negocio es tuyo: lo hace otra persona del equipo.", "This business is yours: another team member does it.") };
      const q = F ? await F.quitarPausa(c, s, id, "equipo", m, igualA, E2) : null;
      if (q && q.err !== null) return { hecho: false, err: q.err, confirma: q.confirma };
      await ponerAcceso(c, { equipo: s.id });
      const n = q ? q.quitadas
        : (await c.query(`insert into payout_holds (business_id, cause, reason, held_by) values ($1, 'equipo', $2, $3::uuid) on conflict (business_id, cause) where released_at is null do nothing`, [id, m, s.id])).rowCount;
      if (!n) return { hecho: false };
      await auditar(c, { actor: s.id, action: pausar ? "negocio.pagos.pausar" : "negocio.pagos.reanudar", targetKind: "business", targetId: id, city: a.city,
        before: { pagos: pausar && !a.otra ? "activos" : "en pausa" }, after: { pagos: pausar || a.otra ? "en pausa" : "activos", ...(F && q ? F.loQueFaltaba(q.debe) : {}) }, reason: m });
      return { hecho: true };
    });
    if (r.err) return { ok: false, mensaje: r.err, confirma: r.confirma };
    hecho = r.hecho;
    if (!hecho) return { ok: true, mensaje: E2("Ya estaba así.", "It was already like that.") };
  }
  // (2) Stripe, con lo que dice la base. Si no contesta (o el proceso muere aquí), el barrido se lo vuelve a pedir hasta que quede igual.
  const igual = await (await import("@/lib/pagos-banco")).aplicarPausaEnStripe(id);
  // Ya estaban en pausa por la suspensión, o lo siguen estando: para el negocio no cambió nada y no se le avisa.
  if (hecho && a.seg) return { ok: true, mensaje: pausar ? E2("Anotado: aunque se suelten desde su caso en Colas, sus pagos siguen en pausa hasta que los reanudes.", "Noted: even if they are released from their case in Queues, its payouts stay paused until you resume them.") : E2("Tu pausa se quitó. Los pagos siguen congelados por seguridad: se sueltan desde su caso en Colas.", "Your pause was removed. Payouts stay frozen for safety: release them from their case in Queues.") };
  if (hecho && a.otra) return { ok: true, mensaje: pausar ? E2("Anotado: aunque el negocio se restaure, sus pagos siguen en pausa hasta que los reanudes.", "Noted: even if the business is restored, its payouts stay paused until you resume them.") : E2("Tu pausa se quitó. Los pagos siguen en pausa porque el negocio está suspendido: vuelven al restaurarlo, si no le quedan devoluciones a clientes sin terminar.", "Your pause was removed. Payouts stay paused because the business is suspended: they resume when you restore it, unless customer refunds are not finished.") };
  if (hecho) await avisarNegocio(id, pausar ? "pay_hold" : "pay_resume", { negocio: a.name }, { href: `/panel/${id}/cobros` }).catch(() => undefined);
  if (!igual) return { ok: true, mensaje: pausar ? E2("Pagos en pausa aquí. Stripe no respondió: se le vuelve a pedir solo en unos minutos.", "Payouts paused here. Stripe did not respond: we will ask it again in a few minutes on our own.") : E2("Pagos reanudados aquí. Stripe no respondió: se le vuelve a pedir solo en unos minutos.", "Payouts resumed here. Stripe did not respond: we will ask it again in a few minutes on our own.") };
  if (!hecho) return { ok: true, mensaje: E2("Listo: Stripe ya quedó igual.", "Done: Stripe now matches.") };
  return { ok: true, mensaje: pausar ? E2("Pagos en pausa. El dueño recibió el aviso.", "Payouts paused. The owner got the notice.") : E2("Pagos reanudados: salen el próximo martes.", "Payouts resumed: they go out next Tuesday.") };
}
