import "server-only";
import { db } from "./db";
import { PERMISO_ETIQ } from "./catalogo-sub-comun";
import { permisoNombre } from "./permisos-negocio";

/* CA-7a, P6 · Catálogo › Permisos por estado (Super Admin): qué licencia cumple cada clase de permiso en cada estado (license_rules), quién la cambió y en qué estados donde hay
   ciudades todavía no se puede comprobar. Solo lectura; los cambios son de app/admin/acciones-permisos.ts. Quien llama ya comprobó cat:ver. */
type Bi = { es: string; en: string };
export type ReglaPermiso = { scope: string; kind: string; t: Bi; registro: string; on: boolean; cuando: string; quien: string | null };
/* Los sugeridos de una categoría que piden ese permiso, para encenderlos o apagarlos juntos (grupoEstado). */
export type GrupoPermiso = { cat: string; t: Bi; on: number; off: number; abierta: boolean };
export type ClasePermiso = { clase: string; t: Bi; licor: boolean; sugeridos: number; encendidos: number; subs: number; casas: number /* negocios de Comida que declaran que cocinan en su casa (0859) */; espera: number /* en permiso con su categoría apagada: empezarán al encenderla */; negocios: number; reglas: ReglaPermiso[]; grupos: GrupoPermiso[] };
/* Seguridad · S-56 · Un servicio de Transporte que cambió de tipo, y le falta un permiso que solo pedía el de antes. */
export type CambioDeTipo = { id: string; biz: string; negocio: string; servicio: Bi; faltan: Bi[] };
export type PermisosAdmin = { clases: ClasePermiso[]; estados: { st: string; ciudades: number }[] /* donde hay ciudades abiertas en la base */; kinds: { key: string; t: Bi; registro: string; noVence: boolean; local: boolean; sinFecha: number /* cuentan hoy sin fecha */ }[]; encender: boolean; cambios: CambioDeTipo[] };

export async function permisosAdmin(encender: boolean, ciudades: string[]): Promise<PermisosAdmin> {
  const [R, U, H, E, K, G, V] = await Promise.all([
    db().query<ReglaPermiso & { clase: string }>(`select r.license_class as clase, r.scope, r.kind, k.title as t, k.registry_site as registro, r.status = 'on' as on, r.updated_at as cuando, nullif(concat_ws(' ', u.first_name, u.last_name), '') as quien
      from license_rules r join license_kinds k on k.key = r.kind left join users u on u.id = r.updated_by order by r.license_class, (r.scope = 'US') desc, r.scope, k.sort, r.kind`),
    db().query<{ clase: string; sugeridos: number; encendidos: number; subs: number; espera: number; negocios: number }>(
      `with x as (select license_need as clase, id, null::text as sub, status, null::text as espera from service_templates where control = 'permiso'
                  union all select license_need, null, subcategory_id, null, null from subcategorias_piden_permiso
                  union all select p.license_need, null, null, null, p.subcategory_id from subcategory_controls p where p.control = 'permiso' and not exists (select 1 from subcategorias_piden_permiso q where q.subcategory_id = p.subcategory_id))
       select x.clase, count(x.id)::int as sugeridos, count(*) filter (where x.status = 'on')::int as encendidos, count(x.sub)::int as subs, count(x.espera)::int as espera,
              (select count(distinct i.business_id)::int from items i where i.removed_at is null and (i.template_id = any (array_agg(x.id) filter (where x.id is not null)) or i.subcategory_id = any (array_agg(x.sub) filter (where x.sub is not null)))) as negocios
         from x group by x.clase`),
    db().query<{ n: number }>(`select cardinality(cocinas_de_casa())::int as n`),
    db().query<{ st: string; ciudades: number }>(`select state as st, count(*)::int as ciudades from cities group by state order by count(*) desc, state`),
    db().query<PermisosAdmin["kinds"][number]>(`select k.key, k.title as t, k.registry_site as registro, k.no_vence as "noVence", k.local_issuer as local,
        (select count(*)::int from licenses l where l.kind = k.key and l.status = 'valid' and licencia_vale(l.id) and l.expires_on is null) as "sinFecha" from license_kinds k where not k.alcohol order by k.title->>'es', k.key`),
    db().query<GrupoPermiso & { clase: string }>(`select t.license_need as clase, k.id as cat, k.name as t, count(*) filter (where t.status = 'on')::int as on, count(*) filter (where t.status = 'off')::int as off, k.catalog_on as abierta
      from service_templates t join subcategories s on s.id = t.subcategory_id join categories k on k.id = s.category_id where t.control = 'permiso' group by t.license_need, k.id order by k.sort, k.id`),
    db().query<Omit<CambioDeTipo, "faltan"> & { k: string[] }>(`select i.id::text, b.id as biz, b.name as negocio, i.name as servicio, array(select x from viaje_clases_antes(i.id) x where x not in (select viaje_clases_hoy(i.id)) order by x) as k
      from items i join businesses b on b.id = i.business_id where i.kinds_before <> '{}' and i.removed_at is null and b.category_id = 'NEG-TRANS' and (cardinality($1::text[]) = 0 or b.city_id = any($1::text[])) and viaje_por_revisar(i.id) order by b.name, i.id limit 50`, [ciudades]),
  ]);
  const usos = new Map(U.rows.map((x) => [x.clase, x]));
  const claves = [...new Set([...Object.keys(PERMISO_ETIQ), ...U.rows.map((x) => x.clase), ...R.rows.map((x) => x.clase)])];
  return { encender, cambios: V.rows.map(({ k, ...x }) => ({ ...x, faltan: k.map(permisoNombre) })), estados: E.rows, kinds: K.rows, clases: claves.map((clase) => { const u = usos.get(clase); return { clase, t: permisoNombre(clase), licor: clase === "licor", sugeridos: u?.sugeridos ?? 0, encendidos: u?.encendidos ?? 0, subs: u?.subs ?? 0, espera: u?.espera ?? 0, negocios: u?.negocios ?? 0, casas: clase === "licencia_alimentos_casa" ? H.rows[0]!.n : 0,
    reglas: R.rows.filter((r) => r.clase === clase).map(({ clase: _c, ...r }) => r),
    grupos: G.rows.filter((r) => r.clase === clase).map(({ clase: _c, ...r }) => r) }; }) };
}
