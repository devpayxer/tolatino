import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";
import { Fallos } from "./barrido-uno";
import { db } from "./db";
import type { NoFogon } from "./fogon";
import { notaLinea } from "./nota-linea";

/* F-3 (1417) · Avisar a quienes pidieron en una venta con fecha: a todos, un día, una hora o solo lo que va a domicilio. En la app y al teléfono, nunca SMS. Lo que llega a mucha gente sin que nadie lo
   lea antes pasa por la auto-moderación, como el aviso del organizador de un evento (lib/evt-cambios.ts). Comparado con Hotplate (texto a los clientes de una venta) y Eventbrite (aviso a asistentes).
   Quien llama ya exigió «Hoy y pedidos» de ese negocio. */
const ID = /^\d{1,18}$/;
export const AVISO_MAX = 160;
const no = (es: string, en: string): NoFogon => ({ ok: false, msg: { es, en } });
/* Los pedidos en pie de la venta, uno por fila: la pantalla cuenta personas por día, hora y a domicilio. Sin nombres: «p» solo dice cuáles son de la misma persona. */
const EN_PIE = `from fogon_apartados a join operations o on o.id = a.operation_id and o.status = 'confirmed' join fogon_horas h on h.id = a.hora_id join fogon_dias d on d.id = h.dia_id
      where a.fogon_id = $1::bigint and a.status = 'converted' and a.vuelto_at is null`;
export type AvisarF = { venta: { id: string; titulo: { es: string; en: string } }; negocio: string; quienes: { p: number; dia: string; fecha: string; horaId: string; hora: string; dom: boolean }[]; quedan: number /* avisos que le quedan en esta venta */ };
export async function avisarDatos(negocio: string, venta: string): Promise<AvisarF | null> {
  if (!ID.test(venta)) return null;
  const v = (await qAcceso<{ id: string; titulo: { es: string; en: string }; negocio: string; quedan: number }>({ negocio },
    `select f.id::text, f.titulo, b.name as negocio, greatest(0, cfg_int('fogon_aviso_max') - (select count(*) from fogon_avisos x where x.fogon_id = f.id and not x.al_cancelar))::int as quedan from fogones f join businesses b on b.id = f.business_id where f.id = $1::bigint and f.business_id = $2 and f.estado in ('programada', 'cerrada')`, [venta, negocio])).rows[0];
  if (!v) return null;
  const Q = (await qAcceso<AvisarF["quienes"][number]>({ negocio },
    `select dense_rank() over (order by a.user_id)::int as p, d.id::text as dia, d.fecha::text as fecha, h.id::text as "horaId", to_char(h.inicio at time zone zona_ciudad(h.city_id), 'HH24:MI') as hora, a.modo = 'delivery' as dom ${EN_PIE} order by h.inicio, o.id limit 5000`, [venta])).rows;
  return { venta: { id: v.id, titulo: v.titulo }, negocio: v.negocio, quienes: Q, quedan: v.quedan };
}
/* Lo escrito, limpio y revisado. */
export async function leerAviso(negocio: string, por: string, venta: string, x: unknown): Promise<{ ok: true; texto: string } | NoFogon> {
  const t = String(x ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  if ([...t].length < 5 || [...t].length > AVISO_MAX) return no(`Escribe el aviso (de 5 a ${AVISO_MAX} letras).`, `Write the message (5 to ${AVISO_MAX} characters).`);
  if (!notaLinea(t, AVISO_MAX).ok) return no("En el aviso no van teléfonos, correos ni enlaces.", "No phone numbers, emails or links in the message.");
  const ciudad = (await db().query<{ c: string }>(`select city_id as c from businesses where id = $1`, [negocio])).rows[0]?.c ?? null;
  const r = await (await import("./moderacion")).revisarTextoSuelto(db(), { texto: t, autor: por, ciudad, donde: `Aviso de una venta con fecha (${venta})` });
  return r.ok ? { ok: true, texto: t } : { ok: false, msg: r.msg };
}
export type AvisoIn = { venta: string; dia?: string | null; hora?: string | null; domicilio?: boolean; texto: string };
export async function avisarVenta(negocio: string, por: string, x: AvisoIn): Promise<{ ok: true; personas: number } | NoFogon> {
  const dia = x?.dia ?? null, hora = x?.hora ?? null;
  if (!ID.test(String(x?.venta)) || dia !== null && !ID.test(String(dia)) || hora !== null && (dia === null || !ID.test(String(hora)))) return no("Esa venta no existe.", "That sale does not exist.");
  const D = await avisarDatos(negocio, x.venta);
  if (!D) return no("Esa venta no está publicada.", "This sale is not published.");
  if (!D.quienes.some((q) => (!dia || q.dia === dia) && (!hora || q.horaId === hora) && (!x.domicilio || q.dom))) return no("No hay pedidos en pie para ese grupo.", "There are no open orders in that group.");
  const t = await leerAviso(negocio, por, x.venta, x.texto);
  if (!t.ok) return t;
  let id: string;
  try {
    id = await txAcceso({ negocio }, async (c) => {
      const r = (await c.query<{ id: string; city: string }>(`insert into fogon_avisos (fogon_id, business_id, city_id, dia_id, hora_id, domicilio, texto, created_by) select f.id, f.business_id, f.city_id, $3::bigint, $4::bigint, $5, $6, $7::uuid from fogones f where f.id = $1::bigint and f.business_id = $2 returning id::text, city_id as city`,
        [x.venta, negocio, dia, hora, !!x.domicilio, t.texto, por])).rows[0]!;
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'fogon.avisar', 'fogon', $2, $3, $4::jsonb)`, [por, x.venta, r.city, JSON.stringify({ aviso: r.id, dia, hora, domicilio: !!x.domicilio })]);
      return r.id;
    });
  } catch (e) {
    const m = e as { hint?: string; detail?: string };
    if (m?.hint === "fogon_aviso_max") return no(`Hasta ${m.detail} avisos por venta. Ya los mandaste.`, `Up to ${m.detail} messages per sale. You already sent them.`);
    throw e;
  }
  return { ok: true, personas: await enviarAviso(id) };
}
/* A cada persona una vez, con el enlace de su pedido. Repetirlo sigue donde iba (la marca de cada quien está en notif_once). */
export async function enviarAviso(id: string): Promise<number> {
  const L = (await qAcceso<{ uid: string; num: string; negocio: string; texto: string }>({ sistema: "fogon" },
    `select distinct on (a.user_id) a.user_id::text as uid, o.number as num, b.name as negocio, v.texto from fogon_avisos v join businesses b on b.id = v.business_id join fogon_apartados a on a.fogon_id = v.fogon_id and a.status = 'converted' and a.vuelto_at is null
       join operations o on o.id = a.operation_id and o.status = 'confirmed' join fogon_horas h on h.id = a.hora_id
      where v.id = $1::bigint and v.enviado_at is null and (v.dia_id is null or h.dia_id = v.dia_id) and (v.hora_id is null or h.id = v.hora_id) and (not v.domicilio or a.modo = 'delivery') order by a.user_id, h.inicio`, [id])).rows;
  const { avisar } = await import("./avisos");
  let mal = 0;
  for (const x of L) if (!(await avisar(x.uid, "fog_aviso", { negocio: x.negocio, texto: x.texto }, { href: `/pedido/${x.num}`, ref: ["fogon_aviso", id], unaVez: `fog_aviso:${id}` }))) mal++;
  if (mal) throw new Error(`aviso ${id}: ${mal} de ${L.length} sin salir`);
  await qAcceso({ sistema: "fogon" }, `update fogon_avisos set enviado_at = now() where id = $1::bigint and enviado_at is null`, [id]);
  return L.length;
}
/* Cada minuto: los que se cortaron a medias. */
export async function barrerAvisosFogon(): Promise<void> {
  const L = (await qAcceso<{ id: string }>({ sistema: "fogon" }, `select id::text from fogon_avisos where enviado_at is null and created_at < now() - interval '2 minutes' and created_at > now() - interval '1 day' order by fogon_avisos.id limit 20`)).rows, B = new Fallos("fogonAvisos");
  await B.cada(L, (v) => `aviso ${v.id}`, async (v) => { await enviarAviso(v.id); });
  B.fin();
}
