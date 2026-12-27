import "server-only";
import { filaPublica } from "./salud-fila";
import type { FilaPublica } from "./salud-fila-comun";
import { tipoSalud, type TipoSalud } from "./salud-tipo";
import { alguienRecibe } from "./recibe-citas";
import { db } from "./db";
import { CONTROL_OK, SERVICIO_VIVO, FILTROS_A_LA_VISTA } from "./visible-publico";
import { misSeguros, type Seguro } from "./mis-seguros";
import { traeValido, type CatSeguro, type Clinica, fasesDe, type Fase } from "./salud-compat";
import { herramientaSP } from "./salud-pro";
import { historiaSalud } from "./salud-faltas";
import type { HerrSalud } from "./salud-pro-comun";

/* La ficha de un consultorio (4i · fase4-salud-pro.md §4i): servicios con su forma de cobrar, quién atiende (solo con
   licencia VERIFICADA), los seguros que acepta, el precio sin seguro, la espera sin cita y «Tu seguro» de la persona.
   Lo calcula el servidor; el cliente solo muestra (la compatibilidad se recalcula al pedir la cita). */
type Bi = { es: string; en: string };
export type SvcPub = { id: string; sec: string | null; name: Bi; desc: Bi; cents: number; gratis: boolean; dur: number; k: string; esc: boolean; ses: number | null; seg: string[]; rem: boolean; no: Bi[]; trae: string[]; fases: Fase[]; foto: string | null; who: string[]; mascota?: boolean };
export type ProfPub = { id: string; nombre: string; rol: Bi | null; foto: string | null; langs: string[]; lic: Bi };
export type SaludPublico = {
  negocio: { id: string; nombre: string; direccion: string | null; alConfirmar: boolean; telefono: string | null; foto: string | null };
  secciones: { id: string; name: Bi }[]; servicios: SvcPub[]; gente: ProfPub[];
  clinica: Clinica; h: Omit<HerrSalud, "cat">; espera: { min: number; hace: number } | null; fila: FilaPublica | null; tags: string[];
  cat: CatSeguro[]; segs: Seguro[]; sesion: boolean; can: boolean; booking: boolean; paciente: boolean; debeLlamar: boolean; auto: boolean; // paciente · debeLlamar: su historia con ESTE consultorio (lib/salud-faltas.ts) · auto: confirma al instante (no hay plazo que decir)
  tipo: TipoSalud; // DO-2 · consultorio, farmacia, laboratorio, equipo o veterinario
  /* Nadie recibe citas (lib/recibe-citas.ts): no se ofrece reservar, se ofrece llamar. */
  sinNadie: boolean;
};

export async function saludPublico(negocio: string, userId: string | null): Promise<SaludPublico | null> {
  const b = (await db().query<{ id: string; name: string; address: string | null; alConfirmar: boolean; phone: string | null; foto: string | null; mods: string[]; off: Record<string, unknown> | null; fv: string[]; subs: string[] | null; cat: string; auto: boolean }>(
    `select b.id, b.name, case when b.works_from_home then null else b.address end as address, (b.works_from_home and b.address is not null) as "alConfirmar", b.phone, (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as foto,
            b.modules_on as mods, b.modules_off as off, ${FILTROS_A_LA_VISTA("b")} as fv, b.subcategory_ids as subs, b.category_id as cat, coalesce((select p.auto_approve from booking_policies p where p.business_id = b.id), false) as auto
       from businesses b where b.id = $1 and b.status = 'active'`, [negocio])).rows[0];
  if (!b || b.cat !== "NEG-SALUD") return null;
  const off = b.off ?? {};
  if (off.svc) return null;
  const [S, I, G, H, C, segs, hist] = await Promise.all([
    db().query<{ id: string; name: Bi }>(`select id::text, name from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by sort, item_sections.id`, [negocio]),
    db().query<SvcPub>(
      `select i.id::text, i.section_id::text as sec, i.name, ('{"es":"","en":""}'::jsonb || coalesce(i.descr, '{}')) as desc, i.price_cents as cents, i.is_free as gratis, coalesce(i.duration_min, 30) as dur,
              coalesce(i.svc_kind, 'cons') as k, coalesce((i.svc_attrs->>'esc')::boolean, false) as esc, (i.svc_attrs->>'ses')::int as ses, coalesce(array(select jsonb_array_elements_text(i.svc_attrs->'seg')), '{}') as seg, coalesce((i.svc_attrs->>'rem')::boolean, false) as rem,
              coalesce(i.svc_attrs->'no', '[]'::jsonb) as no, coalesce(i.svc_attrs->'trae', '[]'::jsonb) as trae, coalesce(i.svc_attrs->'fases', '[]'::jsonb) as fases, i.photos[1] as foto,
              coalesce((select array_agg(s.member_id::text) from staff_services s where s.item_id = i.id), '{}') as who
         from items i where i.business_id = $1 and ${SERVICIO_VIVO("i")} and (i.svc_kind is distinct from 'tele' or forma_abierta('cita_video', $1)) order by i.sort, i.id`, [negocio]), // DI (0787)
    // ¿Con quién?: solo profesionales del equipo con licencia verificada (recepción sale en Staff, no aquí).
    db().query<ProfPub>(
      `select m.id::text, m.display_name as nombre, m.role as rol, m.photo_url as foto, m.languages as langs,
              (select coalesce(nullif(l.title, '{}'::jsonb), k.title) from licenses l join license_kinds k on k.key = l.kind where l.member_id = m.id and l.status = 'valid' and licencia_vale(l.id) order by l.sort limit 1) as lic
         from business_members m where m.business_id = $1 and m.status = 'active' and m.show_on_page and m.hidden_by_admin is null and m.takes_bookings
          and exists (select 1 from licenses l where l.member_id = m.id and l.status = 'valid' and licencia_vale(l.id)) order by m.sort, m.id`, [negocio]),
    herramientaSP(negocio, "salud"),
    db().query<{ wait: number | null; hace: number | null }>(`select walk_wait_min as wait, (extract(epoch from now() - walk_wait_at) / 60)::int as hace from health_settings where business_id = $1`, [negocio]),
    userId ? misSeguros(userId) : Promise.resolve([] as Seguro[]),
    historiaSalud(db(), userId, negocio),
  ]);
  if (!H || H.rubro !== "salud" || !I.rows.length) return null;
  const { cat: cat0, ...h } = H;
  const planes = (await db().query<{ key: string; plans: CatSeguro["plans"] }>(`select key, plans from insurers where state = $2 and key = any($1)`, [cat0.map((x) => x.key), h.st])).rows;
  const hay = await alguienRecibe(db(), negocio);
  const cat: CatSeguro[] = cat0.map((x) => ({ ...x, plans: planes.find((p) => p.key === x.key)?.plans ?? [] }));
  const w = C.rows[0];
  // La espera sin cita solo se muestra si la actualizaron hace menos de 3 horas (si no, no se inventa).
  const espera = h.walk && w?.wait != null && w.hace != null && w.hace <= 180 ? { min: w.wait, hace: w.hace } : null;
  const tipo = tipoSalud(b.subs);
  const usados = new Set(I.rows.map((s) => s.sec));
  // DO-3 · «Solo mis pacientes»: quien ya fue sí pide su cita aquí (sin cuenta abierta no se sabe: se comprueba al entrar). Quien no llegó varias veces, llama.
  const enLinea = hay && (b.mods ?? []).includes("citas") && !off.citas && (h.nuevos || !userId || hist.paciente) && !hist.debeLlamar;
  return {
    negocio: { id: b.id, nombre: b.name, direccion: b.address, alConfirmar: b.alConfirmar, telefono: b.phone, foto: b.foto },
    secciones: S.rows.filter((s) => usados.has(s.id)), servicios: I.rows.map((s) => ({ ...s, fases: fasesDe(s.fases, s.cents, s.k, s.esc, s.gratis || (tipo !== "mascota" && !h.sin)), seg: tipo === "mascota" ? [] : s.seg.filter((k) => h.ins.includes(k)), ...(tipo === "mascota" ? { mascota: true } : {}) })), gente: G.rows, tipo,
    clinica: { st: h.st, ins: h.ins, sin: h.sin, cash: h.cash, escala: h.escala }, h, espera, fila: h.walk ? await filaPublica(negocio, userId, h.fila) : null, tags: b.fv ?? [], cat, segs, sesion: !!userId,
    can: enLinea, paciente: hist.paciente, debeLlamar: hist.debeLlamar,
    // 4j: el Booking de Doctores (/n/{id}/consulta) cuando el consultorio toma citas en línea.
    booking: enLinea, sinNadie: !hay, auto: b.auto,
  };
}

/* DO-3 · Qué traer a una cita ya pedida: se lee del servicio, nunca se guarda en la cita. Un servicio pausado después sigue diciéndolo; uno que el equipo retiró, no. */
export async function traeDe(negocio: string, svc: string): Promise<string[]> {
  if (!/^\d{1,18}$/.test(svc)) return [];
  return traeValido((await db().query<{ t: unknown }>(`select i.svc_attrs->'trae' as t from items i where i.id = $1::bigint and i.business_id = $2 and ${CONTROL_OK("i")}`, [svc, negocio])).rows[0]?.t);
}
