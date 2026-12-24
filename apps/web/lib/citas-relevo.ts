import "server-only";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { POR_ASIGNAR } from "./cita-por-asignar";
import { dicho, saldar } from "./devolucion-sola";
import { cfgSql } from "./config";
import { aQuien, cancelarCitaNegocio } from "./citas-negocio";
import { AVISOS, citaDelNegocio, citaPaso } from "./citas-flujo";
import { cambiarPersona, llaveNegocio } from "./citas-salidas";
import { db, tx, type AlGuardar } from "./db";
import { uuidONulo } from "./llave-sql";

/* Equipo E-4 (docs/diseno/plan/carril-equipo.md) · Una cita viva que cambia de persona porque quien la llevaba se va, o que quedó por asignar. Se distingue de «Pasarla» (citas-negocio ›
   pasarCita): vale también para una pendiente, una lejana o un trabajo empezado, y no gasta los cambios que se permiten por cita, porque no es capricho del negocio. Todo queda en cita_relevos
   (1245), y de ahí salen el aviso al cliente (uno, con lo que quedó) y la devolución de lo que cobró la silla de quien se fue. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
const YA = no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
const NUM = /^C-\d{1,10}$/;
export type ResRelevo = { ok: true; nombre: string } | { ok: false; msg: Bi };

export async function relevar(x: { negocio: string; numero: string; a: string; actor: string; causa: "pasada" | "asignada" }, alGuardar?: AlGuardar<{ ok: true; nombre: string }>): Promise<ResRelevo> {
  const a = uuidONulo(x.a);
  if (!a || !NUM.test(x.numero)) return no("Elige a quién se la pasas.", "Choose who takes it.");
  return tx(async (c): Promise<ResRelevo> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.negocio]);
    await ponerAcceso(c, { negocio: x.negocio });
    const o = await citaDelNegocio(c, x.negocio, x.numero, true);
    if (!o || !["pending", "change_proposed", "confirmed"].includes(o.status) || o.detail === "done" || o.detail === "noshow" || o.mid === a) return YA;
    if (x.causa === "asignada" && o.mid) return no("Esa cita ya tiene quien la atienda.", "Someone already has that booking.");
    if (!o.mid && (await c.query(`select 1 from cita_relevos where operation_id = $1::bigint and devolver and devuelta_at is null`, [o.id])).rowCount)
      return no("El depósito de esta cita está en la cuenta de quien se fue: se cancela y se devuelve completo.", "This booking’s deposit is in the account of whoever left: it is cancelled and refunded in full.");
    // La hora que se había propuesto era de quien se va: se cierra y la cita sigue a su hora.
    await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and kind = 'time' and status = 'open'`, [o.id]);
    const q = await aQuien(c, o, true), p = q.L.find((z) => z.id === a);
    if (q.no) return { ok: false, msg: q.no };
    if (!p) return no("Esa persona no puede tomar esta cita: no hace el servicio, no trabaja a esa hora o ya la tiene ocupada.", "That person cannot take this booking: they do not do the service, do not work at that time or are already booked.");
    if (!(await cambiarPersona(c, { id: o.id, a, relevo: true, por: { evento: x.causa === "asignada" ? "assigned" : "relieved", actor: "member", id: x.actor, nota: { es: `Ahora atiende ${p.nombre}`, en: `Now with ${p.nombre}` } } }))) return YA;
    await c.query(`insert into cita_relevos (operation_id, business_id, city_id, de_member, a_member, causa) select o.id, o.business_id, o.city_id, $2::uuid, $3::uuid, $4 from operations o where o.id = $1::bigint`, [o.id, o.mid, a, x.causa]);
    const r = { ok: true as const, nombre: p.nombre };
    if (alGuardar) await alGuardar(c, r);
    return r;
  });
}
/* A quién se le puede dar una cita por asignar (para la pantalla; relevar lo repite dentro del candado). */
export async function paraAsignar(negocio: string, numero: string): Promise<{ no: Bi | null; L: { id: string; nombre: string; foto: string | null }[] }> {
  if (!NUM.test(numero)) return { no: YA.msg, L: [] };
  return tx(async (c) => {
    const o = await citaDelNegocio(c, negocio, numero, false);
    if (!o || o.mid) return { no: YA.msg, L: [] };
    const q = await aQuien(c, o, true);
    return { no: q.no, L: q.L.map((p) => ({ id: p.id, nombre: p.nombre, foto: p.foto })) };
  });
}

/* Lo anotado «por devolver» se da por hecho solo mirando el dinero: cuando ya no queda nada cobrado sin devolver ni retenido en esa cita, o su devolución va en camino. Nunca porque la
   cancelación dijo que sí. Lo que la pasarela rechaza lo tiene el equipo de dinero (alerta), y aquí sigue abierto hasta que vuelva. */
export async function cerrarDevueltas(): Promise<number> {
  return (await qAcceso({ sistema: "cobros" }, `update cita_relevos z set devuelta_at = now(), avisado_at = coalesce(z.avisado_at, now()) from operations o
      where z.devolver and z.devuelta_at is null and o.id = z.operation_id and o.status not in ('pending', 'change_proposed', 'confirmed')
        and not exists (select 1 from payments p where p.operation_id = o.id and p.kind <> 'plan' and p.status in ('held', 'captured', 'partially_refunded') and p.amount_cents > coalesce(p.refunded_cents, 0)
                          and not exists (select 1 from refunds r where r.payment_id = p.id and r.status = 'pending'))`)).rowCount ?? 0;
}
/* Cada minuto. (1) Se cancelan y se devuelven: las que cobró la silla de quien se fue, y las que siguen por asignar cuando ya pasó su hora y el tiempo de marcarlas (nadie la atendió).
   Un trabajo ya empezado (en el taller, listo para entregar, la visita en curso) no se cancela solo: sigue por asignar y el negocio dice quién lo termina.
   (2) El aviso al cliente: uno por cita, con lo que quedó. Si está por asignar y hay tiempo, espera una hora (lo normal es que el negocio ponga a alguien enseguida); si la cita es en menos
   de un día, sale ya. */
export async function barrerRelevos(numero: string | null = null): Promise<number> {
  let n = 0;
  const D = (await db().query<{ op: string; negocio: string; numero: string; status: string }>(
    `select o.id::text as op, o.business_id as negocio, o.number as numero, o.status from operations o
      where o.id in (select z.operation_id from cita_relevos z where (z.devolver and z.devuelta_at is null) or z.created_at > now() - interval '120 days') and ${POR_ASIGNAR}
        and o.status in ('pending', 'change_proposed', 'confirmed') and ($1::text is null or o.number = $1)
        and (exists (select 1 from cita_relevos z where z.operation_id = o.id and z.devolver and z.devuelta_at is null)
          or (o.status = 'confirmed' and coalesce(o.status_detail, '') in ('', 'road') and o.scheduled_at + make_interval(mins => coalesce(o.duration_min, 30)) < now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")})))
      order by o.scheduled_at, o.id limit 50`, [numero])).rows;
  for (const x of D) try {
    const r = x.status === "confirmed" ? await cancelarCitaNegocio(x.negocio, x.numero, "Quien te iba a atender ya no está disponible.", null, true) : await citaPaso(x.negocio, x.numero, "nopuedo", "", undefined, null, undefined, true);
    if (!r.ok) { console.error(`[relevos] ${x.numero}: ${r.msg.es}`); continue; }
    // La deuda se escribió al cancelar (la que estaba por contestar, en citaPaso, que ya la salda y la dice). Al cliente ya se le dijo arriba.
    if (x.status === "confirmed") { await saldar(llaveNegocio(x.numero)); await dicho(llaveNegocio(x.numero)); }
    n++;
  } catch (e) { console.error(`[relevos] ${x.numero}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
  await cerrarDevueltas();
  const L = (await db().query<{ op: string; numero: string; con: string | null; status: string; hasta: string }>(
    `select o.id::text as op, o.number as numero, m.display_name as con, o.status, r.hasta::text from operations o
       join lateral (select max(z.id) as hasta, min(z.created_at) as desde, bool_or(z.devolver and z.devuelta_at is null) as falta from cita_relevos z where z.operation_id = o.id and z.avisado_at is null) r on r.hasta is not null
       left join business_members m on m.id = o.member_id
      where o.id in (select z.operation_id from cita_relevos z where z.avisado_at is null and z.created_at > now() - interval '30 days') and not coalesce(r.falta, false)
        and (o.member_id is not null or r.desde < now() - interval '1 hour' or o.scheduled_at < now() + interval '1 day' or o.status not in ('pending', 'change_proposed', 'confirmed')) and ($1::text is null or o.number = $1) limit 200`, [numero])).rows;
  for (const x of L) {
    // Reclamar primero: dos barridos a la vez no lo mandan dos veces.
    if (!(await db().query(`update cita_relevos set avisado_at = now() where operation_id = $1::bigint and avisado_at is null and id <= $2::bigint`, [x.op, x.hasta])).rowCount) continue;
    if (!["pending", "change_proposed", "confirmed"].includes(x.status)) continue; // ya terminó o se canceló: eso tiene su propio aviso
    try { await AVISOS.cliente(x.numero, x.con ? "cita_pasada" : "cita_por_asignar", x.con ? { con: x.con.split(" ")[0]! } : {}, { unaVez: `relevo:${x.op}:${x.hasta}` }); } catch (e) {
      // No salió: se suelta lo reclamado y va en la vuelta siguiente (unaVez no deja que salga dos veces).
      await db().query(`update cita_relevos set avisado_at = null where operation_id = $1::bigint and id <= $2::bigint and avisado_at > now() - interval '10 minutes'`, [x.op, x.hasta]).catch(() => undefined);
      console.error(`[relevos] aviso ${x.numero}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); continue;
    }
    n++;
  }
  return n;
}
