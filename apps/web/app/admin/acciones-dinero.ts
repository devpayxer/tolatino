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

/* Por qué siguen en pausa, con la causa verdadera (payout_holds): la suspensión se va al restaurar; la de un cambio de dueño, cuando el nuevo confirma la cuenta de cobro o el
   equipo la quita con su motivo (pausaTraspasoQuitar). */
const SIGUEN = (causas: string[]) => {
  const L = [causas.includes("suspension") ? { es: "el negocio está suspendido (vuelven al restaurarlo, si no le quedan devoluciones a clientes sin terminar)", en: "the business is suspended (they resume when you restore it, unless customer refunds are not finished)" } : null,
    causas.includes("traspaso") ? { es: "cambió el dueño y falta que confirme la cuenta de cobro", en: "the owner changed and has not confirmed the payout account" } : null,
    causas.includes("equipo") ? { es: "el equipo los pausó", en: "the team paused them" } : null].filter((x): x is { es: string; en: string } => !!x);
  return { es: L.map((x) => x.es).join("; "), en: L.map((x) => x.en).join("; ") };
};
export async function pagosPausar(negocio: string, pausar: boolean, motivo: string, igualA: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no pausa pagos.", "Your role does not pause payouts.") };
  const m = String(motivo ?? "").trim().slice(0, 300), id = String(negocio ?? "");
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  // 23 dic (0700) · La pausa del equipo es una causa más (payout_holds 'equipo'): se puede poner sin cuenta de cobro y con el negocio suspendido, y quitarla no suelta los
  // pagos de un negocio que sigue suspendido. Vale para la cuenta del negocio y las de sus sillas.
  const a = (await qAcceso<{ mia: boolean; otra: boolean; seg: boolean; causas: string[]; sync: boolean; city: string; name: string }>({ equipo: s.id },
    `select exists (select 1 from payout_holds h where h.business_id = b.id and h.cause = 'equipo' and h.released_at is null) as mia,
            exists (select 1 from payout_holds h where h.business_id = b.id and h.cause <> 'equipo' and h.released_at is null) as otra,
            exists (select 1 from payout_holds h where h.business_id = b.id and h.cause = 'seguridad' and h.released_at is null) as seg,
            array(select h.cause from payout_holds h where h.business_id = b.id and h.cause <> 'equipo' and h.released_at is null order by h.id) as causas,
            exists (select 1 from stripe_accounts a where a.business_id = b.id and a.payouts_sync_at is not null) or exists (select 1 from member_payout_accounts m where m.business_id = b.id and m.payouts_sync_at is not null) as sync,
            b.city_id as city, b.name from businesses b where b.id = $1 and b.status <> 'merged' and (cardinality($2::text[]) = 0 or b.city_id = any($2::text[]))`, [id, s.cities])).rows[0];
  if (!a) return { ok: false, mensaje: E2("Ese negocio no está en tus ciudades.", "That business is not in your cities.") };
  // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · Ni pausar ni reanudar los pagos de su propio negocio. Guardián equipoNoActuaSobreSuNegocio.
  if (await esSuNegocio(db(), s.id, id)) return { ok: false, mensaje: E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): another team member does it.") };
  if (!pausar && !a.mia && a.seg) return { ok: false, mensaje: E2("Los pagos están congelados por seguridad: se sueltan con «Soltar los pagos», aquí o en su caso en Colas.", "Payouts are frozen for safety: release them with “Release the payouts”, here or in their case in Queues.") };
  const sig = SIGUEN(a.causas);
  if (!pausar && !a.mia && a.otra) return { ok: false, mensaje: E2(`Los pagos están en pausa por otra causa: ${sig.es}.`, `Payouts are paused for another reason: ${sig.en}.`) };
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
  if (hecho && a.otra) return { ok: true, mensaje: pausar ? E2(`Anotado. Ya estaban en pausa (${sig.es}); aunque eso termine, siguen así hasta que los reanudes.`, `Noted. They were already paused (${sig.en}); even when that ends, they stay paused until you resume them.`) : E2(`Tu pausa se quitó. Los pagos siguen en pausa: ${sig.es}.`, `Your pause was removed. Payouts stay paused: ${sig.en}.`) };
  if (hecho) await avisarNegocio(id, pausar ? "pay_hold" : "pay_resume", { negocio: a.name }, { href: `/panel/${id}/cobros` }).catch(() => undefined);
  if (!igual) return { ok: true, mensaje: pausar ? E2("Pagos en pausa aquí. Stripe no respondió: se le vuelve a pedir solo en unos minutos.", "Payouts paused here. Stripe did not respond: we will ask it again in a few minutes on our own.") : E2("Pagos reanudados aquí. Stripe no respondió: se le vuelve a pedir solo en unos minutos.", "Payouts resumed here. Stripe did not respond: we will ask it again in a few minutes on our own.") };
  if (!hecho) return { ok: true, mensaje: E2("Listo: Stripe ya quedó igual.", "Done: Stripe now matches.") };
  return { ok: true, mensaje: pausar ? E2("Pagos en pausa. El dueño recibió el aviso.", "Payouts paused. The owner got the notice.") : E2("Pagos reanudados: salen el próximo martes.", "Payouts resumed: they go out next Tuesday.") };
}

/* 23 dic (plan cta2) · La pausa por cambio de dueño la quita el nuevo dueño al confirmar la cuenta de cobro; si no puede, el equipo, con su motivo en la auditoría. Mismo permiso,
   ciudades y «no es su negocio» que pausar. Solo cierra esa causa: con otra abierta siguen en pausa y no se avisa «reanudados». */
export async function pausaTraspasoQuitar(negocio: string, motivo: string, igualA: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no reanuda pagos.", "Your role does not resume payouts.") };
  const m = String(motivo ?? "").trim().slice(0, 300), id = String(negocio ?? "");
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it goes in the audit log.") };
  const b = (await db().query<{ city: string; name: string }>(`select city_id as city, name from businesses where id = $1 and status <> 'merged' and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))`, [id, s.cities])).rows[0];
  if (!b) return { ok: false, mensaje: E2("Ese negocio no está en tus ciudades.", "That business is not in your cities.") };
  if (await esSuNegocio(db(), s.id, id)) return { ok: false, mensaje: E2("Este negocio es tuyo: lo hace otra persona del equipo.", "This business is yours: another team member does it.") };
  const r = await tx(async (c): Promise<{ otras: string[] | null; err?: string; confirma?: import("@/lib/frenar").Confirma }> => {
    // S-96 · Quitar esta pausa pasa por el mismo control que las demás, con el negocio bloqueado (lib/frenar.ts › quitarPausa).
    const F = await import("@/lib/frenar");
    await c.query(`select 1 from businesses where id = $1 for update`, [id]);
    if (await esSuNegocio(c, s.id, id)) return { otras: null, err: E2("Este negocio es tuyo: lo hace otra persona del equipo.", "This business is yours: another team member does it.") };
    await ponerAcceso(c, { equipo: s.id });
    if (!(await c.query(`select 1 from payout_holds where business_id = $1 and cause = 'traspaso' and released_at is null`, [id])).rowCount) return { otras: null };
    const p = await F.quitarPausa(c, s, id, "traspaso", m, igualA, E2);
    if (p.err !== null) return { otras: null, err: p.err, confirma: p.confirma };
    const q = (await c.query<{ cause: string }>(`select cause from payout_holds where business_id = $1 and released_at is null order by payout_holds.id`, [id])).rows.map((x) => x.cause);
    await auditar(c, { actor: s.id, action: "negocio.pagos.reanudar", targetKind: "business", targetId: id, city: b.city, before: { pagos: "en pausa", causa: "cambio de dueño" }, after: { pagos: q.length ? "en pausa" : "activos", ...F.loQueFaltaba(p.debe) }, reason: m });
    return { otras: q };
  });
  if (r.err) return { ok: false, mensaje: r.err, confirma: r.confirma };
  const otras = r.otras;
  if (!otras) return { ok: true, mensaje: E2("Esa pausa ya no estaba.", "That pause was already gone.") };
  const igual = await (await import("@/lib/pagos-banco")).aplicarPausaEnStripe(id);
  if (otras.length) { const q = SIGUEN(otras); return { ok: true, mensaje: E2(`Quitada. Los pagos siguen en pausa: ${q.es}.`, `Removed. Payouts stay paused: ${q.en}.`) }; }
  await avisarNegocio(id, "pay_resume", { negocio: b.name }, { href: `/panel/${id}/cobros` }).catch(() => undefined);
  return { ok: true, mensaje: igual ? E2("Pagos reanudados: salen el próximo martes.", "Payouts resumed: they go out next Tuesday.") : E2("Pagos reanudados aquí. Stripe no respondió: se le vuelve a pedir solo en unos minutos.", "Payouts resumed here. Stripe did not respond: we will ask it again in a few minutes on our own.") };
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
