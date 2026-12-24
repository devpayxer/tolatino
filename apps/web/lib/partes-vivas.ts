import "server-only";
import type { PoolClient } from "pg";
import { db } from "./db";

/* 22 dic (decisión DE, «lo vivo») · Qué pasa con lo que está en curso cuando una de las partes se va. LA regla vive en la base (0555: negocio_recibe,
   persona_recibe y el disparador operations_partes); aquí se pregunta y se traduce. Reglas para quien la use:
   - Dos preguntas. Lo que empieza (pedir, aceptar, comprar un patrocinio) exige un negocio que RECIBE (negocio_recibe: publicado y con dueño): el disparador
     y puedeEmpezarNuevo. Lo que ya está en curso y vuelve a cobrar (una cuota, un mes de plan, un arreglo de un estimado, el Pro, una renovación) solo se
     frena si el negocio SE FUE (negocio_se_fue: suspendido, cerrado del todo, fusionado o sin dueño) o si se fue la persona: puedeCobrarNuevo. Una página
     oculta, en borrador o cerrada por un tiempo sigue cobrando lo suyo.
   - El interruptor operaciones.partes_vivas gobierna solo el disparador de la base. Lo que se pregunta aquí rige siempre: apagarlo no vuelve a cobrar a favor de
     quien se fue.
   - Lo que la propia persona paga de lo ya aceptado (su cuota) pregunta solo por el negocio: con su cuenta en borrado puede terminar de pagarlo.
   - Terminar lo ya aceptado (capturar lo retenido, el atraso y el daño de una renta, renovar una retención, cancelar, devolver) no pregunta: siempre se puede.
   - Al negocio nunca se le dice por qué su cliente ya no está; al cliente, tampoco por qué el negocio no recibe. Los textos son neutros.
   - Un error de la base se traduce con textoParteFuera: si no es de las partes, da null y se lanza como siempre. Guardián parteQueSeVa. */
export type Bi = { es: string; en: string };
export type Parte = "negocio" | "persona";
type Q = Pick<PoolClient, "query">;

const PARA_CLIENTE: Record<Parte, Bi> = {
  negocio: { es: "Este negocio no está recibiendo pedidos ni nada nuevo ahora. No se cobró nada. Lo que ya te aceptó sigue igual.", en: "This business is not taking orders or anything new right now. Nothing was charged. What it already accepted stays the same." },
  persona: { es: "Tu cuenta se está borrando: no se puede empezar nada nuevo. Si lo pediste tú y cambias de idea, cancela el borrado en tu perfil.", en: "Your account is being deleted: nothing new can be started. If you asked for it and change your mind, cancel the deletion in your profile." },
};
const PARA_NEGOCIO: Record<Parte, Bi> = {
  negocio: { es: "Tu página no está recibiendo nada nuevo. Termina lo que ya aceptaste; si tienes dudas, escríbele a Soporte.", en: "Your page is not taking anything new. Finish what you already accepted; if you have questions, contact Support." },
  persona: { es: "Esta persona ya no está; no se puede aceptar. No se le cobró nada.", en: "This person is no longer here; it can’t be accepted. They were not charged." },
};
export const textoParte = (parte: Parte, para: "cliente" | "negocio"): Bi => (para === "negocio" ? PARA_NEGOCIO : PARA_CLIENTE)[parte];

/* Qué parte falta según el error de la base (operations_partes), o null si es otro error. */
export function parteFuera(e: unknown): Parte | null {
  const m = /^parte_fuera:(negocio|persona)$/.exec(String((e as { message?: string })?.message ?? ""));
  return m ? (m[1] as Parte) : null;
}
export function textoParteFuera(e: unknown, para: "cliente" | "negocio"): Bi | null {
  const p = parteFuera(e);
  return p && textoParte(p, para);
}

/* Para el equipo (Super Admin), el motivo de verdad, leído de la base cuando la transacción ya se deshizo. Solo para sus pantallas: ni el negocio ni el cliente lo ven. msg: el «no» que
   dio el motor; si no es el de una parte que falta, se queda como está. */
export async function textoParteEquipo(msg: Bi, x: { negocio: string | null; persona: string | null }): Promise<Bi> {
  const parte = (["negocio", "persona"] as const).find((p) => [PARA_NEGOCIO, PARA_CLIENTE].some((T) => T[p].es === msg.es));
  if (!parte) return msg;
  if (parte === "persona") return { es: "La cuenta de esta persona se está borrando: no se le puede empezar ni aceptar nada nuevo.", en: "This person’s account is being deleted: nothing new can be started or accepted for them." };
  const st = (await db().query<{ st: string }>(`select status as st from businesses where id = $1::text`, [x.negocio])).rows[0]?.st ?? "";
  const M: Record<string, Bi> = { suspended: { es: "está suspendido", en: "is suspended" }, closed: { es: "está cerrado", en: "is closed" }, merged: { es: "se juntó con otro", en: "was merged into another" }, hidden: { es: "está oculto", en: "is hidden" }, draft: { es: "está en borrador", en: "is a draft" },
    active: { es: "se quedó sin dueño: su cuenta se está borrando", en: "has no owner left: their account is being deleted" } };
  const m = M[st] ?? { es: "no está publicado", en: "is not published" };
  return { es: `No se puede: el negocio ${m.es}. No recibe nada nuevo; lo ya aceptado se termina o se devuelve.`, en: `Not possible: the business ${m.en}. It takes nothing new; what was accepted is finished or refunded.` };
}

/* Lo mismo para una transacción entera: `.catch(sinParte("cliente"))` da el «no» con su texto; cualquier otro error sigue. Ya se deshizo todo; si había algo
   retenido en la tarjeta, se suelta antes de contestar. */
export const sinParte = (para: "cliente" | "negocio") => (e: unknown): { ok: false; msg: Bi } => { const msg = textoParteFuera(e, para); if (msg) return { ok: false, msg }; throw e; };
/* El estado del negocio (alias b) para leerlo. loAceptado: algo que ya se aceptó se termina aunque la página ya no esté publicada. Solo el estado: el control de
   un artículo y su licencia van en su propia consulta y siguen igual. */
export type LoAceptado = { loAceptado?: boolean };
export const ESTADO_NEGOCIO = (aceptado: string) => `(b.status = 'active' or (${aceptado}::boolean and b.status not in ('draft', 'merged')))`;

type Partes = { negocio?: string | null; persona?: string | null };
type Puede = { ok: true } | { ok: false; parte: Parte };
const segun = (r: { n: boolean; p: boolean } | undefined): Puede => {
  if (r?.n !== true) return { ok: false, parte: "negocio" };
  return r.p === true ? { ok: true } : { ok: false, parte: "persona" };
};
/* ¿Se le puede cobrar algo más a esta persona a favor de este negocio, sobre lo que ya está en curso? (una cuota, un mes de plan, una línea más, el Pro, una
   renovación). Sin negocio o sin persona, esa mitad no se mira. */
export async function puedeCobrarNuevo(x: Partes, q: Q | null = null): Promise<Puede> {
  return segun((await (q ?? db()).query<{ n: boolean; p: boolean }>(`select not negocio_se_fue($1::text) as n, $2::uuid is null or persona_recibe($2::uuid) as p`, [x.negocio ?? null, x.persona ?? null])).rows[0]);
}
/* ¿El negocio dejó de dar servicio? Con la transacción de quien cancela. Quien cancela algo ya aceptado de un negocio que se fue recupera todo, sin importar el plazo. */
export const negocioSeFue = async (c: Q, negocio: string): Promise<boolean> => (await c.query<{ v: boolean }>(`select negocio_se_fue($1::text) as v`, [negocio])).rows[0]?.v === true;
/* ¿Se puede EMPEZAR algo con este negocio que no nace en operations (ahí lo exige el disparador)? Comprar un patrocinio, mandar un pre-estimado. */
export async function puedeEmpezarNuevo(x: Partes, q: Q | null = null): Promise<Puede> {
  return segun((await (q ?? db()).query<{ n: boolean; p: boolean }>(`select negocio_recibe($1::text) as n, $2::uuid is null or persona_recibe($2::uuid) as p`, [x.negocio ?? null, x.persona ?? null])).rows[0]);
}

/* ── El plan mensual del Hogar ──
   Lo primero que mira el barrido de cada plan (lib/planes.ts › unPlan). null = sigue como siempre. Si no, el plan no cobra: queda en pausa con su razón
   (plan_subscriptions.pause_reason) y `visita` es la que ya estaba pagada y todavía se da (se crea su cita; nada más). Un plan en pausa por el negocio sigue
   solo cuando el negocio vuelve (ya no se_fue): su próxima visita y su cobro empiezan de nuevo desde hoy (`sigue`), sin cobrar lo que estuvo parado. En pausa
   por la cuenta, espera a que la persona toque «Reanudar»: esa razón no cambia a «negocio» aunque el negocio también se vaya. Un cobro que ya salió hacia la pasarela se termina aparte (terminarCobroPlan), no aquí. */
export type FrenoPlan = { parte: Parte; visita: string | null } | { sigue: true };
export async function frenarPlan(subId: string, q: Q | null = null): Promise<FrenoPlan | null> {
  const c = q ?? db();
  const s = (await c.query<{ biz: string; uid: string; st: string; razon: string | null; visita: string | null }>(
    `select s.business_id as biz, s.user_id::text as uid, s.status as st, s.pause_reason as razon,
            case when s.charges_ok > 0 and s.next_visit_on < s.next_charge_on and s.next_visit_on >= (now() at time zone ci.timezone)::date then s.next_visit_on::text end as visita
       from plan_subscriptions s join cities ci on ci.id = s.city_id where s.id = $1::bigint and s.status <> 'cancelled'`, [subId])).rows[0];
  if (!s) return null;
  // Primero la persona: si pidió borrar su cuenta, manda esa razón sobre cualquier otra pausa (la del negocio, la de un mes o la espera de la cuenta de cobro). Así el plan no
  // sigue solo si después cancela el borrado o vuelve el negocio: espera a que toque «Reanudar».
  const mia = await puedeCobrarNuevo({ persona: s.uid, negocio: null }, c), p = mia.ok ? await puedeCobrarNuevo({ negocio: s.biz, persona: s.uid }, c) : mia;
  if (mia.ok && s.st === "paused" && !s.razon) return null; // la pausa que pidió la persona, o la del banco: sigue siendo suya
  if (p.ok) return s.st === "paused" && s.razon === "negocio" ? { sigue: true } : s.st === "paused" ? { parte: "persona", visita: null } : null;
  await c.query(`update plan_subscriptions set status = 'paused', paused_until = null, account_wait_at = null, retry_on = null, pause_reason = $2, updated_at = now()
                  where id = $1::bigint and (status = 'active' or (status = 'paused' and pause_reason is distinct from 'cuenta' and $2 = 'cuenta'))`, [subId, p.parte === "negocio" ? "negocio" : "cuenta"]);
  return { parte: p.parte, visita: s.visita };
}

/* 24 dic · Cancelar con la hoja que decía «no te cuesta nada» cuando el negocio ya volvió: no se cancela nada; la pantalla enseña lo que cuesta ahora y pide tocar otra vez. Lo
   deciden las seis (cita, fiesta, noche, inscripción, viaje, evento privado) dentro de su transacción, con la fila tomada y la misma lectura con la que después cobran o devuelven. */
export const VOLVIO = { ok: false as const, volvio: true as const, msg: { es: "El negocio volvió a dar servicio. No cancelamos nada: mira lo que cuesta ahora y toca otra vez si todavía quieres.", en: "The business is giving service again. We did not cancel anything: check what it costs now and tap again if you still want to." } };
