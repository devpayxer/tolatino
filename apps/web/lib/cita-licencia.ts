import "server-only";
/* 24 dic (Hogar H-3) · La licencia que vence cuando ya hay visitas confirmadas de un servicio que la pide.
   · Marca la cita (details.lic_vencida = la hora en que se marcó) y avisa al cliente una vez. Con la marca, cancelar no cuesta y el depósito vuelve entero: esa regla vive en lib/citas-salidas.ts.
   · Si el negocio renueva y el equipo la da por buena, la marca se quita; mientras está en revisión no cambia nada (a los 3 días sin que valga, cuenta como no al día). Al quitarla queda details.lic_renovada y se le avisa que la cita sigue igual.
   · Solo visitas del hogar confirmadas y sin empezar: con el profesional ya en la casa no se marca (eso va por Ayuda). Aquí no se cancela ni se mueve dinero.
   · Marcar y avisar van aparte: si el proceso se corta entre los dos, el aviso sale en la siguiente vuelta (notif_once dice lo que ya salió).
   Quién decide si dejó de valer: la base (licencia_para, 0849; mira el permiso entero, esto solo reduce a quién se le pregunta). Prueba: pruebas/e2e/hogar-licencia-vence.cjs. */
import { avisar } from "./avisos";
import { Fallos } from "./barrido-uno";
import type { Bi } from "./confianza-comun";
import { qAcceso } from "./acceso-db";
import { fechaEn } from "./zona";

const SIN_EMPEZAR = `o.status = 'confirmed' and coalesce(o.status_detail, '') in ('', 'road') and o.details->>'rubro' = 'hogar'`;
const ITEM = `entero_o_nulo(o.details->>'svcId')`;
// Corre cada minuto: se parte de los pocos negocios del hogar con una licencia vencida, y de ahí a sus citas (operations_cita_idx). Lo ya marcado tiene su índice (0847).
const DE = `(select distinct l.business_id from licenses l join businesses b on b.id = l.business_id and b.category_id = 'NEG-HOGAR' where l.member_id is null and (l.status = 'expired' or (l.status = 'valid' and coalesce(l.expires_on, l.sin_fecha_hasta) <= (now() at time zone 'UTC')::date and not licencia_vale(l.id)) or (l.verified_at is not null and l.status in ('revoked', 'not_found', 'withdrawn', 'review')))) n join operations o on o.business_id = n.business_id`;
const MARCADA = `(o.details ? 'lic_vencida' or o.details ? 'lic_renovada')`;
const dia = (ymd: string): Bi => { const d = `${ymd}T12:00:00Z`, F = { day: "numeric", month: "long" } as const; return { es: fechaEn(d, true, "UTC", F), en: fechaEn(d, false, "UTC", F) }; };
type Aviso = { op: string; num: string; uid: string; negocio: string; svc: Bi; dia: string; tpl: "cita_lic_vencida" | "cita_lic_renovada"; marca: string };

export async function barrerCitasLicencia(): Promise<{ marcadas: number; quitadas: number; avisadas: number }> {
  const S = { sistema: "barrido" } as const;
  const marcadas = (await qAcceso(S,
    `update operations x set details = (x.details - 'lic_renovada') || jsonb_build_object('lic_vencida', to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), updated_at = now()
       from (select o.id from ${DE} where o.kind = 'appointment' and ${SIN_EMPEZAR} and not o.details ? 'lic_vencida' and o.scheduled_at > now()
                and licencia_para(o.business_id, ${ITEM}) = 'vencida' order by o.id limit 500 for update of o skip locked) s
      where x.id = s.id and x.kind = 'appointment'`)).rowCount ?? 0;
  const quitadas = (await qAcceso(S,
    `update operations x set details = (x.details - 'lic_vencida') || jsonb_build_object('lic_renovada', to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), updated_at = now()
       from (select o.id from operations o where o.kind = 'appointment' and ${SIN_EMPEZAR} and ${MARCADA} and o.details ? 'lic_vencida' and o.scheduled_at > now() and licencia_para(o.business_id, ${ITEM}) = 'vale' order by o.id limit 500 for update of o skip locked) s
      where x.id = s.id and x.kind = 'appointment'`)).rowCount ?? 0;
  const L = (await qAcceso<Aviso>(S,
    `with c as (select o.id, o.number, o.user_id, o.city_id, o.scheduled_at, b.name, o.details->'svc' as svc, case when o.details ? 'lic_vencida' then 'cita_lic_vencida' else 'cita_lic_renovada' end as tpl,
                       coalesce(o.details->>'lic_vencida', o.details->>'lic_renovada') as marca
                  from operations o join businesses b on b.id = o.business_id where o.kind = 'appointment' and ${SIN_EMPEZAR} and ${MARCADA} and o.scheduled_at > now())
     select c.id::text as op, c.number as num, c.user_id::text as uid, c.name as negocio, c.svc, (c.scheduled_at at time zone zona_ciudad(c.city_id))::date::text as dia, c.tpl, c.marca
       from c where not exists (select 1 from notif_once n where n.key = c.tpl || ':' || c.id || ':' || c.marca || ':' || c.user_id) order by c.id limit 300`)).rows;
  const B = new Fallos("citasLicencia");
  let avisadas = 0;
  await B.cada(L, (a) => `cita ${a.num}`, async (a) => {
    const quedo = await avisar(a.uid, a.tpl, { negocio: a.negocio, svc: a.svc, dia: dia(a.dia) }, { href: `/cita/${a.num}`, ref: ["operation", a.op], unaVez: `${a.tpl}:${a.op}:${a.marca}` });
    if (quedo === false) throw new Error("el aviso no quedó (se reintenta en la siguiente corrida)");
    avisadas++;
  });
  B.fin();
  return { marcadas, quitadas, avisadas };
}
