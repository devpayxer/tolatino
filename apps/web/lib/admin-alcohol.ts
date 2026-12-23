import "server-only";
import type { Staff } from "./admin";
import { db } from "./db";
import { qAcceso, txAcceso } from "./acceso-db";
import { historialLicenciaAlcohol, licenciaAlcoholDe, type EventoLic, type LicenciaAlcohol } from "./alcohol-licencia";
import { reglasAlcoholVigentes, zonasProhibidas, type ReglaAlcohol, type ZonaProhibida } from "./alcohol-reglas";
import type { ResultadoId } from "./alcohol-id";

/* 9al-7 (BQ; plan docs/diseno/plan/alcohol.md §7.2) · Lo que el Super Admin LEE del alcohol: la licencia de licor de un caso de la cola «lic» con su paso
   doble, el caso de la cola «alc», el alcohol de un negocio (licencia, pausa, artículos) y de una persona (declaraciones de edad y revisiones de
   identificación, sin la fecha de nacimiento ni datos de la identificación), las reglas y las zonas, y las cifras. Solo lectura: lo que cambia va por
   app/admin/acciones-alcohol.ts, que vuelve a exigir el permiso. Quien llama ya pasó requerir()/staff(); aquí se vuelve a mirar la ciudad. */
type Bi = { es: string; en: string };
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const enCiudad = (s: Staff, ciudad: string | null) => !s.cities.length || (!!ciudad && s.cities.includes(ciudad));

/* Una propuesta que espera a la segunda persona (alcohol_confirmaciones). */
export type Propuesta = { id: string; kind: string; subject: string; ciudad: string | null; payload: Record<string, unknown>; motivo: string | null; quien: string; quienId: string; at: string; mia: boolean; vence: string };
const SELECT_PROP = `select c.id::text, c.kind, c.subject, c.city_id as ciudad, c.payload, c.reason as motivo, c.proposed_by::text as "quienId", c.proposed_at as at, cuenta_que_queda(c.proposed_by) = cuenta_que_queda($4::uuid) as mia,
                            (c.proposed_at + interval '72 hours') as vence,
                            coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), 'Equipo') as quien
                       from alcohol_confirmaciones c join users u on u.id = c.proposed_by`;
async function propuestas(s: Staff, kinds: string[], subject?: string): Promise<Propuesta[]> {
  // alcohol_confirmaciones tiene RLS (0444): el equipo la lee declarado como equipo.
  const r = await txAcceso({ equipo: s.id }, (c) => c.query<Propuesta>(
    `${SELECT_PROP} where c.status = 'open' and c.kind = any($1::text[]) and ($2::text is null or c.subject = $2) and c.proposed_at > now() - interval '72 hours'
      and (cardinality($3::text[]) = 0 or c.city_id is null or c.city_id = any($3::text[])) order by c.id desc limit 50`, [kinds, subject ?? null, s.cities, s.id]));
  return r.rows;
}

/* ── Cola «lic»: una licencia de licor ── null si la licencia no es de alcohol (entonces la cola sigue con su detalle de siempre). */
export type LicAlcCaso = { lic: LicenciaAlcohol; negocio: string; nombre: string; ciudad: string; tz: string; historial: EventoLic[]; tipos: { key: string; t: Bi }[]; propuesta: Propuesta | null; subio: string | null };
export async function licAlcDeLicencia(s: Staff, licencia: string): Promise<LicAlcCaso | null> {
  if (!ID.test(licencia)) return null;
  const b = (await db().query<{ negocio: string; nombre: string; ciudad: string; tz: string }>(
    `select l.business_id as negocio, b.name as nombre, l.city_id as ciudad, zona_ciudad(l.city_id) as tz from licenses l join license_kinds k on k.key = l.kind and k.alcohol
       join businesses b on b.id = l.business_id where l.id = $1::bigint and l.member_id is null`, [licencia])).rows[0];
  if (!b || !enCiudad(s, b.ciudad)) return null;
  const lic = await licenciaAlcoholDe(db(), b.negocio);
  if (!lic || lic.licencia !== licencia) return null;
  const [historial, tipos, prop, subio] = await Promise.all([
    historialLicenciaAlcohol(db(), licencia, { limite: 12 }),
    db().query<{ key: string; t: Bi }>(`select key, title as t from alcohol_license_types where status = 'active' order by sort, key`).then((r) => r.rows),
    propuestas(s, ["licencia_verificar"], licencia),
    db().query<{ n: string | null }>(`select nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), '') as n from alcohol_license_events e
                                        join users u on u.id = e.actor_id where e.license_id = $1::bigint and e.kind = 'enviada' order by e.id desc limit 1`, [licencia]).then((r) => r.rows[0]?.n ?? null),
  ]);
  return { lic, ...b, historial, tipos, propuesta: prop[0] ?? null, subio };
}

/* ── Cola «alc»: el caso de una persona ── por qué se abrió (sus motivos), sus declaraciones y revisiones recientes y si ya no puede pedir alcohol. */
export type Declaracion = { id: string; resultado: "ok" | "menor"; contexto: string; at: string };
export type RevisionPersona = { id: string; resultado: ResultadoId; donde: string; negocio: string | null; numero: string | null; at: string; tz: string };
export type MotivoCaso = { kind: string; at: string; detalle: Record<string, unknown>; negocio: string | null; numero: string | null; tz: string };
export type BloqueoAlc = { pausado: boolean; motivo: string; texto: string; apelable: boolean; quien: string; at: string };
export type AlcPersona = { uid: string; nombre: string; ciudad: string | null; tz: string; declaraciones: Declaracion[]; revisiones: RevisionPersona[]; bloqueo: BloqueoAlc | null; historial: BloqueoAlc[];
  masDec: string | null; masRev: string | null };
/* Páginas por cursor (regla 12): «antes de» el último id que se vio; 20 por página y la siguiente si hay. */
const POR_PAG = 20;
const pagina = <T extends { id: string }>(rows: T[]) => ({ filas: rows.slice(0, POR_PAG), mas: rows.length > POR_PAG ? rows[POR_PAG - 1]!.id : null });
const cursor = (v: string | null | undefined) => (v && ID.test(v) ? v : null);
export async function alcoholDePersona(s: Staff, uid: string, c: { dec?: string | null; rev?: string | null } = {}): Promise<AlcPersona | null> {
  if (!UUID.test(uid)) return null;
  const u = (await db().query<{ nombre: string; ciudad: string | null; tz: string }>(
    `select coalesce(nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), ''), 'Vecino') as nombre, home_city_id as ciudad, zona_persona(id) as tz from users where id = $1::uuid`, [uid])).rows[0];
  if (!u || !enCiudad(s, u.ciudad)) return null;
  // Las declaraciones y las revisiones tienen RLS (0391/0440): el equipo las lee declarado como equipo.
  const [dec, rev, blo] = await Promise.all([
    qAcceso<Declaracion>({ equipo: s.id }, `select a.id::text, a.result as resultado, a.context as contexto, a.declared_at as at from age_attestations a
                                              where a.user_id = $1::uuid and ($2::bigint is null or a.id < $2::bigint) order by a.id desc limit ${POR_PAG + 1}`, [uid, cursor(c.dec)]),
    qAcceso<RevisionPersona>({ equipo: s.id }, `select c.id::text, c.result as resultado, c.where_at as donde, b.name as negocio, o.number as numero, c.checked_at as at, zona_ciudad(c.city_id) as tz
                                                  from alcohol_id_checks c join businesses b on b.id = c.business_id join operations o on o.id = c.operation_id
                                                 where c.customer_user_id = $1::uuid and ($2::bigint is null or c.id < $2::bigint) order by c.id desc limit ${POR_PAG + 1}`, [uid, cursor(c.rev)]),
    bloqueos(s, "user", uid, 10),
  ]);
  const d = pagina(dec.rows), r = pagina(rev.rows);
  return { uid, ...u, declaraciones: d.filas, revisiones: r.filas, masDec: d.mas, masRev: r.mas, bloqueo: blo[0]?.pausado ? blo[0] : null, historial: blo };
}
export type AlcCaso = AlcPersona & { motivos: MotivoCaso[] };
export async function alcDeCaso(s: Staff, caso: string, uid: string): Promise<AlcCaso | null> {
  const p = await alcoholDePersona(s, uid);
  if (!p) return null;
  const m = await qAcceso<MotivoCaso>({ equipo: s.id },
    `select a.kind, a.at, a.detail as detalle, b.name as negocio, o.number as numero, case when o.city_id is null then zona_persona($2::uuid) else zona_ciudad(o.city_id) end as tz from alcohol_casos a left join businesses b on b.id = a.business_id
       left join operations o on o.id = a.operation_id where a.queue_item_id = $1::bigint order by a.id desc limit 20`, [caso, uid]);
  return { ...p, motivos: m.rows };
}

async function bloqueos(s: Staff, kind: "business" | "item" | "user", id: string, n: number): Promise<BloqueoAlc[]> {
  return (await qAcceso<BloqueoAlc>({ equipo: s.id },
    `select b.paused as pausado, b.motive as motivo, b.reason as texto, b.appealable as apelable, b.at,
            coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), 'Equipo') as quien
       from alcohol_bloqueos b join users u on u.id = b.by_staff where b.subject_kind = $1 and b.subject_id = $2 order by b.id desc limit $3`, [kind, id, n])).rows;
}

/* ── Negocio 360 › Alcohol ── la licencia (con su historia), la pausa del equipo y los artículos clasificados (con su pausa). */
export type ArticuloAlc = { id: string; nombre: string; clase: string; ml: number; abv: number | null; pausado: boolean };
export type AlcNegocio = { tz: string; lic: LicenciaAlcohol | null; historial: EventoLic[]; pausa: BloqueoAlc | null; pausas: BloqueoAlc[]; articulos: ArticuloAlc[]; masArt: string | null; pedidos90: number; devueltos90: number };
export async function alcoholDeNegocio(s: Staff, negocio: string, c: { art?: string | null } = {}): Promise<AlcNegocio | null> {
  const b = (await db().query<{ ciudad: string; tz: string }>(`select city_id as ciudad, zona_ciudad(city_id) as tz from businesses where id = $1`, [negocio])).rows[0];
  if (!b || !enCiudad(s, b.ciudad)) return null;
  const lic = await licenciaAlcoholDe(db(), negocio);
  const [historial, pausas, art, n] = await Promise.all([
    lic ? historialLicenciaAlcohol(db(), lic.licencia, { limite: 10 }) : Promise.resolve([] as EventoLic[]),
    bloqueos(s, "business", negocio, 10),
    db().query<ArticuloAlc>(`select i.id::text, coalesce(i.name->>'es', i.name->>'en', '') as nombre, i.alcohol_class as clase, i.alcohol_ml as ml, i.alcohol_abv::float8 as abv, alcohol_bloqueado('item', i.id::text) as pausado
                               from items i where i.business_id = $1 and i.alcohol_class is not null and ($2::bigint is null or i.id < $2::bigint) order by i.id desc limit ${POR_PAG + 1}`, [negocio, cursor(c.art)]),
    qAcceso<{ p: number; d: number }>({ equipo: s.id }, `select count(*)::int as p, count(*) filter (where exists (select 1 from alcohol_id_checks c where c.operation_id = o.id and c.result <> 'ok')
                                                   and alcohol_revision_ok(o.id, null) is null)::int as d
                                            from operations o where o.business_id = $1 and o.kind in ('order', 'market_order') and o.alcohol and o.sent_at > now() - interval '90 days'`, [negocio]),
  ]);
  const a = pagina(art.rows);
  return { tz: b.tz, lic, historial, pausa: pausas[0]?.pausado ? pausas[0] : null, pausas, articulos: a.filas, masArt: a.mas, pedidos90: n.rows[0]?.p ?? 0, devueltos90: n.rows[0]?.d ?? 0 };
}

/* ── Catálogo › Alcohol ── las reglas vigentes, las zonas sin entrega (de sus ciudades) y lo que espera a la segunda persona. */
export type AlcCatalogo = { reglas: ReglaAlcohol[]; zonas: ZonaProhibida[]; propuestas: Propuesta[]; tipos: { key: string; t: Bi }[]; ciudades: { id: string; nombre: string }[] };
export async function alcoholCatalogo(s: Staff): Promise<AlcCatalogo> {
  const [reglas, zonas, prop, tipos, ciud] = await Promise.all([
    reglasAlcoholVigentes(db()),
    s.cities.length === 1 ? zonasProhibidas(db(), { ciudad: s.cities[0], limite: 60 }) : zonasProhibidas(db(), { limite: 60 }),
    propuestas(s, ["regla_version", "zona_agregar", "zona_retirar"]),
    db().query<{ key: string; t: Bi }>(`select key, title as t from alcohol_license_types where status = 'active' order by sort, key`).then((r) => r.rows),
    db().query<{ id: string; nombre: string }>(`select id, name as nombre from cities where cardinality($1::text[]) = 0 or id = any($1::text[]) order by name`, [s.cities]).then((r) => r.rows),
  ]);
  return { reglas, zonas: zonas.filter((z) => !s.cities.length || z.ciudad === null || s.cities.includes(z.ciudad)), propuestas: prop, tipos, ciudades: ciud };
}

/* ── Papeles que vencen: las licencias de licor por vencer o vencidas (de sus ciudades) ── */
export type LicVence = { negocio: string; nombre: string; ciudad: string; vence: string; dias: number; renovacion: boolean };
export async function licenciasLicorVencen(s: Staff, dias = 30, despues: string | null = null): Promise<{ filas: LicVence[]; mas: string | null }> {
  // Cursor (regla 12): «vence|negocio» de la última fila vista, en el mismo orden.
  const k = despues && /^\d{4}-\d{2}-\d{2}\|[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(despues) ? despues.split("|") : null;
  const rows = (await db().query<LicVence>(
    `select b.id as negocio, b.name as nombre, al.city_id as ciudad, al.expires_on::text as vence, (al.expires_on - fecha_en_ciudad(al.city_id, now()))::int as dias,
            al.renew_sent_at is not null as renovacion
       from alcohol_licenses al join licenses l on l.id = al.license_id and l.status not in ('withdrawn', 'revoked') join businesses b on b.id = al.business_id
      where al.verified_at is not null and al.expires_on <= fecha_en_ciudad(al.city_id, now()) + $1::int
        and (cardinality($2::text[]) = 0 or al.city_id = any($2::text[]))
        and ($3::date is null or (al.expires_on, b.id) > ($3::date, $4::text))
      order by al.expires_on, b.id limit ${POR_PAG + 1}`, [dias, s.cities, k?.[0] ?? null, k?.[1] ?? null])).rows;
  const filas = rows.slice(0, POR_PAG), u = filas[filas.length - 1];
  return { filas, mas: rows.length > POR_PAG && u ? `${u.vence}|${u.negocio}` : null };
}

/* ── Analítica › Alcohol ── pedidos con alcohol (7 días), los que no se entregaron por la identificación, licencias por vencer y casos abiertos. */
export type AlcCifras = { pedidos7: number; pedidos30: number; sinId30: number; licPorVencer: number; licVencidas: number; casosAbiertos: number; licEnCola: number; porCiudad: { ciudad: string; n: number }[] };
export async function cifrasAlcohol(s: Staff): Promise<AlcCifras> {
  const r = (await qAcceso<Omit<AlcCifras, "porCiudad">>({ equipo: s.id },
    `select (select count(*)::int from operations o where o.alcohol and o.sent_at > now() - interval '7 days' and (cardinality($1::text[]) = 0 or o.city_id = any($1::text[]))) as "pedidos7",
            (select count(*)::int from operations o where o.alcohol and o.sent_at > now() - interval '30 days' and (cardinality($1::text[]) = 0 or o.city_id = any($1::text[]))) as "pedidos30",
            (select count(distinct c.operation_id)::int from alcohol_id_checks c where c.result in ('sin_id', 'se_nego', 'no_esta', 'no_coincide', 'id_vencida', 'menor', 'tomado')
                and c.checked_at > now() - interval '30 days' and (cardinality($1::text[]) = 0 or c.city_id = any($1::text[])) and alcohol_revision_ok(c.operation_id, null) is null) as "sinId30",
            (select count(*)::int from alcohol_licenses al where al.verified_at is not null and al.expires_on between fecha_en_ciudad(al.city_id, now()) and fecha_en_ciudad(al.city_id, now()) + 30
                and (cardinality($1::text[]) = 0 or al.city_id = any($1::text[]))) as "licPorVencer",
            (select count(*)::int from alcohol_licenses al where al.verified_at is not null and al.expires_on < fecha_en_ciudad(al.city_id, now())
                and (cardinality($1::text[]) = 0 or al.city_id = any($1::text[]))) as "licVencidas",
            (select count(*)::int from queue_items q where q.queue = 'alc' and q.status = 'open' and (cardinality($1::text[]) = 0 or q.city_id = any($1::text[]))) as "casosAbiertos",
            (select count(*)::int from queue_items q join licenses l on q.queue = 'lic' and l.id = entero_o_nulo(q.subject_id) join license_kinds k on k.key = l.kind and k.alcohol
              where q.status = 'open' and (cardinality($1::text[]) = 0 or q.city_id = any($1::text[]))) as "licEnCola"`, [s.cities])).rows[0]!;
  const pc = (await db().query<{ ciudad: string; n: number }>(
    `select c.name as ciudad, count(o.id)::int as n from cities c left join operations o on o.city_id = c.id and o.alcohol and o.sent_at > now() - interval '30 days'
      where cardinality($1::text[]) = 0 or c.id = any($1::text[]) group by c.name order by n desc, c.name limit 10`, [s.cities])).rows;
  return { ...r, porCiudad: pc };
}

