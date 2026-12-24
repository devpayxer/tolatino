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
import { esSuNegocio, esSuPersona } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";

export async function pagosPausar(negocio: string, pausar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no pausa pagos.", "Your role does not pause payouts.") };
  const m = String(motivo ?? "").trim().slice(0, 300), id = String(negocio ?? "");
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  const a = (await qAcceso<{ acct: string; paused: boolean; sync: boolean; city: string; name: string }>({ equipo: s.id },
    `select a.stripe_account_id as acct, a.payouts_paused as paused, a.payouts_sync_at is not null as sync, b.city_id as city, b.name from stripe_accounts a join businesses b on b.id = a.business_id
      where a.business_id = $1 and (cardinality($2::text[]) = 0 or b.city_id = any($2::text[]))`, [id, s.cities])).rows[0];
  if (!a) return { ok: false, mensaje: E2("Ese negocio no tiene cuenta de cobro en tus ciudades.", "That business has no payout account in your cities.") };
  // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · Ni pausar ni reanudar los pagos de su propio negocio. Guardián equipoNoActuaSobreSuNegocio.
  if (await esSuNegocio(db(), s.id, id)) return { ok: false, mensaje: E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): another team member does it.") };
  if (a.paused === !!pausar && !a.sync) return { ok: true, mensaje: pausar ? E2("Los pagos ya estaban en pausa.", "Payouts were already paused.") : E2("Los pagos ya estaban activos.", "Payouts were already active.") };
  // 21 nov (9t2) · (1) La decisión, ANTES de Stripe: el estado (con el anterior en el where), la marca «Stripe todavía no lo confirmó» y la
  // auditoría, en una transacción. Desde aquí lo nuestro ya respeta la pausa (las liquidaciones de eventos y el simulador miran payouts_paused).
  let hecho = false;
  if (a.paused !== !!pausar) {
    hecho = await tx(async (c) => {
      await ponerAcceso(c, { equipo: s.id });
      const r = await c.query(`update stripe_accounts set payouts_paused = $2, paused_reason = case when $2 then $3 else null end, paused_at = case when $2 then now() else null end,
                                     paused_by = case when $2 then $4::uuid else null end, payouts_sync_at = now(), updated_at = now() where business_id = $1 and payouts_paused <> $2`, [id, !!pausar, m, s.id]);
      if (!r.rowCount) return false;
      await auditar(c, { actor: s.id, action: pausar ? "negocio.pagos.pausar" : "negocio.pagos.reanudar", targetKind: "business", targetId: id, city: a.city,
        before: { pagos: pausar ? "activos" : "en pausa" }, after: { pagos: pausar ? "en pausa" : "activos" }, reason: m });
      return true;
    });
    if (!hecho) return { ok: true, mensaje: E2("Ya estaba así.", "It was already like that.") };
  }
  // (2) Stripe, con lo que dice la base. Si no contesta (o el proceso muere aquí), el barrido se lo vuelve a pedir hasta que quede igual.
  const igual = await (await import("@/lib/pagos-banco")).aplicarPausaEnStripe(id);
  if (hecho) await avisarNegocio(id, pausar ? "pay_hold" : "pay_resume", { negocio: a.name }, { href: `/panel/${id}/cobros` }).catch(() => undefined);
  if (!igual) return { ok: true, mensaje: pausar ? E2("Pagos en pausa aquí. Stripe no respondió: se le vuelve a pedir solo en unos minutos.", "Payouts paused here. Stripe did not respond: we will ask it again in a few minutes on our own.") : E2("Pagos reanudados aquí. Stripe no respondió: se le vuelve a pedir solo en unos minutos.", "Payouts resumed here. Stripe did not respond: we will ask it again in a few minutes on our own.") };
  if (!hecho) return { ok: true, mensaje: E2("Listo: Stripe ya quedó igual.", "Done: Stripe now matches.") };
  return { ok: true, mensaje: pausar ? E2("Pagos en pausa. El dueño recibió el aviso.", "Payouts paused. The owner got the notice.") : E2("Pagos reanudados: salen el próximo martes.", "Payouts resumed: they go out next Tuesday.") };
}

/* 24 dic (1144) · Lo mismo con la cuenta de un dueño anterior del negocio: lo que cobró en su tiempo sigue saliendo a su banco y el equipo todavía puede pararlo.
   Sin aviso al dueño de hoy: no es su cuenta. */
export async function pagosPausarAnterior(cuenta: string, pausar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no pausa pagos.", "Your role does not pause payouts.") };
  const m = String(motivo ?? "").trim().slice(0, 300), id = String(cuenta ?? "");
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  if (!/^\d{1,18}$/.test(id)) return { ok: false, mensaje: E2("Esa cuenta no existe.", "That account does not exist.") };
  const a = (await qAcceso<{ biz: string; city: string; dueno: string | null }>({ equipo: s.id },
    `select p.business_id as biz, b.city_id as city, p.owner_user_id::text as dueno from stripe_accounts_past p join businesses b on b.id = p.business_id
      where p.id = $1::bigint and p.restored_at is null and (cardinality($2::text[]) = 0 or b.city_id = any($2::text[]))`, [id, s.cities])).rows[0];
  if (!a) return { ok: false, mensaje: E2("Esa cuenta no existe en tus ciudades.", "That account does not exist in your cities.") };
  // Ni la de su negocio de hoy ni la que fue suya (equipoNoActuaSobreSuNegocio).
  if (await esSuNegocio(db(), s.id, a.biz)) return { ok: false, mensaje: E2("Este negocio es o fue tuyo: lo hace otra persona del equipo.", "This business is or was yours: another person on the team does it.") };
  if (await esSuPersona(db(), s.id, a.dueno)) return { ok: false, mensaje: E2("Este negocio es o fue tuyo: lo hace otra persona del equipo.", "This business is or was yours: another person on the team does it.") };
  const hecho = await tx(async (c) => {
    await ponerAcceso(c, { equipo: s.id });
    const r = await c.query(`update stripe_accounts_past set payouts_paused = $2, paused_reason = case when $2 then $3 else null end, paused_at = case when $2 then now() else null end,
                                    paused_by = case when $2 then $4::uuid else null end, payouts_sync_at = now(), updated_at = now() where id = $1::bigint and restored_at is null and payouts_paused <> $2`, [id, !!pausar, m, s.id]);
    if (!r.rowCount) return false;
    await auditar(c, { actor: s.id, action: pausar ? "negocio.pagos.pausar" : "negocio.pagos.reanudar", targetKind: "business", targetId: a.biz, city: a.city,
      before: { pagos: pausar ? "activos" : "en pausa", cuenta: `dueño anterior (${id})` }, after: { pagos: pausar ? "en pausa" : "activos", cuenta: `dueño anterior (${id})` }, reason: m });
    return true;
  });
  const igual = await (await import("@/lib/pagos-banco")).aplicarPausaAnterior(id);
  if (!hecho) return { ok: true, mensaje: E2("Ya estaba así.", "It was already like that.") };
  if (!igual) return { ok: true, mensaje: E2("Guardado aquí. Stripe no respondió: se le vuelve a pedir solo en unos minutos.", "Saved here. Stripe did not respond: we will ask it again in a few minutes on our own.") };
  return { ok: true, mensaje: pausar ? E2("Pagos de la cuenta anterior en pausa.", "Previous account payouts paused.") : E2("Pagos de la cuenta anterior reanudados.", "Previous account payouts resumed.") };
}
