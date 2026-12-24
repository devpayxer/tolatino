import "server-only";
import { tapar } from "./compa/tapar";
import { tx } from "./db";
import { efectoSancion, limiteDia, noPuede } from "./moderacion";
import type { ResRep } from "./reportar-contenido";
import { LLAVE_REP, MOTIVOS_GRAVES, esMotivoNeg, type CosaRep } from "./reportar-negocio-comun";
import { ANUNCIO_OK, CONTROL_OK, MAYORES_OK } from "./visible-publico";

/* 23 dic (carril Confianza, pieza 1; 1223) · Reportar un NEGOCIO o una PROPIEDAD desde su página: solo lo que se ve en público, lo suyo no (ni lo de su otra
   cuenta ni donde trabaja), una vez por persona y cosa, y UN caso por cosa en Colas › Negocios reportados. Nada se oculta solo, por muchos reportes que junte.
   Si su reporte ya se cerró, uno nuevo lo reabre (y abre otro caso). El tope: el contador compartido de los reportes del día (limiteDia, con su candado por
   persona, así dos a la vez no se pasan) y los 10 en 24 h de arriba. Reportar y decidir (decidirRepNeg) toman el mismo candado por cosa: un reporte entra en
   el caso abierto o, si se acaba de cerrar, abre otro; nunca queda uno abierto sin caso. Guardián reporteDeNegocio. */
const MUCHO = { es: "Ya reportaste mucho hoy. Gracias: el equipo lo revisa.", en: "You reported a lot today. Thanks: the team reviews it." };
const REABRE = `status = 'open', reason = excluded.reason, note = excluded.note, priority = excluded.priority, business_id = excluded.business_id, city_id = excluded.city_id,
       decided_by = null, decided_at = null, created_at = now() where content_reports.status <> 'open'`;
export async function reportarNegocio(userId: string, kind: CosaRep, id: string, motivo: string, nota: string): Promise<ResRep> {
  const noEsta: ResRep = { ok: false, msg: { es: "Eso ya no está en la página.", en: "That is no longer on the page." } };
  if (kind === "business" ? !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length > 80 : !/^[1-9]\d{0,17}$/.test(id)) return noEsta;
  if (!esMotivoNeg(kind, motivo)) return { ok: false, msg: { es: "Elige un motivo.", en: "Pick a reason." } };
  const n = tapar(String(nota ?? "").replace(/[\u0000-\u001F\u007F]+/g, " ").replace(/\s+/g, " ").trim()).texto.slice(0, 300), grave = MOTIVOS_GRAVES.includes(motivo);
  return tx(async (c): Promise<ResRep> => {
    const e = await efectoSancion(c, userId);
    if (!e.reportar) return noPuede(e, { es: "reportar", en: "report" });
    const lim = await limiteDia(c, userId, "reportes");
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [LLAVE_REP(kind, id)]);
    type T = { id: string; biz: string; city: string };
    // Una propiedad, lo mismo que la ficha (lib/inmuebles-publico.ts): disponible o apartada, a la venta y sin ocultar, de un negocio que se ve.
    const t = (kind === "business"
      ? await c.query<T>(`select b.id, b.id as biz, b.city_id as city from businesses b join business_stats_cache s on s.business_id = b.id where b.id = $1 and b.status = 'active'`, [id])
      : await c.query<T>(`select i.id::text, b.id as biz, b.city_id as city from property_listings pl join items i on i.id = pl.item_id join businesses b on b.id = pl.business_id
          where pl.item_id = $1::bigint and b.status = 'active' and b.category_id = 'NEG-INMUEBLE' and pl.status in ('available', 'pending') and i.removed_at is null and i.status = 'live' and i.sell and ${MAYORES_OK("pl")} and ${CONTROL_OK("i")} and ${ANUNCIO_OK("pl", "inm")}`, [id])).rows[0];
    if (!t) return noEsta;
    const x = (await c.query<{ suyo: boolean; ya: boolean; hoy: number }>(
      `select es_su_negocio($1::uuid, array[$2::text]) or exists (select 1 from business_members m where m.business_id = $2 and m.status = 'active' and m.user_id = any ((select sus_cuentas(cuenta_que_queda($1::uuid)))::uuid[])) as suyo,
              exists (select 1 from content_reports r where r.target_kind = $3 and r.target_id = $4 and r.status = 'open' and r.reporter_user_id = any ((select sus_cuentas(cuenta_que_queda($1::uuid)))::uuid[])) as ya,
              (select count(*)::int from content_reports where reporter_user_id = $1 and created_at > now() - interval '24 hours' and not by_system) as hoy`, [userId, t.biz, kind, t.id])).rows[0]!;
    if (x.suyo) return { ok: false, msg: { es: "Es tu negocio, o trabajas ahí (con esta cuenta u otra tuya): lo tuyo no se reporta. Cámbialo desde tu panel.", en: "It’s your business, or you work there (with this account or another of yours): you can’t report your own. Change it from your dashboard." } };
    if (x.ya) return { ok: true, ya: true };
    if (!lim.ok) return lim;
    if (x.hoy >= 10) return { ok: false, msg: MUCHO };
    const v = [t.id, t.biz, t.city, userId, motivo, n, grave ? 1 : 0];
    const g = kind === "business"
      ? await c.query(`insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, reason, note, priority) values ('business', $1, $2, $3, $4, $5, nullif($6, ''), $7)
          on conflict (target_kind, target_id, reporter_user_id) do update set ${REABRE}`, v)
      : await c.query(`insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, reason, note, priority) values ('property', $1, $2, $3, $4, $5, nullif($6, ''), $7)
          on conflict (target_kind, target_id, reporter_user_id) do update set ${REABRE}`, v);
    if (!g.rowCount) return { ok: true, ya: true };
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('repNeg', $1, $2, $3, $4, $5)
                   on conflict (queue, subject_kind, subject_id) where status = 'open' do update set priority = case when excluded.priority = 'alta' then 'alta' else queue_items.priority end`,
      [kind, t.id, t.biz, t.city, grave ? "alta" : "normal"]);
    return { ok: true, ya: false };
  });
}
