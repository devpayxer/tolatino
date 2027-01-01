import "server-only";
import { db } from "./db";
import type { Q } from "./citas";
import { horaL } from "./evento-privado-comun";
import { diaBi } from "./dos-idiomas";

/* Seguridad · S-70 (23 dic, 0607) · ¿Ya se puede marcar? Nada que cobre, retenga, quite una cancelación o abra una reseña se marca antes de su momento. Una sola regla para citas, rentas,
   mesas de la noche, clases, consultas y taller:
   - «hecho» (llegó, recibí, entregué, entró): desde el margen de su categoría (Configuración · antes_min_<categoría>) y siempre el mismo día. Antes, solo si la persona dijo que sí en la app.
   - «falto» (no llegó, no entró): nunca antes de la hora, ni con su sí.
   La hora sale de la base y es la del lugar (la ciudad de la operación), nunca la del reloj de la app ni la del teléfono.
   Quien llama ya tiene la operación bloqueada, y llama ANTES de escribir, cobrar o soltar nada:
     const h = await yaEsHora(c, { op: o.id, paso: "llego", que: "hecho" }); if (!h.vale) return { ok: false, msg: h.msg };
   Cuándo empieza (`cuando`): sin decirlo, operations.scheduled_at. Un día sin hora (una renta): { ymd, m: null } → «hecho» desde que empieza ese día; «falto» cuando termina. Una noche que cruza
   la medianoche: el día de la NOCHE y los minutos de corrido (12:30 AM = { ymd: el día de la noche, m: 1470 }), y su «mismo día» es el de la noche. Guardián yaEsHora. */
type Bi = { es: string; en: string };
export type Cuando = { ymd: string; m: number | null };
export type Marca = { op: string; paso: string; que: "hecho" | "falto"; cuando?: Cuando };
export type YaEsHora = { vale: true; antes: boolean; conSi: boolean }
  | { vale: false; msg: Bi; desde: string; pedido: "open" | "declined" | null; puedeProponer: boolean };
const PASO = /^[a-z0-9_:.-]{1,60}$/;

type Fila = { inicio: string; vale: boolean; antes: boolean; desde: string; desde_m: number; dias: number; ymd: string; pedido: "open" | "accepted" | "declined" | null };
async function mirar(c: Q, x: Marca): Promise<Fila> {
  if (!PASO.test(x.paso)) throw new Error("yaEsHora: paso no válido");
  if (x.cuando && !(/^\d{4}-\d{2}-\d{2}$/.test(x.cuando.ymd) && (x.cuando.m === null || (Number.isInteger(x.cuando.m) && x.cuando.m >= 0 && x.cuando.m < 2880)))) throw new Error("yaEsHora: día u hora no válidos");
  const f = (await c.query<Fila>(
    `with o as (select o.id, ci.timezone as tz, lower(substr(b.category_id, 5)) as cat, $4::int is null and $3::date is not null as sin_hora,
                       coalesce($3::date, (o.scheduled_at at time zone ci.timezone)::date) as dia, case when $3::date is null then o.scheduled_at else inicio_de($3::date, $4::int, ci.timezone) end as inicio
                  from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = o.city_id where o.id = $1::bigint),
          t as (select o.*, case when $5 = 'falto' then case when o.sin_hora then inicio_de(o.dia + 1, 0, o.tz) else o.inicio end
                                 else greatest(inicio_de(o.dia, 0, o.tz), o.inicio - make_interval(mins => cfg_int('antes_min_' || o.cat))) end as desde from o where o.inicio is not null)
     select t.inicio::text as inicio, now() >= t.desde as vale, now() < t.inicio as antes, t.desde::text as desde, (extract(hour from t.desde at time zone t.tz) * 60 + extract(minute from t.desde at time zone t.tz))::int as desde_m,
            (t.desde at time zone t.tz)::date - (now() at time zone t.tz)::date as dias, (t.desde at time zone t.tz)::date::text as ymd,
            (select e.status from early_requests e where e.operation_id = t.id and e.step = $2 and e.starts_at = t.inicio and e.status <> 'withdrawn' order by e.id desc limit 1) as pedido
       from t`, [x.op, x.paso, x.cuando?.ymd ?? null, x.cuando?.m ?? null, x.que])).rows[0];
  if (!f) throw new Error("yaEsHora: esa operación no tiene hora"); // nunca se marca a ciegas
  return f;
}
const desdeBi = (f: Fila): Bi => {
  const h = horaL(f.desde_m), d = diaBi(f.ymd);
  return f.dias <= 0 ? { es: `las ${h}`, en: h } : f.dias === 1 ? { es: `mañana a las ${h}`, en: `tomorrow at ${h}` } : { es: `el ${d.es} a las ${h}`, en: `${d.en} at ${h}` };
};

export async function yaEsHora(c: Q, x: Marca): Promise<YaEsHora> {
  const f = await mirar(c, x);
  if (f.vale) return { vale: true, antes: f.antes, conSi: false };
  if (x.que === "hecho" && f.pedido === "accepted") return { vale: true, antes: true, conSi: true };
  const d = desdeBi(f), pedido = f.pedido === "accepted" ? null : f.pedido;
  return { vale: false, desde: f.desde, pedido: x.que === "hecho" ? pedido : null, puedeProponer: x.que === "hecho" && !pedido,
    msg: x.que === "falto" ? { es: `Todavía no es la hora. Se puede marcar desde ${d.es}.`, en: `It is not time yet. You can mark it from ${d.en}.` }
      : pedido === "open" ? { es: `Todavía es temprano: esperas el sí de la persona, o márcalo desde ${d.es}.`, en: `It is still early: you are waiting for the person to agree, or mark it from ${d.en}.` }
        : { es: `Todavía es temprano: se puede marcar desde ${d.es}.`, en: `It is still early: you can mark it from ${d.en}.` } };
}

/* ── Adelantar: el negocio lo propone y la persona contesta ──
   `detalle` es lo que la persona lee antes de decidir: qué se va a marcar y qué cambia para ella («Con tu sí empieza hoy y ya no se cancela gratis»). Con la operación bloqueada. */
export async function proponerAdelanto(c: Q, x: Marca & { detalle: Bi; actorId: string }): Promise<{ ok: true; id: string } | { ok: false; msg: Bi }> {
  if (x.que !== "hecho") throw new Error("proponerAdelanto: «no llegó» no se adelanta");
  const f = await mirar(c, x);
  if (f.vale) return { ok: false, msg: { es: "Ya se puede marcar: no hace falta pedirlo.", en: "You can already mark it: there is no need to ask." } };
  if (f.pedido) return { ok: false, msg: f.pedido === "open" ? { es: "Ya se lo pediste. Espera su respuesta.", en: "You already asked. Wait for their answer." } : f.pedido === "accepted" ? { es: "Ya te dijo que sí.", en: "They already agreed." } : { es: "Prefiere esperar a su hora.", en: "They prefer to wait for the agreed time." } };
  const r = await c.query<{ id: string }>(`insert into early_requests (operation_id, step, starts_at, detail, created_by) values ($1::bigint, $2, $3::timestamptz, $4::jsonb, $5::uuid) on conflict do nothing returning id::text`,
    [x.op, x.paso, f.inicio, JSON.stringify({ es: x.detalle.es, en: x.detalle.en }), x.actorId]);
  return r.rows[0] ? { ok: true, id: r.rows[0].id } : { ok: false, msg: { es: "Ya se lo pediste. Espera su respuesta.", en: "You already asked. Wait for their answer." } };
}
/* Solo la persona de esa operación, y solo si sigue viva y a la misma hora por la que se pidió. `viva` lo dice quien llama, con la operación bloqueada; `cuando`, el mismo que en yaEsHora. */
export async function contestarAdelanto(c: Q, x: { id: string; op: string; userId: string; si: boolean; viva: boolean; cuando?: Cuando }): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const ya = { ok: false as const, msg: { es: "Eso ya cambió. Actualiza la pantalla.", en: "That already changed. Refresh the screen." } };
  if (!/^\d{1,18}$/.test(x.id) || !x.viva) return ya;
  const p = (await c.query<{ paso: string; at: string }>(`select step as paso, starts_at::text as at from early_requests where id = $1::bigint and operation_id = $2::bigint`, [x.id, x.op])).rows[0];
  if (!p || (await mirar(c, { op: x.op, paso: p.paso, que: "hecho", cuando: x.cuando })).inicio !== p.at) return ya;
  const r = await c.query(`update early_requests e set status = $4, answered_at = now() from operations o
      where e.id = $1::bigint and e.operation_id = $2::bigint and e.status = 'open' and o.id = e.operation_id and o.user_id = $3::uuid`, [x.id, x.op, x.userId, x.si ? "accepted" : "declined"]);
  return r.rowCount ? { ok: true } : ya;
}
/* Lo que la pantalla de la persona enseña: lo que le piden y todavía no contestó. */
export async function adelantoAbierto(op: string, userId: string, cuando?: Cuando): Promise<{ id: string; paso: string; detalle: Bi } | null> {
  const p = (await db().query<{ id: string; paso: string; detalle: Bi; at: string }>(
    `select e.id::text, e.step as paso, e.detail as detalle, e.starts_at::text as at from early_requests e join operations o on o.id = e.operation_id
      where e.operation_id = $1::bigint and o.user_id = $2::uuid and e.status = 'open' order by e.id desc limit 1`, [op, userId])).rows[0];
  return p && (await mirar(db(), { op, paso: p.paso, que: "hecho", cuando })).inicio === p.at ? { id: p.id, paso: p.paso, detalle: p.detalle } : null;
}
