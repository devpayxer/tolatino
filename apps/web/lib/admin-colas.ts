import "server-only";
import { horaAdmin } from "./hora-admin";
import { AYUDA_DE_HOY } from "./de-quien-sql";
import { cargosQuitadosSql } from "./reparto-comun";
import { qAcceso, txAcceso } from "./acceso-db";
import { CITA_APROBADO, CITA_DESDE, CITA_HASTA } from "./cita-precio";
import { DADA_DE_PLAN_SQL, mesParaVer, mirarPagoDeVisita } from "./ayuda-plan";
import type { MesVisita } from "./ayuda-plan-txt";
import { ACUERDO_SQL, ANTES_SQL, DE_PLAN_SQL, FOTOS_AHORA_SQL, type AyudaAntes, type AyudaCita } from "./ayuda-cita";
import { A_DOMICILIO, DEP_VUELVE_SQL, ETAPA_SQL, type Etapa } from "./ayuda-etapa";
const MOTIVO_CHAT: Record<string, string> = { spam: "Spam o publicidad", off: "Ofensivo o amenaza", pii: "Pide datos o dinero", otro: "Otra cosa", compa: "Una respuesta de El Compa" };
export const MOTIVO_DM: Record<string, string> = { acoso: "Acoso o amenazas", spam: "Spam o ventas", priv: "Pide o comparte datos privados", otro: "Otra cosa" };
import type { Staff } from "./admin";
import { anotarLectura } from "./lecturas-equipo";
import { INCIDENTE_SQL, UMBRAL_NOCHE } from "./noche-vigilar";
import { FALLO_FIESTA } from "./fiestas-vigilar";
import { AYUDA_DE, COLAS, MOTIVO_RESENA, ORDEN_COLAS, espera, slaCase, uneTicket, type ClaveCola, type Cola } from "./colas";
import { TOPE_COBRO_SQL } from "./cobro-queda";
import { cfgSql, valor, valores } from "./config";
import { AYUDA_HORAS } from "./plazo-negocio";
import { APELABLE, MOTIVO_REP, REGLA_L, type Apelable } from "./moderacion-comun";
import { db } from "./db";
import { MOTIVO, evidenciaDe } from "./disputas";
import { BANCO_CITA, QUEDA_CITA, YA_DEL_CASO } from "./devolver-equipo";
import { telefonoBonito } from "./panel";
import { TEMAS, type Tema } from "./soporte-comun";
import { enteroONulo, uuidONulo } from "./llave-sql";
import { esSuNegocio, esSuPersona, partesDelCaso } from "./su-persona";
import { ALC_CASO, CASO_ALC } from "./admin-alcohol-comun";
import * as C from "./colas-en";
import { MOTIVOS_NEG } from "./reportar-negocio-comun";
import { VISTO_AYUDA_SQL, VISTO_RENTA_SQL } from "./visto-colas";
import { PLAZO_SQL, SIN_FECHA_SQL, VISTO_LIC_SQL, RECOMPROBAR_TOPE_SQL } from "./licencias-comun";
import { nombreOTel } from "./nombre-equipo";
import { mesLargo, motivoMes } from "./plan-cola-comun";
import { CASO_DE_COLA, CASO_DELICADO, llaveOperacion, NEGOCIO_DELICADO, OPERACION_DELICADA, rotuloReservado, SOPORTE_DELICADO, type ClaseCaso } from "./delicado-equipo";
import { casoAbierto, CERRADO } from "./sistema/vidrio";

/* ADM-COLAS: lo que espera una decisión. El servidor decide qué ve cada persona: las colas de su rol (lib/colas.ts),
   la matriz (colas:ver) y sus ciudades (staff_members.cities; vacío = todas). La más vieja contra su plazo va primero. */
/* 9n · Qué colas ve cada rol vive en la base (queue_roles; Colas › Quién ve cada cola, solo un Admin, con auditoría): staff() la trae en s.colas. */
export function colasVisibles(s: Staff): Cola[] {
  return s.puede("colas", "ver") ? ORDEN_COLAS.filter((k) => s.colas.includes(k)) : [];
}
export const SLA_SQL = slaCase(cfgSql);
/* 29 nov · La lista, sus cuentas y el contador de la barra recorren TODOS los casos abiertos: el plazo de «ticket» va por la unión (uneTicket, una vez
   por fila) y no por la subconsulta de SLA_SQL en cada sitio donde se evalúa (la columna, «Vencidos», el orden). Guardián plazoUnaVezPorConsulta. */
const TK = "sla_tk", SLA_UNIDO = slaCase(cfgSql, TK), UNE_TICKET = uneTicket(TK);
/* H-3 · Un aviso de seguridad de una visita no le sale a quien, siendo del equipo, es la otra parte (caso_reservado, 0844): ni la fila, ni el conteo, ni la ficha. */
const NO_RESERVADO = (p: string) => `(q.queue <> 'ticket' or not caso_reservado(entero_o_nulo(q.subject_id), ${p}::uuid))`;
/* El plazo de cada cola en horas (Configuración › Colas, 9n), para lo que se dice en pantalla. */
export async function slasColas(): Promise<Record<Cola, number>> {
  const claves = [...new Set(Object.values(COLAS).map((x) => x.slaCfg).filter((k): k is ClaveCola => !!k))];
  const v = await valores(...claves);
  return Object.fromEntries(Object.entries(COLAS).map(([k, x]) => [k, x.slaCfg ? v[x.slaCfg] : x.sla])) as Record<Cola, number>;
}

export type CasoLista = {
  id: string; queue: Cola; title: string; sub: string; en: { title: string; sub: string }; who: { name: string; en?: string; image?: string; initials?: string } | null;
  assignee: string | null; mine: boolean; esp: ReturnType<typeof espera>; priority: string; tk?: string; plan?: { numero: string; mes: string; motivo: string; cents: number; negocio: string };
};

/* 9n-3 · Antes la lista traía 200 casos y todo lo demás (los conteos de las pestañas, los vencidos, los filtros «Míos / Sin asignar / Vencidos») se
   calculaba sobre esos 200: con más, las cifras mentían. Ahora el filtro y la página los hace la base, y los conteos salen de una consulta
   aparte sobre TODOS los casos abiertos de la persona. */
export const CASOS_POR_PAGINA = 50;
/* Seguridad · S-47 · El caso de lo retenido por protección de menores existe solo para un Admin: ni en la lista, ni en las cuentas, ni al abrirlo. */
const SOLO_ADMIN = "retencion_legal", LEGAL = (n: number) => `(q.subject_kind <> '${SOLO_ADMIN}' or $${n}::boolean) and (q.subject_kind <> 'baneo_revision' or $${n}::boolean)`, esAdmin = (s: Staff) => s.role === "admin";
export const casoSoloAdmin = (s: Staff, kind: string) => [SOLO_ADMIN, "baneo_revision"].includes(kind) && !esAdmin(s); // KR · tampoco la revisión de un número baneado
/* S-99 · Las colas donde un caso junta a una persona con un negocio, y si ese caso está reservado. */
export const COLA_RESERVADA = CASO_DE_COLA("q");
export async function listaCasos(s: Staff, f: { cola?: Cola | null; mios?: boolean; sinAsignar?: boolean; vencidos?: boolean; pag?: number }) {
  const vis = colasVisibles(s);
  const colas = f.cola && vis.includes(f.cola) ? [f.cola] : vis;
  if (!colas.length) return { casos: [] as CasoLista[], conteo: {} as Record<string, number>, vencidos: 0, total: 0, hay: 0, pag: 1, porPagina: CASOS_POR_PAGINA };
  const cuentas = (await db().query<{ queue: Cola; n: number; late: number }>(
    `select q.queue, count(*)::int as n, count(*) filter (where extract(epoch from now() - q.opened_at) / (${SLA_UNIDO} * 3600) >= 1)::int as late
       from queue_items q ${UNE_TICKET} where q.status = 'open' and q.queue = any($1::text[]) and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[])) and ${LEGAL(3)} and ${NO_RESERVADO("$4")} group by q.queue`,
    [vis, s.cities, esAdmin(s), s.id])).rows;
  const conteo: Record<string, number> = {};
  let vencidos = 0, total = 0;
  for (const c of cuentas) { conteo[c.queue] = c.n; vencidos += c.late; total += c.n; }
  const hay = await db().query<{ n: number }>(
    `select count(*)::int as n from queue_items q ${UNE_TICKET}
      where q.status = 'open' and q.queue = any($1::text[]) and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[])) and ${NO_RESERVADO("$5")}
        and (not $3::boolean or q.assigned_to = $5) and (not $4::boolean or q.assigned_to is null) and (not $6::boolean or extract(epoch from now() - q.opened_at) / (${SLA_UNIDO} * 3600) >= 1) and ${LEGAL(7)}`,
    [colas, s.cities, !!f.mios, !!f.sinAsignar, s.id, !!f.vencidos, esAdmin(s)]);
  const nHay = hay.rows[0]?.n ?? 0;
  const pag = Math.min(Math.max(1, Math.floor(f.pag ?? 1) || 1), Math.max(1, Math.ceil(nHay / CASOS_POR_PAGINA)));
  type FilaLista = {
    id: string; queue: Cola; opened_at: string; priority: string; assigned_to: string | null; assignee: string | null;
    bname: string | null; cover: string | null; rname: string | null; rcat: string | null; rcat_en: string | null; ltitle_en: string | null; evt_en: string | null; dinc_en: string | null; mnote: string | null; mreason: string | null; nrep: number; ltitle: string | null;
    subject_kind: string; revnum: string | null; sctype: string | null; sname: string | null; rpreason: string | null; rpn: number; rpbiz: boolean; chreason: string | null; chn: number; chbiz: boolean; dpnum: string | null; sopk: string | null; sopr: string | null; dpamt: number | null; dpreason: string | null; dpdue: string | null;
    lhoy: string | null; lst: string | null; lnext: string | null; vjn: number; vjp: number; vjf: string | null; vji: { es: string; en?: string } | null;
    ctext: string | null; cn: number; creason: string | null; cflag: string | null; uname: string | null; tuname: string | null; apel: string | null; mkind: string | null; vseg: number | null; evt: string | null; sla_h: number;
    tk: string | null; dinc: string | null; fsig: string | null; alck: string | null; nrm: string | null; nrn: number; nrp: { es: string; en?: string } | null; nrs: boolean; dmn: string | null; trp: string | null; plmes: string | null; resv: boolean; dpref: string | null;
  };
  const r = await qAcceso<FilaLista>({ equipo: s.id },
    `select ${COLA_RESERVADA} as resv, case when q.queue = 'disputa' then (select d.payment_id::text from disputes d where d.id = entero_o_nulo(q.subject_id)) end as dpref,
            q.id::text, q.queue, q.opened_at, q.priority, q.assigned_to, u.first_name as assignee, q.subject_kind, sc.type as sctype,
            ${nombreOTel("su")} as sname,
            b.name as bname,
            (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as cover,
            rc.business_name as rname, c.name->>'es' as rcat, coalesce(c.name->>'en', c.name->>'es') as rcat_en,
            (select pr.note from photo_reports pr where q.queue = 'medios' and pr.media_id = uuid_o_nulo(q.subject_id) and pr.status = 'open' order by pr.created_at limit 1) as mnote,
            (select pr.reason from photo_reports pr where q.queue = 'medios' and pr.media_id = uuid_o_nulo(q.subject_id) and pr.status = 'open' order by pr.created_at limit 1) as mreason,
            (select count(*)::int from photo_reports pr where q.queue = 'medios' and pr.media_id = uuid_o_nulo(q.subject_id) and pr.status = 'open') as nrep,
            (select coalesce(nullif(coalesce(nullif(l.title, '{}'::jsonb), k.title)->>'en', ''), coalesce(nullif(l.title, '{}'::jsonb), k.title)->>'es') || coalesce(' · ' || m.display_name, '') from licenses l join license_kinds k on k.key = l.kind left join business_members m on m.id = l.member_id where q.queue = 'lic' and l.id = entero_o_nulo(q.subject_id)) as ltitle_en,
            (select (coalesce(nullif(l.title, '{}'::jsonb), k.title)->>'es') || coalesce(' · ' || m.display_name, '') from licenses l join license_kinds k on k.key = l.kind left join business_members m on m.id = l.member_id where q.queue = 'lic' and l.id = entero_o_nulo(q.subject_id)) as ltitle,
            (select cr.reason from content_reports cr where q.queue = 'rep' and cr.target_kind = 'review' and cr.target_id = q.subject_id and cr.status = 'open' order by cr.by_business desc, cr.created_at limit 1) as rpreason,
            (select count(*)::int from content_reports cr where q.queue = 'rep' and cr.target_kind = 'review' and cr.target_id = q.subject_id and cr.status = 'open') as rpn,
            coalesce((select bool_or(cr.by_business) from content_reports cr where q.queue = 'rep' and cr.target_kind = 'review' and cr.target_id = q.subject_id and cr.status = 'open'), false) as rpbiz,
            (select cr.reason from content_reports cr where q.queue = 'chat' and cr.target_kind = (case q.subject_kind when 'dm_thread' then 'dm' else 'chat' end) and cr.target_id = q.subject_id and cr.status = 'open' order by cr.created_at limit 1) as chreason,
            (select count(*)::int from content_reports cr where q.queue = 'chat' and cr.target_kind = (case q.subject_kind when 'dm_thread' then 'dm' else 'chat' end) and cr.target_id = q.subject_id and cr.status = 'open') as chn,
            coalesce((select bool_or(cr.by_business) from content_reports cr where q.queue = 'chat' and cr.target_kind = 'chat' and cr.target_id = q.subject_id and cr.status = 'open'), false) as chbiz,
            (select o.number from disputes d join operations o on o.id = d.operation_id where q.queue = 'disputa' and d.id = entero_o_nulo(q.subject_id)) as dpnum,
            (select o.kind from help_requests h join operations o on o.id = h.operation_id where q.queue in ('sop', 'cuidado', 'salir', 'estafa') and h.id = entero_o_nulo(q.subject_id)) as sopk,
            (select h.reason from help_requests h where not ${AYUDA_SALUD} and q.queue in ('sop', 'cuidado', 'salir', 'estafa') and h.id = entero_o_nulo(q.subject_id)) as sopr,
            (select d.amount_cents from disputes d where q.queue = 'disputa' and d.id = entero_o_nulo(q.subject_id)) as dpamt,
            (select o.number || '|' || to_char(m.month, 'YYYY-MM') || '|' || m.motivo || '|' || coalesce(p.amount_cents, ps.price_cents) from plan_months m join plan_subscriptions ps on ps.id = m.plan_id join operations o on o.id = ps.operation_id left join payments p on p.id = m.payment_id where q.queue = 'plan' and m.id = entero_o_nulo(q.subject_id)) as plmes,
            (select d.reason from disputes d where q.queue = 'disputa' and d.id = entero_o_nulo(q.subject_id)) as dpreason,
            (select to_char(d.evidence_due_by at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from disputes d where q.queue = 'disputa' and d.id = entero_o_nulo(q.subject_id)) as dpdue,
            (select l.status from licenses l where q.queue = 'lic' and l.id = entero_o_nulo(q.subject_id)) as lst,
            (select l.next_review::text from licenses l where q.queue = 'lic' and l.id = entero_o_nulo(q.subject_id)) as lnext,
            (select hoy_en_ciudad(l.city_id)::text from licenses l where q.queue = 'lic' and l.id = entero_o_nulo(q.subject_id)) as lhoy,
            (select count(*)::int from audit_entries a where q.queue = 'vivienda' and q.subject_kind = 'business' and a.action = 'inm.vivienda_justa.frenada' and a.target_id = q.subject_id and a.at > now() - interval '30 days') as vjn,
            (select a.after->>'frase' from audit_entries a where q.queue = 'vivienda' and q.subject_kind = 'business' and a.action = 'inm.vivienda_justa.frenada' and a.target_id = q.subject_id order by a.at desc limit 1) as vjf,
            (select count(*)::int from fair_housing_texts f where q.queue = 'vivienda' and q.subject_kind = 'business' and f.business_id = q.subject_id and f.result in ('sure', 'doubt') and f.checked_at is not null) as vjp,
            (select i.name from items i where q.queue in ('vivienda', 'mano') and q.subject_kind = 'listing' and i.id = entero_o_nulo(q.subject_id)) as vji,
            case when q.subject_kind = 'com_post' then (select left(p.body, 90) from com_posts p where p.id = entero_o_nulo(q.subject_id))
                 when q.subject_kind = 'com_comment' then (select left(c.body, 90) from com_comments c where c.id = entero_o_nulo(q.subject_id)) end as ctext,
            (select count(*)::int from content_reports cr where q.subject_kind in ('com_post', 'com_comment', 'user') and cr.target_kind = q.subject_kind and cr.target_id = q.subject_id and cr.status = 'open') as cn,
            (select cr.reason from content_reports cr where q.subject_kind in ('com_post', 'com_comment', 'user') and cr.target_kind = q.subject_kind and cr.target_id = q.subject_id and cr.status = 'open' order by cr.priority desc, cr.created_at limit 1) as creason,
            (select f.rule_key || '|' || f.detail from mod_flags f where f.queue_item_id = q.id order by f.id desc limit 1) as cflag,
            (select coalesce(nullif(trim(coalesce(x.first_name, '') || ' ' || coalesce(x.last_name, '')), ''), 'Vecino') from users x where q.subject_kind = 'user' and x.id = uuid_o_nulo(q.subject_id)) as uname,
            (select coalesce(nullif(trim(coalesce(x.first_name, '') || ' ' || coalesce(x.last_name, '')), ''), 'Vecino') from support_cases sc join users x on x.id = sc.user_id where q.queue = 'ticket' and sc.id = entero_o_nulo(q.subject_id)) as tuname,
            case when q.subject_kind = 'baneo_revision' then 'RN-' || q.subject_id end as revnum,
            (select a.number || '|' || a.target_kind from appeals a where q.subject_kind = 'appeal' and a.id = entero_o_nulo(q.subject_id)) as apel,
            (select m.owner_kind from media m where q.queue = 'medios' and m.id = uuid_o_nulo(q.subject_id)) as mkind,
            (select v.seconds from business_videos v where q.subject_kind = 'business_video' and v.id = entero_o_nulo(q.subject_id)) as vseg,
            (select coalesce(nullif(e.title->>'en', ''), e.title->>'es') from events e where q.queue = 'evt' and e.id = entero_o_nulo(q.subject_id)) as evt_en,
            (select case when e.pending_status = 'review' then 'cambio' else 'nuevo' end || '|' || (e.title->>'es') from events e where q.queue = 'evt' and e.id = entero_o_nulo(q.subject_id)) as evt,
            (select sc.number || '|' || sc.topic
               from support_cases sc where q.queue = 'ticket' and sc.id = entero_o_nulo(q.subject_id)) as tk,
            ${SLA_UNIDO} as sla_h,
            (select coalesce(nullif(i.note->>'en', ''), i.note->>'es') from delivery_incidents i left join operations o on o.id = i.operation_id where q.queue = 'entrega' and i.id = entero_o_nulo(q.subject_id)) as dinc_en,
            (select i.kind || '|' || coalesce(o.number, '') || '|' || (i.note->>'es') from delivery_incidents i left join operations o on o.id = i.operation_id where q.queue = 'entrega' and i.id = entero_o_nulo(q.subject_id)) as dinc,
            (select o.number || '|' || coalesce((select nullif(trim(coalesce(ua.first_name, '') || ' ' || coalesce(ua.last_name, '')), '') from audit_entries e join users ua on ua.id = uuid_o_nulo(e.actor_id)
                                                  where e.action = 'drive.soltar_soporte_firma' and e.target_kind = 'drive_delivery' and e.target_id = q.subject_id and e.actor_kind = 'staff' order by e.at desc, e.id desc limit 1), '')
               from drive_deliveries dd join operations o on o.id = dd.operation_id where q.queue = 'firmar' and dd.id = entero_o_nulo(q.subject_id)) as fsig,
            case when q.queue = 'alc' then alcohol_caso_resumen(q.id) end as alck,
            (select cr.reason from content_reports cr where q.queue = 'repNeg' and cr.target_kind = q.subject_kind and cr.target_id = q.subject_id and cr.status = 'open' order by cr.priority desc, cr.created_at limit 1) as nrm,
            (select count(*)::int from content_reports cr where q.queue = 'repNeg' and cr.target_kind = q.subject_kind and cr.target_id = q.subject_id and cr.status = 'open') as nrn,
            (select i.name from items i where q.queue = 'repNeg' and q.subject_kind = 'property' and i.id = entero_o_nulo(q.subject_id)) as nrp,
            (q.queue = 'repNeg' and q.business_id is not null and es_su_negocio($5::uuid, array[q.business_id])) as nrs,
            (select n.number || case when n.email_confirmed_at is null and n.source = 'formulario' then '|1' else '|' end from dmca_notices n where q.queue = 'dmca' and n.id = case q.subject_kind when 'dmca_notice' then entero_o_nulo(q.subject_id) when 'dmca_counter' then (select k.notice_id from dmca_counters k where k.id = entero_o_nulo(q.subject_id)) end) as dmn,
            (select 'dueno|' || coalesce(to_char(d.delete_at at time zone zona_persona(d.id), 'YYYY-MM-DD'), '') from negocio_traspasos t join users d on d.id = t.from_user where q.queue = 'cambio' and q.subject_kind = 'sensitive_change' and t.change_id = q.subject_id) as trp
       from unnest(array(
              select q.id from queue_items q ${UNE_TICKET}
               where q.status = 'open' and q.queue = any($1::text[]) and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[]))
                 and (not $3::boolean or q.assigned_to = $5) and (not $4::boolean or q.assigned_to is null) and (not $6::boolean or extract(epoch from now() - q.opened_at) / (${SLA_UNIDO} * 3600) >= 1) and ${LEGAL(7)} and ${NO_RESERVADO("$5")}
                 -- Br-2 (1046) · un reporte de vivienda contra un negocio suyo, y el caso de Vivienda justa de ese negocio, no salen para esa persona
                 and not (q.queue = 'ticket' and vivienda_oculta_a(entero_o_nulo(q.subject_id), $5::uuid)) and not (q.queue = 'vivienda' and q.business_id = any (coalesce((select vivienda_sus_negocios($5::uuid)), '{}'::text[])))
               order by (q.queue = 'cuidado') desc, (q.queue = 'velorio' and q.priority = 'alta') desc, (q.queue = 'estafa') desc, (q.queue in ('sop', 'repNeg') and q.priority = 'alta') desc, (q.subject_kind = 'retencion_legal') desc, (q.queue = 'ticket' and ${TK}.h is null), (q.queue = 'cambio' and q.priority = 'alta') desc, extract(epoch from now() - q.opened_at) / (${SLA_UNIDO} * 3600) desc, q.id
               limit ${CASOS_POR_PAGINA} offset ${(pag - 1) * CASOS_POR_PAGINA})) with ordinality as pg(id, orden)
       join queue_items q on q.id = pg.id ${UNE_TICKET}
       left join businesses b on b.id = q.business_id
       left join users u on u.id = q.assigned_to
       left join recommendations rc on q.queue = 'rec' and rc.id = entero_o_nulo(q.subject_id)
       left join categories c on c.id = rc.category_id
       left join sensitive_changes sc on q.subject_kind = 'sensitive_change' and sc.id = q.subject_id
       left join users su on sc.target_kind = 'user' and su.id = uuid_o_nulo(sc.target_id)
      order by pg.orden`,
    [colas, s.cities, !!f.mios, !!f.sinAsignar, s.id, !!f.vencidos, esAdmin(s)]);
  /* 25 dic · Cada renglón trae su inglés (en): lo pide el tipo, así que una cola nueva sin él no compila. */
  const rot = await rotuloReservado();
  const casos = r.rows.map((x0): CasoLista => {
    // Seguridad · S-99 · Lo reservado sale con su cola, su plazo y quién lo tiene: ni el negocio, ni el motivo, ni lo escrito. Una disputa se cuadra por su cobro.
    const x: FilaLista = x0.resv ? { ...x0, bname: rot, cover: null, sopr: null, chreason: null, chbiz: false, cflag: null, dpnum: null, dinc: x0.dinc ? `${x0.dinc.split("|")[0]}||` : null, fsig: x0.fsig ? `|${x0.fsig.split("|").slice(1).join("|")}` : null, dinc_en: null } : x0;
    const e = espera(x.opened_at, x.sla_h);
    const b = x.bname ?? "";
    const diaDp = (l: string) => horaAdmin(x.dpdue!, l.startsWith("en"), { day: "numeric", month: "short", hour: undefined, minute: undefined });
    const tk = (x.tk ?? "|").split("|");
    const di = (x.dinc ?? "||").split("|"), DK: Record<string, string> = { accidente: "Accidente", codigo: "Código del cliente", reclamo: "Reclamo", otro: "Incidencia", ubicacion: "Ubicación que no cuadra" };
    const fs = (x.fsig ?? "|").split("|"), pm = x.plmes?.split("|"), pl = pm ? { numero: pm[0]!, mes: pm[1]!, motivo: pm[2]!, cents: Number(pm[3]) } : null; // KG + JP · el mes del plan
    const t = x.queue === "entrega" ? { title: `${DK[di[0] ?? ""] ?? "Incidencia"}${di[1] ? ` · #${di[1]}` : ""}${b ? ` · ${b}` : ""}`, sub: di.slice(2).join("|") || "Incidencia de entrega", en: { title: `${C.INCIDENCIA_EN[di[0] ?? ""] ?? "Incident"}${di[1] ? ` · #${di[1]}` : ""}${b ? ` · ${b}` : ""}`, sub: x.dinc_en || "Delivery incident" } }
      // 9al-7 · Alcohol: lo que marcó el sistema (0444 › alcohol_casos), el más nuevo y cuántos motivos lleva el caso.
      // Ig-7 · Aviso de velorio: nunca el nombre de la persona en la lista.
      : x.queue === "velorio" ? { title: `Aviso de velorio · ${b}`, sub: x.priority === "alta" ? "Alguien pidió quitarlo · míralo primero" : "Publicado o cambiado · por revisar", en: { title: `Funeral notice · ${b}`, sub: x.priority === "alta" ? "Someone asked to remove it · look at it first" : "Posted or changed · to review" } }
      : x.queue === "alc" ? { title: `Alcohol · ${x.uname ?? "Vecino"}`, sub: `${ALC_CASO[(x.alck ?? "|").split("|")[0] ?? ""] ?? "Lo marcó el sistema"}${Number((x.alck ?? "|").split("|")[1]) > 1 ? ` · ${(x.alck ?? "|").split("|")[1]} motivos` : ""}`, en: { title: `Alcohol · ${x.uname ?? "Neighbor"}`, sub: `${CASO_ALC[(x.alck ?? "|").split("|")[0] ?? ""]?.en ?? "The system flagged it"}${Number((x.alck ?? "|").split("|")[1]) > 1 ? ` · ${(x.alck ?? "|").split("|")[1]} reasons` : ""}` } }
      // 23 dic · Un negocio o una propiedad reportada: el motivo más grave y cuántos reportes.
      // Nunca el nombre ni el correo de quien avisó: solo el número (guardián derechosDeAutor).
      : x.queue === "dmca" ? { title: x.dmn ? `${x.subject_kind === "dmca_counter" ? "Respuesta al aviso" : "Aviso de derechos de autor"} · ${x.dmn.split("|")[0]}` : "Varios avisos de derechos de autor", sub: x.dmn?.endsWith("|1") && x.subject_kind === "dmca_notice" ? "Correo sin confirmar" : x.subject_kind === "dmca_counter" ? "Contranotificación" : x.dmn ? "Por revisar" : "Reincidencia: decide un Admin", en: { title: x.dmn ? `${x.subject_kind === "dmca_counter" ? "Reply to the notice" : "Copyright notice"} · ${x.dmn.split("|")[0]}` : "Several copyright notices", sub: x.dmn?.endsWith("|1") && x.subject_kind === "dmca_notice" ? "Email not confirmed" : x.subject_kind === "dmca_counter" ? "Counter-notice" : x.dmn ? "To review" : "Repeat case: an Admin decides" } }
      : x.queue === "repNeg" ? { title: `${x.subject_kind === "property" ? `Propiedad reportada · «${x.nrp?.es ?? "Propiedad"}»` : "Negocio reportado"} · ${b}`, sub: x.nrs ? "Es de un negocio tuyo: lo decide otra persona del equipo" : `${MOTIVOS_NEG[x.subject_kind === "property" ? "property" : "business"][x.nrm ?? "otro"]?.es ?? "Otra cosa"}${x.nrn > 1 ? ` · ${x.nrn} reportes` : ""}`, en: { title: `${x.subject_kind === "property" ? `Reported property · “${(x.nrp?.en || x.nrp?.es) ?? "Property"}”` : "Reported business"} · ${b}`, sub: x.nrs ? "It is about a business of yours: another team member decides it" : `${MOTIVOS_NEG[x.subject_kind === "property" ? "property" : "business"][x.nrm ?? "otro"]?.en ?? "Something else"}${x.nrn > 1 ? ` · ${x.nrn} reports` : ""}` } }
      : x.queue === "firmar" ? { title: `Por firmar${fs[0] ? ` · #${fs[0]}` : ""}${b ? ` · ${b}` : ""}`, sub: `${fs[1] ? `${fs[1]} firmó` : "Hay una firma"} para liberar la entrega de DoorDash · falta la segunda, de otra persona`, en: { title: `To sign · #${fs[0] || "—"}${b ? ` · ${b}` : ""}`, sub: `${fs[1] ? `${fs[1]} signed` : "There is one signature"} to release the DoorDash delivery · the second one, from another person, is missing` } }
      : x.queue === "ticket" ? { title: `${tk[0]} · ${TEMAS[tk[1] as Tema]?.corto.es ?? "Soporte"}${b ? ` · ${b}` : ""}`, sub: "Caso de Soporte", en: { title: `${tk[0]} · ${TEMAS[tk[1] as Tema]?.corto.en ?? "Support"}${b ? ` · ${b}` : ""}`, sub: "Support case" } }
      : x.queue === "sello" ? { title: `Sello · ${b}`, sub: "Las tres comprobaciones, antes de darlo", en: { title: `Badge · ${b}`, sub: "The three checks, before giving it" } }
      : x.queue === "nuevo" ? { title: b, sub: "Publicado desde la app · revisión ligera", en: { title: b, sub: "Posted from the app · light review" } }
      : x.queue === "lic" && x.subject_kind === "business" ? { title: `Inspección sin etiqueta · ${b}`, sub: "Ofrece la inspección del estado y no la ha declarado · no sale", en: { title: `Inspection without a label · ${b}`, sub: "Offers the state inspection and has not declared it · not shown" } }
      : x.queue === "lic" ? { title: `Licencia · ${b}`, sub: `${x.ltitle ?? "Licencia"} · ${licEstado(x.lst, x.lnext, x.lhoy!)}`, en: { title: `License · ${b}`, sub: `${x.ltitle_en ?? "License"} · ${licEstado(x.lst, x.lnext, x.lhoy!, true)}` } }
      : x.queue === "reclamo" ? { title: `Reclamo de una devolución · ${b}`, sub: "El negocio no está de acuerdo con una devolución al momento", en: { title: `Refund dispute · ${b}`, sub: "The business disagrees with an instant refund" } }
      : x.queue === "salud" ? { title: "Salud con un pedido", sub: "Una persona espera respuesta", en: { title: "Health with an order", sub: "Someone is waiting for an answer" } }
      : x.queue === "mano" ? { title: `Escrito a mano · ${b}`, sub: `«${x.vji?.es ?? "Artículo"}» · ${x.priority === "alta" ? "oculto hasta que se decida" : "publicado, para mirarlo"}`, en: { title: `Typed by hand · ${b}`, sub: `“${(x.vji?.en || x.vji?.es) ?? "Item"}” · ${x.priority === "alta" ? "hidden until decided" : "published, to look at"}` } }
      : x.queue === "vivienda" && x.subject_kind === "listing" ? { title: `Vivienda para mayores · ${b}`, sub: `Declaración de 62 o más por revisar · «${x.vji?.es ?? "Propiedad"}»`, en: { title: `Senior housing · ${b}`, sub: `62 or older statement to review · “${(x.vji?.en || x.vji?.es) ?? "Property"}”` } }
      : x.queue === "vivienda" ? { title: `Vivienda justa · ${b}`, sub: `${x.vjn} texto${x.vjn === 1 ? "" : "s"} frenado${x.vjn === 1 ? "" : "s"} en 30 días${x.vjf ? ` · «${x.vjf}»` : ""} · ${x.vjp ? `${x.vjp} publicado${x.vjp === 1 ? "" : "s"} por revisar` : "nada se publicó"}`, en: { title: `Fair housing · ${b}`, sub: `${x.vjn} text${x.vjn === 1 ? "" : "s"} stopped in 30 days${x.vjf ? ` · “${x.vjf}”` : ""} · ${x.vjp ? `${x.vjp} published to review` : "nothing was published"}` } }
      // El traspaso que pidió el dueño: se lee así, no como un pedido del equipo; si su cuenta se borra, el día (y sube al principio: orden de arriba).
      : x.queue === "cambio" && x.trp ? { title: `Traspaso · ${b}`, sub: `Lo pidió el dueño · quien lo recibe ya aceptó${x.trp.split("|")[1] ? ` · el dueño se borra el ${new Date(`${x.trp.split("|")[1]}T12:00:00Z`).toLocaleDateString("es-US", { timeZone: "UTC", day: "numeric", month: "short" })}` : ""}`, en: { title: `Transfer · ${b}`, sub: `The owner asked for it · the person receiving it already accepted${x.trp.split("|")[1] ? ` · the owner’s account is deleted on ${new Date(`${x.trp.split("|")[1]}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", day: "numeric", month: "short" })}` : ""}` } }
      : x.queue === "cambio" && x.subject_kind === "sensitive_change" ? { title: `${CAMBIO_L[x.sctype ?? ""] ?? "Cambio sensible"} · ${x.sname ?? b}`, sub: "Cambio sensible · lo aprueba otra persona", en: { title: `${C.CAMBIO_EN[x.sctype ?? ""] ?? "Sensitive change"} · ${x.sname ?? b}`, sub: "Sensitive change · another person approves it" } }
      : x.queue === "cambio" ? { title: `Reclamo · ${b}`, sub: "Cambio sensible · lo aprueba una persona", en: { title: `Claim · ${b}`, sub: "Sensitive change · a person approves it" } }
      : x.queue === "cuidado" ? { title: `Cuidado de niños · ${b}`, sub: "No cuidaron bien a su niño · directo a To'Latino", en: { title: `Childcare · ${b}`, sub: "Their child was not well cared for · straight to To'Latino" } }
      : x.queue === "salir" ? { title: `No le dejan cancelar · ${b}`, sub: "Membresía con la baja pedida en la app", en: { title: `They won’t let them cancel · ${b}`, sub: "Membership with cancellation requested in the app" } }
      : x.queue === "grupo" ? { title: `Grupos que no abrieron · ${b}`, sub: "3 o más grupos cancelados en 90 días", en: { title: `Groups that did not open · ${b}`, sub: "3 or more groups canceled in 90 days" } }
      : x.queue === "estafa" ? { title: `Posible estafa · ${b}`, sub: `${ESTAFA_L[x.sopr ?? ""] ?? "Le pidieron dinero"} · el anuncio está en pausa`, en: { title: `Possible scam · ${b}`, sub: `${C.ESTAFA_EN[x.sopr ?? ""] ?? "They were asked for money"} · the listing is paused` } }
      : x.queue === "fcancela" ? { title: `Fiestas canceladas · ${b}`, sub: "Canceló o no llegó a fiestas confirmadas · mira cada una", en: { title: `Canceled parties · ${b}`, sub: "Canceled or missed confirmed parties · look at each one" } }
      : x.queue === "plantones" ? { title: `Plantones · ${b}`, sub: "3 o más «No vino» en 30 días · mira cada una", en: { title: `No-shows · ${b}`, sub: "3 or more “No-show” in 30 days · look at each one" } }
      : x.queue === "sop" && x.subject_kind === "business" ? { title: `Avisar por teléfono · ${b}`, sub: "Su cita de hoy se canceló y no lo han abierto", en: { title: `Notify by phone · ${b}`, sub: "Their appointment today was canceled and they have not opened the notice" } }
      : x.queue === "sop" ? { title: `${AYUDA_DE[x.sopk ?? "order"] ?? "Ayuda con un pedido"} · ${b}`, sub: x.sopr === "inseguro" ? "Se sintió inseguro · va directo a To'Latino" : "El cliente espera una respuesta", en: { title: `${C.AYUDA_EN[x.sopk ?? "order"] ?? "Help with an order"} · ${b}`, sub: x.sopr === "inseguro" ? "They felt unsafe · goes straight to To'Latino" : "The customer is waiting for an answer" } }
      : x.queue === "mesa" ? { title: `Mesas no respetadas · ${b}`, sub: `${UMBRAL_NOCHE} o más en 30 noches · mira cada una`, en: { title: `Tables not honored · ${b}`, sub: `${UMBRAL_NOCHE} or more in 30 nights · look at each one` } }
      : x.queue === "noid" ? { title: `Sin identificación · ${b}`, sub: `${UMBRAL_NOCHE} o más mesas con depósito en 30 noches`, en: { title: `No ID · ${b}`, sub: `${UMBRAL_NOCHE} or more tables with a deposit in 30 nights` } }
      : x.queue === "plan" ? { title: pl ? `Plan ${pl.numero} · ${mesLargo(pl.mes, false)} · $${(pl.cents / 100).toFixed(2)}` : `Mes de un plan · ${b}`, sub: `${b} · ${motivoMes(pl?.motivo ?? "").es}`, en: { title: pl ? `Plan ${pl.numero} · ${mesLargo(pl.mes, true)} · $${(pl.cents / 100).toFixed(2)}` : `A plan’s month · ${b}`, sub: `${b} · ${motivoMes(pl?.motivo ?? "").en}` } } /* dinero fijo: super admin */
      : x.queue === "renta" ? { title: `Renta por decidir · ${b}`, sub: "Días tarde, daño o devolución · no se cobra hasta decidirlo", en: { title: `Rental to decide · ${b}`, sub: "Late days, damage or return · nothing is charged until it is decided" } }
      : x.queue === "disputa" ? { title: `${x.resv ? `Disputa · cobro ${x.dpref ?? "—"}` : `Disputa · pedido #${x.dpnum ?? "—"}`} · $${((x.dpamt ?? 0) / 100).toFixed(2)}`, sub: `${b || "Negocio"} · ${MOTIVO[x.dpreason ?? "general"]?.es ?? "Otro motivo del banco"}${x.dpdue ? ` · responder antes del ${diaDp("es-US")}` : ""}`, en: { title: `${x.resv ? `Dispute · charge ${x.dpref ?? "—"}` : `Dispute · order #${x.dpnum ?? "—"}`} · $${((x.dpamt ?? 0) / 100).toFixed(2)}`, sub: `${b || "Business"} · ${MOTIVO[x.dpreason ?? "general"]?.en ?? "Another bank reason"}${x.dpdue ? ` · answer before ${diaDp("en-US")}` : ""}` } } /* dinero fijo: super admin */
      : x.queue === "chat" && x.subject_kind === "dm_thread" ? { title: "Mensajes entre vecinos", sub: `${x.chreason ? MOTIVO_DM[x.chreason] ?? "Otro motivo" : "Reporte"}${x.chn > 1 ? ` · ${x.chn} reportes` : ""} · Comunidad`, en: { title: "Messages between neighbors", sub: `${x.chreason ? C.DM_EN[x.chreason] ?? "Other reason" : "Report"}${x.chn > 1 ? ` · ${x.chn} reports` : ""} · Community` } }
      : x.queue === "chat" ? { title: `Mensajes reportados · ${b}`, sub: `${x.chreason ? MOTIVO_CHAT[x.chreason] ?? "Otro motivo" : "Reporte"}${x.chn > 1 ? ` · ${x.chn} reportes` : ""}${x.chbiz ? " · lo reportó el negocio" : ""}`, en: { title: `Reported messages · ${b}`, sub: `${x.chreason ? C.CHAT_EN[x.chreason] ?? "Other reason" : "Report"}${x.chn > 1 ? ` · ${x.chn} reports` : ""}${x.chbiz ? " · the business reported it" : ""}` } }
      // 5d · Comunidad: publicación o comentario reportado o marcado por una regla; una persona (repUsr); una apelación; una foto.
      : x.queue === "rep" && (x.subject_kind === "com_post" || x.subject_kind === "com_comment") ? { title: `${x.subject_kind === "com_post" ? "Publicación" : "Comentario"} de la Comunidad · «${(x.ctext ?? "").slice(0, 60)}»`, sub: subCom(x.cn, x.creason, x.cflag), en: { title: `Community ${x.subject_kind === "com_post" ? "post" : "comment"} · “${(x.ctext ?? "").slice(0, 60)}”`, sub: C.subComEn(x.cn, x.creason, x.cflag) } }
      : x.queue === "repUsr" ? { title: `Vecino reportado · ${x.uname ?? "Vecino"}`, sub: subCom(x.cn, x.creason, x.cflag), en: { title: `Reported neighbor · ${x.uname ?? "Neighbor"}`, sub: C.subComEn(x.cn, x.creason, x.cflag) } }
      : x.subject_kind === "baneo_revision" ? { title: `Revisión de número ${x.revnum}`, sub: "Pide usar el número de una cuenta borrada y baneada · lo decide un Admin", en: { title: `Number review ${x.revnum}`, sub: "Asks to use the number of a deleted and banned account · an Admin decides" } }
      : x.queue === "apel" ? { title: `Apelación ${(x.apel ?? "").split("|")[0]} · ${APELABLE[(x.apel ?? "|sanction").split("|")[1] as Apelable]?.es ?? "contenido"}`, sub: "Segunda revisión · la decide otra persona", en: { title: `Appeal ${(x.apel ?? "").split("|")[0]} · ${APELABLE[(x.apel ?? "|sanction").split("|")[1] as Apelable]?.en ?? "content"}`, sub: "Second review · another person decides it" } }
      // 6a · Eventos a revisar: un evento nuevo o un cambio que importa (la versión anterior sigue en vivo).
      : x.queue === "evtcx" ? { title: `Organizador que cancela · ${b}`, sub: "Canceló eventos con boletos vendidos · a cada comprador se le devolvió todo", en: { title: `Organizer who cancels · ${b}`, sub: "Canceled events with tickets sold · every buyer was refunded in full" } }
      : x.queue === "evtpago" && x.subject_kind === "business" ? { title: `Pagos congelados · ${b}`, sub: "Se frenó por seguridad: el negocio, un evento suyo o alguien de su equipo · los suelta el equipo con un motivo", en: { title: `Frozen payouts · ${b}`, sub: "Stopped for safety: the business, one of its events or someone on its team · the team releases them with a reason" } }
      : x.queue === "evtpago" ? { title: `Pago de evento retenido · ${b}`, sub: "Primer evento grande de un organizador nuevo · revisa antes de pagar", en: { title: `Event payout on hold · ${b}`, sub: "First large event from a new organizer · review before paying" } }
      : x.queue === "evt" ? { title: `Evento · ${(x.evt ?? "|").split("|").slice(1).join("|")}`, sub: `${b}${(x.evt ?? "").startsWith("cambio") ? " · cambio que importa · sigue en vivo la versión anterior" : " · nuevo · nada se publica antes"}`, en: { title: `Event · ${x.evt_en ?? ""}`, sub: `${b}${(x.evt ?? "").startsWith("cambio") ? " · important change · the previous version stays live" : " · new · nothing is published before"}` } }
      : x.subject_kind === "retencion_legal" ? { title: "Protección de menores", sub: "Foto, video o papel · lo decide un Admin", en: { title: "Child protection", sub: "Photo, video or document · an Admin decides" } }
      : x.queue === "medios" && x.mkind === "com_post" ? { title: "Foto de la Comunidad", sub: x.cflag ? x.cflag.split("|").slice(1).join("|") : "Espera revisión", en: { title: "Community photo", sub: x.cflag ? x.cflag.split("|").slice(1).join("|") : "Awaiting review" } }
      // 9t · La foto de un mensaje (cliente ↔ negocio) que el modelo marcó o no pudo revisar: la otra parte no la ve hasta decidir.
      : x.queue === "medios" && x.mkind === "chat" ? { title: `Foto de Mensajes${b ? ` · ${b}` : ""}`, sub: x.cflag ? x.cflag.split("|").slice(1).join("|") : "Espera revisión", en: { title: `Messages photo${b ? ` · ${b}` : ""}`, sub: x.cflag ? x.cflag.split("|").slice(1).join("|") : "Awaiting review" } }
      // 9t · La foto de un mensaje entre vecinos (Comunidad › Mensajes) que el modelo marcó o no pudo revisar.
      : x.queue === "medios" && x.mkind === "dm" ? { title: "Foto de Mensajes entre vecinos", sub: x.cflag ? x.cflag.split("|").slice(1).join("|") : "Espera revisión", en: { title: "Photo in messages between neighbors", sub: x.cflag ? x.cflag.split("|").slice(1).join("|") : "Awaiting review" } }
      : x.queue === "rep" ? { title: `Reseña reportada · ${b}`, sub: `${x.rpbiz ? "El negocio pidió revisarla" : MOTIVO_RESENA[x.rpreason ?? "otro"] ?? "Otro motivo"}${x.rpn > 1 ? ` · ${x.rpn} reportes` : ""}`, en: { title: `Reported review · ${b}`, sub: `${x.rpbiz ? "The business asked for a review" : C.RESENA_EN[x.rpreason ?? "otro"] ?? "Other reason"}${x.rpn > 1 ? ` · ${x.rpn} reports` : ""}` } }
      : x.queue === "medios" && x.subject_kind === "business_video" ? { title: `Video de presentación · ${b}`, sub: `Subió su video de presentación${x.vseg ? ` (${Math.round(x.vseg)} s)` : ""}.`, en: { title: `Intro video · ${b}`, sub: `Uploaded their intro video${x.vseg ? ` (${Math.round(x.vseg)} s)` : ""}.` } }
      : x.queue === "medios" ? { title: `Foto marcada · ${b}`, sub: `${MOTIVO_FOTO[x.mreason ?? "otro"] ?? "Otro motivo"}${x.mnote ? ` · «${x.mnote}»` : ""}${x.nrep > 1 ? ` · ${x.nrep} reportes` : ""}`, en: { title: `Flagged photo · ${b}`, sub: `${C.FOTO_EN[x.mreason ?? "otro"] ?? "Other reason"}${x.mnote ? ` · “${x.mnote}”` : ""}${x.nrep > 1 ? ` · ${x.nrep} reports` : ""}` } }
      : { title: x.rname ?? "", sub: `Recomendado por un vecino${x.rcat ? ` · ${x.rcat}` : ""}`, en: { title: x.rname ?? "", sub: `Recommended by a neighbor${x.rcat_en ? ` · ${x.rcat_en}` : ""}` } };
    return {
      id: x.id, queue: x.queue, ...t, priority: x.priority,
      who: x.subject_kind === "retencion_legal" || x.subject_kind === "baneo_revision" ? { name: "Equipo", en: "Team", initials: "E" } : x.subject_kind === "dm_thread" || x.subject_kind === "com_post" || x.subject_kind === "com_comment" || x.subject_kind === "appeal" || (x.queue === "medios" && (x.mkind === "com_post" || x.mkind === "dm")) ? { name: "Comunidad", en: "Community", initials: "C" }
        : x.queue === "medios" && x.mkind === "chat" && !b ? { name: "Mensajes", en: "Messages", initials: "M" }
        : x.subject_kind === "user" ? { name: x.uname ?? "Vecino", en: x.uname ?? "Neighbor", initials: (x.uname ?? "V").slice(0, 1) }
        // QA6 · Un caso de Soporte sin negocio mostraba una pastilla vacía: sale quien lo abrió (la persona).
        : x.queue === "ticket" && !b && x.tuname ? { name: x.tuname, initials: x.tuname.slice(0, 1) } : x.queue === "rec" ? { name: x.rname ?? "", initials: (x.rname ?? "?").slice(0, 1) } : x.subject_kind === "sensitive_change" ? { name: x.sname ?? "", initials: (x.sname ?? "?").slice(0, 1) } : { name: b, image: x.cover ?? undefined, initials: b.slice(0, 1) },
      assignee: x.assignee, mine: x.assigned_to === s.id, esp: e, ...(x.queue === "ticket" && x.tk ? { tk: x.tk.split("|")[0] } : {}), ...(pl ? { plan: { ...pl, negocio: b } } : {}),
    };
  });
  return { casos, conteo, vencidos, total, hay: nHay, pag, porPagina: CASOS_POR_PAGINA };
}
/* El traspaso detrás de un cambio de dueño (null si lo pidió el equipo): las dos confirmaciones, desde cuándo se puede aplicar (72 h desde el aviso al dueño), el día en que la
   cuenta del dueño se borra y la cuenta de cobro que queda con el negocio. A nombre de quién está lo dice Stripe: aquí, sus 4 últimos y su estado. */
export type TraspasoCaso = { id: string; pidio: "dueno"; de: string; a: string | null; pedido: string; acepto: string | null; avisado: string | null; sinAviso: boolean; desde: string | null; ya: boolean; seBorra: string | null; estado: string;
  /* La cuenta de quien lo da y la de quien lo recibe, hoy: active · muted · suspended · banned · deleted_pending… Con la de quien lo da suspendida o baneada no se aplica. */
  cuentaDe: string; cuentaA: string | null;
  cobro: { cuenta: string; banco: string | null; estado: string; simulada: boolean } | null };
async function traspasoDelCambio(staff: string, cambio: string): Promise<TraspasoCaso | null> {
  const iso = (x: string) => `to_char((${x}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
  const { HORAS_AVISO } = await import("./negocio-cambios");
  return (await qAcceso<TraspasoCaso>({ equipo: staff },
    // nosemgrep: tolatino-sql-con-texto-interpolado — iso() solo recibe nombres de columna fijos de aquí
    `select t.id::text, 'dueno' as pidio, coalesce(nullif(trim(coalesce(d.first_name, '') || ' ' || coalesce(d.last_name, '')), ''), 'Dueño') as de,
            nullif(trim(coalesce(n.first_name, '') || ' ' || coalesce(n.last_name, '')), '') as a, t.status as estado,
            ${iso("t.created_at")} as pedido, ${iso("t.accepted_at")} as acepto, ${iso("t.owner_notified_at")} as avisado, t.owner_notified_at is null as "sinAviso",
            cuenta_estado(d.status, d.status_until) as "cuentaDe", cuenta_estado(n.status, n.status_until) as "cuentaA", ${iso("t.owner_notified_at + make_interval(hours => $2::int)")} as desde,
            coalesce(t.owner_notified_at + make_interval(hours => $2::int) <= now(), false) as ya, ${iso("d.delete_at")} as "seBorra",
            case when k.business_id is not null then jsonb_build_object('cuenta', k.stripe_account_id, 'banco', k.bank_last4, 'estado', k.status, 'simulada', k.simulated) end as cobro
       from negocio_traspasos t join users d on d.id = t.from_user left join users n on n.id = t.to_user left join stripe_accounts k on k.business_id = t.business_id
      where t.change_id = $1`, [cambio, HORAS_AVISO])).rows[0] ?? null;
}
/* 5d · Lo que dice un caso de la Comunidad en la lista: el motivo principal y cuántos reportes, o la regla que lo marcó. */
function subCom(n: number, reason: string | null, flag: string | null) {
  const [r, ...d] = (flag ?? "").split("|");
  const rep = n ? `${MOTIVO_REP[reason ?? "otro"] ?? "Otro motivo"}${n > 1 ? ` · ${n} reportes` : ""}` : "";
  return [rep, flag ? `Regla: ${REGLA_L[r!] ?? r} · ${d.join("|").slice(0, 80)}` : ""].filter(Boolean).join(" · ") || "Reporte";
}
/* 4ig · Licencias: por verificar (nueva o cambiada) o, si ya estaba verificada, su revisión por vencer (14 días) o vencida (el barrido las abre). */
export function licEstado(st: string | null, next: string | null, hoy: string, en = false) { // OA · hoy: el día en la ciudad de la licencia
  if (st !== "valid" || !next) return en ? "to verify" : "por verificar";
  const d = new Date(`${next}T12:00:00Z`).toLocaleDateString(en ? "en-US" : "es-US", { day: "numeric", month: "short", timeZone: "UTC" });
  if (en) return next < hoy ? `review overdue since ${d}` : `review due soon · ${d}`;
  return next < hoy ? `revisión vencida desde el ${d}` : `revisión por vencer · ${d}`;
}
/* 4if · Lo que dice la persona en una «Posible estafa» (para la lista; el detalle usa motivoAyuda). */
const ESTAFA_L: Record<string, string> = { ver: "Le cobraron por ver la propiedad", mudar: "Le pidieron más para mudarse de lo publicado", cobro: "Le pidieron dinero por la ayuda" };
export const CAMBIO_L: Record<string, string> = { deleteUser: "Borrar cuenta", mergeUser: "Fusionar cuentas", mergeBiz: "Fusionar negocios", changeCategory: "Cambio de categoría", transferOwner: "Transferir dueño" };
export const MOTIVO_FOTO: Record<string, string> = { no_es: "No es de este negocio", inapropiado: "Contenido inapropiado", datos: "Muestra datos personales", spam: "Es publicidad o spam", otro: "Otro motivo" };

/* Casos abiertos que ve la persona (contador de la barra y del menú). */
export async function casosAbiertos(s: Staff) {
  const vis = colasVisibles(s);
  if (!vis.length) return { n: 0, late: false };
  const r = await db().query<{ n: number; late: number }>(
    `select count(*)::int as n, count(*) filter (where extract(epoch from now() - q.opened_at) / (${SLA_UNIDO} * 3600) >= 1)::int as late
       from queue_items q ${UNE_TICKET} where q.status = 'open' and q.queue = any($1::text[]) and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[])) and ${LEGAL(3)} and ${NO_RESERVADO("$4")}`,
    [vis, s.cities, esAdmin(s), s.id]);
  return { n: r.rows[0]?.n ?? 0, late: (r.rows[0]?.late ?? 0) > 0 };
}

/* S-73 · Una ayuda resuelta, o de un consultorio (Salud) aunque siga abierta, que esta persona ($2) no ha abierto con motivo: ni qué pasó, ni lo escrito, ni las fotos. */
/* S-99 · Y la de toda operación reservada (lib/delicado-equipo.ts). */
const AYUDA_SALUD = `(exists (select 1 from businesses bs where bs.id = h.business_id and bs.category_id = 'NEG-SALUD') or ${CASO_DELICADO("h.operation_id", "h.business_id")})`;
const AYUDA_TAPADA = `((h.status = 'resolved' or ${AYUDA_SALUD}) and not exists (select 1 from break_glass g where g.staff_id = $2 and g.target_kind = 'help_request' and g.target_id = h.id::text and g.expires_at > now()))`;
/* De Salud y sin motivo vigente: ni qué pasó, ni cuánto pide, ni en qué quedó. */
const SAL_TAPADA = `(${AYUDA_SALUD} and ${AYUDA_TAPADA})`;

/* Seguridad · S-99 · De qué es un caso de las colas que juntan a una persona con un negocio, si está reservado y si quien mira ya lo abrió con motivo. null = no es de
   esas colas, o no está reservado. La llave de una operación va sellada. */
type DeCaso = { queue: Cola; subject_kind: string; subject_id: string };
/* La lista de un negocio reservado (sus plantones, sus noches, sus fiestas): ni la persona ni el número. */
async function sinPersona<T extends { num: string; quien: string }>(negocio: string | null, L: T[]): Promise<T[]> {
  const del = !!negocio && (await db().query<{ d: boolean }>(`select ${NEGOCIO_DELICADO("$1::text")} as d`, [negocio])).rows[0]?.d !== false;
  if (!del) return L;
  const rot = await rotuloReservado();
  return L.map((x) => ({ ...x, num: "", quien: rot, ...("uid" in x ? { uid: "" } : {}), ...("item" in x ? { item: null } : {}), ...("motivo" in x ? { motivo: null } : {}) }));
}
type Rsv = { id: string; del: boolean };
export async function reservaDeCaso(s: Staff, q: DeCaso): Promise<{ clase: ClaseCaso; id: string; abierto: boolean } | null> {
  const quien = { equipo: s.id }, p = [q.subject_id], cola: string = q.queue;
  let clase: ClaseCaso, x: Rsv | undefined;
  if (["sop", "cuidado", "salir", "estafa"].includes(q.queue)) { clase = "help_request"; x = (await qAcceso<Rsv>(quien, `select h.id::text as id, ${CASO_DELICADO("h.operation_id", "h.business_id")} as del from help_requests h where h.id = entero_o_nulo($1)`, p)).rows[0]; }
  else if (q.queue === "ticket") { // se abre con su número (TK-…); lo abierto se guarda con su id
    const k = (await qAcceso<Rsv & { num: string }>(quien, `select k.id::text as id, k.number as num, ${SOPORTE_DELICADO("k")} as del from support_cases k where k.id = entero_o_nulo($1)`, p)).rows[0];
    return k?.del ? { clase: "support_case", id: k.num, abierto: await casoAbierto(s.id, "support_case", k.id) } : null;
  }
  else if (q.queue === "disputa") { clase = "dispute"; x = (await qAcceso<Rsv>(quien, `select d.id::text as id, ${CASO_DELICADO("d.operation_id", "d.business_id")} as del from disputes d where d.id = entero_o_nulo($1)`, p)).rows[0]; }
  else if (q.queue === "chat" && q.subject_kind !== "dm_thread") { clase = "chat_thread"; x = (await qAcceso<Rsv>(quien, `select t.id::text as id, hilo_reservado(t.id) as del from chat_threads t where t.id = entero_o_nulo($1)`, p)).rows[0]; }
  else if (q.queue === "medios" && q.subject_kind === "media") { clase = "chat_thread"; x = (await qAcceso<Rsv>(quien, `select t.id::text as id, hilo_reservado(t.id) as del from chat_messages m join chat_threads t on t.id = m.thread_id where m.media_id = uuid_o_nulo($1) limit 1`, p)).rows[0]; }
  else if (q.queue === "renta") { clase = "operation"; x = (await qAcceso<Rsv>(quien, `select o.id::text as id, ${OPERACION_DELICADA("o")} as del from rentals r join operations o on o.id = r.operation_id where r.id = entero_o_nulo($1)`, p)).rows[0]; }
  else if (q.queue === "entrega") { clase = "operation"; x = (await qAcceso<Rsv>(quien, `select o.id::text as id, ${OPERACION_DELICADA("o")} as del from delivery_incidents i join operations o on o.id = i.operation_id where i.id = entero_o_nulo($1)`, p)).rows[0]; }
  else if (cola === "firmar") { clase = "operation"; x = (await qAcceso<Rsv>(quien, `select o.id::text as id, ${OPERACION_DELICADA("o")} as del from drive_deliveries dd join operations o on o.id = dd.operation_id where dd.id = entero_o_nulo($1)`, p)).rows[0]; }
  else if (cola === "salud") { clase = "health_report"; x = { id: q.subject_id, del: true }; }
  else return null;
  return x?.del ? { clase, id: clase === "operation" ? llaveOperacion(x.id) : x.id, abierto: await casoAbierto(s.id, clase, x.id) } : null;
}
/* Decidir un caso reservado exige tenerlo abierto (antes de la transacción de la decisión). null = adelante. */
export async function exigirCola(s: Staff, id: string): Promise<{ es: string; en: string; abrir: { clase: ClaseCaso; id: string } } | null> {
  if (!/^\d{1,18}$/.test(String(id))) return null;
  const q = (await db().query<DeCaso>(`select queue, subject_kind, subject_id from queue_items where id = $1::bigint`, [id])).rows[0], r = q ? await reservaDeCaso(s, q) : null;
  return r && !r.abierto ? { ...CERRADO, abrir: { clase: r.clase, id: r.id } } : null;
}

/* Un caso con lo que necesita su decisión. null = no existe o no es para esta persona. */
export async function caso(s: Staff, id: string) {
  if (!/^\d{1,18}$/.test(id)) return null;
  const q = (await db().query<{ id: string; queue: Cola; subject_kind: string; subject_id: string; business_id: string | null; city_id: string | null; opened_at: string; status: string; assigned_to: string | null; assignee: string | null; decision: string | null }>(
    `select q.id::text, q.queue, q.subject_kind, q.subject_id, q.business_id, q.city_id, q.opened_at, q.status, q.assigned_to, u.first_name as assignee, q.decision
       from queue_items q left join users u on u.id = q.assigned_to where q.id = $1 and ${NO_RESERVADO("$2")}`, [id, s.id])).rows[0];
  if (!q || !colasVisibles(s).includes(q.queue) || (s.cities.length && (!q.city_id || !s.cities.includes(q.city_id))) || casoSoloAdmin(s, q.subject_kind)) return null;
  // S-55 · Abrir un caso queda anotado antes de leer lo que trae (teléfonos, fotos, mensajes, documentos), sea de la cola que sea.
  await anotarLectura(s, "case", q.id, q.city_id);
  const sc = COLAS[q.queue].slaCfg, sla = sc ? await valor(sc) : COLAS[q.queue].sla;

  // 30 nov (0260 · LAUNCH 9b «Fusión 0258: lo que queda», (2) y (3)) · De quién es el caso (caso_partes): «suyoP», de su persona (quien lo pidió, de quien
  // trata, quien lo escribió o lo subió, la conversación…); «suyoN», de un negocio suyo. La pantalla no ofrece decidirlo ni «Tomar» (sí «Asignar a…», a
  // otra persona) y lo dice; las acciones lo exigen. Guardián equipoNoActuaSobreSuNegocio.
  const pk = await partesDelCaso(null, s.id, q.id);
  const [suyoP, suyoN] = await Promise.all([esSuPersona(db(), s.id, ...pk.cuentas), esSuNegocio(db(), s.id, ...pk.negocios)]);
  const quien = { ...q, esp: espera(q.opened_at, sla), sla, mine: q.assigned_to === s.id, puedeDecidir: s.puede("colas", "aprobar"), suyoP, suyoN, desconocido: pk.desconocido };
  const base = { ...quien, delicado: false, reservado: null as { clase: ClaseCaso; id: string } | null, abierto: null as { clase: ClaseCaso; id: string } | null };
  // Seguridad · S-99 · Reservado y sin abrir, en cualquier cola: de qué cola es, cuánto lleva y quién lo tiene. Ni la persona, ni el negocio, ni nada más sale de la base.
  const rv = await reservaDeCaso(s, q), llaveRv = rv ? { clase: rv.clase, id: rv.id } : null;
  if (rv && llaveRv) { base.delicado = true; if (rv.abierto) base.abierto = llaveRv; else { base.reservado = llaveRv; base.business_id = null; base.decision = null; } }
  if (rv && !rv.abierto) return { ...base, negocio: null, ...(rv.clase === "support_case" ? { tk: rv.id } : {}) };
  const negocio = base.business_id ? await negocioCorto(base.business_id) : null;
  // 7b · Un caso de Soporte se trabaja en Super Admin › Soporte (su ficha con el hilo, macros y notas).
  if (q.queue === "ticket") {
    const tk = (await db().query<{ num: string }>(`select number as num from support_cases where id = $1::bigint and not vivienda_oculta_a(id, $2::uuid)`, [enteroONulo(q.subject_id), s.id])).rows[0]?.num ?? null;
    return { ...base, negocio, tk };
  }
  // Ig-7 · Aviso de velorio: se lee declarando a la persona del equipo; cerrado, null. El de su propio negocio, tampoco.
  if (q.queue === "velorio") return { ...base, negocio, velorio: suyoN || pk.desconocido ? null : await (await import("./velorio")).velorioDeCaso(s.id, q.subject_id) };
  // 9dd-10 · Por firmar: la liberación a dos firmas de una entrega de DoorDash que espera la segunda. Firma solo quien nombró la primera persona (lib/drive-liberar.ts
  // lo vuelve a exigir todo); aquí solo se muestra y se ofrece lo que el servidor aceptaría.
  if (q.queue === "firmar") {
    const { FIRMA_HORAS, firmaDeCola } = await import("./drive-firmas");
    const f = q.status === "open" ? await firmaDeCola(s.id, q.subject_id, FIRMA_HORAS) : null;
    const puedeFirmar = !!f && f.mia && !f.suya && s.puede("tx", "aprobar") && (!s.ciudadesRol.length || s.ciudadesRol.includes(f.ciudad)) && !suyoP && !suyoN && !pk.desconocido;
    return { ...base, negocio, firmar: f, puedeFirmar };
  }
  // 23 dic · Negocios reportados: qué es, cómo está ahora, cuántas personas, sus motivos y sus notas (nunca quién reportó).
  if (q.queue === "dmca") {
    // 24 dic · Los datos de quien firma se leen solo aquí, con el caso abierto y declarando a la persona del equipo (dmca_private tiene RLS).
    // Quien es parte (lo publicó, es de su negocio, contestó o mandó el aviso) no recibe nada de la otra parte; con algo de otra ciudad, tampoco; con solo ver, sin los datos.
    const Dc = await import("./derechos"), av = q.subject_kind === "dmca_notice" ? q.subject_id : q.subject_kind === "dmca_counter" ? (await Dc.contraFila(q.subject_id))?.aviso ?? null : null;
    const parte = av ? await Dc.esParte(db(), s.id, av) : null, otraCiudad = !!av && !(await Dc.deSusCiudades(db(), s.cities, av));
    const ajeno = !suyoP && !suyoN && !pk.desconocido && !parte && !otraCiudad;
    const dmca = q.status === "open" && ajeno ? await Dc.datosDmca(s.id, q.subject_kind, q.subject_id, base.puedeDecidir) : null;
    return { ...base, suyoP: suyoP || parte === "persona", suyoN: suyoN || parte === "negocio", otraCiudad, negocio, dmca, esAdmin: s.role === "admin" };
  }
  if (q.queue === "repNeg") {
    const { datosRepNeg } = await import("./admin-rep-neg");
    // Si el negocio es suyo (o trabaja ahí), ni motivos ni notas ni cuántas personas: las leería el dueño.
    const repNeg = q.status === "open" && q.business_id && !suyoN && !suyoP ? await datosRepNeg(db(), q.subject_kind === "property" ? "property" : "business", q.subject_id, q.business_id) : null;
    return { ...base, negocio, repNeg, puedeOcultar: s.puede("neg", "retirar") };
  }
  // 9n · Incidencia de entrega: lo que pasó, la prueba (foto o código) y el repartidor; se resuelve aquí o en Repartidores.
  if (q.queue === "entrega") {
    const inc = await (await import("./repartidor-admin")).incidencia(s, q.subject_id);
    return { ...base, negocio, incidencia: inc, puedeResolver: s.puede("dlv", "editar") };
  }

  if (q.queue === "sello") {
    const v = (await db().query<{ status: string; checks: Record<string, boolean>; note: string | null }>(`select status, checks, note from verification_requests where id = $1::bigint`, [q.subject_id])).rows[0];
    return { ...base, negocio, sello: v ?? null };
  }
  if (q.queue === "cambio" && q.subject_kind === "sensitive_change") {
    // 9n-8 · El cambio de un NEGOCIO: fusionar (cuál queda y cuál se cierra), categoría (de → a) o dueño (el de hoy → el nuevo).
    const nb = (await db().query<{ id: string; type: string; reason: string; requested_by: string; quien: string | null; target_id: string; nombre: string; ciudad: string | null;
      dup_id: string | null; dup: string | null; de: string | null; a: string | null; dueno: string | null; nuevo: string | null; nuevo_tel: string | null; nuevo_id: string | null; dueno_id: string | null; mia: boolean }>(
      `select sc.id, sc.type, sc.reason, sc.requested_by, cuenta_que_queda(sc.requested_by) = cuenta_que_queda($2::uuid) as mia, nullif(trim(coalesce(r.first_name, '') || ' ' || coalesce(r.last_name, '')), '') as quien, sc.target_id, b.name as nombre, ci.name as ciudad,
              d.id as dup_id, d.name as dup, (select c1.name->>'es' from categories c1 where c1.id = sc.payload->>'from') as de, (select c2.name->>'es' from categories c2 where c2.id = sc.payload->>'to') as a,
              nullif(trim(coalesce(o.first_name, '') || ' ' || coalesce(o.last_name, '')), '') as dueno,
              coalesce(nullif(trim(coalesce(t.first_name, '') || ' ' || coalesce(t.last_name, '')), ''), 'Sin nombre') as nuevo, t.phone as nuevo_tel, t.id::text as nuevo_id,
              b.owner_user_id::text as dueno_id
         from sensitive_changes sc join users r on r.id = sc.requested_by join businesses b on b.id = sc.target_id left join cities ci on ci.id = b.city_id
         left join businesses d on d.id = sc.payload->>'dup' left join users o on o.id = b.owner_user_id left join users t on t.id = uuid_o_nulo(sc.payload->>'to')
        where sc.id = $1 and sc.target_kind = 'business'`, [q.subject_id, s.id])).rows[0];
    // 30 nov (0258 · revisión de Fable, I1) · «suya»: transferir un negocio suyo o hacia ella (su persona: su cuenta, sus fusionadas o la cuenta en que terminó). Sin
    // botones y con el candado; decidirCambio lo vuelve a exigir. Guardián equipoNoActuaSobreSuPersona.
    if (nb) return { ...base, negocio, cambioNeg: { ...nb, traspaso: nb.type === "transferOwner" ? await traspasoDelCambio(s.id, nb.id) : null, nuevo_tel: nb.nuevo_tel ? telefonoBonito(nb.nuevo_tel) : null, mio: nb.requested_by === s.id, retira: q.status === "open" && nb.mia && s.puede("neg", "editar"),
      suya: await esSuPersona(db(), s.id, ...(nb.type === "transferOwner" ? [nb.nuevo_id, nb.dueno_id] : [])) } };
    const sc = (await db().query<{ id: string; type: string; status: string; reason: string; created_at: string; requested_by: string; quien: string | null; target_id: string;
      nombre: string | null; phone: string; ciudad: string | null; creado: string; negocios: number; estado: string; hacia: string | null; hacia_id: string | null; ciudad_id: string | null;
      h_tel: string | null; h_ciudad: string | null; h_ciudad_id: string | null; h_creado: string | null; h_tz: string | null; tz: string | null; mia: boolean }>(
      `select sc.id, sc.type, sc.status, sc.reason, sc.created_at, sc.requested_by, cuenta_que_queda(sc.requested_by) = cuenta_que_queda($2::uuid) as mia, nullif(trim(coalesce(a.first_name, '') || ' ' || coalesce(a.last_name, '')), '') as quien, sc.target_id,
              nullif(trim(coalesce(h.first_name, '') || ' ' || coalesce(h.last_name, '')), '') as hacia, sc.payload->>'into' as hacia_id, h.phone as h_tel, hc.name as h_ciudad, hc.timezone as h_tz, h.home_city_id as h_ciudad_id, h.created_at as h_creado,
              nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as nombre, u.phone, ci.name as ciudad, ci.timezone as tz, u.home_city_id as ciudad_id, u.created_at as creado,
              (select count(*)::int from business_members m where m.user_id = u.id and m.status = 'active' and m.kind = 'owner') as negocios, u.status as estado
         from sensitive_changes sc join users a on a.id = sc.requested_by join users u on u.id = uuid_o_nulo(sc.target_id) left join cities ci on ci.id = u.home_city_id
         left join users h on h.id = uuid_o_nulo(sc.payload->>'into') left join cities hc on hc.id = h.home_city_id
        where sc.id = $1`, [q.subject_id, s.id])).rows[0];
    // 30 nov (0258 · revisión de Fable, I1) · «suya»: borrar o fusionar su cuenta, o fusionar otra hacia la suya. Sin botones y con el candado.
    if (!sc) return { ...base, negocio: null, cambio: null };
    // 23 dic (ADM-18) · Quien aprueba una fusión ve las DOS cuentas (la que se va y la que queda) y qué se mueve o se queda, contado con las listas de fusionar. El teléfono y
    // la ficha, solo con usr:ver y si la cuenta es de sus ciudades; si no, tapado (enmascarar, como en Repartidores) y sin enlace.
    const { h_tel, h_tz, tz, h_ciudad, h_ciudad_id, h_creado, ciudad_id, ...r } = sc;
    const { enmascarar } = await import("./reclamos");
    const ve = (c: string | null) => s.puede("usr", "ver") && (!s.cities.length || (!!c && s.cities.includes(c)));
    const tel = (p: string | null, c: string | null) => (!p ? "" : ve(c) ? telefonoBonito(p) : enmascarar(p) ?? "");
    const fusion = sc.type === "mergeUser" && sc.hacia_id ? {
      cuentas: [{ id: sc.target_id, queda: false, nombre: sc.nombre, tel: tel(sc.phone, ciudad_id), ciudad: sc.ciudad, alta: sc.creado, tz, ve: ve(ciudad_id) },
        { id: sc.hacia_id, queda: true, nombre: sc.hacia, tel: tel(h_tel, h_ciudad_id), ciudad: h_ciudad, alta: h_creado, tz: h_tz, ve: ve(h_ciudad_id) }],
      // Ya decidida, no hay nada que contar: lo que pasó queda en Privacidad de las dos.
      resumen: sc.status === "pending" ? await txAcceso({ equipo: s.id }, async (c) => {
        // S-113 · Todo lo que impide unirlas (al-unir.ts › porQueNo), en cuál de las dos y qué hacer, según lo que su rol y sus ciudades ven. Al aplicar se vuelve a mirar.
        const AU = await import("./datos/al-unir"), frena = (await AU.porQueNo(c, s, sc.target_id, sc.hacia_id!)).map(AU.unaLinea);
        return { ...(await (await import("./datos/fusionar")).resumenFusion(c, sc.target_id, sc.hacia_id!)), frena }; }) : null,
    } : null;
    return { ...base, negocio: null, cambio: { ...r, phone: tel(sc.phone, ciudad_id), fusion, mio: sc.requested_by === s.id, retira: q.status === "open" && sc.status === "pending" && sc.mia && s.puede("usr", "editar"), suya: await esSuPersona(db(), s.id, sc.target_id, sc.hacia_id) } };
  }
  if (q.queue === "cambio") {
    const cl = (await db().query<{ id: string; role: string; method: string; doc_kind: string | null; note: string | null; source: string; status: string; created_at: string;
      quien: string | null; quien_id: string; quien_tel: string; call_phone: string | null; had_owner: string | null; dueno_actual: string | null; notified: string | null; doc: boolean; dueno_id: string | null }>(
      `select cl.id, cl.role, cl.method, cl.doc_kind, cl.note, cl.source, cl.status, cl.created_at,
              nullif(trim(coalesce(u.first_name,'') || ' ' || coalesce(u.last_name,'')), '') as quien, u.id as quien_id, u.phone as quien_tel, cl.call_phone,
              nullif(trim(coalesce(o.first_name,'') || ' ' || coalesce(o.last_name,'')), '') as had_owner,
              nullif(trim(coalesce(d.first_name,'') || ' ' || coalesce(d.last_name,'')), '') as dueno_actual,
              cl.owner_notified_at as notified, cl.doc_media is not null as doc, b.owner_user_id::text as dueno_id
         from claims cl join users u on u.id = cl.user_id left join users o on o.id = cl.had_owner_id
         left join businesses b on b.id = cl.business_id left join users d on d.id = b.owner_user_id
        where cl.id = $1`, [q.subject_id])).rows[0];
    // 30 nov (0258 · revisión de Fable, I1) · «suya»: su propio reclamo o el de un negocio suyo. Sin botones y con el candado; decidirReclamo lo vuelve a exigir.
    return { ...base, negocio, reclamo: cl ? { ...cl, quien_tel: telefonoBonito(cl.quien_tel), suya: await esSuPersona(db(), s.id, cl.quien_id, cl.dueno_id) } : null };
  }
  // 0792 · El taller que ofrece la inspección del estado (o la de emisiones) y no ha declarado que está autorizado: qué servicios no salen. No hay licencia que verificar.
  if (q.queue === "lic" && q.subject_kind === "business") {
    const L = (await db().query<{ n: { es: string; en: string } }>(`select i.name as n from items i join service_templates t on t.id = i.template_id where i.business_id = $1 and i.removed_at is null and t.license_need = 'inspeccion_estado' order by i.sort, i.id limit 12`, [q.subject_id])).rows;
    return { ...base, negocio, inspSin: { servicios: L.map((x) => x.n) } };
  }
  if (q.queue === "lic") {
    const l = (await db().query<{ id: string; visto: string; status: string; title: string; can: string; number: string | null; label: string; checked: string | null; url: string; site: string; next: string | null; hoy: string; vence: string | null; estado: string; permiso: string[]; kind: string; local: boolean; dio: string | null; pideFecha: boolean; dicha: string | null; tramite: string | null; plazo: string | null; noVence: boolean; recomprobar: boolean; tope: string; chef: boolean; guia: { clase: string; ciudad: string | null; quien: { es: string; en: string }; url: string; confirmada: boolean }[] }>(
      `select l.id::text, case when ${SIN_FECHA_SQL("l", "k")} then 'sin_fecha' else l.status end as status, l.kind, ${VISTO_LIC_SQL("l")} as visto, k.local_issuer as local, l.issued_by as dio, l.expires_on::text as vence, l.recomprobar, ${RECOMPROBAR_TOPE_SQL("l")}::text as tope,
              ((k.local_issuer or not k.no_vence) and coalesce(l.expires_on < fecha_en_ciudad(l.city_id, now()), true)) as "pideFecha",
              l.fecha_dicha::text as dicha, l.renovacion_num as tramite, ${PLAZO_SQL("l", "k")} as plazo, k.no_vence as "noVence",
              -- el chef que cocina en casa del cliente (Chef privado): su control sigue; si su permiso aplica está por confirmar (docs/diseno/plan/permisos-de-comida.md), y se le dice al equipo
              (l.kind = 'comida_preparada' and exists (select 1 from businesses cb where cb.id = l.business_id and 'NEG-FOOD-04' = any(cb.subcategory_ids))) as chef,
              -- 0690 · quién da ese permiso en el estado que la dio y en la ciudad del negocio; el equipo ve también lo que está por confirmar
              coalesce((select jsonb_agg(jsonb_build_object('clase', g.license_class, 'ciudad', gc.name, 'quien', g.issuer, 'url', g.url, 'confirmada', g.confirmed) order by g.license_class, g.city_id nulls last)
                 from license_guides g left join cities gc on gc.id = g.city_id where g.state = coalesce(l.state, ci.state) and (g.city_id is null or g.city_id = l.city_id)
                  and g.license_class in (select r.license_class from license_rules r where r.kind = l.kind)), '[]'::jsonb) as guia, coalesce(l.state, ci.state) as estado,
              array(select distinct r.license_class from license_rules r where r.kind = l.kind order by 1) as permiso, coalesce(nullif(l.title, '{}'::jsonb), k.title)->>'es' as title, k.can->>'es' as can, l.number, k.number_label as label,
              l.checked_at as checked, k.registry_url as url, k.registry_site as site, l.next_review::text as next, hoy_en_ciudad(l.city_id)::text as hoy
         from licenses l join license_kinds k on k.key = l.kind join cities ci on ci.id = l.city_id where l.id = $1::bigint`, [q.subject_id])).rows[0];
    // 9al-7 · Una licencia de LICOR se verifica con dos personas contra el registro del PLCB (app/admin/ColasAlcohol.tsx): su detalle propio.
    const alcLic = l ? await (await import("./admin-alcohol")).licAlcDeLicencia(s, l.id) : null;
    return { ...base, negocio, licencia: l ?? null, alcLic, puedeLicAlc: s.puede("colas", "aprobar") && colasVisibles(s).includes("lic") && !suyoN && !suyoP && !pk.desconocido };
  }
  // 9al-7 · Alcohol: el caso de una persona que marcó el sistema (0444): sus motivos, sus declaraciones y revisiones, y si ya no puede pedir alcohol.
  if (q.queue === "alc") {
    const alc = q.subject_kind === "user" ? await (await import("./admin-alcohol")).alcDeCaso(s, q.id, q.subject_id) : null;
    return { ...base, negocio, alc, puedeQuitarAlc: s.puede("usr", "retirar") && !suyoP && !pk.desconocido };
  }
  // 5d · Comunidad: la foto que el modelo marcó o no pudo revisar (no se ve hasta decidir), la publicación o el comentario reportado o
  // marcado, la persona reportada y la apelación (lo apelado solo con la apelación abierta; un mensaje de vecino, solo ese mensaje).
  // 9t · La foto de un mensaje (privada): se ve por /api/mensajes/foto/{id}, que la deja pasar con este caso abierto y lo anota en la auditoría.
  // Solo la foto y su conversación por nombre: el hilo no se lee desde aquí (eso es con un reporte, cola «chat»).
  // S-47 · Lo retenido por protección de menores: sin miniatura; abrir la foto es un paso aparte, y queda en la auditoría.
  if (q.queue === "medios" && q.subject_kind === SOLO_ADMIN) return { ...base, negocio: null, legal: suyoP || suyoN ? null : await (await import("./retencion-decidir")).casoLegal(s.id, q.subject_id) };
  if (q.queue === "medios" && q.subject_kind === "media") {
    const fc = (await qAcceso<{ status: string; de: string; negocio: string | null; vecino: string | null; texto: boolean }>({ equipo: s.id }, 
      `select x.status, m.sender as de, b.name as negocio, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), 'Vecino') as vecino, m.body <> '' as texto
         from media x join chat_messages m on m.media_id = x.id join chat_threads t on t.id = m.thread_id join businesses b on b.id = t.business_id join users u on u.id = t.user_id
        where x.id = $1::uuid and x.owner_kind = 'chat'`, [uuidONulo(q.subject_id)])).rows[0];
    if (fc) {
      const marcas = (await db().query<{ regla: string; detalle: string; at: string }>(`select rule_key as regla, detail as detalle, created_at as at from mod_flags where target_kind = 'media' and target_id = $1 order by id desc limit 5`, [q.subject_id])).rows;
      return { ...base, negocio, fotoChat: { url: `/api/mensajes/foto/${q.subject_id}`, status: fc.status, de: fc.de, negocioN: fc.negocio, vecino: fc.vecino, texto: fc.texto, marcas } };
    }
    // 9t (19 nov) · La foto de un mensaje entre vecinos: solo la foto y quién la mandó (el nombre de la otra persona y el texto no se leen desde aquí:
    // los mensajes entre vecinos solo se leen con un reporte abierto, lib/admin-dm.ts).
    const fd = (await db().query<{ status: string; de: string }>(
      `select x.status, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), 'Vecino') as de
         from media x join users u on u.id = x.uploaded_by where x.id = $1::uuid and x.owner_kind = 'dm'`, [uuidONulo(q.subject_id)])).rows[0];
    if (fd) {
      const marcas = (await db().query<{ regla: string; detalle: string; at: string }>(`select rule_key as regla, detail as detalle, created_at as at from mod_flags where target_kind = 'media' and target_id = $1 order by id desc limit 5`, [q.subject_id])).rows;
      return { ...base, negocio: null, fotoDm: { url: `/api/mensajes/foto/${q.subject_id}`, status: fd.status, de: fd.de, marcas } };
    }
  }
  if (q.queue === "medios" && !q.business_id) {
    const f = (await db().query<{ url: string; status: string; post: string | null }>(`select m.url, m.status, case when m.owner_kind = 'com_post' then m.owner_id end as post from media m where m.id = $1::uuid`, [uuidONulo(q.subject_id)])).rows[0];
    const marcas = (await db().query<{ regla: string; detalle: string; at: string }>(`select rule_key as regla, detail as detalle, created_at as at from mod_flags where target_kind = 'media' and target_id = $1 order by id desc limit 5`, [q.subject_id])).rows;
    return { ...base, negocio: null, fotoCom: f ? { ...f, marcas } : null };
  }
  if (q.queue === "rep" && (q.subject_kind === "com_post" || q.subject_kind === "com_comment")) {
    return { ...base, negocio: null, com: await (await import("./admin-confianza")).casoComunidad(q.subject_kind, q.subject_id) };
  }
  // 30 nov (0258 · LAUNCH 9b «Fusión 0256: lo que queda», (1)) · «suya»: el reporte es sobre su propia persona (su cuenta, sus fusionadas en cadena o la cuenta
  // en que terminó): sin botones y con el candado; lo decide otra persona del equipo (decidirRepUsr lo vuelve a exigir). Guardián equipoNoActuaSobreSuPersona.
  if (q.queue === "repUsr") return { ...base, negocio: null, persona: await (await import("./admin-confianza")).casoPersona(q.subject_id), banea: s.role === "admin", suya: await esSuPersona(db(), s.id, q.subject_id) };
  // 6a · Eventos a revisar: el evento (o el cambio que espera) con todo lo que hace falta para decidir.
  if (q.queue === "evt") return { ...base, negocio, evt: await (await import("./evt-revision")).eventoAdmin(s, q.subject_id), puedeEvt: s.puede("evt", "aprobar") };
  // 6e · Organizadores que cancelan: sus cancelaciones del plazo (qué, cuándo, motivo, órdenes y lo devuelto, el costo de la tarjeta que
  // puso To'Latino). Pagos de eventos retenidos: la liquidación y el historial del organizador. Nunca datos de compradores.
  if (q.queue === "evtcx" && q.business_id) {
    const L = (await db().query<{ t: string; eid: string; scope: string; motivo: string; at: string; ordenes: number; devuelto: number; costo: number }>(
      `select e.title->>'es' as t, e.id::text as eid, x.scope, x.reason_key as motivo, to_char(x.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, x.orders_n as ordenes, x.refunded_cents as devuelto, x.card_cost_cents as costo
         from event_cancellations x join events e on e.id = x.event_id where x.business_id = $1 and x.created_at > now() - make_interval(days => cfg_int('evt_cancelaciones_dias')) order by x.created_at desc limit 30`, [q.business_id])).rows;
    const o = (await db().query<{ bloqueado: string | null }>(`select blocked_reason as bloqueado from event_organizers where business_id = $1`, [q.business_id])).rows[0];
    return { ...base, negocio, evtcx: { L, bloqueado: o?.bloqueado ?? null, puedeBloquear: s.puede("evt", "retirar") } };
  }
  if (q.queue === "evtpago" && q.subject_kind === "business") return { ...base, negocio, congelado: await (await import("./frenar")).casoCongelado(q.subject_id), puedeSoltar: s.puede("tx", "aprobar") };
  if (q.queue === "evtpago") return { ...base, negocio, evtpago: await (await import("./evt-liquidacion")).casoLiquidacion(q.subject_id), puedeSoltar: s.puede("tx", "aprobar") };
  if (q.subject_kind === "baneo_revision") return { ...base, negocio: null, revision: await (await import("./huella-baneo")).revisionDeCaso(s.id, q.subject_id) };
  if (q.queue === "apel") {
    const ap = q.status === "open" ? await (await import("./apelaciones")).apelacionDeCaso(s.id, q.subject_id) : null;
    // 30 nov (0258) · Con toda su persona (su cuenta, sus fusionadas en cadena o la cuenta en que terminó): «mia», lo ocultó o sancionó ella; «suya», la
    // apelación es de ella. Las dos, sin botones y con su candado (decidirApelacion y la base lo vuelven a exigir). Guardián equipoNoActuaSobreSuPersona.
    // Seguridad · S-66
    const [sanciono, suya, hoy] = ap ? await Promise.all([esSuPersona(db(), s.id, ap.por), esSuPersona(db(), s.id, ap.uid), esSuPersona(db(), s.id, ap.por_hoy)]) : [false, false, false];
    const mia = sanciono || hoy;
    return { ...base, negocio: null, apel: ap ? { ...ap, mia, suya } : null };
  }
  if (q.queue === "medios" && q.subject_kind === "business_video") {
    // C-001 · El video de presentación: se ve con controles; aprobar o no aprobar con motivo.
    const v = await (await import("./video-negocio")).casoVideo(q.subject_id);
    return { ...base, negocio, video: v?.src ? { src: v.src, poster: v.poster, segundos: Number(v.segundos), status: v.status, pro: v.plan === "pro" } : null };
  }
  if (q.queue === "medios") {
    // R3 · Una foto que la revisión automática ocultó (capa 3, reportes) ya no tiene dirección pública: se ve por el visor privado /api/medios/revision/{id}
    // (esta persona del equipo la ve porque el caso está abierto; queda en la auditoría) y decidir la publica o la deja rechazada (decidirMedios).
    const m = (await db().query<{ url: string; status: string; visibles: number; oculta: boolean }>(
      `select case when m.rev_llave is not null and m.status in ('review', 'removed') then '/api/medios/revision/' || m.id::text else m.url end as url, m.status,
              (select count(*)::int from media x where x.owner_kind = 'business' and x.owner_id = m.owner_id and x.status = 'visible') as visibles,
              (m.rev_llave is not null and m.status in ('review', 'removed')) as oculta
         from media m where m.id = $1::uuid`, [q.subject_id])).rows[0];
    const reps = (await db().query<{ reason: string; note: string | null; at: string }>(
      `select reason, note, created_at as at from photo_reports where media_id = $1::uuid and status = 'open' order by created_at`, [q.subject_id])).rows;
    return { ...base, negocio, foto: m ?? null, reportes: reps };
  }
  // 1515 y 1516 · El reclamo de un negocio por una devolución al momento, y un reporte de salud sobre un pedido. Lo suyo o de su negocio no se le enseña.
  if (q.queue === "reclamo") return { ...base, negocio, reclamoDev: suyoN || suyoP || pk.desconocido ? null : await (await import("./ayuda-reclamo")).casoReclamo(s.id, q.subject_id), dinero: s.puede("tx", "aprobar") };
  if (q.queue === "salud") return { ...base, negocio, salud: suyoN || suyoP || pk.desconocido ? null : await (await import("./salud-pedido")).casoSalud(s.id, q.subject_id) };
  if (q.queue === "mano" && q.business_id) return { ...base, negocio, mano: await (await import("./escrito-a-mano")).casoEscrito(db(), q.subject_id, q.business_id) };
  if (q.queue === "plantones") {
    // 4ie · Las visitas marcadas «No vino» en 30 días: cuál, qué, para cuándo y cuándo se marcó. Nunca la nota ni la dirección del cliente.
    const L = (await db().query<{ num: string; que: string; item: string | null; dia: string; marcada: string; quien: string }>(
      `select o.number as num, o.details->>'what' as que, o.details->'item'->>'es' as item, (o.details->>'dia') || ' ' || lpad(((o.details->>'min')::int / 60)::text, 2, '0') || ':' || lpad(((o.details->>'min')::int % 60)::text, 2, '0') as dia,
              o.done_at::text as marcada, coalesce(nullif(u.first_name, ''), 'Cliente') as quien
         from operations o join users u on u.id = o.user_id where o.business_id = $1 and o.kind = 'visit' and o.status_detail = 'noshow' and o.done_at > now() - interval '30 days' order by o.done_at desc limit 30`, [q.business_id])).rows;
    const tot = (await db().query<{ n: number }>(`select count(*)::int as n from operations where business_id = $1 and kind = 'visit' and status = 'done' and done_at > now() - interval '30 days'`, [q.business_id])).rows[0]?.n ?? 0;
    const off = (await db().query<{ off: boolean }>(`select coalesce(modules_off ? 'svc', false) as off from businesses where id = $1`, [q.business_id])).rows[0]?.off ?? false;
    return { ...base, negocio, plantones: { L: await sinPersona(q.business_id, L), tot, pausado: off } };
  }
  if (q.queue === "vivienda" && q.business_id) {
    // 4ig · Vivienda justa: las frases frenadas de 30 días (qué frase, en qué propiedad, cuándo, quién del negocio) o la propiedad que se
    // declara vivienda para mayores. Nunca quién vive ni datos de quien pidió una visita.
    const v = await (await import("./vivienda-cola")).datosCasoVivienda(db(), q.subject_kind, q.subject_id, q.business_id, suyoN || !!(await db().query<{ x: boolean }>(`select $1 = any (vivienda_sus_negocios($2::uuid)) as x`, [q.business_id, s.id])).rows[0]?.x);
    // La dirección, solo a quien decide.
    if (v.propiedad && !base.puedeDecidir) v.propiedad.addr = null;
    return { ...base, negocio, vivienda: v };
  }
  if (q.queue === "grupo") {
    // 4eg · Los grupos que el lugar canceló en 90 días: cuál, cuándo, el motivo y a cuántos se les devolvió todo. Nunca datos de inscritos.
    const L = (await db().query<{ id: string; svc: string; label: string; inicio: string; motivo: string | null; at: string; n: number }>(
      `select g.id::text, i.name->>'es' as svc, g.label->>'es' as label, g.starts_on::text as inicio, g.cancel_reason as motivo, g.updated_at::text as at,
              (select count(*)::int from operations o where o.business_id = g.business_id and o.kind = 'enrollment' and o.cancel_reason = 'grupo' and (o.details->>'group_id' = g.id::text or o.details->>'alt_group_id' = g.id::text)) as n
         from class_groups g join items i on i.id = g.item_id where g.business_id = $1 and g.purpose = 'insc' and g.status = 'cancelled' and g.updated_at > now() - interval '90 days' order by g.updated_at desc limit 30`, [q.business_id])).rows;
    const off = (await db().query<{ off: boolean }>(`select coalesce(modules_off ? 'svc', false) as off from businesses where id = $1`, [q.business_id])).rows[0]?.off ?? false;
    return { ...base, negocio, grupos: { L, pausado: off } };
  }
  // DO-3 · Doctores: a quién llamar porque su cita de hoy se canceló (lib/salud-parada.ts).
  if (q.queue === "sop" && q.subject_kind === "business" && q.business_id) return { ...base, negocio, paradas: await (await import("./salud-parada")).porLlamar(q.business_id) };
  if (q.queue === "sop" || q.queue === "cuidado" || q.queue === "salir" || q.queue === "estafa") {
    // Ayuda con un pedido: la solicitud, lo que pidió, la respuesta del negocio (si hubo) y el pedido.
    // Citas (3e): también el monto que pide, la decisión del negocio, sus fotos y lo que se puede devolver a la tarjeta.
    // 23 dic (S-73) · Abrir la ficha deja su rastro antes de leer. Una ayuda RESUELTA enseña el resumen (qué pasó, qué pidió, cómo se resolvió); lo que escribieron y sus
    // fotos no salen de la base hasta que esta persona la reabre con motivo (break_glass, 10 minutos; lib/sistema/vidrio.ts).
    await (await import("./rastro-lectura")).rastroLectura(s.id, { kind: "help_request", id: q.subject_id, city: q.city_id, por: `Colas · caso ${q.id}` });
    const h = (await txAcceso({ equipo: s.id }, (c) => c.query<{ tapada: boolean; resolucion: string | null; number: string; reason: string | null; items: { n: string; q: number }[]; wants: string; body: string | null; status: string; reply: string | null; escalated_by: string | null; creada: string; num: string; total: number | null; quitados: number; aprobado: number | null; desde: boolean; hasta: number | null; quien: string; uid: string; cliente: string;
      k: "order" | "appointment" | "market_order" | "hold" | "party" | "trip" | "night" | "enrollment" | "visit" | "tickets"; amount: number | null; decision: string | null; offer: number | null; fotos: string[]; pago: number; otros: number; ya: { salido: number; sigue: boolean } | null; banco: "disputa" | "parte" | "devuelto" | null; retCamino: number; mesa: { monto: number; a: "cliente" | "local" | null } | null; /* No-1 · el depósito retenido de una mesa en revisión */ hid: string; salud: boolean; vidrio: boolean; visto: string; svc: string | null; rub: string | null; encargo: boolean; visitaPlan: boolean; garantiaPlan: boolean; dePlan: boolean; op: string; dada: boolean; deOtro: boolean /* la venta es de quien tenía antes el negocio: nadie la repone */; mes?: MesVisita | null; aparte?: number;
      // 22 dic (S4) · Ampliada (cuándo y cómo estaba), la rebaja acordada, en qué momento está la cita y, en marcha, cuánto se le puede rebajar.
      plazoH: number; ampliada: string | null; antes: (Omit<AyudaAntes, "wants"> & { wants: string }) | null; acuerdo: AyudaCita["acuerdo"]; etapa: Etapa; tope: number | null; ausencia: { motivo?: string; nota?: string; foto?: string } | null; vuelve: boolean; casa: boolean }>(
      `select ${AYUDA_TAPADA} as tapada, case when not (${AYUDA_SALUD} and ${AYUDA_TAPADA}) then h.resolution end as resolucion, h.number, case when not (${AYUDA_SALUD} and ${AYUDA_TAPADA}) or h.reason = 'noatendio' then h.reason end as reason, case when ${SAL_TAPADA} then '[]'::jsonb else h.items end as items, h.wants, case when not ${AYUDA_TAPADA} then h.body end as body, h.status, case when not ${AYUDA_TAPADA} then h.reply end as reply, h.escalated_by, h.created_at as creada, ${AYUDA_HORAS("h.")} as "plazoH", o.number as num, case when o.details->>'rubro' = 'salud' or ${AYUDA_SALUD} then null else o.total_cents end as total, ${cargosQuitadosSql("o")} as quitados, ${CITA_APROBADO("o")} as aprobado, ${CITA_DESDE("o")} as desde, ${CITA_HASTA("o")} as hasta,
              ${nombreOTel("u")} as quien, u.id::text as uid, o.user_id::text as cliente,
              o.kind as k, case when not ${SAL_TAPADA} then h.amount_cents end as amount, case when not ${SAL_TAPADA} then h.decision end as decision, case when not ${SAL_TAPADA} then h.offer_cents end as offer, case when o.details->>'rubro' = 'salud' or ${OPERACION_DELICADA("o")} then null else coalesce(o.details->'svc'->>'es', o.details#>>'{item,es}', o.details#>>'{title,es}') end as svc, coalesce(o.details->>'rubro', case o.kind when 'party' then 'fiesta' when 'trip' then 'trans' when 'night' then 'noche' when 'enrollment' then o.details->>'rubro' when 'market_order' then 'merc' when 'hold' then 'tienda' when 'tickets' then 'evt' end) as rub,
              case when ${AYUDA_TAPADA} then '{}'::text[] else ${FOTOS_AHORA_SQL} end as fotos, h.widened_at as ampliada, case when not ${AYUDA_TAPADA} then ${ANTES_SQL} end as antes, case when not ${SAL_TAPADA} then ${ACUERDO_SQL} end as acuerdo, ${ETAPA_SQL} as etapa, case when not ${AYUDA_TAPADA} then o.details->'ausencia' end as ausencia, ${DEP_VUELVE_SQL} as vuelve, ${A_DOMICILIO} as casa, case when o.kind = 'appointment' and coalesce(o.details->>'rubro', '') <> 'salud' then (select t.total from cita_total_final(o.id) t) end as tope,
              -- Un pedido del mercado puede tener dos cobros (el primero y lo de más con su OK) y una devolución sale contra uno solo: «pago» es lo más que se puede de uno (decidirSop elige el que alcanza); «otros», lo que queda en los demás (Transacciones).
              coalesce(case when o.kind = 'appointment' then ${QUEDA_CITA}
                when o.kind = 'market_order' then (select max(${TOPE_COBRO_SQL}) from payments p where p.operation_id = o.id and p.status in ('captured', 'partially_refunded'))
                else (select case when cobro_en_disputa(p.id) then 0 else cobro_tope_equipo(p.id) end from payments p where p.operation_id = o.id and p.kind <> 'tip' and p.status in ('captured', 'partially_refunded') order by p.id desc limit 1) end, 0)::int as pago,
              case when o.kind = 'market_order' then coalesce((select sum(${TOPE_COBRO_SQL}) - max(${TOPE_COBRO_SQL}) from payments p where p.operation_id = o.id and p.status in ('captured', 'partially_refunded')), 0)::int else 0 end as otros,
              -- Un pedido no se completa por partes (decidirSop › sigue): lo que ya salió por el caso es el único monto que admite.
              case when o.kind = 'market_order' then jsonb_set(${YA_DEL_CASO}, '{sigue}', 'false') when o.kind = 'appointment' then ${YA_DEL_CASO} end as ya,
              case when o.kind = 'appointment' then ${BANCO_CITA}
                 when o.kind = 'market_order' then (select case when bool_or(cobro_en_disputa(p.id)) then case when max(${TOPE_COBRO_SQL}) > 0 then 'parte' else 'disputa' end when sum(cobro_al_banco(p.id)) > 0 then 'devuelto' end from payments p where p.operation_id = o.id and p.status in ('captured', 'partially_refunded'))
                else (select case when cobro_en_disputa(p.id) then 'disputa' when cobro_al_banco(p.id) > 0 then 'devuelto' end from payments p where p.operation_id = o.id and p.kind <> 'tip' and p.status in ('captured', 'partially_refunded') order by p.id desc limit 1) end as banco,
              case when o.status = 'confirmed' and o.stage = 'on_the_way' then (select coalesce(sum(coalesce(p.held_cents, p.amount_cents)), 0)::int from payments p where p.operation_id = o.id and p.status = 'held') else 0 end as "retCamino",
              exists (select 1 from operation_encargos ee where ee.operation_id = o.id and ee.clase = 'encargo') as encargo, ${DE_PLAN_SQL} and not (o.details ? 'repuesta') and ${AYUDA_DE_HOY()} as "visitaPlan", ${AYUDA_DE_HOY()} is not true as "deOtro", ${DADA_DE_PLAN_SQL} and ${AYUDA_DE_HOY()} and h.wants = 'reponer' and (h.warranty_op_id is null or garantia_perdida(h.warranty_op_id)) as "garantiaPlan", o.kind = 'appointment' and o.details ? 'plan' as "dePlan", o.id::text as op, ${DADA_DE_PLAN_SQL} as dada,
              h.id::text as hid, (select jsonb_build_object('monto', p.amount_cents, 'a', case when o.status_detail = 'resuelta' then o.details->>'a_favor' end) from payments p where p.operation_id = o.id and p.kind = 'deposit' and o.kind = 'night' and o.status = 'done'
                and ((o.status_detail = 'en_ayuda' and p.status = 'held') or (o.status_detail = 'resuelta' and o.details->>'a_favor_caso' = $3))) as mesa, coalesce((select b.category_id = 'NEG-SALUD' from businesses b where b.id = h.business_id), false) as salud,
              exists (select 1 from break_glass g where g.staff_id = $2 and g.target_kind = 'help_request' and g.target_id = h.id::text and g.expires_at > now()) as vidrio, ${VISTO_AYUDA_SQL("h")} as visto
         from help_requests h join operations o on o.id = h.operation_id join users u on u.id = h.user_id where h.id = $1::bigint`, [q.subject_id, s.id, String(q.id)]))).rows[0];
    if (h && h.total != null) h.total = h.total - h.quitados; // pasó a pagarse en persona: sin los cargos de la app
    // S-111 · La visita de un plan que sí se dio: lo cobrado por su mes y hasta cuánto puede devolver el equipo (la misma cuenta que decidirSop). Lo pagado aparte en esa visita va en Transacciones.
    if (h?.dada) {
      const m = await mirarPagoDeVisita(h.op), tope = m?.que === "cobrado" && m.no !== "disputa" && m.no !== "camino" ? m.equipo : 0;
      h.mes = mesParaVer(m);
      if (tope > 0) { h.aparte = h.pago; h.pago = tope; } else if (m?.que === "cobrado" && m.no) h.pago = 0;
    }
    // 4if · «Posible estafa»: qué está en pausa (la propiedad o el carro, o «Pedir fecha» de la iglesia), desde cuándo, lo que vio la persona al
    // pedir (la copia del total) y cuántas otras ayudas directas tiene el negocio en 90 días. Nunca hay dinero que devolver: no pasó por la app.
    const pausa = q.queue === "estafa" ? (await db().query<{ kind: string | null; ref: string | null; at: string | null; fin: string | null; item: string | null; vivo: boolean | null; copia: Record<string, unknown> | null; otras: number }>(
      `select h.paused_kind as kind, h.paused_ref as ref, h.paused_at::text as at, h.unpaused_at::text as fin,
              case when h.paused_kind = 'item' then (select i.name->>'es' from items i where i.id = entero_o_nulo(h.paused_ref)) else 'Pedir fecha e inscripciones' end as item,
              case when h.paused_kind = 'item' then (select i.status = 'live' from items i where i.id = entero_o_nulo(h.paused_ref)) when h.paused_kind = 'svc' then not coalesce((select b.modules_off ? 'svc' from businesses b where b.id = h.business_id), false) end as vivo,
              case when o.kind = 'visit' then jsonb_strip_nulls(jsonb_build_object('rent', o.details->'rent_cents', 'dep', o.details->'deposit_cents', 'moveIn', o.details->'move_in_cents', 'price', o.details->'price_cents', 'otd', o.details#>'{puerta,otd}', 'item', o.details#>'{item,es}', 'que', o.details->'what')) end as copia,
              (select count(*)::int from help_requests x where x.business_id = h.business_id and x.id <> h.id and x.reason in ('ver', 'mudar', 'cobro') and x.created_at > now() - interval '90 days') as otras
         from help_requests h join operations o on o.id = h.operation_id where h.id = $1::bigint`, [q.subject_id])).rows[0] ?? null : null;
    // S-46 · Iglesias: a cuántas personas se les cancela lo pendiente si se confirma.
    const personasEstafa = pausa?.kind === "svc" && !pausa.fin && pausa.ref ? await (await import("./inscripciones")).personasInscSeguridad(db(), pausa.ref) : 0;
    // 7g · «Sugerir respuesta con El Compa» solo en la cola «sop» (nunca Cuidado de niños, No me dejan cancelar ni Posible estafa), para quien
    // resuelve (colas:aprobar), con la ayuda abierta, nunca de Salud, Profesionales ni inscripciones, y con el copiloto encendido y bajo el tope.
    // Lectura barata y con .catch: apagado, al tope o con un error, la ficha es la de siempre.
    // 2 dic (revisión de Fable de b2b309d, T1) · Ni en lo suyo (de su persona o de un negocio suyo: suyoP y suyoN de caso_partes, ya leídos arriba, sin
    // otra lectura; lo que no conoce, tampoco): copilotoSugerir lo rechaza y la ficha no lo ofrece. Guardián equipoNoActuaSobreSuNegocio.
    const copiloto = q.queue === "sop" && q.status === "open" && base.puedeDecidir && !base.suyoP && !base.suyoN && !base.desconocido && !!h && !base.delicado && h.k !== "enrollment" && !h.salud && h.rub !== "salud" && h.rub !== "pro"
      ? await import("./compa/copiloto").then((m) => m.copilotoDisponible({ ciudad: q.city_id, negocio: q.business_id })).catch(() => false) : false;
    // 30 nov (0258 · segunda revisión de Fable, I1) · «suya»: la ayuda es de su propia persona (su cuenta, una fusionada o la cuenta en que terminó). Sin
    // botones y con el candado; decidirSop, reponerSop, decidirEstafa y pausaEstafa lo vuelven a exigir. Guardián equipoNoActuaSobreSuPersona.
    // 23 dic · Boletos: lo que se puede devolver y quién lo paga, mirado en el servidor (lib/boletos-devolucion-equipo); al decidir se vuelve a mirar.
    const opB = h?.k === "tickets" && q.status === "open" && base.puedeDecidir && s.puede("tx", "aprobar") ? (await db().query<{ op: string }>(`select operation_id::text as op from help_requests where id = $1::bigint`, [q.subject_id])).rows[0]?.op : null;
    const devBoletos = opB ? await (await import("./boletos-devolucion-equipo")).previoEquipo(s.id, opB) : null;
    return { ...base, negocio, garantia: h && !h.tapada ? await (await import("./garantia-reclamo")).notaGarantia(h.num, null) : null, ayuda: h ?? null, devBoletos, puedeDinero: s.puede("tx", "aprobar"), pausa, personasEstafa, copiloto, suya: await esSuPersona(db(), s.id, h?.uid, h?.cliente) };
  }
  if (q.queue === "renta") {
    // Daño de una renta (4f-2): la herramienta, la foto, el monto, la nota del negocio, el depósito y el cliente.
    const r = (await db().query<{ numero: string; n: { es: string }; cents: number; nota: string | null; foto: string | null; dep: number; late: number; st: string | null; cliente: string; uid: string; dias: number; due: string; back: string | null; cliente_id: string;
      renta_st: string; p: number; rent: number; pick: string; salio: string | null; hoy: string; dicho: string | null; dicho_mi: number | null; dicho_foto: string | null; negado: boolean; revisa: boolean; recibida: string | null; late_d: number; late_pide: number; late_st: string | null; late_calla: boolean | null;
      dif: number; dif_dec: number | null; dmg_calla: boolean; dmg_dec: number | null; sin_dep: boolean; fijo: number | null; dicho_at: string | null; no_volvio_at: string | null; recibio_at: string | null; tz: string; visto: string }>(
      `select o.number as numero, ${VISTO_RENTA_SQL("r")} as visto, r.item_name as n, r.damage_cents as cents, r.damage_note as nota, m.url as foto, r.deposit_cents as dep, r.late_cents as late, r.damage_status as st,
              r.status as renta_st, r.price_cents as p, r.rent_cents as rent, r.pick_on::text as pick, (r.out_at at time zone ci.timezone)::date::text as salio, (now() at time zone ci.timezone)::date::text as hoy, r.said_on::text as dicho, r.said_miles as dicho_mi, ms.url as dicho_foto,
              r.not_back_at is not null as negado, to_char(r.said_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as dicho_at, to_char(r.not_back_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as no_volvio_at, (select to_char(e.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from operation_events e where e.operation_id = r.operation_id and e.kind = 'returned' and e.actor = 'business' order by e.id desc limit 1) as recibio_at, ci.timezone as tz, r.review_at is not null as revisa, r.received_on::text as recibida, r.late_days as late_d, r.late_asked_cents as late_pide, r.late_status as late_st, r.late_answer_by = 'silence' as late_calla, r.gap_cents as dif, r.gap_decided_cents as dif_dec,
              r.damage_timeout_at is not null as dmg_calla, r.damage_decided_cents as dmg_dec, r.hold_lost_at is not null as sin_dep, r.settle_cents as fijo,
              ${nombreOTel("u")} as cliente, u.id::text as uid, r.days as dias, r.due_on::text as due, r.back_at as back, o.user_id::text as cliente_id
         from rentals r join operations o on o.id = r.operation_id join users u on u.id = r.user_id join cities ci on ci.id = r.city_id left join media m on m.id = r.damage_photo left join media ms on ms.id = r.said_photo where r.id = $1::bigint`, [q.subject_id])).rows[0];
    // 30 nov (0258 · cuarta revisión de Fable, I2) · «suya»: la renta es de su propia persona; sin «Descontar» ni «No descontar» y con el candado (decidirRenta lo exige).
    // S-86 · Una disputa del banco abierta sobre un cobro de esta renta: quien decide lo ve (y si por eso la cuenta no se cobró sola, la pantalla lo dice).
    const disputaBanco = (await qAcceso<{ cents: number }>({ equipo: s.id }, `select d.amount_cents as cents from disputes d join payments p on p.id = d.payment_id join rentals r on r.operation_id = p.operation_id where r.id = $1::bigint and d.status in ('needs_response', 'under_review') order by d.id desc limit 1`, [q.subject_id])).rows[0]?.cents ?? null;
    return { ...base, negocio, renta: r ?? null, disputaBanco, puedeDinero: s.puede("tx", "aprobar"), suya: await esSuPersona(db(), s.id, r?.uid, r?.cliente_id) };
  }
  if (q.queue === "plan") {
    // KG + JP, pieza 6a · El mes del plan en revisión: su visita, su pago y qué hace cada decisión (lib/plan-cola.ts). «suya»: el plan es de su propia persona; sin botones (decidirPlanMes lo exige).
    const mes = await (await import("./plan-cola")).mesDeLaCola(s.id, q.subject_id);
    return { ...base, negocio, planMes: mes, puedeDinero: s.puede("tx", "aprobar"), suya: await esSuPersona(db(), s.id, mes?.persona) };
  }
  if (q.queue === "disputa") {
    // La disputa, el cliente y la evidencia que ya tenemos del pedido (línea de tiempo).
    const d = (await qAcceso<{ id: string; sid: string; amount: number; reason: string; status: string; due: string | null; num: string | null; uid: string | null; cliente: string | null; resp: string | null; sim: boolean; pagador: string | null }>({ equipo: s.id }, 
      `select d.id::text, d.stripe_dispute_id as sid, d.amount_cents as amount, d.reason, d.status, to_char(d.evidence_due_by at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as due,
              o.number as num, o.user_id::text as uid, nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as cliente, d.response_text as resp, d.simulated as sim,
              p.user_id::text as pagador
         from disputes d left join operations o on o.id = d.operation_id left join users u on u.id = o.user_id left join payments p on p.id = d.payment_id where d.id = $1::bigint`, [q.subject_id])).rows[0];
    // 9k · Los archivos que van al banco (recibo, conversación, constancia de entrega) y si ya se enviaron.
    const archivos = d ? await (await import("./disputas")).evidenciaArchivos(d.id) : [];
    // 30 nov (0258 · cuarta revisión de Fable, I1) · «suya»: la disputa es de un cobro de su propia persona (quien pagó o el dueño del pedido); sin «Responder» ni
    // «Aceptar» y con el candado (decidirDisputa lo exige).
    return { ...base, negocio, disputa: d ? { ...d, motivo: MOTIVO[d.reason]?.es ?? "Otro motivo del banco" } : null, evidencia: d ? await evidenciaDe(d.id, s.id) : null, archivos, puedeDinero: s.puede("tx", "aprobar"),
      suya: await esSuPersona(db(), s.id, d?.pagador, d?.uid) };
  }
  if (q.queue === "chat" && q.subject_kind === "dm_thread") {
    // 5c · Mensajes entre vecinos: solo con el caso y un reporte abiertos (lib/admin-dm.ts; guardián dmSoloConReporte).
    const dm = q.status === "open" ? await (await import("./admin-dm")).dmReportado(s.id, q.subject_id) : null;
    return { ...base, negocio: null, dm };
  }
  if (q.queue === "chat") {
    // La conversación reportada: solo se lee con el caso abierto (si ya se decidió, no se muestra el hilo).
    // 7f · Con las respuestas de El Compa marcadas (compa) y si El Compa está apagado en esta conversación (compa_off).
    const t = (await qAcceso<{ vecino: string; vecino_id: string; ctx: { es: string; en: string } | null; bloqueado: boolean; compa_off: string | null }>({ equipo: s.id }, 
      `select ${nombreOTel("u")} as vecino, u.id::text as vecino_id, t.context as ctx, t.blocked_at is not null as bloqueado,
              t.compa_off_reason as compa_off
         from chat_threads t join users u on u.id = t.user_id where t.id = $1::bigint`, [q.subject_id])).rows[0];
    // 9t · Con su foto: la dirección privada (/api/mensajes/foto/{id} la deja pasar con este caso y el reporte abiertos, y lo audita) y su estado.
    // 23 dic (S-73) · Y con un reporte abierto de ESTA conversación; el rastro va a la auditoría antes de leer el texto.
    const conReporte = q.status === "open" && !!t && !!(await db().query(`select 1 from content_reports cr where cr.target_kind = 'chat' and cr.target_id = $1 and cr.status = 'open' limit 1`, [q.subject_id])).rowCount;
    if (conReporte) await (await import("./rastro-lectura")).rastroLectura(s.id, { kind: "chat_thread", id: q.subject_id, city: q.city_id, por: `Colas · caso ${q.id}` });
    const msjs = conReporte ? (await qAcceso<{ id: string; de: string; t: string; at: string; oculto: boolean; quien: string | null; compa: boolean; foto: string | null; fst: string | null }>({ equipo: s.id }, 
      `select m.id::text, m.sender as de, m.body as t, m.created_at as at, m.hidden_at is not null as oculto, m.compa,
              (select coalesce(nullif(trim(coalesce(x.first_name, '')), ''), 'Equipo') from users x where x.id = m.sender_user_id and m.sender = 'business') as quien,
              case when f.status in ('visible', 'review') and f.purged_at is null then '/api/mensajes/foto/' || f.id::text end as foto, f.status as fst
         from chat_messages m left join media f on f.id = m.media_id where m.thread_id = $1::bigint order by m.id desc limit 60`, [q.subject_id])).rows.reverse() : [];
    const reps = (await db().query<{ reason: string; note: string | null; at: string; by_business: boolean; quien: string | null }>(
      `select cr.reason, cr.note, cr.created_at as at, cr.by_business, nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), '') as quien
         from content_reports cr join users u on u.id = cr.reporter_user_id where cr.target_kind = 'chat' and cr.target_id = $1 and cr.status = 'open' order by cr.created_at`, [q.subject_id])).rows;
    return { ...base, negocio, chat: t ? { ...t, msjs } : null, reportesC: reps };
  }
  if (q.queue === "rep") {
    // La reseña (sigue visible mientras se decide), su autor y los reportes abiertos.
    const r = (await db().query<{ stars: number; body: string; src: string; status: string; estado: string | null; autor: string; autor_id: string; reply: string | null; creada: string }>(
      `select r.stars, r.body, r.src, r.status, r.review_state as estado, r.user_id::text as autor_id, r.reply, r.created_at as creada,
              coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1), '')), ''), 'Vecino') as autor
         from reviews r join users u on u.id = r.user_id where r.id = $1::bigint`, [q.subject_id])).rows[0];
    // 29 nov (0246) · El que abre To'Latino solo (by_system: el «coi» de una fusión de cuentas) no es de quien lo lleva en reporter_user_id (quien aplicó
    // la fusión): sin su nombre ni la nota interna; la pantalla dice «To'Latino (automático)» y por qué, en ES/EN (guardián reporteDelSistema).
    const reps = (await db().query<{ reason: string; note: string | null; at: string; by_business: boolean; by_system: boolean; quien: string | null }>(
      `select cr.reason, case when cr.by_system then null else cr.note end as note, cr.created_at as at, cr.by_business, cr.by_system,
              case when cr.by_system then null else nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1), '')), '') end as quien
         from content_reports cr join users u on u.id = cr.reporter_user_id where cr.target_kind = 'review' and cr.target_id = $1 and cr.status = 'open' order by cr.created_at`, [q.subject_id])).rows;
    return { ...base, negocio, resena: r ?? null, reportesR: reps };
  }
  if (q.queue === "mesa" || q.queue === "noid") {
    // 4ne · Noche: lo que pasó en los últimos 30 días (cada noche con su número, lo que pasó, el depósito y si hubo ayuda) y si
    // mesas y lista ya están en pausa. Nunca el código de la puerta.
    const L = (await qAcceso<{ num: string; noche: string; k: string; pax: number; st: string; det: string | null; dep: number; pago: string | null; devuelto: number; quien: string; motivo: string | null; ayuda: string | null }>({ equipo: s.id }, 
      `select o.number as num, o.night_date::text as noche, o.details->>'k' as k, coalesce(o.party_size, 1) as pax, o.status as st, o.status_detail as det, coalesce(o.deposit_cents, 0) as dep,
              p.status as pago, coalesce(p.refunded_cents, 0) as devuelto, coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as quien,
              o.details->>'motivoNeg' as motivo, (select h.reason from help_requests h where h.operation_id = o.id) as ayuda
         from operations o join users u on u.id = o.user_id left join payments p on p.operation_id = o.id and p.kind = 'deposit'
        where o.business_id = $1 and o.kind = 'night' and o.night_date > hoy_en_ciudad(o.city_id) - 30 and ${INCIDENTE_SQL[q.queue]}
        order by o.night_date desc, o.id desc limit 50`, [q.business_id])).rows;
    const off = (await db().query<{ off: boolean }>(`select coalesce(modules_off ? 'rsv', false) as off from businesses where id = $1`, [q.business_id])).rows[0]?.off ?? false;
    return { ...base, negocio, noche: { L: await sinPersona(q.business_id, L), pausado: off } };
  }
  if (q.queue === "fcancela") {
    // FI-1a · Las fiestas confirmadas que canceló o a las que no llegó en el período, con lo que pasó con el depósito, y si «Pedir fecha» ya está en pausa.
    const L = (await qAcceso<{ num: string; dia: string; k: string; cx: string; faltan: number; dep: number; devuelto: number; quien: string; uid: string; motivo: string | null }>({ equipo: s.id },
      `select o.number as num, (o.scheduled_at at time zone ci.timezone)::date::text as dia, coalesce(o.details->'svc'->>'es', 'Fiesta') as k, o.cancel_reason as cx, ceil(extract(epoch from o.scheduled_at - o.cancelled_at) / 86400)::int as faltan,
              coalesce(o.deposit_cents, 0) as dep, coalesce(p.refunded_cents, 0) as devuelto, coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as quien, u.id::text as uid,
              coalesce(o.details->>'motivoNeg', o.details->>'motivoEq') as motivo
         from operations o join cities ci on ci.id = o.city_id join users u on u.id = o.user_id left join payments p on p.operation_id = o.id and p.kind = 'deposit'
        where o.business_id = $1 and ${FALLO_FIESTA} and o.cancelled_at > now() - make_interval(days => ${cfgSql("fiesta_cancelan_dias")}) order by o.cancelled_at desc limit 50`, [q.business_id])).rows;
    const e = (await db().query<{ off: boolean; baja: boolean }>(`select coalesce(b.modules_off ? 'svc', false) as off, coalesce(f.baja_hasta > now(), false) as baja from businesses b left join fiesta_settings f on f.business_id = b.id where b.id = $1`, [q.business_id])).rows[0];
    return { ...base, negocio, fcancela: { L: await sinPersona(q.business_id, L), pausado: e?.off ?? false, baja: e?.baja ?? false } };
  }
  if (q.queue === "rec") {
    const r = (await db().query<{ business_name: string; cat: string | null; cat_id: string | null; where: string | null; address: string | null; contact_phone: string | null; how_known: string | null; note: string | null; ciudad: string; by_user_id: string; quien: string | null; reveal_me: boolean; is_mine: boolean }>(
      `select r.business_name, c.name->>'es' as cat, r.category_id as cat_id, r."where", r.address, r.contact_phone, r.how_known, r.note, ci.name as ciudad, r.by_user_id,
              nullif(trim(coalesce(u.first_name,'') || ' ' || coalesce(left(u.last_name, 1), '')), '') as quien, r.reveal_me, r.is_mine
         from recommendations r join cities ci on ci.id = r.city_id left join categories c on c.id = r.category_id left join users u on u.id = r.by_user_id
        where r.id = $1::bigint`, [q.subject_id])).rows[0];
    // ¿Ya existe? Nombre parecido (trigramas) en la misma ciudad, o el mismo teléfono.
    const parecidos = r ? (await db().query<{ id: string }>(
      `select b.id from businesses b where b.city_id = $1 and b.status not in ('merged') and (similarity(lower(b.name), lower($2)) > 0.35 or ($3::text is not null and b.phone = $3))
        order by similarity(lower(b.name), lower($2)) desc limit 3`, [q.city_id, r.business_name, r.contact_phone])).rows : [];
    return { ...base, negocio: null, rec: r ?? null, parecidos: await Promise.all(parecidos.map((p) => negocioCorto(p.id))) };
  }
  return { ...base, negocio };
}
export type Caso = NonNullable<Awaited<ReturnType<typeof caso>>>;

/* Lo que se muestra de un negocio en una fila o en el detalle de un caso. */
export async function negocioCorto(id: string) {
  const b = (await db().query<{
    id: string; name: string; cat: string; cat_id: string; subs: string | null; address: string | null; phone: string | null; founded: number | null;
    fotos: number; reviews: number; plan: string; verified: boolean; status: string; origin: string; cover: string | null; trial: string | null; ciudad: string;
  }>(
    `select b.id, b.name, c.name->>'es' as cat, b.category_id as cat_id,
            (select string_agg(sc.name->>'es', ' · ' order by array_position(b.subcategory_ids, sc.id)) from subcategories sc where sc.id = any(b.subcategory_ids)) as subs,
            b.address, b.phone, b.founded_year as founded, coalesce(s.photo_count, 0) as fotos, coalesce(s.review_count, 0) as reviews,
            coalesce(s.plan, 'free') as plan, coalesce(s.verified, false) as verified, b.status, b.origin,
            (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as cover,
            b.category_attrs->'onb'->'trial'->>'until' as trial, ci.name as ciudad
       from businesses b join categories c on c.id = b.category_id join cities ci on ci.id = b.city_id left join business_stats_cache s on s.business_id = b.id
      where b.id = $1`, [id])).rows[0];
  return b ? { ...b, phone: telefonoBonito(b.phone) } : null;
}

/* 9n · Colas › Ajustes (solo un Admin): quién ve cada cola (queue_roles), los roles, los feriados del equipo y las ciudades. Los plazos, en
   Configuración › Colas (un solo lugar). */
export type AjustesColas = { roles: { key: string; nombre: string }[]; vis: Record<string, string[]>; feriados: { id: string; dia: string; ciudad: string | null; nombre: string }[]; ciudades: { id: string; nombre: string }[] };
export async function ajustesColas(): Promise<AjustesColas> {
  const [r, v, f, c] = await Promise.all([
    db().query<{ key: string; nombre: string }>(`select key, name->>'es' as nombre from staff_roles order by sort`),
    db().query<{ queue: string; roles: string[] | null }>(`select queue, array_agg(role order by role) filter (where allowed) as roles from queue_roles group by queue`),
    db().query<{ id: string; dia: string; ciudad: string | null; nombre: string }>(`select h.id::text, h.day::text as dia, ci.name as ciudad, h.name->>'es' as nombre from staff_holidays h left join cities ci on ci.id = h.city_id where h.status = 'active' and h.day >= hoy_en_ciudad(h.city_id) - 7 order by h.day limit 60`),
    db().query<{ id: string; nombre: string }>(`select id, name as nombre from cities order by name`),
  ]);
  return { roles: r.rows, vis: Object.fromEntries(v.rows.map((x) => [x.queue, x.roles ?? []])), feriados: f.rows, ciudades: c.rows };
}

