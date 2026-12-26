import "server-only";
import { alguienRecibe } from "./recibe-citas";
import { db } from "./db";
import { formaAbierta } from "./formas-lugar";
import { tomanSP } from "./citas-salud";
import { GOV_APARTE_SQL, UNA_VEZ_SQL } from "./pro-camino";
import { SERVICIO_VIVO } from "./visible-publico";
import { herramientaSP } from "./salud-pro";
import type { GrupoPro } from "./pro-opciones";
import type { HerrPro } from "./salud-pro-comun";

/* La ficha de un profesional (4k · fase4-salud-pro.md §4k): servicios con el TOTAL (honorario + gobierno por separado), la
   licencia de la oficina y la de cada persona (solo verificadas), lo que no puede hacer y cómo trabaja (legal o no). */
type Bi = { es: string; en: string };
export type SvcPro = { una: boolean; id: string; sec: string | null; name: Bi; desc: Bi; cents: number; gratis: boolean; dur: number; k: string; gov: number; gx: boolean; mes: boolean; hrs: string | null; unit: string | null; u: Bi | null; rem: boolean; cred: boolean; no: Bi[]; opts: GrupoPro[]; foto: string | null; who: string[]; toma: string[] };
export type ProfPro = { id: string; nombre: string; foto: string | null; langs: string[]; lic: Bi | null };
export type ProPublico = {
  negocio: { id: string; nombre: string; direccion: string | null; alConfirmar: boolean; telefono: string | null; foto: string | null };
  secciones: { id: string; name: Bi }[]; servicios: SvcPro[]; gente: ProfPro[]; h: HerrPro;
  lic: { titulo: Bi; puede: Bi } | null; licRev: boolean; cant: Bi | null; langs: string[]; booking: boolean; video: boolean; auto: boolean; // auto: confirma al instante (no hay plazo que decir)
  /* Nadie recibe citas (lib/recibe-citas.ts): no se ofrece reservar, se ofrece llamar. */
  sinNadie: boolean;
};

export async function proPublico(negocio: string): Promise<ProPublico | null> {
  const b = (await db().query<{ id: string; name: string; address: string | null; alConfirmar: boolean; phone: string | null; foto: string | null; mods: string[]; off: Record<string, unknown> | null; cat: string; attrs: Record<string, unknown>; langs: string[]; auto: boolean }>(
    `select b.id, b.name, case when b.works_from_home then null else b.address end as address, (b.works_from_home and b.address is not null) as "alConfirmar", b.phone, (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as foto,
            b.modules_on as mods, b.modules_off as off, b.category_id as cat, b.category_attrs as attrs, b.languages as langs, coalesce((select p.auto_approve from booking_policies p where p.business_id = b.id), false) as auto
       from businesses b where b.id = $1 and b.status = 'active'`, [negocio])).rows[0];
  if (!b || b.cat !== "NEG-PRO" || (b.off ?? {}).svc) return null;
  const [S, I, G, L, H, R, toman] = await Promise.all([
    db().query<{ id: string; name: Bi }>(`select id::text, name from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by sort, item_sections.id`, [negocio]),
    db().query<SvcPro>(
      `select ${UNA_VEZ_SQL("i")} as una, i.id::text, i.section_id::text as sec, i.name, ('{"es":"","en":""}'::jsonb || coalesce(i.descr, '{}')) as desc, i.price_cents as cents, i.is_free as gratis, coalesce(i.duration_min, 30) as dur,
              coalesce(i.svc_kind, 'cons') as k, coalesce((i.svc_attrs->>'gov')::int, 0) as gov, ${GOV_APARTE_SQL("i")} as gx, coalesce((i.svc_attrs->>'mes')::boolean, false) as mes, i.svc_attrs->>'hrs' as hrs,
              i.svc_attrs->>'unit' as unit, i.svc_attrs->'u' as u, coalesce((i.svc_attrs->>'rem')::boolean, false) as rem, coalesce((i.svc_attrs->>'cred')::boolean, false) as cred,
              coalesce(i.svc_attrs->'no', '[]'::jsonb) as no, coalesce(i.svc_opts, '[]'::jsonb) as opts, i.photos[1] as foto,
              coalesce((select array_agg(s.member_id::text) from staff_services s where s.item_id = i.id), '{}') as who
         from items i where i.business_id = $1 and ${SERVICIO_VIVO("i")} order by i.sort, i.id`, [negocio]),
    db().query<ProfPro>(
      `select m.id::text, m.display_name as nombre, m.photo_url as foto, m.languages as langs,
              (select coalesce(nullif(l.title, '{}'::jsonb), k.title) from licenses l join license_kinds k on k.key = l.kind where l.member_id = m.id and l.status = 'valid' and licencia_vale(l.id) order by l.sort limit 1) as lic
         from business_members m where m.business_id = $1 and m.status = 'active' and m.show_on_page and m.hidden_by_admin is null and m.takes_bookings order by m.sort, m.id`, [negocio]),
    db().query<{ titulo: Bi; puede: Bi }>(
      `select coalesce(nullif(l.title, '{}'::jsonb), k.title) as titulo, k.can as puede from licenses l join license_kinds k on k.key = l.kind left join business_members m on m.id = l.member_id
        where l.business_id = $1 and (l.member_id is null or m.status = 'active') and l.status = 'valid' and licencia_vale(l.id) order by l.member_id is not null, l.sort limit 1`, [negocio]),
    herramientaSP(negocio, "pro"),
    db().query(`select 1 from licenses l left join business_members m on m.id = l.member_id where l.business_id = $1 and l.status = 'review' and (l.member_id is null or m.status = 'active') limit 1`, [negocio]),
    tomanSP(negocio, "NEG-PRO"),
  ]);
  if (!H || H.rubro !== "pro" || !I.rows.length) return null;
  // PR-2a · Se ofrece pedir solo lo que alguien puede tomar, con la regla del motor (quienToma); lo demás dice «Llama».
  const servicios = I.rows.map((s) => ({ ...s, toma: s.k === "walk" || !toman ? [] : toman(s.id, s.who) })), hay = new Set(servicios.flatMap((s) => s.toma));
  const usados = new Set(I.rows.map((s) => s.sec)), recibe = await alguienRecibe(db(), negocio);
  const cant = Array.isArray(b.attrs?.cant) ? { es: String((b.attrs.cant as string[])[0] ?? ""), en: String((b.attrs.cant as string[])[1] ?? (b.attrs.cant as string[])[0] ?? "") } : null;
  return {
    negocio: { id: b.id, nombre: b.name, direccion: b.address, alConfirmar: b.alConfirmar, telefono: b.phone, foto: b.foto },
    secciones: S.rows.filter((s) => usados.has(s.id)), servicios, gente: G.rows.filter((p) => (p.lic || !H.legal) && (!hay.size || hay.has(p.id))), h: H,
    lic: L.rows[0] ?? null, cant: cant && cant.es ? cant : null, langs: b.langs ?? ["es"],
    // 4l: la consulta se pide en línea (/n/{id}/tramite) cuando la oficina toma citas y alguien puede tomar algo.
    booking: hay.size > 0 && recibe, sinNadie: !recibe, licRev: (R.rowCount ?? 0) > 0, auto: b.auto,
    video: !I.rows.some((s) => s.rem) || (await formaAbierta("cita_video", negocio)), // DI (0787) · «Por video», solo donde está abierto
  };
}
