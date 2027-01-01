import "server-only";
import type { PoolClient } from "pg";
import { qAcceso, type Acceso } from "./acceso-db";
import { soloCobros, type DineroEquipo } from "./aviso-dinero";
import type { Bi } from "./catering-comun";
import { usd } from "./dinero-comun";

/* C-11b · El QR de la mesa: lo que comparten la persona, el negocio y el equipo. Los montos los calcula la base (1490). Plan: docs/diseno/plan/comida-parte-3.md (Q1 a Q10). */
export const SIS: Acceso = { sistema: "mesa" };
export type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi; cambio?: true; tarjeta?: true; camino?: true };
export const no = (es: string, en: string, extra: { cambio?: true; tarjeta?: true; camino?: true } = {}) => ({ ok: false as const, msg: { es, en }, ...extra });
export const CAMBIO = no("La cuenta ya cambió. Actualiza la pantalla.", "The check already changed. Refresh the screen.", { cambio: true });
export const NO_EXISTE = no("Esa cuenta no existe.", "That check does not exist.");
const DE_LA_BASE: Record<string, Bi> = {
  mesa_codigo: { es: "Ese código ya no sirve. Pide el nuevo al personal.", en: "That code no longer works. Ask the staff for the new one." },
  mesa_cerrada: { es: "Este negocio no recibe pedidos desde la mesa ahora. Pide al personal.", en: "This business is not taking table orders right now. Order with the staff." },
  mesa_debe: { es: "Tienes una cuenta sin pagar en este negocio. Págala o habla con el personal, y después pides.", en: "You have an unpaid check at this business. Pay it or talk to the staff, then order." },
  mesa_espera: { es: "Tu ronda anterior todavía espera al personal. Cuando la acepten, pides la siguiente.", en: "Your last round is still waiting for the staff. Once they accept it, you can order the next one." },
  mesa_plato: { es: "Uno de esos platos ya no está. Revisa tu ronda.", en: "One of those dishes is gone. Check your round." },
  mesa_agotado: { es: "De uno de esos platos ya no queda bastante. Revisa tu ronda.", en: "There isn’t enough left of one of those dishes. Check your round." },
  mesa_alcohol: { es: "El alcohol se pide al personal.", en: "Order alcohol with the staff." },
  mesa_pagado: { es: "Eso ya está pagado: no se quita de la cuenta. Si no se hizo, devuelve ese pago.", en: "That is already paid: it can’t come off the check. If it wasn’t made, refund that payment." },
  mesa_monto: { es: "Eso es más de lo que falta. Mira la cuenta otra vez.", en: "That is more than what is left. Check the balance again.", },
  mesa_resto: { es: `Quedarían menos de ${usd(50)} por pagar, y eso no se puede cobrar. Paga todo lo que falta.`, en: `Less than ${usd(50)} would be left, and that can’t be charged. Pay the full balance.` },
  mesa_camino: { es: "Hay un pago en camino en esta cuenta. Espera a que el banco conteste.", en: "There is a payment on its way on this check. Wait for the bank to answer." },
  mesa_ronda: { es: "Hay una ronda sin contestar. Acéptala o recházala primero.", en: "There is a round waiting. Accept it or decline it first." },
  mesa_tope: { es: "Llegaste al máximo. Habla con el personal.", en: "You reached the limit. Talk to the staff." },
};
const CON_CAMBIO = new Set(["mesa_plato", "mesa_agotado", "mesa_monto", "mesa_pagado"]);
export function deLaBase(e: unknown): { ok: false; msg: Bi; cambio?: true } | null {
  const h = String((e as { hint?: string })?.hint ?? "");
  if (DE_LA_BASE[h]) return { ok: false, msg: DE_LA_BASE[h]!, ...(CON_CAMBIO.has(h) ? { cambio: true as const } : {}) };
  return h === "mesa_cambio" ? CAMBIO : null;
}

export type Estado = "abierta" | "pagada" | "en_persona" | "sin_pagar" | "perdonada" | "vacia";
export type Suma = { sub: number; tax: number; total: number; pagado: number; falta: number };
export type LineaMesa = { id: string; nombre: Bi; opciones: { g: Bi; o: Bi; n: number; cents: number }[]; nota: string | null; q: number; cents: number; quitada: string | null };
export type Ronda = { id: string; n: number; estado: string; motivo: string | null; quien: string | null; mia: boolean; at: string; lineas: LineaMesa[]; alergias: { alergenos: string[]; nota: string | null } | null };
export type Cuenta = { id: string; mesaId: string; mesa: string; biz: string; negocio: string; city: string; estado: Estado; motivo: string | null; abierta: string; personas: number; suma: Suma; esperando: number; camino: number };
/* quien: la persona (una de la mesa), el negocio o el sistema; la base decide cuáles ve. */
export async function leerCuenta(c: PoolClient, id: string, tomar = false): Promise<Cuenta | null> {
  if (!/^\d{1,18}$/.test(String(id))) return null;
  if (tomar) await c.query(`select id from mesa_cuentas where id = $1::bigint for update`, [id]);
  return (await c.query<Cuenta>(
    `select q.id::text, q.mesa_id::text as "mesaId", mesa_nombre(q.mesa_id) as mesa, q.business_id as biz, b.name as negocio, q.city_id as city, q.estado, q.motivo, to_char(q.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as abierta, x.personas, x.esperando, x.camino,
            jsonb_build_object('sub', s.sub, 'tax', s.tax, 'total', s.total, 'pagado', s.pagado, 'falta', s.falta) as suma
       from mesa_cuentas q join businesses b on b.id = q.business_id cross join lateral mesa_suma(q.id) s cross join lateral mesa_cuantos(q.id) x where q.id = $1::bigint`, [id])).rows[0] ?? null;
}
export const cuentaSuelta = (id: string): Promise<Cuenta | null> => import("./acceso-db").then((A) => A.txAcceso(SIS, (c) => leerCuenta(c, id)));
export async function rondasDe(c: PoolClient, id: string, yo: string | null): Promise<Ronda[]> {
  return (await c.query<Ronda>(
    `select r.id::text, r.n, r.estado, r.motivo, u.first_name as quien, coalesce(r.user_id = $2::uuid, false) as mia, to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
            coalesce((select jsonb_agg(jsonb_build_object('id', l.id::text, 'nombre', l.nombre, 'opciones', l.opciones, 'nota', case when $2::uuid is null or r.user_id = $2::uuid then l.nota end, 'q', l.qty, 'cents', l.total_cents, 'quitada', l.quitada_porque) order by l.id) from mesa_lineas l where l.ronda_id = r.id), '[]'::jsonb) as lineas,
            (select jsonb_build_object('alergenos', coalesce(d.alergenos, '{}'), 'nota', d.alergia_nota) from mesa_datos d where d.ronda_id = r.id and d.vaciado_at is null and ($2::uuid is null or r.user_id = $2::uuid)) as alergias
       from mesa_rondas r left join users u on u.id = r.user_id and u.status <> 'deleted' where r.cuenta_id = $1::bigint order by r.n`, [id, yo])).rows;
}

/* ── Los avisos ── Las pantallas de la mesa todavía no existen: abren la página del negocio y «Hoy» del panel. */
export async function alCliente(uid: string, x: { biz: string; negocio: string; mesa: string }, tpl: string, extra: Record<string, string | Bi>, unaVez: string): Promise<boolean> {
  const { avisar } = await import("./avisos");
  return (await avisar(uid, tpl, { negocio: x.negocio, mesa: x.mesa, ...extra }, { href: `/n/${x.biz}`, negocio: x.biz, unaVez }).catch(() => false)) !== false;
}
export async function alNegocio(x: { biz: string; mesa: string }, tpl: string, extra: { cliente?: string | Bi; dinero?: DineroEquipo }, unaVez: string): Promise<boolean> {
  const { avisarNegocio } = await import("./avisos"), { dinero, ...resto } = extra;
  return avisarNegocio(x.biz, tpl, { mesa: x.mesa, ...resto, dinero: dinero ?? soloCobros({ es: "", en: "" }) }, { href: `/panel/${x.biz}/hoy`, unaVez }).catch(() => false);
}
export const nombreDe = async (uid: string): Promise<string | Bi> => (await qAcceso<{ n: string | null }>(SIS, `select first_name as n from users where id = $1::uuid`, [uid])).rows[0]?.n ?? { es: "Un cliente", en: "A customer" };
