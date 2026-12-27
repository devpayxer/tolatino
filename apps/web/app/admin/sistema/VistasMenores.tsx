import { AdminNote, AuditLog } from "@tolatino/ui";
import { db } from "@/lib/db";
import { NEGOCIO_DELICADO } from "@/lib/delicado-equipo";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { horaAdmin } from "@/lib/hora-admin";

/* Ni-1 (24 dic) · Quién vio datos de un menor: el detalle de una inscripción o cita en el panel, o un caso de Cuidado en Atender. Lo anota lib/ninos-privado › leerNino antes de
   enseñarlos. Dice quién, de qué negocio y qué número; nunca nada del niño. Solo lectura. */
export async function VistasMenores() {
  const en = (await idioma()) === "en", E2 = (a: string, b: string) => dosIdiomas(!en, a, b);
  // Las mismas vistas de una persona el mismo día van en una fila con cuántas fueron (el panel se refresca solo mientras el detalle está abierto); en la auditoría queda cada una.
  const r = await db().query<{ id: string; at: Date; n: number; action: string; target: string | null; reason: string | null; quien: string | null; ini: string | null; negocio: string | null }>(
    `with v as (select a.*, coalesce((select zona_ciudad(o.city_id) from operations o where a.target_kind = 'operation' and o.number = a.target_id), 'America/New_York') as zona
                    from audit_entries a where a.action in ('nino.ver', 'insc.ver_nino', 'cita.ver_nino') order by a.id desc limit 1000),
          g as (select max(id) as id, max(at) as at, count(*)::int as n, action, target_kind, target_id, actor_id, reason from v group by action, target_kind, target_id, actor_id, reason, (at at time zone zona)::date order by 1 desc limit 30)
     select g.id::text, g.at, g.n, g.action, case when g.action = 'nino.ver' or not ${NEGOCIO_DELICADO("o.business_id")} then g.target_id end as target, g.reason, nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as quien,
            upper(left(coalesce(u.first_name, '?'), 1) || left(coalesce(u.last_name, ''), 1)) as ini, b.name as negocio
       from g left join users u on u.id = uuid_o_nulo(g.actor_id)
       left join operations o on g.target_kind = 'operation' and o.number = g.target_id left join businesses b on b.id = o.business_id
      order by g.id desc`);
  const que: Record<string, string> = { "nino.ver": E2("Abrió los datos en un caso de Cuidado", "Opened the data in a Child care case"), "insc.ver_nino": E2("Vio los datos en una inscripción", "Saw the data in an enrollment"), "cita.ver_nino": E2("Vio los datos en una cita", "Saw the data in an appointment") };
  return (
    <section data-pieza="vistas-menores" className="flex flex-col gap-2.5">
      <span className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-text-muted">{E2("QUIÉN VIO DATOS DE UN MENOR", "WHO SAW A MINOR’S DATA")}</span>
      {r.rows.length === 0 ? <AdminNote tone="info">{E2("Nadie los ha abierto todavía.", "No one has opened any yet.")}</AdminNote> : (
        <div className="rounded-card border border-line bg-white">
          <AuditLog rows={r.rows.map((x) => ({
            key: x.id, who: x.quien ?? E2("Cuenta borrada", "Deleted account"), initials: x.ini ?? "?", action: `${que[x.action] ?? x.action}${x.n > 1 ? E2(` · ${x.n} veces ese día`, ` · ${x.n} times that day`) : ""}`, why: x.reason ?? undefined,
            when: horaAdmin(x.at, en),
            section: x.action === "nino.ver" ? E2(`Equipo de To’Latino · caso ${x.target}`, `To’Latino team · case ${x.target}`) : `${x.negocio ?? E2("Negocio", "Business")} · ${x.target ?? E2("Reservado", "Private")}`,
          }))} />
        </div>
      )}
    </section>
  );
}
