import { fechaCasa } from "@/lib/zona";
import { AdminNote, AuditLog } from "@tolatino/ui";
import { staff } from "@/lib/admin";
import { qAcceso } from "@/lib/acceso-db";
import { AUDITORIA_DELICADA, rotuloReservado, taparAuditoria } from "@/lib/delicado-equipo";
import { idioma } from "@/lib/idioma";
import { cambioLegible, sinLoEscrito } from "@/lib/auditoria-texto";


/* Fila de auditoría (patrón 2al): quién, qué, antes → después, motivo, cuándo. Solo lectura, siempre. */
type EF = (es: string, en: string) => string;
const hace = (d: Date, E2: EF) => {
  const m = Math.round((Date.now() - d.getTime()) / 60000);
  return m < 1 ? E2("Ahora", "Now") : m < 60 ? E2(`Hace ${m} min`, `${m} min ago`) : m < 1440 ? E2(`Hace ${Math.round(m / 60)} h`, `${Math.round(m / 60)} h ago`) : fechaCasa(d, E2("", "x") !== "x", { day: "numeric", month: "short" });
};

export async function Auditoria({ limite = 50, titulo }: { limite?: number; titulo?: string }) {
  const lang = await idioma();
  const E2: EF = (es, en) => (lang === "en" ? en : es);
  // Seguridad · S-99 · Solo lo de sus ciudades, y el renglón de algo reservado sin su número, sus cambios ni lo escrito.
  const s = await staff(), rot = await rotuloReservado();
  const r = await qAcceso<{ reservado: boolean; id: string; at: Date; action: string; target_kind: string; target_id: string | null; before: unknown; after: unknown; reason: string | null; actor_kind: string; quien: string | null; ini: string | null }>({ equipo: s?.id ?? "" },
    `select ${AUDITORIA_DELICADA("a")} as reservado, a.id, a.at, a.action, a.target_kind, a.target_id, a.before, a.after, a.reason, a.actor_kind,
            nullif(trim(coalesce(u.first_name,'') || ' ' || coalesce(u.last_name,'')), '') as quien,
            upper(left(coalesce(u.first_name,'?'),1) || left(coalesce(u.last_name,''),1)) as ini
       from audit_entries a left join users u on a.actor_kind = 'staff' and u.id = uuid_o_nulo(a.actor_id)
      where a.action not in ('insc.ver_nino', 'cita.ver_nino') and $2::boolean and (cardinality($3::text[]) = 0 or a.city_id is null or a.city_id = any($3::text[]))
      order by a.at desc limit $1`,
    [limite, !!s, s?.cities ?? []],
  );
  return (
    <section className="flex flex-col gap-2.5">
      <span className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-text-muted">{titulo ?? E2("AUDITORÍA", "AUDIT LOG")}</span>
      {r.rows.length === 0 ? (
        <AdminNote tone="info">{E2("Todavía no hay acciones del equipo.", "No team actions yet.")}</AdminNote>
      ) : (
        <div className="rounded-card border border-line bg-white">
          <AuditLog
            rows={r.rows.map((x0) => taparAuditoria(sinLoEscrito(x0.actor_kind, x0), rot)).map((x) => ({
              key: x.id,
              who: x.quien ?? E2("Sistema", "System"),
              initials: x.ini ?? "S",
              action: x.action,
              ...(() => { const c = cambioLegible(x.before, x.after, E2); return { before: c.antes, after: c.despues }; })(),
              why: x.reason ?? undefined,
              when: hace(new Date(x.at), E2),
              section: `${x.target_kind}${x.target_id ? " · " + x.target_id.slice(0, 18) : ""}`,
            }))}
          />
        </div>
      )}
    </section>
  );
}
