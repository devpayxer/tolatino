import "server-only";
import { cargosQuitadosSql } from "./reparto-comun";
import { CITA_APROBADO, CITA_DESDE, CITA_HASTA } from "./cita-precio";
import { precioCitaL } from "./oficios-texto";
import type { Staff } from "./admin";
import { db } from "./db";
import { ABIERTO, OPERACION_DELICADA, rotuloReservado } from "./delicado-equipo";
import { gruposNav } from "./admin-nav";
import { telCompleto, telTapado } from "./nombre-equipo";
import { uuidONulo } from "./llave-sql";

/* 9n-3 · El buscador global del Super Admin (⌘K): negocio, usuario, # de operación y sección, en una sola caja. Cada grupo solo se busca si la persona
   tiene `ver` en su sección, y todo va acotado a las ciudades de su vista (`s.cities`: las de su rol o la que eligió). Máximo 6 por grupo. */
export type Hallazgo = { t: string; s: string; href: string; icon: string };
export type Resultados = { q: string; negocios: Hallazgo[]; usuarios: Hallazgo[]; operaciones: Hallazgo[]; secciones: Hallazgo[] };
const MAX = 6;

export async function buscarTodo(s: Staff, entrada: string): Promise<Resultados> {
  const q = entrada.trim().slice(0, 80);
  const vacio: Resultados = { q, negocios: [], usuarios: [], operaciones: [], secciones: [] };
  if (q.length < 2) return vacio;
  const dig = q.replace(/\D/g, ""), rot = await rotuloReservado();
  const [neg, usr, ops, grupos] = await Promise.all([
    s.puede("neg", "ver")
      ? db().query<{ id: string; name: string; cat: string; ciudad: string }>(
          `select b.id, b.name, c.name->>'es' as cat, ci.name as ciudad
             from businesses b join categories c on c.id = b.category_id join cities ci on ci.id = b.city_id
            where b.status <> 'merged' and (cardinality($2::text[]) = 0 or b.city_id = any($2::text[]))
              and (lower(b.name) like '%' || lower($1) || '%' or b.id like '%' || lower($1) || '%' or ($3 <> '' and length($3) >= 4 and coalesce(b.phone, '') like '%' || $3 || '%'))
            order by (lower(b.name) like lower($1) || '%') desc, b.name limit ${MAX}`, [q, s.cities, dig])
      : null,
    s.puede("usr", "ver")
      ? db().query<{ id: string; nombre: string | null; phone: string; ciudad: string | null }>(
          `select u.id, nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as nombre, ${telTapado("u")} as phone, ci.name as ciudad
             from users u left join cities ci on ci.id = u.home_city_id
            where (cardinality($2::text[]) = 0 or u.home_city_id = any($2::text[]))
              and (lower(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')) like '%' || lower($1) || '%' or lower(coalesce(u.nick, '')) like '%' || lower($1) || '%'
                   or ($3 <> '' and u.phone = $3) or lower(coalesce(u.email::text, '')) like '%' || lower($1) || '%' or u.id = $4::uuid)
            order by u.last_seen_at desc nulls last limit ${MAX}`, [q, s.cities, telCompleto(q), uuidONulo(q)])
      : null,
    s.puede("tx", "ver") && /^[A-Za-z]{0,3}-?[0-9A-Za-z]{2,}$/.test(q)
      ? db().query<{ number: string; kind: string; total: number | null; quitados: number; aprobado: number | null; desde: boolean; hasta: number | null; bname: string | null; tapada: boolean }>(
          `select ${OPERACION_DELICADA("o")} and not ${ABIERTO("operation", "$3", "o.id::text")} as tapada, o.number, o.kind, case when o.details->>'rubro' = 'salud' or b.category_id = 'NEG-SALUD' then null when o.kind = 'enrollment' then coalesce(o.deposit_cents, 0) else case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end end as total, ${cargosQuitadosSql("o")} as quitados, ${CITA_APROBADO("o")} as aprobado, ${CITA_DESDE("o")} as desde, ${CITA_HASTA("o")} as hasta, b.name as bname from operations o left join businesses b on b.id = o.business_id
            where o.kind in ('order', 'market_order', 'hold', 'appointment', 'party', 'private_event', 'table', 'night', 'trip', 'enrollment', 'visit', 'tickets', 'rental', 'plan') and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[])) and upper(o.number) like upper($1) || '%' order by o.sent_at desc limit ${MAX}`, [q, s.cities, s.id]).then((r) => ({ rows: r.rows.map((x) => (x.tapada ? { ...x, bname: rot, total: null, aprobado: null, desde: false, hasta: null } : x)) })) // S-99
      : null,
    gruposNav((k) => s.puede(k, "ver")),
  ]);
  if ((neg || usr) && !neg?.rows.length && !usr?.rows.length) await (await import("./admin-busqueda-rastro")).rastroSinResultado(s, { tel: dig, texto: q }, "buscador", { alEscribir: true }); // S-45
  const ql = q.toLowerCase();
  return {
    q,
    negocios: (neg?.rows ?? []).map((x) => ({ t: x.name, s: `${x.cat} · ${x.ciudad}`, href: `/admin/negocios/${x.id}`, icon: "store" })),
    usuarios: (usr?.rows ?? []).map((x) => ({ t: x.nombre ?? "(sin nombre todavía)", s: `${x.phone}${x.ciudad ? ` · ${x.ciudad}` : ""}`, href: `/admin/usuarios/${x.id}`, icon: "users" })),
    operaciones: (ops?.rows ?? []).map((x) => ({ ...x, total: x.total == null ? null : x.total - x.quitados })).map((x) => ({ t: `#${x.number}`, s: `${x.bname ?? "Sin negocio"}${x.total == null ? "" : x.kind === "enrollment" ? (x.total ? ` · matrícula $${(x.total / 100).toFixed(2)}` : "") : x.desde ? ` · ${precioCitaL(x.total, x, true)}` : ` · $${((x.aprobado ?? x.total) / 100).toFixed(2)}`}`, href: `/admin/transacciones?q=${encodeURIComponent(x.number)}`, icon: "bag" })), /* dinero fijo: super admin */
    secciones: grupos.flatMap((g) => g.items).filter((i) => i.href && i.label.toLowerCase().includes(ql)).slice(0, MAX).map((i) => ({ t: i.label, s: "Sección", href: i.href!, icon: i.icon })),
  };
}

