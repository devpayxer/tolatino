import "server-only";
/* 24 dic (Hogar H-3) · La guardia: el aviso de «No me siento seguro» suena en el teléfono de una persona del equipo y no se queda esperando en la cola.
   · Primera llamada en el momento; si nadie TOMA el caso en seguridad_guardia_min, suena a la siguiente. Agotada la guardia (o sin nadie de guardia), a todo el equipo que puede atender, cada vez; pasadas RONDAS, cada hora hasta las 24 horas del aviso.
   · Abrirlo no lo calla: solo tomarlo, porque quien lo toma se hace cargo. Si lo suelta o lo pasa a otra área sin dueño, vuelve a sonar.
   · A quién (y a quién nunca: quien lo abrió y la otra parte de la visita): guardia_llama, 0848. El aviso no lleva nombres ni direcciones: puede verse con el teléfono bloqueado.
   · Es crítico: sale de noche, con SMS además del push. La llamada se anota antes de avisar; si el proceso se corta en medio, el barrido repite el aviso que falte (unaVez).
   Comparado: PagerDuty y Opsgenie (turno, tiempo de espera, siguiente persona, y solo lo calla quien se hace cargo). Prueba: pruebas/e2e/hogar-guardia.cjs. */
import { auditar, type Staff } from "./admin";
import { qAcceso, txAcceso } from "./acceso-db";
import { avisar } from "./avisos";
import { Fallos } from "./barrido-uno";
import { cfgSql } from "./config";

const S = { sistema: "barrido" } as const;
export const RONDAS = 24;
const SIN_TOMAR = `c.topic = 'seguridad' and soporte_toca_equipo(c.status) and c.assigned_staff_id is null and c.created_at > now() - interval '24 hours'
   and exists (select 1 from operations o where o.id = c.operation_id and o.kind = 'appointment' and o.details->>'rubro' = 'hogar')`;
const ULTIMA = `(select max(s.created_at) from safety_pages s where s.support_case_id = c.id)`;

/* Las rondas que tocan ahora. numero = solo ese caso (el toque de la persona). */
export async function llamarGuardia(numero: string | null = null): Promise<number> {
  const B = new Fallos("guardia");
  const C = (await qAcceso<{ num: string; hay: boolean }>(S,
    `with t as (select c.id, c.number, c.city_id, guardia_llama(c.id) as staff, coalesce((select max(s.round) from safety_pages s where s.support_case_id = c.id), 0) + 1 as ronda
                  from support_cases c where ${SIN_TOMAR} and ($1::text is null or c.number = $1)
                   and coalesce(${ULTIMA} <= now() - case when (select count(*) from safety_pages s where s.support_case_id = c.id) < ${RONDAS} then make_interval(mins => ${cfgSql("seguridad_guardia_min")}) else interval '1 hour' end, true)),
          p as (insert into safety_pages (support_case_id, city_id, round, staff_ids) select t.id, t.city_id, t.ronda, t.staff from t where t.staff is not null and t.ronda <= 100
                on conflict (support_case_id, round) do nothing returning 1)
     select t.number as num, t.staff is not null as hay from t, (select count(*) from p) n`, [numero])).rows;
  const L = (await qAcceso<{ caso: string; num: string; ronda: number; uid: string; ciudad: string }>(S,
    `select c.id::text as caso, c.number as num, s.round::int as ronda, u.id::text as uid, ci.name as ciudad
       from safety_pages s join support_cases c on c.id = s.support_case_id join cities ci on ci.id = c.city_id cross join lateral unnest(s.staff_ids) u(id)
      where s.created_at > now() - interval '30 minutes' and ${SIN_TOMAR} and ($1::text is null or c.number = $1)
        and s.round = (select max(z.round) from safety_pages z where z.support_case_id = c.id)
        and not exists (select 1 from notif_once n where n.key = 'guardia:' || c.id || ':' || s.round || ':' || u.id) order by c.id limit 200`, [numero])).rows;
  let n = 0;
  await B.cada(L, (x) => `caso ${x.num}`, async (x) => {
    const quedo = await avisar(x.uid, "sop_seguridad", { num: x.num, ciudad: x.ciudad }, { href: `/admin/soporte?caso=${x.num}`, ref: ["support", x.num], unaVez: `guardia:${x.caso}:${x.ronda}` });
    if (quedo === false) throw new Error("el aviso no quedó (se reintenta en la siguiente corrida)");
    n++;
  });
  await B.cada(C.filter((x) => !x.hay), (x) => `caso ${x.num}`, async () => { throw new Error("nadie del equipo puede atender un aviso de seguridad en esa ciudad"); });
  B.fin();
  return n;
}

export type Guardia = { yo: boolean; quienes: string[] };
/* Quién está de guardia en lo que ve esta persona del equipo. */
export async function guardiaDe(s: Staff): Promise<Guardia> {
  const L = (await qAcceso<{ id: string; n: string }>({ equipo: s.id },
    `select m.user_id::text as id, u.first_name as n from staff_duty d join staff_members m on m.user_id = d.user_id and m.status = 'active' join users u on u.id = m.user_id
      where d.ended_at is null and exists (select 1 from role_permissions p where p.role = m.role and p.section = 'sop' and p.action = 'editar' and p.allowed)
        and (cardinality(m.cities) = 0 or cardinality($1::text[]) = 0 or m.cities && $1::text[]) order by d.started_at, d.id`, [s.cities])).rows;
  return { yo: L.some((x) => x.id === s.id), quienes: L.map((x) => x.n) };
}
/* Entrar o salir de la guardia: cada quien la suya. Dos toques = un cambio. */
export async function ponerGuardia(s: Staff, on: boolean): Promise<boolean> {
  if (!s.puede("sop", "editar")) return false;
  await txAcceso({ equipo: s.id }, async (c) => {
    const r = on ? await c.query(`insert into staff_duty (user_id) values ($1::uuid) on conflict (user_id) where ended_at is null do nothing`, [s.id])
      : await c.query(`update staff_duty set ended_at = now() where user_id = $1::uuid and ended_at is null`, [s.id]);
    if (r.rowCount) await auditar(c, { actor: s.id, action: "soporte.guardia", targetKind: "staff", targetId: s.id, before: { guardia: on ? "no" : "sí" }, after: { guardia: on ? "sí" : "no" } });
  });
  return true;
}
