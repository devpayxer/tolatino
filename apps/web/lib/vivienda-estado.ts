import type { Pool, PoolClient } from "pg";

/* 23 dic (Br-2; bienes-raices-completa.md §5 «Por estado, siempre dato», DG) · Lo que el estado o la ciudad pide a quien renta VIVIENDA, leído de housing_rules (1042). ÚNICO lugar que lo
   interpreta. Sin fila vigente = no se sabe: nunca se aplica un número por defecto ni la regla de otro estado. Un local, una bodega o un parqueo no es vivienda: no tiene tope. */
export type Tema = "deposit" | "app_fee" | "voucher" | "eviction" | "senior";
export type ReglaVivienda = { topic: Tema; mode: string; num: number | null; note: { es: string; en: string } | null; source: string; as_of: string };
export type ReglasVivienda = Partial<Record<Tema, ReglaVivienda>>;

export async function reglasVivienda(ciudad: string, c: Pool | PoolClient): Promise<ReglasVivienda> {
  const r = (await c.query<ReglaVivienda>(
    `select distinct on (h.topic) h.topic, h.mode, h.num, h.note, h.source, h.as_of::text
       from housing_rules h join cities ci on ci.id = $1
      where h.scope = ci.state and (h.city_id is null or h.city_id = ci.id)
        and h.as_of <= (now() at time zone ci.timezone)::date and h.expires_on > (now() at time zone ci.timezone)::date
      order by h.topic, (h.city_id is not null) desc, h.as_of desc, h.id desc`, [ciudad])).rows;
  return Object.fromEntries(r.map((x) => [x.topic, x]));
}

/* El tope del depósito en centavos. null = sin tope que aplicar (el estado no tiene, o no hay dato: `sabe` lo distingue, para decir «revisa el tope de tu estado»). */
export function topeDeposito(R: ReglasVivienda, vivienda: boolean, rentaCents: number): { cents: number | null; meses: number | null; sabe: boolean } {
  if (!vivienda) return { cents: null, meses: null, sabe: true };
  const d = R.deposit;
  if (!d) return { cents: null, meses: null, sabe: false };
  if (d.mode !== "cap" || d.num == null) return { cents: null, meses: null, sabe: true };
  return { cents: Math.floor((rentaCents * d.num) / 1000) * 100, /* en dólares enteros, como se escribe: la cifra que se anuncia es la que se acepta */ meses: d.num / 10, sabe: true };
}
/* ¿Puede cobrar una cuota de solicitud, y hasta cuánto? Sin dato, no la hay. «cost» = solo lo que le cuesta: la pantalla lo dice. */
export function cuotaSolicitud(R: ReglasVivienda): { puede: boolean; tope: number | null; soloCosto: boolean } {
  const a = R.app_fee;
  if (!a || a.mode === "banned") return { puede: false, tope: null, soloCosto: false };
  return { puede: true, tope: a.mode === "cap" ? a.num : null, soloCosto: a.mode === "cost" };
}
/* Donde rechazar el voucher está prohibido, todas las casas lo aceptan: ni marca, ni «no», ni filtro que esconda a las demás. Sin dato, tampoco se publica un «no». */
export const voucherObligatorio = (R: ReglasVivienda): boolean => R.voucher?.mode === "must";
/* La edad desde la que se admite vivienda para mayores. Sin dato, solo 62 (la excepción federal que no pide porcentajes); la de 55 espera al abogado aunque haya fila. */
export const edadMayores = (_: ReglasVivienda): 62 => 62;
