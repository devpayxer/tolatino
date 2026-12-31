import "server-only";
import { after } from "next/server";
/* 23 dic (Hogar H-3 · docs/diseno/plan/hogar-3.md, regla 9) · «No me siento seguro» durante una visita a casa. Lo usan las dos partes: quien pidió la visita y quien la atiende.
   Un toque, sin escribir nada: abre un caso de Soporte con prioridad alta y lo liga a la cita (safety_reports). La pantalla pone primero «Llamar al 911»: esto no lo reemplaza.
   · Se puede desde que va en camino hasta 24 h después de cerrarse o cancelarse; y alrededor de la hora de la cita aunque nadie haya marcado «en camino».
   · Dos toques = un caso: la llave del caso sale de la cita y la persona, y la tabla admite uno por persona y cita.
   · A la otra parte no se le avisa ni se le enseña nada: el caso va SIN el negocio, así que tampoco sale en su panel; safety_reports solo la leen quien reporta y el equipo (RLS).
   Comparado: Uber (kit de seguridad: 911 primero, luego el equipo) y Airbnb (línea de seguridad durante la estadía). */
import { createHash } from "node:crypto";
import { qAcceso, txAcceso } from "./acceso-db";
import type { Bi } from "./confianza-comun";
import { abrirCaso } from "./soporte";

export type SeguridadCita = { puede: boolean; caso: string | null };
const NUM = /^C-\d{1,10}$/, NUM_EVENTO = /^EP-\d{1,10}$/;
type Op = { id: string; ciudad: string; lado: "client" | "member"; abierta: boolean; caso: string | null };

async function laCita(yo: string, numero: string): Promise<Op | null> {
  // C-8b · La visita de un chef o de una barra sin alcohol (EP-…): quién puede y cuándo lo dice la base (catering_seguridad, 1485).
  if (NUM_EVENTO.test(numero)) return (await qAcceso<Op>({ usuario: yo }, `select z.id::text, z.ciudad, z.lado, z.abierta, (select s.number from safety_reports r join support_cases s on s.id = r.support_case_id where r.operation_id = z.id and r.user_id = $1::uuid) as caso from catering_seguridad($1::uuid, $2) z`, [yo, numero])).rows[0] ?? null;
  if (!NUM.test(numero)) return null;
  return (await qAcceso<Op>({ usuario: yo },
    `select o.id::text, o.city_id as ciudad, case when o.user_id = $2::uuid then 'client' else 'member' end as lado,
            (o.status = 'confirmed' and (o.status_detail in ('road', 'in', 'work', 'ready') or now() between o.scheduled_at - interval '1 hour' and o.scheduled_at + interval '24 hours')
             or o.status = 'done' and o.done_at > now() - interval '24 hours'
             or o.status = 'cancelled' and o.cancelled_at > now() - interval '24 hours' and exists (select 1 from operation_events e where e.operation_id = o.id and e.kind in ('on_the_way', 'arrived'))) as abierta,
            (select s.number from safety_reports r join support_cases s on s.id = r.support_case_id where r.operation_id = o.id and r.user_id = $2::uuid) as caso
       from operations o
      where o.number = $1 and o.kind = 'appointment' and o.details->>'rubro' = 'hogar'
        and (o.user_id = $2::uuid or exists (select 1 from equipo_hoy m where m.business_id = o.business_id and m.user_id = $2::uuid and (m.member_id = o.member_id or m.kind = 'owner')))`,
    [numero, yo])).rows[0] ?? null;
}
/* ¿Sale el botón? Y si ya lo tocó, el número de su caso para seguirlo. */
export async function seguridadDe(yo: string, numero: string): Promise<SeguridadCita> {
  const o = await laCita(yo, numero);
  return { puede: !!o?.abierta, caso: o?.caso ?? null };
}
const llave = (op: string, yo: string) => { const h = createHash("sha256").update(`seguridad:${op}:${yo}`).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
export async function reportarSeguridad(yo: string, numero: string): Promise<{ ok: true; caso: string } | { ok: false; mensaje: Bi }> {
  const o = await laCita(yo, numero);
  if (o?.caso) return { ok: true, caso: o.caso };
  if (!o?.abierta) return { ok: false, mensaje: { es: "Esta visita ya terminó. Si pasó algo, escríbenos por Ayuda y Soporte.", en: "This visit is over. If something happened, write to us in Help and Support." } };
  const quien = o.lado === "client" ? "quien pidió la visita" : "quien atiende la visita";
  const r = await abrirCaso({ userId: yo, negocio: null }, { tema: "seguridad", clave: llave(o.id, yo),
    texto: `«No me siento seguro» en la visita ${numero}. Lo tocó ${quien}. Llamar a esta persona cuanto antes; no avisar a la otra parte.` }, { prioridad: "alta", enVisita: { id: o.id, ciudad: o.ciudad } });
  if (!r.ok || !r.numero) return { ok: false, mensaje: { es: "No se pudo enviar. Si estás en peligro, llama al 911.", en: "It could not be sent. If you are in danger, call 911." } };
  await txAcceso({ usuario: yo }, (c) => c.query(
    `insert into safety_reports (operation_id, user_id, city_id, side, support_case_id) select $1::bigint, $2::uuid, $3, $4, s.id from support_cases s where s.number = $5 and s.user_id = $2::uuid on conflict (operation_id, user_id) do nothing`,
    [o.id, yo, o.ciudad, o.lado, r.numero]));
  // Suena ya en el teléfono de guardia. Si falla, el caso está abierto y el barrido llama en menos de un minuto: a quien pide ayuda nunca le sale un error por esto.
  // Va aparte (after): quien pide ayuda ve su «enviado» sin esperar a que salgan los SMS.
  after(() => import("./guardia").then((g) => g.llamarGuardia(r.numero!)).catch((e) => console.error(`[guardia] ${r.numero}: ${String((e as Error)?.message ?? e).slice(0, 200)}`)));
  return { ok: true, caso: r.numero };
}
