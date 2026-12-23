import "server-only";
import type { Staff } from "./admin";
import { qAcceso } from "./acceso-db";
import type { Respuesta } from "./catalogo-sub";
import type { Flota } from "./solicitudes-comun";

/* C-2a (19 dic) · Super Admin: las cotizaciones (pq, Hogar y Auto) y las preguntas por una pieza (pz) de una ciudad, para moderar. Lo más nuevo
   primero, por cursor (created_at, id) sobre service_requests_cola_cot_idx. Acceso como las colas: «Colas › ver» y las ciudades del rol (vacío = todas).
   Lo que ve el equipo (plan C-2a §3): nombre e inicial, el vehículo (año, marca, modelo), la nota, las respuestas, «va por seguro», las fotos y lo que
   respondió cada negocio. Nunca el teléfono, la dirección, la casa, la zona o el punto de la persona, ni su placa o su VIN. */
type Bi = { es: string; en: string };
export type CotAdminDestino = { negocio: string; nombre: string; st: string; reply: Record<string, unknown> | null };
export type CotAdminFila = {
  id: string; numero: string; mode: "pq" | "pz" | "tr"; rubro: string; ciudad: string; tz: string; st: string; at: string; quien: string; svc: Bi; veh: string | null;
  nota: string; resp: Respuesta[]; seguro: boolean | null; pieza: string | null; fotos: string[]; destinos: CotAdminDestino[];
  /* C-2b · Traslado (tr): fecha deseada, si enciende y si rueda; flota: cuántos, qué clases, cada cuánto. NUNCA los lugares (ni texto, ni zona, ni punto): el equipo ve solo la ciudad. */
  tr: { fecha: string; enc: boolean; rueda: boolean } | null; flota: Flota | null;
  /* La pidió su persona o va a un negocio suyo (la regla de lib/su-persona.ts: cuenta_que_queda y sus_negocios, leída una vez por página): la decide
     otra persona del equipo. Solo para mostrar; cerrar vuelve a preguntar con esSuPersona y esSuNegocio. */
  suyo: boolean;
  /* E-2 · La subcategoría (la llena la base: 0512; nula = sin subcategoría), los minutos que lleva sin respuesta (solo mientras espera) y «nadie respondió»
     (venció su plazo sin una sola respuesta), calculados aquí y no ordenados por ellos. */
  sub: string | null; subEs: string | null; subEn: string | null; sinResp: number | null; nadie: boolean;
};
export const COT_ADMIN_POR_PAGINA = 30;
export const FAMILIAS_COT = ["taller", "rapido", "domicilio", "cotiza", "cristales", "estetica", "llantas", "urgencia", "piezas", "flota"] as const;
/* E-2 (cambio 13) · Los filtros de la cola: familia o subcategoría (por la columna service_requests.subcategory_id y su índice 0513, dentro del corte y nunca
   uniendo a los destinos) y la vista «Sin respuesta» (status 'sent', lo que más lleva esperando primero, cursor (created_at, id) ascendente sobre el índice
   0514; nunca un orden por una expresión con now()). «sin» = sin subcategoría. */
export type FiltroCot = { ciudad?: string | null; cursor?: string | null; sub?: string | null; fam?: string | null; vista?: string | null };
export function leerFiltroCot(sp: Record<string, string | undefined>): FiltroCot {
  const sub = /^NEG-AUTO-\d{2,3}$/.test(String(sp.sub ?? "")) || sp.sub === "sin" ? sp.sub! : null;
  const fam = (FAMILIAS_COT as readonly string[]).includes(String(sp.fam ?? "")) ? sp.fam! : null;
  return { cursor: typeof sp.despues === "string" ? sp.despues : null, sub, fam: sub ? null : fam, vista: sp.vista === "sin" ? "sin" : null };
}
export async function cotizacionesAdmin(s: Staff, f: FiltroCot): Promise<{ filas: CotAdminFila[]; sigue: string | null } | null> {
  if (!s.puede("colas", "ver")) return null;
  // Una ciudad fuera de las del rol no se mira; sin ciudad, todas las del rol.
  const ciudad = typeof f.ciudad === "string" && /^[a-z0-9-]{2,20}$/.test(f.ciudad) ? f.ciudad : null;
  if (ciudad && s.cities.length && !s.cities.includes(ciudad)) return { filas: [], sigue: null };
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z)\|(\d{1,18})$/.exec(String(f.cursor ?? ""));
  const sin = f.vista === "sin", sub = typeof f.sub === "string" && (/^NEG-AUTO-\d{2,3}$/.test(f.sub) || f.sub === "sin") ? f.sub : null;
  const fam = !sub && (FAMILIAS_COT as readonly string[]).includes(String(f.fam ?? "")) ? String(f.fam) : null;
  // Solo fragmentos fijos según la vista (sin datos de quien pide): el cursor y el orden van juntos.
  const CORTE = sin ? "(r.created_at, r.id) > ($3::timestamptz, $4::bigint)" : "(r.created_at, r.id) < ($3::timestamptz, $4::bigint)";
  const ORDEN = sin ? "r.created_at asc, r.id asc" : "r.created_at desc, r.id desc";
  const L = (await qAcceso<Omit<CotAdminFila, "fotos" | "tr" | "flota"> & { iso: string; tr: unknown; flota: unknown }>({ equipo: s.id },
    // nosemgrep: tolatino-sql-con-texto-interpolado — CORTE y ORDEN son fragmentos fijos según la vista; lo que pide el equipo va con $n
    `select r.id::text, r.number as numero, r.mode, r.rubro, r.city_id as ciudad, zona_ciudad(r.city_id) as tz, r.status as st,
            to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as iso, to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
            coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as quien,
            r.form->'svc' as svc, r.form#>>'{veh,t}' as veh, coalesce(r.form->>'nota', '') as nota, coalesce(r.customer_answers, '[]'::jsonb) as resp,
            case when jsonb_typeof(r.form->'seguro') = 'boolean' then (r.form->>'seguro')::boolean end as seguro, r.form->>'pieza' as pieza, r.form->'tr' as tr, r.form->'flota' as flota,
            coalesce((select jsonb_agg(jsonb_build_object('negocio', t.business_id, 'nombre', b.name, 'st', t.status, 'reply', t.reply) order by t.sort, t.id)
                        from request_targets t join businesses b on b.id = t.business_id where t.request_id = r.id), '[]'::jsonb) as destinos,
            (cuenta_que_queda(r.user_id) = yo.cuenta or exists (select 1 from request_targets t where t.request_id = r.id and t.business_id = any(yo.negocios))) as suyo,
            r.subcategory_id as sub, (select x.name->>'es' from subcategories x where x.id = r.subcategory_id) as "subEs", (select x.name->>'en' from subcategories x where x.id = r.subcategory_id) as "subEn",
            case when r.status = 'sent' then greatest(0, floor(extract(epoch from now() - r.created_at) / 60))::int end as "sinResp",
            (r.status in ('sent', 'expired') and r.respond_by < now() and not exists (select 1 from request_targets t where t.request_id = r.id and t.answered_at is not null)) as nadie
       from service_requests r join users u on u.id = r.user_id
       cross join (select cuenta_que_queda($5::uuid) as cuenta, sus_negocios($5::uuid) as negocios) yo
      where r.mode in ('pq', 'pz', 'tr') and ($1::text is null or r.city_id = $1) and (cardinality($2::text[]) = 0 or r.city_id = any($2::text[]))
        and ($6::text is null or ($6 = 'sin' and r.subcategory_id is null) or r.subcategory_id = $6)
        and ($7::text is null or r.subcategory_id in (select p.subcategory_id from subcategory_profiles p where p.family = $7))
        and (not $8::boolean or r.status = 'sent')
        and ($3::timestamptz is null or ${CORTE})
      order by ${ORDEN} limit ${COT_ADMIN_POR_PAGINA + 1}`, [ciudad, s.cities, m ? m[1] : null, m ? m[2] : null, s.id, sub, fam, sin])).rows;
  const filas = L.slice(0, COT_ADMIN_POR_PAGINA), u = filas[filas.length - 1];
  // Las fotos de la página en una sola consulta (sin una por fila).
  const F = filas.length ? (await qAcceso<{ o: string; url: string }>({ equipo: s.id },
    `select owner_id as o, url from media where owner_kind = 'request' and owner_id = any($1::text[]) and status = 'visible' order by sort, id`, [filas.map((x) => x.id)])).rows : [];
  return { filas: filas.map(({ iso: _i, tr, flota, ...x }) => ({ ...x, tr: trAdmin(tr), flota: flotaAdmin(flota), fotos: F.filter((y) => y.o === x.id).map((y) => y.url) })), sigue: L.length > COT_ADMIN_POR_PAGINA && u ? `${u.iso}|${u.id}` : null };
}

/* La forma de un traslado guardada en form, validada al leer; nunca lleva lugares. */
function trAdmin(v: unknown): CotAdminFila["tr"] {
  const t = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  return t && typeof t.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.fecha) && typeof t.enc === "boolean" && typeof t.rueda === "boolean" ? { fecha: t.fecha, enc: t.enc, rueda: t.rueda } : null;
}
/* La flota guardada en form (cuántos, clases, cada cuánto), validada al leer. Se escribe aquí y no se importa de solicitudes-comun: las pruebas cargan este archivo solo con su stub de acceso. */
function flotaAdmin(v: unknown): Flota | null {
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null, T = ["c", "s", "v", "m", "d"], C = ["una", "sem", "mes", "tri", "sem6"];
  if (!o || typeof o.n !== "number" || !Number.isInteger(o.n) || o.n < 1 || o.n > 200 || !Array.isArray(o.tipos) || !o.tipos.length || o.tipos.some((t) => !T.includes(t as string)) || !C.includes(o.cada as string)) return null;
  return { n: o.n, tipos: T.filter((t) => (o.tipos as unknown[]).includes(t)) as Flota["tipos"], cada: o.cada as Flota["cada"] };
}
