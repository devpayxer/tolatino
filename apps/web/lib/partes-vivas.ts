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
  negocio: { es: "Este negocio no está recibiendo nada nuevo por ahora. No se cobró nada. Lo que ya te aceptó sigue igual.", en: "This business is not taking anything new right now. Nothing was charged. What it already accepted stays the same." },
  persona: { es: "Tu cuenta se está borrando: no se puede empezar nada nuevo. Si lo pediste tú y cambias de idea, cancela el borrado en tu perfil.", en: "Your account is being deleted: nothing new can be started. If you asked for it and change your mind, cancel the deletion in your profile." },
};
const PARA_NEGOCIO: Record<Parte, Bi> = {
  negocio: { es: "Tu página no está recibiendo nada nuevo. Termina lo que ya aceptaste; si tienes dudas, escríbele a Soporte.", en: "Your page is not taking anything new. Finish what you already accepted; if you have questions, contact Support." },
  persona: { es: "Ese cliente ya no está disponible. No se le cobró nada.", en: "That client is no longer available. They were not charged." },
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
export type FrenoPlan = { parte: Parte | "servicio"; visita: string | null } | { sigue: true };
/* S-46 · ¿El plan espera a su servicio? Lo dice el artículo o su negocio, por la causa anotada al dejar de mostrarlo (items y businesses.hidden_cause); sin causa anotada, el
   plan sigue como siempre. Se lee de la fila entera: vale igual antes de que la columna exista. */
const CAUSA = (f: string) => `coalesce(to_jsonb(${f})->>'hidden_cause' = 'seguridad', false)`;
export const ARTICULO_PARADO = (i: string) => `(${i}.status = 'hidden' and ${CAUSA(i)})`;
export const NEGOCIO_PARADO = (b: string) => `(${b}.status in ('hidden', 'suspended', 'closed') and ${CAUSA(b)})`;
export const PLAN_SIN_SERVICIO = (id: string) => `exists (select 1 from plan_subscriptions zs join items zi on zi.id = zs.item_id join businesses zb on zb.id = zs.business_id where zs.id = ${id} and (${ARTICULO_PARADO("zi")} or ${NEGOCIO_PARADO("zb")}))`;
/* KG · «Ya estaba pagada»: la fila de su mes (plan_mes_pagado) y, si ese mes no tiene, antes del próximo cobro. */
export async function frenarPlan(subId: string, q: Q | null = null): Promise<FrenoPlan | null> {
  const c = q ?? db();
  const s = (await c.query<{ biz: string; uid: string; st: string; razon: string | null; visita: string | null }>(
    `select s.business_id as biz, s.user_id::text as uid, s.status as st, s.pause_reason as razon,
            case when coalesce(plan_mes_pagado(s.id, date_trunc('month', s.next_visit_on::timestamp)::date), s.charges_ok > 0 and s.next_visit_on < s.next_charge_on)
                  and s.next_visit_on >= (now() at time zone ci.timezone)::date then s.next_visit_on::text end as visita
       from plan_subscriptions s join cities ci on ci.id = s.city_id where s.id = $1::bigint and s.status <> 'cancelled'`, [subId])).rows[0];
  if (!s) return null;
  // Primero la persona: si pidió borrar su cuenta, manda esa razón sobre cualquier otra pausa (la del negocio, la de un mes o la espera de la cuenta de cobro). Así el plan no
  // sigue solo si después cancela el borrado o vuelve el negocio: espera a que toque «Reanudar».
  const mia = await puedeCobrarNuevo({ persona: s.uid, negocio: null }, c), p = mia.ok ? await puedeCobrarNuevo({ negocio: s.biz, persona: s.uid }, c) : mia;
  if (mia.ok && s.st === "paused" && !s.razon) return null; // la pausa que pidió la persona, o la del banco: sigue siendo suya
  if ((p.ok || p.parte === "negocio") && s.razon !== "cuenta" && (await esperaServicio(c, subId, !!q))) return { parte: "servicio", visita: null };
  if (p.ok) return s.st === "paused" && (s.razon === "negocio" || s.razon === "servicio") ? { sigue: true } : s.st === "paused" ? { parte: "persona", visita: null } : null;
  await c.query(`update plan_subscriptions set status = 'paused', paused_until = null, account_wait_at = null, retry_on = null, pause_reason = $2, updated_at = now()
                  where id = $1::bigint and ((status = 'active' or (status = 'paused' and pause_reason is distinct from 'cuenta' and $2 = 'cuenta')) or (status = 'paused' and pause_reason = 'servicio'))`, [subId, p.parte === "negocio" ? "negocio" : "cuenta"]);
  return { parte: p.parte, visita: s.visita };
}
/* S-46 · La misma pausa cuando lo que falta es el servicio contratado: el plan queda en pausa con su razón y, en la misma sentencia, su renglón y los avisos que se deben
   (planes › avisosPlan los manda después). Lo cobrado no cambia. Una vez: solo quien lo para escribe. Dentro de una transacción, el artículo y su negocio quedan tomados. */
async function esperaServicio(c: Q, subId: string, enTx: boolean): Promise<boolean> {
  const x = (await c.query<{ para: boolean; numero: string; plan: string; plan_en: string; biz: string; negocio: string; uid: string; cl: string | null }>(
    `select ${ARTICULO_PARADO("i")} or ${NEGOCIO_PARADO("b")} as para, o.number as numero, o.details#>>'{svc,es}' as plan, coalesce(nullif(o.details#>>'{svc,en}', ''), o.details#>>'{svc,es}') as plan_en,
            s.business_id as biz, b.name as negocio, s.user_id::text as uid, nullif(u.first_name, '') as cl
       from plan_subscriptions s join items i on i.id = s.item_id join operations o on o.id = s.operation_id join businesses b on b.id = s.business_id join users u on u.id = s.user_id
      where s.id = $1::bigint${enTx ? " for share of i, b" : ""}`, [subId])).rows[0];
  if (!x?.para) return false;
  const plan = { es: x.plan, en: x.plan_en }, desde = new Date().toISOString(), unaVez = `plan_servicio:${subId}:${desde}`;
  const avisos = [{ a: "u", quien: x.uid, tpl: "plan_sin_servicio", v: { plan, negocio: x.negocio }, href: `/plan/${x.numero}`, ref: ["plan", x.numero], unaVez },
    { a: "b", quien: x.biz, tpl: "biz_plan_sin_servicio", v: { cliente: x.cl ?? { es: "un cliente", en: "a customer" }, plan }, href: `/panel/${x.biz}/vendes`, ref: ["plan", x.numero], unaVez }];
  await c.query(
    `with p as (update plan_subscriptions set status = 'paused', paused_until = null, account_wait_at = null, retry_on = null, pause_reason = 'servicio', updated_at = now(),
                       notice_owed = case when notice_owed is null then $2::jsonb else jsonb_set(notice_owed, '{avisos}', coalesce(notice_owed->'avisos', '[]'::jsonb) || ($2::jsonb->'avisos')) end
                 where id = $1::bigint and (status = 'active' or (status = 'paused' and pause_reason = 'negocio')) returning operation_id)
     insert into operation_events (operation_id, kind, actor, note) select operation_id, 'plan_on_hold', 'system', $3::jsonb from p`,
    [subId, JSON.stringify({ desde, avisos }), JSON.stringify({ es: "El plan espera a su servicio: sin visitas ni cobros", en: "The plan is waiting for its service: no visits or charges" })]);
  return true;
}

/* 23 dic (plan cta2) · Quién puede pagar por un negocio (Pro): su dueño, o alguien activo de su equipo con el permiso de cobros (la misma regla del panel, lib/panel.ts ›
   accesoPanel). `neg` y `uid` son expresiones SQL fijas del código, nunca lo que llega de fuera. */
export const PUEDE_PAGAR = (neg: string, uid: string) => `(exists (select 1 from businesses pb where pb.id = ${neg} and pb.owner_user_id = ${uid})
  or equipo_hoy_puede(${neg}, ${uid}, array['pay']))`;
export const puedePagarNegocio = async (negocio: string, uid: string): Promise<boolean> => !!(await db().query(`select 1 where ${PUEDE_PAGAR("$1::text", "$2::uuid")}`, [negocio, uid])).rowCount;
