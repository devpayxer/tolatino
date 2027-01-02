import "server-only";
import { db } from "../db";
import { abrirCasoDesdeCompa, prometido } from "../soporte";
import type { Tema } from "../soporte-comun";
import type { Lang } from "./modelo";
import { tapar } from "./tapar";

/* 7c · Pasar a una persona (fase7-compa.md §3 «Pasar a una persona»). Solo con motivo de dinero, cuenta, seguridad o porque la persona lo
   pidió; abre el MISMO caso de Soporte de siempre (lib/soporte.ts, origen «compa», con la referencia de la conversación y el resumen tapado
   «Desde El Compa: …») y deja la fila en compa_handoffs (la base marca la conversación «a una persona»). Abrir un caso no mueve nada. */
export type Motivo = "money" | "account" | "safety" | "asked_person" | "unknown";
const TEMA: Record<Motivo, Tema> = { money: "pago", account: "cuenta", safety: "seguridad", asked_person: "tecnico", unknown: "tecnico" };
/* 7e · Desde el panel: el caso es DEL NEGOCIO (lo ve quien lo abrió y el dueño, como Panel › Más › Ayuda y Soporte) con los temas del negocio;
   seguridad va como «cuenta» con prioridad alta. */
const TEMA_NEGOCIO: Record<Motivo, Tema> = { money: "pago", account: "cuenta", safety: "cuenta", asked_person: "tecnico", unknown: "tecnico" };

export type ResPersona = { ok: true; caso: string; promesa: { es: string; en: string }; /* ya tenía uno abierto de lo mismo */ ya: boolean; /* y el equipo ya contestó ahí */ contestado: boolean } | { ok: false; msg: { es: string; en: string } };
export async function pasarAPersona(x: { userId: string; conversacionId: number; motivo: Motivo; textos: string[]; operacion?: string | null; lang: Lang; tema?: Tema; negocio?: string | null }): Promise<ResPersona> {
  // El resumen: lo último que dijo la persona (≤ 4 frases, tapado). Así nadie le vuelve a preguntar.
  const resumen = tapar(x.textos.slice(-4).join(" ").replace(/\s+/g, " ").trim()).texto.slice(0, 440);
  const texto = (resumen.length >= 10 ? resumen : `${resumen} (desde El Compa)`).slice(0, 800);
  const r = await abrirCasoDesdeCompa({ userId: x.userId, conversacion: x.conversacionId, tema: x.tema ?? (x.negocio ? TEMA_NEGOCIO : TEMA)[x.motivo], texto, trozos: x.textos.slice(-4), resumen,
    operacion: x.negocio ? null : x.operacion ?? null, negocio: x.negocio ?? null, prioridad: x.motivo === "safety" ? "alta" : null });
  if (!r.ok || !r.numero) return { ok: false, msg: r.ok ? { es: "Prueba de nuevo.", en: "Try again." } : r.msg };
  const k = (await db().query<{ id: string; due: string; tz: string }>(
    `select c.id::text, to_char(c.sla_due_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as due, coalesce(ci.timezone, 'America/New_York') as tz
       from support_cases c left join cities ci on ci.id = c.city_id where c.number = $1 and c.user_id = $2`, [r.numero, x.userId])).rows[0];
  if (!k) return { ok: false, msg: { es: "Prueba de nuevo.", en: "Try again." } };
  // En uno que ya estaba abierto la hora prometida puede haber pasado: no se promete otra vez.
  const promesa = r.ya && Date.parse(k.due) < Date.now() ? { es: "en cuanto pueda", en: "as soon as possible" } : { es: prometido(k.due, k.tz, true), en: prometido(k.due, k.tz, false) };
  await db().query(`insert into compa_handoffs (conversation_id, "to", reason, support_case_id, summary, promised_reply) values ($1, 'support', $2, $3::bigint, $4, $5)`,
    [x.conversacionId, x.motivo, k.id, resumen.slice(0, 500), promesa.es.slice(0, 120)]);
  return { ok: true, caso: r.numero, promesa, ya: !!r.ya, contestado: !!r.contestado };
}
