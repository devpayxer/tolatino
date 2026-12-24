"use server";
/* 24 dic (decisión DE, «lo vivo», subida 2) · Lo que va a pasar, con números reales, antes de suspender o cerrar un negocio y antes de aplicar el borrado de una cuenta. Solo lee: el
   mismo permiso, la misma ciudad y nunca lo suyo, como la acción que viene después (acciones-negocios › cambiarEstado, acciones-colas › decidirCambio). Las cuentas salen de
   lib/partes-cierre.ts › previoDeIrse. */
import { staff } from "@/lib/admin";
import { colasVisibles } from "@/lib/admin-colas";
import { db } from "@/lib/db";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import type { Previo } from "@/lib/partes-cierre";
import { esSuNegocio, esSuPersona, partesDelCaso } from "@/lib/su-persona";

export type ResPrevio = { ok: true; items: { k: string; v: string }[] } | { ok: false; mensaje: string; fallo?: true };
type EF = (a: string, b: string) => string;
const NO = (E2: EF): ResPrevio => ({ ok: false, mensaje: E2("Tu rol no puede hacer esto aquí.", "Your role can't do this here.") });

function comunes(E2: EF, p: Previo): { k: string; v: string }[] {
  const uno = (n: number, a: string, b: string) => (n === 1 ? a : b);
  const dinero = [p.suelta ? E2(`se sueltan ${usd(p.suelta)} retenidos`, `${usd(p.suelta)} on hold is released`) : "", p.vuelve ? E2(`vuelven ${usd(p.vuelve)} cobrados`, `${usd(p.vuelve)} charged is refunded`) : ""].filter(Boolean).join(E2(" y ", " and "));
  const vivo = [p.sigueCobrado ? E2(`${usd(p.sigueCobrado)} cobrados`, `${usd(p.sigueCobrado)} charged`) : "", p.sigueRetenido ? E2(`${usd(p.sigueRetenido)} retenidos`, `${usd(p.sigueRetenido)} on hold`) : ""].filter(Boolean).join(E2(" y ", " and "));
  return [
    { k: E2("SE CANCELA", "CANCELLED"), v: p.cancela ? `${E2(`${p.cancela} ${uno(p.cancela, "cosa", "cosas")} sin aceptar o sin empezar`, `${p.cancela} ${uno(p.cancela, "item", "items")} not accepted or not started`)}: ${dinero || E2("no hay dinero que mover", "no money to move")}.` : E2("Nada: no hay nada sin aceptar.", "Nothing: there is nothing waiting to be accepted.") },
    { k: E2("SIGUE VIVO", "STAYS OPEN"), v: p.sigue ? `${E2(`${p.sigue} ${uno(p.sigue, "cosa ya aceptada se termina", "cosas ya aceptadas se terminan")} o se ${uno(p.sigue, "cancela", "cancelan")} como siempre`, `${p.sigue} accepted ${uno(p.sigue, "item is", "items are")} finished or cancelled as usual`)}${vivo ? ` (${vivo})` : ""}.` : E2("Nada ya aceptado en curso.", "Nothing accepted in progress.") },
    ...(p.planes ? [{ k: E2("PLANES MENSUALES", "MONTHLY PLANS"), v: E2(`${p.planes} ${uno(p.planes, "queda", "quedan")} en pausa, sin más cobros.`, `${p.planes} ${uno(p.planes, "is", "are")} paused, with no more charges.`) }] : []),
    { k: E2("EN DISPUTA", "IN DISPUTE"), v: p.disputas ? E2(`${p.disputas} con el banco: ${uno(p.disputas, "sigue su camino y no se devuelve sola", "siguen su camino y no se devuelven solas")}.`, `${p.disputas} with the bank: ${uno(p.disputas, "it runs its course and is", "they run their course and are")} not refunded automatically.`) : E2("Ninguna.", "None.") },
  ];
}

export async function previoNegocio(id: string, estado: "suspended" | "closed"): Promise<ResPrevio> {
  const es = (await idioma()) !== "en", E2: EF = (a, b) => dosIdiomas(es, a, b), s = await staff();
  if (!s || !s.puede("neg", "retirar") || (estado === "closed" && s.role !== "admin") || typeof id !== "string") return NO(E2);
  const b = (await db().query<{ id: string }>(`select id from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))`, [id, s.cities])).rows[0];
  if (!b) return NO(E2);
  if (await esSuNegocio(db(), s.id, b.id)) return NO(E2);
  const p = await (await import("@/lib/partes-cierre")).previoDeIrse(s.id, { negocio: b.id });
  return { ok: true, items: [...comunes(E2, p), ...(estado === "suspended" ? [{ k: E2("PAGOS AL BANCO", "BANK PAYOUTS"), v: E2("Quedan en pausa, los del negocio y los de sus sillas, hasta restaurarlo.", "They are paused, the business’s and its chairs’, until it is restored.") }] : [])] };
}

/* caso: el de la cola «Cambios sensibles» que pide el borrado. Lo ve quien lo puede aplicar (acciones-colas › abrir y decidirCambio): la cola en su rol, su ciudad, no lo pidió, y ni su persona
   ni un negocio suyo, tampoco el que se queda sin dueño con ese borrado (sus cuentas salen aquí). */
export async function previoBorrado(caso: string): Promise<ResPrevio> {
  const es = (await idioma()) !== "en", E2: EF = (a, b) => dosIdiomas(es, a, b), s = await staff();
  if (!s || !s.puede("colas", "aprobar") || !colasVisibles(s).includes("cambio") || !/^\d{1,18}$/.test(String(caso))) return NO(E2);
  const u = (await db().query<{ uid: string; suyos: string[] }>(
    `select c.target_id as uid, array(select m.business_id from business_members m where m.user_id = uuid_o_nulo(c.target_id) and m.kind = 'owner' and m.status = 'active') as suyos
       from queue_items q join sensitive_changes c on c.id = q.subject_id and c.type = 'deleteUser' and c.status = 'pending' and c.requested_by <> $3::uuid
      where q.id = $1::bigint and q.queue = 'cambio' and q.subject_kind = 'sensitive_change' and q.status = 'open' and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[]))`, [caso, s.cities, s.id])).rows[0];
  if (!u) return NO(E2);
  const k = await partesDelCaso(null, s.id, caso);
  if (k.desconocido) return NO(E2);
  if (await esSuPersona(db(), s.id, u.uid)) return NO(E2);
  if (await esSuNegocio(db(), s.id, ...k.negocios, ...u.suyos)) return NO(E2);
  const p = await (await import("@/lib/partes-cierre")).previoDeIrse(s.id, { persona: u.uid });
  return { ok: true, items: [...comunes(E2, p),
    ...(p.solicitudes ? [{ k: E2("SOLICITUDES DE PRECIO", "PRICE REQUESTS"), v: E2(`${p.solicitudes} se ${p.solicitudes === 1 ? "cierra" : "cierran"}.`, `${p.solicitudes} ${p.solicitudes === 1 ? "is" : "are"} closed.`) }] : []),
    ...(p.negocios ? [{ k: E2("SU NEGOCIO", "THEIR BUSINESS"), v: E2(`${p.negocios} se ${p.negocios === 1 ? "queda" : "quedan"} sin dueño y no ${p.negocios === 1 ? "recibe" : "reciben"} nada nuevo. Lo suyo está en estas cuentas.`, `${p.negocios} ${p.negocios === 1 ? "is" : "are"} left without an owner and ${p.negocios === 1 ? "takes" : "take"} nothing new. It is included in these numbers.`) }] : [])] };
}
