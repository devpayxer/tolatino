import "server-only";
import { db } from "./db";
import { enLugar } from "./encendido-pendiente";
import { enPausa } from "./modulo-pausa";
import { pasarela } from "./pagos/pasarela";
import { viajesEnLinea } from "./viajes-gratis";
import { SERVICIO_VIVO } from "./visible-publico";
import type { PermisoViaje } from "./viaje-permiso";
import { herramientaTrans, kindTrans, salidasDe } from "./transporte";
import { type Bi, type HerrTrans, type KindTrans, type SvcTrans } from "./transporte-comun";

/* La ficha de un negocio de Transporte (4x · fase4-fiestas-transporte.md §4x · neg-trans-listing.js listingAdd L77–97,
   neg-trans-kind.js post). Servicios con su precio cerrado y lo que incluye, la próxima salida con asientos (por asiento), Tu
   herramienta (maletas, asiento de niño, rampa, caja), la licencia verificada y si se reserva en la app: Pro, con el módulo
   encendido y el permiso de CADA servicio vigente (viaje_permiso, 0870; sin él, se llama). El servidor calcula. */
export type TransPublico = {
  negocio: { id: string; nombre: string; direccion: string | null; telefono: string | null; foto: string | null; ciudad: string };
  secciones: { id: string; name: Bi }[]; servicios: (SvcTrans & { permiso: PermisoViaje })[]; kind: KindTrans; h: Omit<HerrTrans, "salidas"> | null;
  lic: { kind: string; titulo: Bi; estado: string | null; revisada: string | null; vence: string | null }[]; licOk: boolean; licEnRevision: boolean; booking: boolean; cobra: boolean; tope: boolean; cotOff: boolean; enLugar: boolean;
  tags: string[]; zone: number | null; sinLocal: boolean; h24: boolean;
};

/* Las formas que se reservan en la app (las de servicio() en lib/viajes.ts). Las demás se piden llamando, tengan o no su permiso al día: la hoja no puede prometer una retención. */
const EN_LA_APP = ["asiento", "priv", "caja", "cotiza"];
export async function transPublico(negocio: string): Promise<TransPublico | null> {
  const b = (await db().query<{ id: string; name: string; address: string | null; phone: string | null; foto: string | null; off: Record<string, unknown> | null; fv: string[];
    cat: string; zone: number | null; casa: boolean; ciudad: string }>(
    `select b.id, b.name, b.address, b.phone, (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as foto,
            b.modules_off as off, b.filter_values as fv, b.category_id as cat, b.service_radius_mi as zone, b.works_from_home as casa, ci.name as ciudad
       from businesses b join cities ci on ci.id = b.city_id where b.id = $1 and b.status = 'active'`, [negocio])).rows[0];
  if (!b || b.cat !== "NEG-TRANS" || (b.off ?? {}).svc) return null;
  const k = await kindTrans(negocio);
  const S = await db().query<{ id: string; name: Bi }>(`select id::text, name from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by sort, item_sections.id`, [negocio]);
  const I = await db().query<Omit<SvcTrans, "prox"> & { permiso: PermisoViaje }>(
    `select i.id::text, i.section_id::text as sec, i.name, ('{"es":"","en":""}'::jsonb || coalesce(i.descr, '{}')) as desc, i.price_cents as cents, i.is_free as gratis, coalesce(i.svc_kind, 'priv') as k,
            coalesce((select array_agg(x::int order by x::int) from jsonb_array_elements_text(coalesce(i.svc_attrs->'sal', '[]'::jsonb)) x), '{}') as sal,
            (i.svc_attrs->>'pax')::int as pax, (i.svc_attrs->>'child')::int as child, i.svc_attrs->'to' as "to", i.svc_attrs->'from' as "from", (i.svc_attrs->>'dmin')::int as dmin,
            (i.svc_attrs->>'wait')::int as wait, coalesce(i.svc_attrs->'inc', '[]'::jsonb) as inc, i.photos[1] as foto, i.svc_attrs->'u' as u, viaje_permiso(i.id) as permiso
       from items i where i.business_id = $1 and ${SERVICIO_VIVO("i")} order by i.sort, i.id`, [negocio]);
  if (!I.rows.length) return null;
  const L = await db().query<TransPublico["lic"][number]>(
    `select l.kind, coalesce(nullif(l.title, '{}'::jsonb), lk.title) as titulo, l.expires_on::text as vence,
            (l.checked_at at time zone ci.timezone)::date::text as revisada, case when exists (select 1 from license_rules r where r.kind = l.kind and r.scope = 'US' and r.status = 'on') then 'US' else coalesce(l.state, ci.state) end as estado
       from licenses l join license_kinds lk on lk.key = l.kind join businesses b on b.id = l.business_id join cities ci on ci.id = b.city_id
      where l.business_id = $1 and l.member_id is null and l.status = 'valid' and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(b.city_id, now())) order by l.sort`, [negocio]);
  const h0 = await herramientaTrans(negocio);
  // La próxima salida con asientos de cada ruta: hoy (las que faltan) o mañana.
  let prox: Record<string, { m: number; hoy: boolean; quedan: number }> = {};
  if (I.rows.some((s) => s.k === "asiento")) {
    const hoy = (await salidasDe(negocio)).filter((x) => x.futura && !x.cancelada);
    const man = (await db().query<{ d: string }>(`select ((now() at time zone ci.timezone)::date + 1)::text as d from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [negocio])).rows[0]!.d;
    const mañana = (await salidasDe(negocio, man)).filter((x) => !x.cancelada);
    prox = {};
    for (const s of I.rows.filter((z) => z.k === "asiento")) {
      const a = hoy.find((x) => x.item === s.id && x.quedan > 0), m = mañana.find((x) => x.item === s.id && x.quedan > 0);
      if (a) prox[s.id] = { m: a.m, hoy: true, quedan: a.quedan }; else if (m) prox[s.id] = { m: m.m, hoy: false, quedan: m.quedan };
    }
  }
  const h24 = (await db().query<{ ok: boolean }>(`select abre_24h($1) as ok`, [negocio])).rows[0]?.ok ?? false;
  const kind = k?.kind ?? "taxi", licOk = I.rows.every((s) => s.permiso === "ok" || s.permiso === "llama");
  const enLinea = await viajesEnLinea(db(), negocio);
  // Sin cuenta de cobro el viaje se paga al negocio (reservarViaje no pide tarjeta): la ficha dice eso, no promete una retención.
  const cobra = !!pasarela.cuentaUsable((await db().query<{ a: string | null }>(`select (select k.cuenta from negocio_cuenta_cobro($1) k where k.cobra) as a`, [negocio])).rows[0]?.a ?? null);
  const usados = new Set(I.rows.map((x) => x.sec)), tags = b.fv ?? [];
  const h = h0 ? (({ salidas: _s, ...r }) => r)(h0) : null;
  return {
    negocio: { id: b.id, nombre: b.name, direccion: b.casa ? null : b.address, telefono: b.phone, foto: b.foto, ciudad: b.ciudad },
    secciones: S.rows.filter((x) => usados.has(x.id)), servicios: I.rows.map((s) => ({ ...s, ...(EN_LA_APP.includes(s.k) ? {} : { permiso: "llama" as const }), prox: prox[s.id] ?? null })), kind, h,
    lic: L.rows, licOk, licEnRevision: I.rows.some((s) => s.permiso === "review"),
    booking: enLinea.ok && I.rows.some((s) => s.permiso === "ok"), cobra, tope: enLinea.por === "tope", cotOff: enPausa(b.off, "cot"), enLugar: enLugar("viajes"), tags, zone: b.zone,
    sinLocal: b.casa || !b.address || ["grua", "courier", "mud", "cdl"].includes(kind), h24,
  };
}
