import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";
import { libresSalud } from "./citas-salud";
import { topeSolicitudes } from "./citas-tope";
import { db } from "./db";
import { historiaSalud } from "./salud-faltas";
import { puedeEmpezarNuevo } from "./partes-vivas";
import { herramientaSP } from "./salud-pro";
/* S-99 · Su tabla, para que el archivo que pide el equipo no la traiga (datos/exportar.ts). */
export const TABLA_ESPERA = "health_waits";

/* DO-3 · Doctores: la lista de espera de un día lleno (como «Notify me» de Zocdoc y el «Fast Pass» de MyChart).
   · Solo se entra a un día que de verdad está lleno para ese servicio. Una espera por persona, consultorio y día.
   · El aviso sale en orden: tantas personas como horas haya libres, y si nadie la toma en TURNO_MIN, a la siguiente. No aparta la hora: la gana quien la pide primero (el candado de enviarCitaSalud).
   · Mira la agenda de verdad, no un suceso: da igual si la hora se liberó por una cancelación, un cambio o un horario nuevo; y sin hora no hay aviso.
   · Es un dato de salud (tabla con RLS): la ve la persona; el consultorio y el equipo, solo cuántas esperan. El aviso no dice el consultorio, el servicio ni el día. La fila se borra al pasar el día. */
type Bi = { es: string; en: string };
export type EsperaRes = { ok: boolean; on: boolean; entrar?: true; msg?: Bi };
export const ESPERAS_MAX = 5, TURNO_MIN = 20;
const DIAS_VUELTA = 60; // cuántos días de consultorio mira cada vuelta; los que quedan, la siguiente
const SISTEMA = { sistema: "salud-espera" };
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, YMD = /^\d{4}-\d{2}-\d{2}$/;
const no = (es: string, en: string): EsperaRes => ({ ok: false, on: false, msg: { es, en } });

/* Si esa persona puede pedir cita en línea ahí (lo mismo que mira enviarCitaSalud): solo atienden a sus pacientes, o faltó mucho y tiene que llamar. */
async function puedePedir(userId: string, negocio: string): Promise<boolean> {
  const [H, h] = await Promise.all([herramientaSP(negocio, "salud"), historiaSalud(db(), userId, negocio)]);
  return !!H && H.rubro === "salud" && !h.debeLlamar && (H.nuevos || h.paciente);
}
/* Pidió o movió una cita a ese día DESPUÉS de entrar a la lista: ya la tiene. Una de antes no cuenta (puede ser suya y esperar otra para su hijo). */
const CON_CITA = `exists (select 1 from operations o join cities z on z.id = o.city_id where o.user_id = w.user_id and o.business_id = w.business_id and o.kind = 'appointment'
  and o.status in ('pending', 'change_proposed', 'confirmed') and (o.scheduled_at at time zone z.timezone)::date = w.day
  and (o.sent_at > w.asked_at or exists (select 1 from operation_events e where e.operation_id = o.id and e.kind in ('changed', 'change_accepted', 'alt_accepted') and e.at > w.asked_at)))`;
const VIVA = `u.status not in ('deleted_pending', 'deleted', 'merged')`;

export async function esperar(userId: string, negocio: string, svc: string, con: string, ymd: string, on: boolean): Promise<EsperaRes> {
  if (!YMD.test(ymd)) return no("Elige un día.", "Choose a day.");
  if (!on) {
    await qAcceso({ usuario: userId }, `delete from health_waits where user_id = $1 and business_id = $2 and day = $3::date`, [userId, negocio, ymd]);
    return { ok: true, on: false };
  }
  if (!ID.test(svc) || !(con === "any" || UUID.test(con))) return no("Elige un servicio.", "Choose a service.");
  const h = await libresSalud(negocio, svc, con, ymd);
  if (!h) return no("Ese día no hay citas. Elige otro.", "No visits that day. Pick another.");
  if (h.libres) return no("Ese día ya tiene horas. Elígela y pide tu cita.", "That day has times now. Pick one and request your visit.");
  if (!(await puedePedir(userId, negocio))) return no("En este consultorio tu cita se pide por teléfono.", "At this clinic you request your visit by phone.");
  return txAcceso({ usuario: userId }, async (c): Promise<EsperaRes> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('persona:' || $1))`, [userId]);
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from health_waits where user_id = $1 and not (business_id = $2 and day = $3::date)`, [userId, negocio, ymd])).rows[0]!.n;
    if (n >= ESPERAS_MAX) return no(`Puedes esperar hasta ${ESPERAS_MAX} días a la vez. Quita uno en Avisos.`, `You can wait for up to ${ESPERAS_MAX} days at once. Remove one in Notifications.`);
    // Repetirlo no pierde el turno; cambiar de servicio o de persona, o volver a pedirlo después del aviso, va al final de la fila.
    await c.query(`insert into health_waits (user_id, business_id, item_id, member_id, day) values ($1, $2, $3::bigint, $4::uuid, $5::date)
      on conflict (user_id, business_id, day) do update set item_id = excluded.item_id, member_id = excluded.member_id, asked_at = now(), notified_at = null
        where health_waits.notified_at is not null or health_waits.item_id <> excluded.item_id or health_waits.member_id is distinct from excluded.member_id`, [userId, negocio, svc, con === "any" ? null : con, ymd]);
    return { ok: true, on: true };
  });
}

/* Los días que la persona espera en este consultorio, con ese servicio y esa persona. */
export async function esperasAqui(userId: string, negocio: string, svc: string, con: string): Promise<string[]> {
  if (!ID.test(svc) || !(con === "any" || UUID.test(con))) return [];
  return (await qAcceso<{ d: string }>({ usuario: userId }, `select day::text as d from health_waits where user_id = $1 and business_id = $2 and item_id = $3::bigint and member_id is not distinct from $4::uuid and notified_at is null`,
    [userId, negocio, svc, con === "any" ? null : con])).rows.map((x) => x.d);
}

export type EsperaSalud = { id: string; negocio: string | null; ymd: string; avisada: boolean; tarde: boolean; href: string };
/* Mi cuenta › Avisos. Con «Ocultar lo de Doctores», sin el nombre del consultorio. */
export async function misEsperasSalud(userId: string): Promise<EsperaSalud[]> {
  return (await qAcceso<EsperaSalud>({ usuario: userId },
    `select w.id::text, case when u.health_hidden then null else b.name end as negocio, w.day::text as ymd, w.notified_at is not null as avisada, coalesce(w.notified_at < now() - interval '${TURNO_MIN} minutes', false) as tarde,
            '/n/' || w.business_id || '/consulta?s=' || w.item_id || coalesce('&c=' || w.member_id, '') || '&dia=' || w.day as href
       from health_waits w join users u on u.id = w.user_id join businesses b on b.id = w.business_id join cities ci on ci.id = b.city_id
      where w.user_id = $1 and w.day >= (now() at time zone ci.timezone)::date order by w.day, w.id`, [userId])).rows;
}
export async function quitarEspera(userId: string, id: string): Promise<boolean> {
  return ID.test(id) && !!(await qAcceso({ usuario: userId }, `delete from health_waits where id = $1::bigint and user_id = $2`, [id, userId])).rowCount;
}

/* El consultorio: cuántas personas esperan cada día; nunca quiénes ni por qué servicio. */
export async function esperasDelConsultorio(negocio: string): Promise<{ ymd: string; n: number }[]> {
  return (await qAcceso<{ ymd: string; n: number }>(SISTEMA,
    `select w.day::text as ymd, count(*)::int as n from health_waits w join users u on u.id = w.user_id and ${VIVA} join businesses b on b.id = w.business_id join cities ci on ci.id = b.city_id
      where w.business_id = $1 and w.notified_at is null and w.day >= (now() at time zone ci.timezone)::date group by w.day order by w.day`, [negocio])).rows;
}

/* El barrido: borra los días que pasaron y avisa en orden, de 8 AM a 8 PM de la ciudad. */
export async function barrerEsperas(): Promise<number> {
  await qAcceso(SISTEMA, `delete from health_waits w using businesses b, cities ci where b.id = w.business_id and ci.id = b.city_id and w.day < (now() at time zone ci.timezone)::date`);
  await qAcceso(SISTEMA, `delete from health_waits w where ${CON_CITA}`); // ya tiene cita ahí ese día (la pidió por teléfono o movió otra)
  const G = (await qAcceso<{ biz: string; ymd: string }>(SISTEMA,
    `select w.business_id as biz, w.day::text as ymd from health_waits w join businesses b on b.id = w.business_id and b.status = 'active' join cities ci on ci.id = b.city_id
      where extract(hour from now() at time zone ci.timezone) between 8 and 19 group by 1, 2 having bool_or(w.notified_at is null) order by min(coalesce(w.checked_at, w.asked_at - interval '1 year')) filter (where w.notified_at is null), 1, 2 limit ${DIAS_VUELTA}`)).rows;
  let n = 0;
  const { avisar } = await import("./avisos");
  await (await import("./barrido-uno")).cadaUno("saludEspera", G, (g) => `${g.biz}:${g.ymd}`, async (g) => {
    if (!(await puedeEmpezarNuevo({ negocio: g.biz })).ok) return;
    await qAcceso(SISTEMA, `update health_waits set checked_at = now() where business_id = $1 and day = $2::date`, [g.biz, g.ymd]);
    let turno = (await qAcceso<{ n: number }>(SISTEMA, `select count(*)::int as n from health_waits where business_id = $1 and day = $2::date and notified_at > now() - make_interval(mins => $3::int)`, [g.biz, g.ymd, TURNO_MIN])).rows[0]!.n;
    const fila = (await qAcceso<{ id: string; uid: string; svc: string; con: string }>(SISTEMA,
      `select w.id::text, w.user_id::text as uid, w.item_id::text as svc, coalesce(w.member_id::text, 'any') as con from health_waits w join users u on u.id = w.user_id and ${VIVA}
        where w.business_id = $1 and w.day = $2::date and w.notified_at is null order by w.asked_at, w.id`, [g.biz, g.ymd])).rows;
    const visto = new Map<string, number>(); // las horas de cada servicio y persona, una sola vez por vuelta
    for (const w of fila) {
      const k = `${w.svc}:${w.con}`;
      if (!visto.has(k)) visto.set(k, (await libresSalud(g.biz, w.svc, w.con, g.ymd))?.libres ?? 0);
      const libres = visto.get(k)!;
      if (!libres || turno >= libres) continue;
      if (!(await puedePedir(w.uid, g.biz))) continue; // no gasta un turno en quien no puede pedirla en línea
      if (await topeSolicitudes(db(), w.uid, { id: g.biz, name: "" })) continue; // ni en quien ya tiene todas las citas que se pueden pedir
      // Reclama con candado: a la vez, nunca más avisados que horas libres.
      const mia = await txAcceso(SISTEMA, async (c) => {
        await c.query(`select pg_advisory_xact_lock(hashtext('espera:' || $1 || ':' || $2))`, [g.biz, g.ymd]);
        return !!(await c.query(`update health_waits set notified_at = now() where id = $1::bigint and notified_at is null
          and (select count(*) from health_waits z where z.business_id = $2 and z.day = $3::date and z.notified_at > now() - make_interval(mins => $4::int)) < $5::int`, [w.id, g.biz, g.ymd, TURNO_MIN, libres])).rowCount;
      });
      if (!mia) continue;
      if ((await avisar(w.uid, "sal_hora_libre", {}, { href: "/cuenta/avisos" })) === false) await qAcceso(SISTEMA, `update health_waits set notified_at = null where id = $1::bigint`, [w.id]);
      else { n++; turno++; }
    }
  });
  return n;
}
