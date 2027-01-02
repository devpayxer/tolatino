import "server-only";
import { cargosQuitadosSql } from "./reparto-comun";
import { CITA_APROBADO, CITA_DESDE, CITA_HASTA } from "./cita-precio";
import { randomUUID } from "node:crypto";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { registroDelCaso, type RegistroEquipo } from "./reportar";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { tapar } from "./compa/tapar";
import { anotarLectura, lecturasDe, type Lectura } from "./lecturas-equipo";
import { db, tx } from "./db";
import { telefonoBonito } from "./panel";
import { NUM_TK, avisarCaso, horario, prometido } from "./soporte";
import { TEMAS, type Tema } from "./soporte-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";

/* 7b · Super Admin › Soporte (diseño Super Admin.dc.html secSop + la ficha `ticket` de Colas; fase7-compa.md §4 7b). Lo que el equipo ve y
   hace con un caso. Permisos (matriz role_permissions, sección «sop»): ver = sop:ver · responder, notas, tomar, resolver, unir, reabrir,
   ligar, escalar = sop:editar · macros y ocultar un mensaje = sop:aprobar · «Resolver y devolver» = sop:editar (con el tope de su rol) o
   tx:aprobar (Finanzas, Admin: hasta lo cobrado). EL TOPE LO DECIDE LA BASE al insertar en support_refunds (soporte_tope_devolver(rol) con
   el valor de Configuración de ese momento); aquí solo se dice. Ciudades: un miembro con ciudades solo ve casos de esas ciudades.
   Este es el ÚNICO archivo que lee las notas internas (guardián notaInternaNoSale). Toda escritura deja su AuditEntry en la misma
   transacción; los mensajes del equipo también pasan por tapar(). */
type Bi = { es: string; en: string };
/* otra: ese intento terminó sin devolver lo que pedía; la hoja pide otra llave y el siguiente toque es un intento nuevo. */
export type ResE = { ok: true; mensaje?: string; numero?: string } | { ok: false; mensaje: string; otra?: true };
const no = (mensaje: string, otra = false): ResE => ({ ok: false, mensaje, ...(otra ? { otra: true as const } : {}) });
/* La misma llave con otro monto mientras la primera sigue en camino: se dice en camino, nunca devuelta. */
const YA_VA = (E2: E2T, n: number) => E2(`Con este envío ya va en camino una devolución de ${money(n)}. No se mandó nada más: actualiza en un momento.`, `This request already has a ${money(n)} refund on its way. Nothing else was sent: refresh in a moment.`);
const ISO = (x: string) => `to_char((${x}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const limpio = (t: unknown, max: number) => String(t ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, max);
import { usd as __usd_money, centavosDeTexto, MONTO_MAL } from "./dinero-comun";
import { esSuNegocio, esSuPersona, susNegocios, vendioEsosBoletos } from "./su-persona";
import { COBROS_TX } from "./devolver-equipo";
import { idioma } from "./idioma";
import { ABIERTO, alDia, rotuloReservado, SOPORTE_DELICADO } from "./delicado-equipo";
import { exigirAbierto } from "./sistema/vidrio";
export const money = __usd_money;
const CIUDAD = (p: string) => `(cardinality(${p}::text[]) = 0 or c.city_id = any(${p}::text[]))`;
const puedeVer = (s: Staff) => s.puede("sop", "ver");
const puedeEditar = (s: Staff) => s.puede("sop", "ver") && s.puede("sop", "editar");
const puedeDevolverRol = (s: Staff) => s.puede("sop", "ver") && (s.puede("sop", "editar") || s.puede("tx", "aprobar"));
/* 30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (2); la DECISIÓN TOMADA de REVISION «Soporte de lo tuyo») · De quién es un caso de Soporte, en UN lugar
   (lo leen abrir(), la ficha, la lista y «Tomar siguiente»): sus cuentas son la de quien lo abrió y la de la clienta de la operación ligada; sus negocios,
   el del panel desde el que se abrió, el de la operación ligada y el de la ayuda ligada. Con c = support_cases, o = operations y h = help_requests
   (PARTES_SOP). Guardián equipoNoActuaSobreSuNegocio. */
const PARTES_SOP = `left join operations o on o.id = c.operation_id left join help_requests h on h.id = c.help_request_id`;
const CUENTAS_SOP = `array_remove(array[c.user_id::text, o.user_id::text], null)`;
const NEGOCIOS_SOP = `array_remove(array[c.business_id, o.business_id, h.business_id, vivienda_reportado(c.id)], null)`;
/* Br-2 (1046) · Un reporte de vivienda contra un negocio suyo no existe para esa persona: ni en la lista, ni por su número, ni en Usuarios 360°. */
const SIN_REPORTE_SUYO = (p: string) => `not vivienda_oculta_a(c.id, ${p}::uuid)`;
type E2T = (a: string, b: string) => string;
const SUYO_P = (E2: E2T) => E2("Este caso es tuyo (lo abrió tu cuenta o una que se juntó con la tuya, o la operación ligada es tuya): lo atiende otra persona del equipo.", "This case is yours (your account or one merged with yours opened it, or the linked transaction is yours): another team member handles it.");
const LIGAR_SUYO = (E2: E2T) => E2("Esa operación (o esa ayuda) es tuya o de un negocio tuyo (tu cuenta o una que se juntó con la tuya, o eres su dueño o de su equipo): el caso lo liga otra persona del equipo.", "That transaction (or help request) is yours or about a business of yours (your account or one merged with yours, or you’re its owner or on its team): another team member links the case.");
const SUYO_N = (E2: E2T) => E2("Este caso es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo atiende otra persona del equipo.", "This case is about a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member handles it.");

/* ── Lista (Abiertos · Míos · Escalados · Resueltos) ── */
export type TabSop = "open" | "mine" | "esc" | "res";
export type FilaSop = {
  num: string; tema: Tema; status: string; priority: string; escalado: string | null; quien: string; negocio: string | null; // S-73 · la fila dice tema y número; el texto, al abrir el caso
  at: string; due: string; equipo: boolean; vencido: boolean; asignado: string | null; mio: boolean; r: number;
  suyo: boolean;   // 30 nov («Fusión 0260: lo que queda», (2)) · el caso es de su persona o de un negocio suyo: sale con el candado
};
export async function listaSoporte(s: Staff, f: { tab: TabSop; q?: string; alta?: boolean; venc?: boolean; tema?: Tema | null; antes?: string | null }) {
  if (!puedeVer(s)) return { filas: [] as FilaSop[], sig: null as string | null };
  const q = limpio(f.q, 60), cur = f.antes && /^\d{1,18}$/.test(f.antes) ? f.antes : null;
  const L = (await qAcceso<Omit<FilaSop, "suyo"> & { id: string; cuentas: string[]; negocios: string[] }>({ equipo: s.id }, 
    `select /* pantalla */ c.id::text, c.number as num, c.topic as tema, c.status, c.priority, c.escalated_to as escalado,
            coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Vecino') as quien, case when ${SOPORTE_DELICADO("c")} then $9::text else b.name end as negocio,
            ${ISO("c.created_at")} as at, ${ISO("c.sla_due_at")} as due, soporte_toca_equipo(c.status) as equipo,
            soporte_toca_equipo(c.status) and c.sla_due_at < now() as vencido, a.first_name as asignado, coalesce(c.assigned_staff_id = $2, false) as mio,
            case when soporte_toca_equipo(c.status) then extract(epoch from now() - coalesce(q.opened_at, c.created_at)) / greatest(extract(epoch from c.sla_due_at - coalesce(q.opened_at, c.created_at)), 60) else 0 end::float8 as r,
            ${CUENTAS_SOP} as cuentas, ${NEGOCIOS_SOP} as negocios
       from support_cases c join users u on u.id = c.user_id left join users a on a.id = c.assigned_staff_id left join businesses b on b.id = c.business_id ${PARTES_SOP}
       left join queue_items q on q.queue = 'ticket' and q.subject_kind = 'support_case' and q.subject_id = c.id::text and q.status = 'open'
      where ${CIUDAD("$1")} and not caso_reservado(c.id, $2::uuid) and ${SIN_REPORTE_SUYO("$2")}
        and case $3 when 'res' then c.status in ('resolved', 'merged') when 'mine' then c.status not in ('resolved', 'merged') and c.assigned_staff_id = $2
                    when 'esc' then c.status not in ('resolved', 'merged') and c.escalated_to is not null else c.status not in ('resolved', 'merged') end
        and ($4::boolean is not true or c.priority = 'alta') and ($5::boolean is not true or (soporte_toca_equipo(c.status) and c.sla_due_at < now()))
        and ($6::text is null or c.topic = $6) and ($7::bigint is null or c.id < $7::bigint)
        and ($8 = '' or c.number = upper($8) or u.first_name ilike $8 || '%' or u.last_name ilike $8 || '%' or (b.name ilike '%' || $8 || '%' and not ${SOPORTE_DELICADO("c")}))
      order by case when $3 = 'res' then 0 else (c.priority = 'alta')::int end desc, case when $3 = 'res' then 0 else soporte_toca_equipo(c.status)::int end desc,
               case when $3 = 'res' then null else c.sla_due_at end, c.id desc
      limit 61`, [s.cities, s.id, f.tab, !!f.alta, !!f.venc, f.tema && TEMAS[f.tema] ? f.tema : null, cur, q, await rotuloReservado()])).rows; // S-99 · lo reservado no dice el negocio ni se encuentra por él
  // 30 nov («Fusión 0260: lo que queda», (2)) · «suyo» por fila en memoria, con sus cuentas y sus negocios leídos UNA vez por página (la misma regla que
  // abrirAjeno: sus_cuentas de la cuenta en que terminó, como esSuPersona; sus_negocios, como esSuNegocio). Solo para mostrar: cada acción vuelve a preguntar.
  const [mias, mios] = L.length ? await Promise.all([db().query<{ c: string[] | null }>(`select sus_cuentas(cuenta_que_queda($1::uuid)) as c`, [s.id]).then((r) => new Set(r.rows[0]?.c ?? [])), susNegocios(db(), s.id)])
    : [new Set<string>(), new Set<string>()];
  const filas = L.slice(0, 60).map(({ cuentas, negocios, ...x }) => ({ ...x, suyo: cuentas.some((u) => mias.has(u)) || negocios.some((n) => mios.has(n)) }));
  return { filas, sig: f.tab === "res" && L.length > 60 ? L[59]!.id : null };
}
export async function kpisSoporte(s: Staff) {
  const r = (await db().query<{ abiertos: number; vencidos: number; mios: number; equipo: number; esc: number; mediana: number | null; resueltos: number; si: number; no: number }>(
    `select count(*) filter (where c.status not in ('resolved', 'merged'))::int as abiertos,
            count(*) filter (where soporte_toca_equipo(c.status) and c.sla_due_at < now())::int as vencidos,
            count(*) filter (where c.status not in ('resolved', 'merged') and c.assigned_staff_id = $2)::int as mios,
            count(*) filter (where soporte_toca_equipo(c.status))::int as equipo,
            count(*) filter (where c.status not in ('resolved', 'merged') and c.escalated_to is not null)::int as esc,
            (percentile_cont(0.5) within group (order by extract(epoch from c.first_reply_at - c.created_at)) filter (where c.created_at > now() - interval '7 days' and c.first_reply_at is not null))::float8 as mediana,
            count(*) filter (where c.status = 'resolved' and c.resolved_at > now() - interval '7 days')::int as resueltos,
            count(*) filter (where c.csat = 'yes' and c.csat_at > now() - interval '30 days')::int as si,
            count(*) filter (where c.csat = 'no' and c.csat_at > now() - interval '30 days')::int as no
       from support_cases c where ${CIUDAD("$1")} and not caso_reservado(c.id, $2::uuid) and (c.status not in ('resolved', 'merged') or c.resolved_at > now() - interval '30 days' or c.csat_at > now() - interval '30 days')`,
    [s.cities, s.id])).rows[0]!;
  // 7i · El plazo de 30 días (sin personas): primera respuesta dentro del plazo de horas hábiles, vencidos, desde El Compa. 9g · De la tabla que rehace
  // el barrido cada 10 minutos (soporte_analitica_dia_cache), no de la vista que agrupaba toda la historia en cada vista.
  const p = (await db().query<{ con: number; cumplido: number; vencido: number; casos: number; compa: number }>(
    `select coalesce(sum(con_respuesta), 0)::int as con, coalesce(sum(plazo_cumplido), 0)::int as cumplido, coalesce(sum(plazo_vencido), 0)::int as vencido,
            coalesce(sum(casos), 0)::int as casos, coalesce(sum(desde_compa), 0)::int as compa
       from soporte_analitica_dia_cache where dia >= (now() at time zone 'America/New_York')::date - 29 and (cardinality($1::text[]) = 0 or city_id = any($1::text[]))`, [s.cities])).rows[0]!;
  return { ...r, plazo30: p };
}

/* ── La ficha ── */
export type MsjEquipo = { id: string; sender: "user" | "staff" | "system"; body: string | null; oculto: boolean; motivoOculto: string | null; foto: string | null; internal: boolean; sys_key: string | null; vars: Record<string, string> | null; at: string; quien: string | null; macro: string | null };
type Bi2 = { es: string; en: string };
export type CasoEquipo = {
  alergia: import("./alergia-pedido").Peticion | null; // C-6 · la petición de alergia del pedido ligado
  id: string; num: string; tema: Tema; status: string; priority: string; origin: string; escalado: string | null; at: string; due: string; equipo: boolean; vencido: boolean;
  ciudad: string;   // 7g · la ciudad del caso (los interruptores del copiloto por ciudad)
  asignado: { id: string; nombre: string } | null; mio: boolean; primeraRespuesta: string | null; resuelto: { por: string | null; at: string | null }; csat: string | null;
  persona: { id: string; nombre: string; tel: string; ciudad: string | null; lang: string; desde: string; casos: number; estado: string };
  negocio: { id: string; name: string } | null; device: string | null; version: string | null; summary: string | null;
  op: { num: string; kind: string; status: string; total: number; desde: boolean; hasta: number | null; biz: string } | null; ayuda: { num: string; status: string; opnum: string } | null;
  pago: { id: string; status: string; amount: number; devuelto: number; tarjeta: string | null; disputa: boolean; parte: boolean; banco: number; queda: number } | null;
  tope: number | null; devueltoCaso: number; puedeDevolver: boolean; suya: boolean; suyoNeg: boolean;
  devBoletos: { opciones: Array<import("./boletos-devolucion-equipo").OpcionDev>; aviso: Bi2 | null } | null;   // 23 dic · con una orden de boletos: qué puede devolver el equipo y quién lo paga
  suyoP: boolean; suyoN: boolean;   // 30 nov («Fusión 0260: lo que queda», (2)) · de su persona o de un negocio suyo (las partes de abrirAjeno): sin ninguna acción
  devoluciones: { monto: number; quien: string | null; rol: string | null; status: string; at: string }[];
  unidoA: string | null; unidos: string[]; enlazado: string | null; msjs: MsjEquipo[]; historial: { quien: string | null; action: string; before: unknown; after: unknown; reason: string | null; at: string }[];
  macros: Macro[]; horas: number;
  lecturas: Lectura[];   // S-55 · quién del equipo abrió este caso (staff_reads)
  delicado: boolean; reservado: boolean;   // S-99 · es de una operación reservada · y quien mira no lo ha abierto: solo la persona, el tema, el estado y el plazo
  tapado: boolean;   // S-73 · resuelto y sin motivo vigente: en msjs va solo la última respuesta del equipo
  registro: RegistroEquipo;   // 8f · «Reportar un problema»: el registro técnico y de dónde salió la captura (support_case_logs)
};
export type Macro = { key: string; title: Bi; body: Bi; topic: Tema | null; on: boolean; at: string; quien: string | null };

export async function casoEquipo(s: Staff, numero: string): Promise<CasoEquipo | null> {
  if (!puedeVer(s) || !NUM_TK.test(numero)) return null;
  const c = (await db().query<Omit<CasoEquipo, "persona" | "op" | "ayuda" | "pago" | "msjs" | "historial" | "macros" | "tope" | "devoluciones" | "unidos" | "puedeDevolver" | "devBoletos" | "horas" | "asignado" | "suyoP" | "suyoN" | "tapado"> & {
    del: boolean; abierto: boolean; cuentas: string[]; negocios: string[];
    aid: string | null; anom: string | null; uid: string; unom: string; utel: string; uciudad: string | null; ulang: string; udesde: string; ucasos: number; uest: string;
    opnum: string | null; opk: string | null; opst: string | null; opdesde: boolean | null; ophasta: number | null; optot: number | null; opbiz: string | null; opbid: string | null; hnum: string | null; hst: string | null; hop: string | null; bid: string | null; bname: string | null }>(
    `select /* pantalla */ ${SOPORTE_DELICADO("c")} as del, ${ABIERTO("support_case", "$3", "c.id::text")} as abierto, c.id::text, c.number as num, c.topic as tema, c.status, c.priority, c.origin, c.escalated_to as escalado, ${ISO("c.created_at")} as at, ${ISO("c.sla_due_at")} as due, c.city_id as ciudad,
            soporte_toca_equipo(c.status) as equipo, soporte_toca_equipo(c.status) and c.sla_due_at < now() as vencido, c.assigned_staff_id::text as aid, a.first_name as anom,
            coalesce(c.assigned_staff_id = $3, false) as mio, ${ISO("c.first_reply_at")} as "primeraRespuesta", jsonb_build_object('por', c.resolved_by, 'at', ${ISO("c.resolved_at")}) as resuelto, c.csat,
            u.id::text as uid, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Vecino') as unom, u.phone as utel, ci.name as uciudad,
            coalesce(u.lang, 'es') as ulang, ${ISO("u.created_at")} as udesde, (select count(*)::int from support_cases x where x.user_id = u.id) as ucasos, u.status as uest,
            o.number as opnum, o.kind as opk, case when o.status = 'expired' and o.status_detail = 'sinmarcar' then 'sinmarcar' else o.status end as opst, coalesce(${CITA_APROBADO("o")}, case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end) - ${cargosQuitadosSql("o")} as optot, ${CITA_DESDE("o")} as opdesde, ${CITA_HASTA("o")} as ophasta, ob.name as opbiz, o.business_id as opbid,
            h.number as hnum, h.status as hst, ho.number as hop, b.id as bid, b.name as bname, c.device, c.app_version as version, c.summary,
            (select x.number from support_cases x where x.id = c.merged_into_id) as "unidoA", (select x.number from support_cases x where x.id = c.linked_case_id) as enlazado,
            ${CUENTAS_SOP} as cuentas, ${NEGOCIOS_SOP} as negocios
       from support_cases c join users u on u.id = c.user_id left join cities ci on ci.id = u.home_city_id left join users a on a.id = c.assigned_staff_id
       left join operations o on o.id = c.operation_id left join businesses ob on ob.id = o.business_id
       left join help_requests h on h.id = c.help_request_id left join operations ho on ho.id = h.operation_id
       left join businesses b on b.id = c.business_id
      where c.number = $1 and ${CIUDAD("$2")} and ${SIN_REPORTE_SUYO("$3")} and not caso_reservado(c.id, $3::uuid)`, [numero, s.cities, s.id])).rows[0];
  if (!c) return null;
  await anotarLectura(s, "support_case", c.num, c.ciudad);
  if (c.del && !c.abierto) {
    const [suyoP, suyoN, hs] = await Promise.all([esSuPersona(db(), s.id, ...c.cuentas), esSuNegocio(db(), s.id, ...c.negocios), db().query<{ h: number }>(`select cfg_int('soporte_sla_h') as h`)]);
    return { id: c.id, num: c.num, tema: c.tema, status: c.status, priority: c.priority, origin: c.origin, escalado: c.escalado, at: c.at, due: c.due, equipo: c.equipo, vencido: c.vencido, ciudad: c.ciudad,
      asignado: c.aid ? { id: c.aid, nombre: c.anom ?? "Equipo" } : null, mio: c.mio, primeraRespuesta: c.primeraRespuesta, resuelto: c.resuelto, csat: c.csat,
      persona: { id: c.uid, nombre: c.unom, tel: telefonoBonito(c.utel), ciudad: c.uciudad, lang: c.ulang, desde: c.udesde, casos: c.ucasos, estado: c.uest },
      alergia: null, negocio: null, device: null, version: null, summary: null, op: null, ayuda: null, pago: null, tope: 0, devueltoCaso: 0, puedeDevolver: false, suya: false, suyoNeg: false, suyoP, suyoN, devoluciones: [], devBoletos: null,
      unidoA: null, unidos: [], enlazado: null, delicado: true, reservado: true, tapado: false, msjs: [], historial: [], lecturas: [], macros: [], horas: hs.rows[0]?.h ?? 8, registro: null };
  }
  await (await import("./rastro-lectura")).rastroLectura(s.id, { kind: "support_thread", id: c.num, city: c.ciudad, por: `Soporte · ${c.num}` }); // S-73 · el rastro, antes de leer
  // S-73 · Resuelto (o unido a otro): el resumen y cómo se resolvió; el hilo, con el motivo vigente de quien mira.
  const tapado = ["resolved", "merged"].includes(c.status) && !(await (await import("./rastro-lectura")).motivoVigente(s.id, c.num));
  const [lecturas, M, P, R, H, mac, U, tope, hs] = await Promise.all([
    lecturasDe("support_case", c.num),
    qAcceso<MsjEquipo>({ equipo: s.id }, 
      `select m.id::text, m.sender, case when m.purged_at is not null and exists (select 1 from support_cases k join users u on u.id = k.user_id where k.id = m.case_id and u.status <> 'deleted') then '(Se borró: traía un dato que no se guarda.)' when m.purged_at is not null then '(Se borró: la cuenta se cerró hace más de 30 días.)' else m.body end as body, m.hidden_at is not null as oculto, m.hidden_reason as "motivoOculto",
              case when m.photo_media_id is not null then '/api/ayuda/foto/' || m.photo_media_id::text end as foto, m.internal, m.sys_key, m.vars, ${ISO("m.at")} as at,
              coalesce(st.first_name, us.first_name) as quien, m.macro_key as macro
         from support_messages m left join users st on st.id = m.staff_id left join users us on us.id = m.user_id
        where m.case_id = $1 and (not $2::boolean or m.id = (select x.id from support_messages x where x.case_id = $1 and x.sender = 'staff' and not x.internal and x.hidden_at is null order by x.at desc, x.id desc limit 1))
        order by m.at, m.id`, [c.id, tapado]),
    qAcceso<{ id: string; status: string; amount: number; devuelto: number; brand: string | null; l4: string | null; disputa: boolean; banco: number; queda: number }>({ equipo: s.id }, 
      `select p.id::text, p.status, p.amount_cents as amount, cobro_en_disputa(p.id) as disputa, cobro_al_banco(p.id) as banco, cobro_tope_equipo(p.id) as queda,
              cobro_devuelto(p.id) as devuelto, p.card_brand as brand, p.card_last4 as l4
         from support_cases c join payments p on p.operation_id = c.operation_id and p.user_id = c.user_id
        where c.id = $1 and p.status in ('captured', 'partially_refunded', 'refunded') and ($2::text[] is null and p.kind <> 'tip' or p.kind = any($2::text[])) order by (p.status <> 'refunded') desc, p.id desc limit case when $2::text[] is null then 1 else 200 end`, [c.id, c.opk === "appointment" ? COBROS_TX.appointment : null]),
    db().query<{ monto: number; quien: string | null; rol: string | null; status: string; at: string }>(
      `select r.amount_cents as monto, u.first_name as quien, r.staff_role as rol, r.status, ${ISO("r.created_at")} as at from support_refunds r left join users u on u.id = r.staff_id where r.case_id = $1 order by r.id`, [c.id]),
    db().query<{ quien: string | null; action: string; before: unknown; after: unknown; reason: string | null; at: string }>(
      `select u.first_name as quien, a.action, a.before, a.after, a.reason, ${ISO("a.at")} as at from audit_entries a left join users u on u.id = uuid_o_nulo(a.actor_id)
        where a.target_kind = 'support_case' and a.target_id = $1 order by a.at desc limit 20`, [c.num]),
    listaMacros(s, true),
    db().query<{ num: string }>(`select number as num from support_cases where merged_into_id = $1 order by id`, [c.id]),
    db().query<{ t: number | null }>(`select soporte_tope_devolver($1) as t`, [s.role]),
    db().query<{ h: number }>(`select cfg_int('soporte_sla_h') as h`),
  ]);
  const registro = !tapado && c.origin === "reporte_app" ? await registroDelCaso(c.id) : null;
  // 24 dic · Una cita suma todos sus cobros (depósito, visita, estimado, algo más); lo demás, su último cobro.
  const suma = (f: (x: (typeof P.rows)[number]) => number) => P.rows.reduce((n, x) => n + f(x), 0), hayDisputa = P.rows.some((x) => x.disputa), libre = suma((x) => (x.disputa ? 0 : x.queda));
  // disputa: no queda nada fuera de ella; parte: un cobro en disputa y otro que sí se puede devolver.
  const p = P.rows[0] && { ...P.rows[0], amount: suma((x) => x.amount), devuelto: suma((x) => x.devuelto), banco: suma((x) => x.banco), queda: libre, disputa: hayDisputa && !libre, parte: hayDisputa && libre > 0 };
  const devueltoCaso = R.rows.filter((x) => x.status !== "failed").reduce((a, x) => a + x.monto, 0);
  // null = sin tope del rol (hasta lo cobrado); 0 = su rol no devuelve. Nunca se confunden.
  const t = tope.rows.length ? tope.rows[0]!.t : 0;
  // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · «suyoNeg»: el caso es de un negocio suyo (lo abrió desde su panel, o el pedido es de
  // su negocio): sin «Resolver y devolver» y lo dice (resolverYDevolver lo exige). Guardián equipoNoActuaSobreSuNegocio.
  const suyoNeg = await esSuNegocio(db(), s.id, c.bid, c.opbid);
  // 30 nov («Fusión 0260: lo que queda», (2)) · El caso entero: de su persona o de un negocio suyo, con las mismas partes que abrirAjeno (que lo exige en cada
  // acción): la pantalla no ofrece tomar, responder, resolver, pasar, ligar, unir, ocultar ni reabrir, y lo dice; si lo tenía asignado, «Soltar».
  const opB = c.opk === "tickets" && puedeDevolverRol(s) ? (await db().query<{ op: string | null }>(`select operation_id::text as op from support_cases where id = $1`, [c.id])).rows[0]?.op ?? null : null;
  const [suyoP, suyoN] = await Promise.all([esSuPersona(db(), s.id, ...c.cuentas), esSuNegocio(db(), s.id, ...c.negocios)]);
  // C-6 · La petición de alergia del pedido ligado (dato de salud): solo con el permiso y la ciudad que comprueba peticionDe, y nunca en un caso suyo.
  const alergia = !tapado && c.opnum && c.opk === "order" && !suyoP && !suyoN ? await (await import("./alergia-pedido")).peticionDePedido(c.opnum, { equipo: s.id, cities: s.cities }) : null;
  return {
    alergia, id: c.id, num: c.num, tema: c.tema, status: c.status, priority: c.priority, origin: c.origin, escalado: c.escalado, at: c.at, due: c.due, equipo: c.equipo, vencido: c.vencido, ciudad: c.ciudad,
    asignado: c.aid ? { id: c.aid, nombre: c.anom ?? "Equipo" } : null, mio: c.mio, primeraRespuesta: c.primeraRespuesta, resuelto: c.resuelto, csat: c.csat,
    persona: { id: c.uid, nombre: c.unom, tel: telefonoBonito(c.utel), ciudad: c.uciudad, lang: c.ulang, desde: c.udesde, casos: c.ucasos, estado: c.uest },
    negocio: c.bid ? { id: c.bid, name: c.bname ?? "" } : null, device: c.device, version: c.version, summary: c.summary,
    op: c.opnum ? { num: c.opnum, kind: c.opk ?? "", status: c.opst ?? "", total: c.optot ?? 0, desde: c.opdesde === true, hasta: c.ophasta ?? null, biz: c.opbiz ?? "" } : null,
    ayuda: c.hnum ? { num: c.hnum, status: c.hst ?? "", opnum: c.hop ?? "" } : null,
    pago: p ? { id: p.id, status: p.status, amount: p.amount, devuelto: p.devuelto, disputa: p.disputa, parte: p.parte, banco: p.banco, queda: p.queda, tarjeta: p.brand && p.l4 ? `${p.brand.toUpperCase()} ·· ${p.l4}` : null } : null,
    // 30 nov (0258 · segunda revisión de Fable) · «suya»: el caso es de su propia persona; la pantalla no ofrece «Resolver y devolver» (resolverYDevolver lo exige).
    tope: t, devueltoCaso, puedeDevolver: puedeDevolverRol(s) && t !== 0 && !suyoNeg, suya: await esSuPersona(db(), s.id, c.uid), suyoNeg, suyoP, suyoN, devoluciones: R.rows,
    devBoletos: opB ? await (await import("./boletos-devolucion-equipo")).previoEquipo(s.id, opB) : null,
    unidoA: c.unidoA, unidos: U.rows.map((x) => x.num), enlazado: c.enlazado, delicado: c.del, reservado: false, tapado, msjs: M.rows, historial: H.rows, lecturas, macros: mac, horas: hs.rows[0]?.h ?? 8, registro,
  };
}

/* Los casos de una persona o de un negocio (Usuarios 360° y Negocios 360° › Soporte). */
export async function casosDe(s: Staff, x: { userId?: string; negocio?: string }) {
  if (!puedeVer(s)) return [];
  return (await qAcceso<{ num: string; tema: Tema | null; status: string; priority: string; at: string; dia: string; reservado: boolean }>({ equipo: s.id }, 
    `select ($2::uuid is null and ${SOPORTE_DELICADO("c")}) as reservado, case when $2::uuid is null and ${SOPORTE_DELICADO("c")} then '' else c.number end as num, c.topic as tema, c.status, c.priority, ${ISO("c.created_at")} as at, to_char(c.created_at at time zone zona_ciudad(c.city_id), 'YYYY-MM-DD') as dia
       from support_cases c where ${CIUDAD("$1")} and not caso_reservado(c.id, $4::uuid) and ($2::uuid is null or c.user_id = $2::uuid) and ($3::text is null or c.business_id = $3) and ($2::uuid is not null or $3::text is not null) and ${SIN_REPORTE_SUYO("$4")}
      order by c.id desc limit 30`, [s.cities, x.userId ?? null, x.negocio ?? null, s.id])).rows
    .map(({ dia, ...c }) => (c.reservado ? { ...c, at: dia } : c)).map((c) => (c.reservado ? { ...c, tema: null, at: alDia(c.at) } : c)); // S-99 · en la ficha de un negocio reservado: ni el tema ni la hora
}

/* ── Acciones (todas: permiso → caso de su ciudad → cambio → auditoría, en una transacción) ── */
type Fila = { id: string; number: string; status: string; city_id: string; user_id: string; business_id: string | null; assigned_staff_id: string | null; operation_id: string | null; priority: string; first: string | null;
  cuentas: string[]; negocios: string[]; topic: string; del: boolean };
async function abrir(c: PoolClient, s: Staff, numero: string): Promise<Fila | string> {
  if (!NUM_TK.test(String(numero))) return "Ese caso no existe.";
  const k = (await c.query<Fila>(
    `select c.id::text, c.number, c.status, c.city_id, c.user_id::text, c.business_id, c.assigned_staff_id::text, c.operation_id::text, c.priority, c.topic, ${SOPORTE_DELICADO("c")} as del, u.first_name as first,
            ${CUENTAS_SOP} as cuentas, ${NEGOCIOS_SOP} as negocios
       from support_cases c join users u on u.id = c.user_id ${PARTES_SOP} where c.number = $1 and ${CIUDAD("$2")} and ${SIN_REPORTE_SUYO("$3")} for update of c`, [numero, s.cities, s.id])).rows[0];
  return k ?? "Ese caso no existe.";
}
/* 2 dic (revisión de Fable de 326c626, S3) · Las partes de un caso (las de abrirAjeno), sin bloquearlo: «Sugerir respuesta con El Compa» pregunta con ellas
   antes de pedir un borrador de un caso suyo. null: no existe o es de una ciudad que no ve (el copiloto lo vuelve a revisar con la ficha). */
export async function partesSop(s: Staff, numero: string): Promise<{ cuentas: string[]; negocios: string[] } | null> {
  if (!NUM_TK.test(String(numero))) return null;
  return (await db().query<{ cuentas: string[]; negocios: string[] }>(
    `select ${CUENTAS_SOP} as cuentas, ${NEGOCIOS_SOP} as negocios from support_cases c ${PARTES_SOP} where c.number = $1 and ${CIUDAD("$2")} and ${SIN_REPORTE_SUYO("$3")}`, [numero, s.cities, s.id])).rows[0] ?? null;
}
/* 30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (2); la DECISIÓN TOMADA de REVISION «Soporte de lo tuyo») · Para atenderlo (tomar, responder, la nota,
   resolver, pasar, unir, reabrir, ligar, ocultar un mensaje): el caso de su persona (quien lo abrió o la clienta de la operación ligada, con
   cuenta_que_queda) o de un negocio suyo (el del panel, el de la operación o el de la ayuda ligada) lo atiende otra persona del equipo. Con el caso
   bloqueado y sus partes leídas de la base (PARTES_SOP), antes de cualquier cambio. Lo único que sí hace con lo suyo: soltarlo si lo tenía asignado
   (soltar). «Resolver y devolver» tiene su propia regla, con los textos del dinero. Guardián equipoNoActuaSobreSuNegocio. */
/* Seguridad · S-99 · Un caso reservado se trabaja con el caso abierto (su motivo, 10 minutos): responder, anotar, resolver, pasar, unir, reabrir, ligar y ocultar. Tomarlo no. */
async function abrirAjeno(c: PoolClient, s: Staff, numero: string, soloTomar = false): Promise<Fila | string> {
  const k = await abrir(c, s, numero);
  if (typeof k === "string") return k;
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (await esSuPersona(c, s.id, ...k.cuentas)) return SUYO_P(E2);
  if (await esSuNegocio(c, s.id, ...k.negocios)) return SUYO_N(E2);
  const rv = soloTomar ? null : await exigirAbierto(c, s, "support_case", k.id, k.del);
  if (rv) return E2(rv.es, rv.en);
  return k;
}
const cerrado = (k: Fila) => (k.status === "merged" ? "Este caso se unió a otro." : k.status === "resolved" ? "Este caso ya está resuelto. Reábrelo si hace falta." : null);
const audit = (c: PoolClient, s: Staff, k: Fila, action: string, before: unknown, after: unknown, reason?: string | null) =>
  auditar(c, { actor: s.id, action, targetKind: "support_case", targetId: k.number, city: k.city_id, before, after, reason: reason ?? null });
const EST: Record<string, string> = { new: "nuevo", in_progress: "en curso", waiting: "esperando a la persona", resolved: "resuelto", reopened: "reabierto", merged: "unido" };

export async function tomar(s: Staff, numero: string): Promise<ResE> {
  if (!puedeEditar(s)) return no("Tu rol solo puede ver Soporte.");
  return tx(async (c) => {
    const k = await abrirAjeno(c, s, numero, true);
    if (typeof k === "string") return no(k);
    if (cerrado(k)) return no(cerrado(k)!);
    if (k.assigned_staff_id === s.id) return { ok: true, mensaje: "Ya es tuyo." };
    const antes = k.assigned_staff_id ? (await c.query<{ n: string }>(`select first_name as n from users where id = $1`, [k.assigned_staff_id])).rows[0]?.n ?? "otra persona" : null;
    await c.query(`update support_cases set assigned_staff_id = $2, status = case when status in ('new', 'reopened') then 'in_progress' else status end where id = $1`, [k.id, s.id]);
    await audit(c, s, k, "soporte.tomar", { asignado: antes }, { asignado: s.first_name });
    return { ok: true, mensaje: "Lo tomaste. La persona ve que lo están viendo.", numero: k.number };
  });
}
/* «Tomar siguiente»: el primero sin asignar que le toca al equipo (prioridad alta, luego el plazo más cercano).
   30 nov («Fusión 0260: lo que queda», (2)) · Salta lo suyo: las partes del caso (las de abrirAjeno) contra sus cuentas (sus_cuentas de la cuenta en que
   terminó, como esSuPersona) y sus negocios (sus_negocios, como esSuNegocio), leídos UNA vez por consulta (subconsultas sin columnas de la fila). */
export async function tomarSiguienteSop(s: Staff): Promise<ResE> {
  if (!puedeEditar(s)) return no("Tu rol solo puede ver Soporte.");
  const n = (await db().query<{ num: string }>(
    `select c.number as num from support_cases c ${PARTES_SOP} where soporte_toca_equipo(c.status) and c.assigned_staff_id is null and ${CIUDAD("$1")}
        and not (${CUENTAS_SOP} && (select sus_cuentas(cuenta_que_queda($2::uuid)))) and not (${NEGOCIOS_SOP} && (select sus_negocios($2::uuid))) and ${SIN_REPORTE_SUYO("$2")}
      order by (c.priority = 'alta') desc, c.sla_due_at limit 1`, [s.cities, s.id])).rows[0]?.num;
  if (!n) return no("No hay casos sin asignar.");
  const r = await tomar(s, n);
  return r.ok ? { ok: true, numero: n, mensaje: r.mensaje } : r;
}
/* 30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (2); como «Soltar» en Colas, M9) · «Soltar»: el caso que tiene asignado a su nombre vuelve a la cola sin
   asignar. Es lo único que hace con lo suyo (de su persona o de un negocio suyo: abrirAjeno no lo deja tomar, responder ni resolver), y nada más: ni el
   estado, ni el plazo, ni la prioridad cambian. Sirve igual con un caso que no es suyo. Guardián equipoNoActuaSobreSuNegocio. */
export async function soltar(s: Staff, numero: string): Promise<ResE> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!puedeVer(s)) return no(E2("Tu rol no ve Soporte.", "Your role can’t see Support."));
  return tx(async (c) => {
    const k = await abrir(c, s, numero);
    if (typeof k === "string") return no(k);
    if (k.assigned_staff_id !== s.id) return no(E2("Ese caso no lo tienes asignado tú.", "That case isn’t assigned to you."));
    await c.query(`update support_cases set assigned_staff_id = null where id = $1 and assigned_staff_id = $2`, [k.id, s.id]);
    await audit(c, s, k, "soporte.soltar", { asignado: s.first_name }, { asignado: "sin asignar" });
    return { ok: true, mensaje: E2("Lo soltaste: vuelve a la cola sin asignar.", "You released it: it goes back to the queue unassigned."), numero: k.number };
  });
}

/* Responder a la persona (con una macro, si se eligió). La persona recibe el aviso; el caso pasa a «te respondieron».
   7g · Si el texto salió de un borrador del copiloto (`borrador` = su id, de ESTE caso, de ESTA persona del equipo, sin usar y de hoy), el mensaje
   queda from_draft y el borrador anota, una vez, si salió tal cual o editado. Un id que no cuadra no cambia nada: el mensaje sale igual, sin marca.
   El que envía es siempre la persona del equipo, con este botón: el copiloto nunca llega aquí. */
/* 7g · El borrador del copiloto que se usó: de ESTE caso, de ESTA persona del equipo, sin usar y de hoy (si no cuadra, nada). */
type Q = { query: (q: string, v?: unknown[]) => Promise<{ rows: { id: string; draft: string }[] }> };
async function borradorDe(c: Q, borrador: string | null | undefined, caseId: string, staffId: string) {
  return borrador && UUID.test(String(borrador)) ? (await c.query(
    `select id::text, draft from compa_drafts where id = $1::uuid and case_id = $2::bigint and staff_id = $3 and used is null and at > now() - interval '1 day' for update`, [borrador, caseId, staffId])).rows[0] : undefined;
}
/* Anota en el borrador, una vez, si salió tal cual o editado, y con qué mensaje. */
async function usarBorrador(c: Q, bd: { id: string; draft: string } | undefined, texto: string, mid: string) {
  if (bd) await c.query(`update compa_drafts set used = $2, message_id = $3::bigint where id = $1::uuid`, [bd.id, texto.replace(/\s+/g, " ").trim() === bd.draft.replace(/\s+/g, " ").trim() ? "sent_as_is" : "edited", mid]);
}
export async function responder(s: Staff, numero: string, texto: string, macro?: string | null, borrador?: string | null): Promise<ResE> {
  if (!puedeEditar(s)) return no("Tu rol solo puede ver Soporte.");
  const crudo = limpio(texto, 2000);
  if (crudo.length < 2) return no("Escribe la respuesta.");
  let enviada: { caseId: string; mid: string; texto: string } | null = null;
  const r = await txAcceso({ equipo: s.id }, async (c): Promise<ResE> => {
    const k = await abrirAjeno(c, s, numero);
    if (typeof k === "string") return no(k);
    if (cerrado(k)) return no(cerrado(k)!);
    let mk: string | null = null;
    if (macro) {
      mk = (await c.query<{ key: string }>(`select key from support_macros where key = $1 and status = 'on'`, [String(macro).slice(0, 40)])).rows[0]?.key ?? null;
      if (!mk) return no("Esa macro ya no está. Escribe la respuesta.");
    }
    const t = tapar(crudo.replace(/\{nombre\}|\{name\}/g, k.first ?? "")).texto;
    const bd = await borradorDe(c, borrador, k.id, s.id);
    const m = (await c.query<{ id: string }>(`insert into support_messages (case_id, city_id, sender, staff_id, body, macro_key, from_draft) values ($1, $2, 'staff', $3, $4, $5, $6) returning id::text`,
      [k.id, k.city_id, s.id, t, mk, !!bd])).rows[0]!;
    await usarBorrador(c, bd, t, m.id);
    enviada = { caseId: k.id, mid: m.id, texto: t };
    await c.query(`update support_cases set status = 'waiting', first_reply_at = coalesce(first_reply_at, now()), assigned_staff_id = coalesce(assigned_staff_id, $2) where id = $1`, [k.id, s.id]);
    await audit(c, s, k, "soporte.responder", { estado: EST[k.status] }, { estado: EST.waiting, ...(mk ? { macro: mk } : {}), ...(bd ? { borrador: "de El Compa" } : {}) });
    return { ok: true, mensaje: "Enviado. La persona lo ve en su caso.", numero: k.number };
  });
  if (r.ok) await avisarCaso(r.numero!, "sop_respuesta", s.first_name ?? "");
  // 9l · Fuera de la app: el aviso por correo (L980) y, si el caso entró por WhatsApp, la respuesta por WhatsApp dentro de las 24 h (L1118). Después del commit.
  const e = enviada as { caseId: string; mid: string; texto: string } | null;
  if (r.ok && e) await (await import("./soporte-canales")).respuestaFueraDeLaApp({ caseId: e.caseId, numero: r.numero!, mid: e.mid, texto: e.texto, quien: s.first_name ?? "" }).catch(() => undefined);
  return r;
}
/* Nota interna: solo el equipo la ve (internal = true; nunca sale por HILO_VECINO_SQL). */
export async function notaInterna(s: Staff, numero: string, texto: string): Promise<ResE> {
  if (!puedeEditar(s)) return no("Tu rol solo puede ver Soporte.");
  const t = limpio(texto, 2000);
  if (t.length < 2) return no("Escribe la nota.");
  return txAcceso({ equipo: s.id }, async (c) => {
    const k = await abrirAjeno(c, s, numero);
    if (typeof k === "string") return no(k);
    await c.query(`insert into support_messages (case_id, city_id, sender, staff_id, body, internal) values ($1, $2, 'staff', $3, $4, true)`, [k.id, k.city_id, s.id, tapar(t).texto]);
    await audit(c, s, k, "soporte.nota", null, { nota: "interna" });
    return { ok: true, mensaje: "Nota guardada. Solo la ve el equipo." };
  });
}
/* Resolver (con un mensaje para la persona, si se escribe). 9n-7 · Con el texto del borrador del copiloto, como «Enviar»: from_draft y el
   borrador anota si salió tal cual o editado (LAUNCH «7g · Resolver y Resolver y devolver con el texto del borrador»). */
export async function resolver(s: Staff, numero: string, texto: string, borrador?: string | null): Promise<ResE> {
  if (!puedeEditar(s)) return no("Tu rol solo puede ver Soporte.");
  const crudo = limpio(texto, 2000);
  if (crudo.length < 5) return no("Escribe cómo se resolvió (lo lee la persona).");
  const r = await txAcceso({ equipo: s.id }, async (c): Promise<ResE> => {
    const k = await abrirAjeno(c, s, numero);
    if (typeof k === "string") return no(k);
    if (cerrado(k)) return no(cerrado(k)!);
    const t = tapar(crudo).texto, bd = await borradorDe(c, borrador, k.id, s.id);
    const m = (await c.query<{ id: string }>(`insert into support_messages (case_id, city_id, sender, staff_id, body, from_draft) values ($1, $2, 'staff', $3, $4, $5) returning id::text`, [k.id, k.city_id, s.id, t, !!bd])).rows[0]!;
    await usarBorrador(c, bd, t, m.id);
    await c.query(`insert into support_messages (case_id, city_id, sender, sys_key) values ($1, $2, 'system', 'resuelto_equipo')`, [k.id, k.city_id]);
    await c.query(`update support_cases set status = 'resolved', resolved_by = 'staff', resolved_at = now(), first_reply_at = coalesce(first_reply_at, now()), assigned_staff_id = coalesce(assigned_staff_id, $2) where id = $1`, [k.id, s.id]);
    await audit(c, s, k, "soporte.resolver", { estado: EST[k.status] }, { estado: EST.resolved, ...(bd ? { borrador: "de El Compa" } : {}) }, crudo.slice(0, 300));
    return { ok: true, mensaje: "Resuelto. La persona lo ve y puede decir si se resolvió.", numero: k.number };
  });
  if (r.ok) await avisarCaso(r.numero!, "sop_resuelto");
  return r;
}

/* «Resolver y devolver»: devuelve a la tarjeta lo pagado en la app por la operación del caso, con la llave del intento (tk-{clave}: tocar dos
   veces = una devolución). La base pone el tope del rol al insertar la fila pendiente; si se pasa, no se llama a Stripe.
   21 nov (9t2) · En dos pasos, como devolverPago: (1) en UNA transacción, con el caso bloqueado: la fila de support_refunds (tope de la base), la
   devolución 'pending' con la misma llave (anotarDevolucionPago) y la auditoría de quien decide; (2) la pasarela (ejecutarDevolucionPago). El
   cierre de la devolución cierra también el caso, una vez y en su transacción (lib/cobros: cerrarDelCaso): la fila hecha, «Te devolvimos», lo
   devuelto sumado y el caso resuelto, la cierre esta acción (con la respuesta, alCerrar) o el barrido (si quedó en camino: con la respuesta que
   quedó guardada como nota interna). Un «no» de Stripe deja la fila fallida en la misma transacción que la devolución. */
/* 30 nov (0258 · LAUNCH 9b «Fusión 0258: lo que queda», revisión de Fable, I2) · Nadie del equipo se devuelve dinero a sí mismo: el caso de su propia persona
   (su cuenta, una fusionada o la cuenta en que terminó) lo devuelve otra persona del equipo (DECISIÓN TOMADA en REVISION), antes de anotar nada. `E2`: el
   texto en el idioma de quien usa el Super Admin (lo pone la acción). Guardián equipoNoActuaSobreSuPersona. */
export async function resolverYDevolver(s: Staff, numero: string, monto: string, clave: string, texto: string, borrador?: string | null, E2: (a: string, b: string) => string = (a) => a, eleccion?: { modo: string; huella: string } | null): Promise<ResE> {
  if (!puedeDevolverRol(s)) return no(E2("Tu rol no devuelve dinero.", "Your role does not refund money."));
  if (!UUID.test(String(clave ?? ""))) return no(E2("Prueba de nuevo.", "Try again."));
  const crudo = limpio(texto, 2000);
  if (crudo.length < 5) return no(E2("Escribe la respuesta para la persona.", "Write the reply for the person."));
  // 11 dic (QA6) · El monto, estricto (lib/dinero-comun): «-5», «0», «5.001» o texto se rechazan antes de mirar nada (antes «-5» devolvía $5). Vacío solo
  // vale al repetir una devolución ya anotada (la fila manda su monto). Guardián dineroEntradaEstricta.
  const cents = String(monto ?? "").trim() ? centavosDeTexto(monto) : 0;
  if (cents === null) return no(E2(MONTO_MAL.es, MONTO_MAL.en));
  const idem = `tk-${clave}`;
  const cobros = await import("./cobros");
  // 23 dic · Boletos: qué devolución es y lo que enseñó la hoja; el servidor lo vuelve a mirar con las órdenes bloqueadas (lib/boletos-devolucion-equipo).
  const equipoB = await import("./boletos-devolucion-equipo"), elec = equipoB.eleccionOk(eleccion);
  let bol: import("./boletos-devolucion-equipo").DevAnotada | null = null;
  let fila = (await db().query<{ id: string; status: string; amount: number; pid: string; fail: string | null; viejo: boolean; rf: string | null }>(
    `select r.id::text, r.status, r.amount_cents as amount, r.payment_id::text as pid, r.fail_reason as fail, r.created_at < now() - interval '30 seconds' as viejo,
            (select d.id::text from refunds d where d.idem_key = r.idem_key) as rf
       from support_refunds r join support_cases c on c.id = r.case_id where r.idem_key = $1 and c.number = $2 and r.staff_id = $3`, [idem, numero, s.id])).rows[0];
  // SOP-1 · Un intento que no devolvió nada nunca se cuenta como devuelto: se dice por qué no salió y el siguiente toque es otro intento.
  if (fila?.status === "failed") return no(fila.fail ?? E2("No se pudo devolver.", "It could not be refunded."), true);
  // Seguridad · S-65 · la misma llave con otro monto no es la misma devolución
  if (fila && cents > 0 && fila.amount !== cents) { if (fila.status !== "done") return no(YA_VA(E2, fila.amount)); const o = (await import("./llave-servidor")).otroMonto(fila.amount); return no(E2(o.es, o.en)); }
  if (fila?.status === "done") return { ok: true, mensaje: E2("Ya se devolvió.", "Already refunded.") };
  if (fila && !fila.viejo) return no(E2("La devolución ya está en camino. Actualiza en un momento.", "The refund is already on its way. Refresh in a moment."));
  // 24 dic · En una cita, una parte por cobro (`tk-<clave>-p<cobro>`), todas anotadas juntas.
  type Parte = { id: string; rf: string; amount: number };
  let partes: Parte[] = [];
  if (!fila) {
    const P = (await db().query<Parte & { status: string; viejo: boolean }>(`select r.id::text, r.status, r.amount_cents as amount, r.created_at < now() - interval '30 seconds' as viejo, (select d.id::text from refunds d where d.idem_key = r.idem_key) as rf
       from support_refunds r join support_cases c on c.id = r.case_id where c.number = $2 and r.staff_id = $3 and r.idem_key = $1::text || '-p' || r.payment_id::text order by r.id`, [idem, numero, s.id])).rows;
    const mandado = P.reduce((n, x) => n + x.amount, 0); // S-65 · lo mismo, con sus partes
    if (P.length && cents > 0 && mandado !== cents && P.every((x) => x.status !== "failed")) { if (P.some((x) => x.status !== "done")) return no(YA_VA(E2, mandado)); const o = (await import("./llave-servidor")).otroMonto(mandado); return no(E2(o.es, o.en)); }
    if (P.length && P.every((x) => x.status === "done")) return { ok: true, mensaje: E2("Ya se devolvió.", "Already refunded.") };
    partes = P.filter((x) => x.status === "pending");
    if (P.length && P.every((x) => x.status === "failed")) return no(E2("No se pudo devolver: no salió nada. Inténtalo otra vez.", "It could not be refunded: nothing went out. Try again."), true);
    if (P.length && !partes.length) return no(E2("Una parte no se pudo devolver. Actualiza y devuelve lo que falta.", "One part could not be refunded. Refresh and refund what is left."), true);
    if (P.some((x) => x.status === "pending" && !x.viejo)) return no(E2("La devolución ya está en camino. Actualiza en un momento.", "The refund is already on its way. Refresh in a moment."));
  }
  const nueva = !fila && !partes.length;
  if (!partes.length && (!fila || !fila.rf)) {
    if (!fila && !(cents > 0) && !elec) return no(E2("Escribe el monto en dólares.", "Enter the amount in dollars."));
    const previa = fila;
    const ins = await tx(async (c): Promise<string | { id: string; pid: string; amount: number; rf: string } | { partes: Parte[] }> => {
      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { equipo: s.id }); // Seguridad · S-02 (0470 y 0471)
      const k = await abrir(c, s, numero);
      { const cb = await (await import("./llave-servidor")).llaveCambiada(c, s.id, clave, "devolucion_caso", numero); if (cb) return E2(cb.es, cb.en); } // Seguridad · S-65
      if (typeof k === "string") return k;
      { const rv = await exigirAbierto(c, s, "support_case", k.id, k.del); if (rv) return E2(rv.es, rv.en); } // Seguridad · S-99
      if (await esSuPersona(c, s.id, k.user_id)) return E2("Ese dinero es para tu cuenta, o para una que se juntó con la tuya: la devolución la hace otra persona del equipo.", "That money goes to your account, or one merged with yours: another team member makes the refund.");
      // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · Ni devolver desde un caso de su propio negocio (el que lo abrió desde su panel o el
      // del pedido). Guardián equipoNoActuaSobreSuNegocio.
      const op = k.operation_id ? (await c.query<{ b: string | null; k: string }>(`select business_id as b, kind as k from operations where id = $1::bigint`, [k.operation_id])).rows[0] : null, negOp = op?.b ?? null;
      if (await esSuNegocio(c, s.id, k.business_id, negOp)) return E2("Ese dinero es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "That money belongs to a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
      // 2 dic (revisión de Fable de 326c626, S1) · Y el caso entero, con las partes de abrirAjeno (la clienta de la operación ligada, el negocio de la ayuda
      // ligada): lo que no se atiende tampoco se resuelve devolviendo. Después de las dos del dinero, que conservan sus textos. Guardián equipoNoActuaSobreSuNegocio.
      if (await esSuPersona(c, s.id, ...k.cuentas)) return SUYO_P(E2);
      if (await esSuNegocio(c, s.id, ...k.negocios)) return SUYO_N(E2);
      if (await vendioEsosBoletos(c, s.id, k.operation_id)) return E2("Son boletos que vendiste cuando el negocio era tuyo: lo decide otra persona del equipo.", "You sold these tickets while the business was yours: another team member decides it."); // S-72
      if (cerrado(k)) return cerrado(k)!;
      if (op?.k === "appointment" && !previa && !(cents > 0)) return E2("Escribe el monto en dólares.", "Enter the amount in dollars.");
      if (op?.k === "appointment" && !previa) return anotarDeCita(c, s, k, cents, idem, crudo, E2);
      let r = previa ? { id: previa.id, pid: previa.pid, amount: previa.amount } : null;
      if (!r) {
        const deBoletos = !!k.operation_id && !!(await c.query(`select 1 from operations where id = $1::bigint and kind = 'tickets'`, [k.operation_id])).rowCount;
        if (deBoletos && !elec) return E2("Elige qué devolución es: quién la paga y qué pasa con el boleto.", "Choose which refund this is: who pays it and what happens to the ticket.");
        const plan = deBoletos ? await equipoB.planEquipo(c, k.operation_id!, elec!, cents) : null;
        if (plan && !plan.ok) return E2(plan.msg.es, plan.msg.en);
        if (!plan && !(cents > 0)) return E2("Escribe el monto en dólares.", "Enter the amount in dollars.");
        const p = plan ? { id: plan.plan.pago } : (await c.query<{ id: string }>(
          `select p.id::text from payments p where p.operation_id = $1::bigint and p.user_id = $2::uuid and p.kind <> 'tip' and p.status in ('captured', 'partially_refunded') order by p.id desc limit 1`, [k.operation_id, k.user_id])).rows[0];
        if (!k.operation_id || !p) return E2("Ahí no hay nada pagado con tarjeta en la app para devolver. Liga el caso a la operación primero.", "There is nothing paid by card in the app there to refund. Link the case to the transaction first.");
        try {
          await c.query("savepoint dev");
          const x = (await c.query<{ id: string; amount: number }>(
            `insert into support_refunds (case_id, payment_id, idem_key, amount_cents, staff_id) values ($1, $2, $3, $4, $5) on conflict (idem_key) do nothing returning id::text, amount_cents as amount`, [k.id, p.id, idem, plan ? plan.monto : cents, s.id])).rows[0];
          if (!x) return E2("La devolución ya está en camino. Actualiza en un momento.", "The refund is already on its way. Refresh in a moment.");
          r = { id: x.id, pid: p.id, amount: x.amount };
        } catch (e) {
          await c.query("rollback to savepoint dev");
          return motivoTope(c, s, k.id, e, E2);
        }
      }
      // La devolución de esa fila, con la MISMA llave y su monto, y la auditoría de quien decide: en esta transacción. Si no cabe (pide más de lo
      // que queda por devolver), de la devolución no queda nada (savepoint) y el INTENTO queda en el libro del caso como fallido con su motivo
      // (support_refunds es solo inserción: quién quiso devolver cuánto también se ve; sop7b).
      const fx = r;
      // SOP-1 · Un intento que no cabe queda anotado con una llave propia: la de la hoja no se gasta en uno que no salió, y corregir el monto vale.
      const conLlavePropia = async () => {
        await c.query("rollback to savepoint dev");
        fx.id = (await c.query<{ id: string }>(`insert into support_refunds (case_id, payment_id, idem_key, amount_cents, staff_id) values ($1, $2, $3, $4, $5) returning id::text`, [k.id, fx.pid, `tk-${randomUUID()}`, fx.amount, s.id])).rows[0]!.id;
      };
      if (elec && k.operation_id) {
        await c.query("savepoint anota");
        const b = await equipoB.anotarEquipo(c, { opId: k.operation_id, eleccion: elec, centavos: fx.amount, actor: s.id, motivo: crudo.slice(0, 300), idem }, (y) => cobros.anotarDevolucionPago(c, { ...y, por: "admin" }));
        if (!b.ok) {
          await c.query("rollback to savepoint anota");
          if (!previa) await conLlavePropia();
          await c.query(`update support_refunds set status = 'failed', fail_reason = left($2, 200), done_at = now() where id = $1::bigint and status = 'pending'`, [fx.id, b.msg.es]);
          return E2(b.msg.es, b.msg.en);
        }
        await audit(c, s, k, "soporte.devolver", { estado: EST[k.status] }, { devolucion: money(b.d.monto), cobro: `pago ${b.d.pago}`, que: b.d.que.es, estado: "en camino" }, crudo.slice(0, 300));
        bol = b.d;
        return { ...fx, rf: b.d.rf };
      }
      await c.query("savepoint anota");
      const a = await cobros.anotarDevolucionPago(c, { paymentId: fx.pid, centavos: fx.amount, por: "admin", actorId: s.id, motivo: crudo.slice(0, 300), idem },
        (c2, x) => audit(c2, s, k, "soporte.devolver", { estado: EST[k.status] }, { devolucion: money(x.centavos), cobro: `pago ${x.pago}`, estado: "en camino" }, crudo.slice(0, 300)));
      if (!a.ok) {
        await c.query("rollback to savepoint anota");
        if (!previa) await conLlavePropia();
        await c.query(`update support_refunds set status = 'failed', fail_reason = left($2, 200), done_at = now() where id = $1::bigint and status = 'pending'`, [fx.id, a.msg.es]);
        return a.msg.es;
      }
      return { ...fx, rf: a.id };
    });
    if (typeof ins === "string") return no(ins);
    if ("partes" in ins) partes = ins.partes;
    else fila = { id: ins.id, status: "pending", amount: ins.amount, pid: ins.pid, fail: null, viejo: false, rf: ins.rf };
  }
  if (partes.length) return mandarDeCita(s, numero, idem, partes, nueva, crudo, borrador, E2);
  const f = fila!;
  // El cierre de la devolución (en su transacción) pone la respuesta de esta persona del equipo, con su borrador, antes de «Te devolvimos».
  const alCerrar = async (c: PoolClient) => {
    // Seguridad · S-02 · la transacción del cierre (cobros) no declara quién pide: esta respuesta la escribe la persona del equipo (support_messages con RLS).
    if (!(await hayAcceso(c))) await ponerAcceso(c, { equipo: s.id });
    const k = await abrir(c, s, numero);
    if (typeof k === "string") return;
    const t = tapar(crudo).texto, bd = await borradorDe(c, borrador, k.id, s.id);
    const m = (await c.query<{ id: string }>(`insert into support_messages (case_id, city_id, sender, staff_id, body, from_draft) values ($1, $2, 'staff', $3, $4, $5) returning id::text`, [k.id, k.city_id, s.id, t, !!bd])).rows[0]!;
    await usarBorrador(c, bd, t, m.id);
  };
  const d = (await equipoB.esDeBoletos(f.rf!)) ? await equipoB.mandarBoletos(f.rf!, alCerrar) : await cobros.ejecutarDevolucionPago(f.rf!, { alCerrar: alCerrar });
  if (bol) await equipoB.avisarAnulados(bol);
  if (!d.ok) {
    if (!d.enCamino) {
      // Un «no» de Stripe: la fila ya quedó fallida con la devolución (misma transacción); por si la cerró otro camino, aquí también (una vez).
      await db().query(`update support_refunds set status = 'failed', fail_reason = $2, done_at = now() where id = $1::bigint and status = 'pending'`, [f.id, d.msg.es.slice(0, 200)]);
      return no(E2(d.msg.es, d.msg.en), true);
    }
    // 9t · Stripe no contestó: la devolución sigue en camino (el barrido la termina con la misma llave y cierra el caso solo). La respuesta queda
    // guardada como nota interna (solo la ve el equipo) y sale a la persona cuando la devolución termine. Una vez por devolución.
    if (nueva) await txAcceso({ equipo: s.id }, async (c) => {
      const k = await abrir(c, s, numero);
      if (typeof k === "string") return;
      await c.query(`insert into support_messages (case_id, city_id, sender, staff_id, body, internal, vars)
                     select $1, $2, 'staff', $3, $4, true, jsonb_build_object('respuesta_de', $5::text)
                      where not exists (select 1 from support_messages where case_id = $1 and internal and vars->>'respuesta_de' = $5::text)`, [k.id, k.city_id, s.id, tapar(crudo).texto, f.id]);
    });
    return no(E2(`${d.msg.es} Cuando termine, el caso se cierra solo y tu respuesta le llega a la persona.`, `${d.msg.en} When it finishes, the case closes by itself and your reply reaches the person.`));
  }
  const cerrado2 = (await db().query<{ st: string }>(`select status as st from support_refunds where id = $1::bigint`, [f.id])).rows[0]?.st === "done";
  return cerrado2 ? { ok: true, mensaje: E2(`Resuelto y devueltos ${money(f.amount)} a su tarjeta.`, `Resolved, and ${money(f.amount)} refunded to their card.`), numero } : no(E2("La devolución ya está en camino. Actualiza en un momento.", "The refund is already on its way. Refresh in a moment."));
}

/* Lo que dijo la base al poner el tope del rol en una fila de support_refunds, para quien devuelve. */
async function motivoTope(c: PoolClient, s: Staff, caso: string, e: unknown, E2: E2T): Promise<string> {
  const m = String((e as Error)?.message ?? "");
  if (/devolucion_sobre_tope/.test(m)) {
    const t = (await c.query<{ t: number | null }>(`select soporte_tope_devolver($1) as t`, [s.role])).rows[0]?.t ?? 0;
    const ya = (await c.query<{ n: number; va: boolean }>(`select coalesce(sum(amount_cents), 0)::int as n, coalesce(bool_or(status = 'pending'), false) as va from support_refunds where case_id = $1 and status in ('pending', 'done')`, [caso])).rows[0]!;
    return E2(`Tu rol devuelve hasta ${money(t)} por caso${ya.n ? (ya.va ? ` (en este caso ya van ${money(ya.n)})` : ` (ya se devolvieron ${money(ya.n)})`) : ""}. Pásalo a Finanzas o a un Admin.`, `Your role refunds up to ${money(t)} per case${ya.n ? (ya.va ? ` (${money(ya.n)} so far in this case)` : ` (${money(ya.n)} already refunded)`) : ""}. Pass it to Finance or an Admin.`);
  }
  if (/devolucion_sin_rol/.test(m)) return E2("Tu rol no devuelve dinero.", "Your role does not refund money.");
  if (/devolucion_sin_cobro|devolucion_otro_cobro/.test(m)) return E2("Ahí no hay nada cobrado para devolver.", "There is nothing charged there to refund.");
  if (/devolucion_caso_cerrado/.test(m)) return E2("Este caso ya se cerró.", "This case is already closed.");
  throw e;
}
/* 24 dic · El paso 1 de «Resolver y devolver» en una cita: de todos sus cobros, por la misma puerta que Transacciones y la Ayuda del negocio
   (anotarDevolucionOperacion). Cada parte entra con su fila de support_refunds (el tope del rol, en la base) y su auditoría: todas o ninguna. Lo que no cabe
   deja el intento fallido en el libro del caso, como siempre. */
async function anotarDeCita(c: PoolClient, s: Staff, k: Fila, cents: number, idem: string, crudo: string, E2: E2T): Promise<string | { partes: { id: string; rf: string; amount: number }[] }> {
  // Quien llama ya lo preguntó con el caso bloqueado; aquí se repite porque aquí se anota el dinero.
  if (await esSuPersona(c, s.id, k.user_id, ...k.cuentas)) return SUYO_P(E2);
  if (await esSuNegocio(c, s.id, k.business_id, ...k.negocios)) return SUYO_N(E2);
  const FILA = `insert into support_refunds (case_id, payment_id, idem_key, amount_cents, staff_id) values ($1, $2::bigint, $3, $4, $5) returning id::text`;
  const leer = async () => (await c.query<{ id: string; rf: string; amount: number }>(`select r.id::text, d.id::text as rf, r.amount_cents as amount from support_refunds r join refunds d on d.idem_key = r.idem_key
     where r.case_id = $1::bigint and r.idem_key = $2::text || '-p' || r.payment_id::text order by r.id`, [k.id, idem])).rows;
  if ((await leer()).length) return E2("La devolución ya está en camino. Actualiza en un momento.", "The refund is already on its way. Refresh in a moment.");
  // El cobro al que se anota el intento si no cabe; los candados los toma la puerta (anotarDevolucionOperacion).
  const p = (await c.query<{ id: string; st: string }>(`select p.id::text, p.status as st from payments p where p.operation_id = $1::bigint and p.kind = any($2::text[]) order by p.id`, [k.operation_id, COBROS_TX.appointment])).rows.filter((x) => ["captured", "partially_refunded"].includes(x.st)).at(-1);
  if (!p) return E2("Ahí no hay nada pagado con tarjeta en la app para devolver. Liga el caso a la operación primero.", "There is nothing paid by card in the app there to refund. Link the case to the transaction first.");
  await c.query("savepoint cita");
  try {
    const a = await (await import("./cobros")).anotarDevolucionOperacion(c, { opId: k.operation_id!, centavos: cents, kinds: COBROS_TX.appointment!, por: "admin", actorId: s.id, motivo: crudo.slice(0, 300), idem }, async (c2, x) => {
      await c2.query(FILA, [k.id, x.pago, `${idem}-p${x.pago}`, x.centavos, s.id]);
      await audit(c2, s, k, "soporte.devolver", { estado: EST[k.status] }, { devolucion: money(x.centavos), cobro: `${x.parte} · pago ${x.pago}`, estado: "en camino" }, crudo.slice(0, 300));
    });
    if (a.ok) {
      const partes = await leer(); // sin ninguna parte no hay nada que mandar: se contesta que no
      return partes.length ? { partes } : E2("Ahí no hay nada cobrado para devolver.", "There is nothing charged there to refund.");
    }
    await c.query("rollback to savepoint cita");
    const f = (await c.query<{ id: string }>(FILA, [k.id, p.id, `tk-${randomUUID()}`, cents, s.id])).rows[0]!; // SOP-1 · con una llave propia: la de la hoja no se gasta y corregir el monto vale
    await c.query(`update support_refunds set status = 'failed', fail_reason = left($2, 200), done_at = now() where id = $1::bigint and status = 'pending'`, [f.id, a.msg.es]);
    return E2(a.msg.es, a.msg.en);
  } catch (e) {
    await c.query("rollback to savepoint cita");
    return motivoTope(c, s, k.id, e, E2);
  }
}
/* El paso 2: la pasarela, con TODAS las partes (una que Stripe rechaza no detiene a las demás). El caso se cierra solo cuando la última quedó hecha; si una falla,
   sigue abierto y se dice cuánto salió. */
async function mandarDeCita(s: Staff, numero: string, idem: string, partes: { id: string; rf: string; amount: number }[], nueva: boolean, crudo: string, borrador: string | null | undefined, E2: E2T): Promise<ResE> {
  const cobros = await import("./cobros"), total = partes.reduce((n, x) => n + x.amount, 0);
  let hecho = 0, enCamino = 0, camino = "", rechazo = "";
  for (const f of partes) {
    const d = await cobros.ejecutarDevolucionPago(f.rf, { alCerrar: async (c) => {
      if (!(await hayAcceso(c))) await ponerAcceso(c, { equipo: s.id });
      const k = await abrirAjeno(c, s, numero);
      if (typeof k === "string" || (await otrasPartes(c, k.id, idem, f.id)).faltan) return; // la respuesta sale una vez, con la última
      const t = tapar(crudo).texto, bd = await borradorDe(c, borrador, k.id, s.id);
      const m = (await c.query<{ id: string }>(`insert into support_messages (case_id, city_id, sender, staff_id, body, from_draft) values ($1, $2, 'staff', $3, $4, $5) returning id::text`, [k.id, k.city_id, s.id, t, !!bd])).rows[0]!;
      await usarBorrador(c, bd, t, m.id);
    } });
    if (d.ok) { hecho += f.amount; continue; }
    if (!d.enCamino) { rechazo = E2(d.msg.es, d.msg.en); continue; }
    camino = E2(d.msg.es, d.msg.en); enCamino += f.amount;
    if (nueva) await txAcceso({ equipo: s.id }, async (c) => {
      const k = await abrirAjeno(c, s, numero);
      if (typeof k === "string") return;
      await c.query(`insert into support_messages (case_id, city_id, sender, staff_id, body, internal, vars)
                     select $1, $2, 'staff', $3, $4, true, jsonb_build_object('respuesta_de', $5::text)
                      where not exists (select 1 from support_messages where case_id = $1 and internal and vars->>'respuesta_de' = $5::text)`, [k.id, k.city_id, s.id, tapar(crudo).texto, f.id]);
    });
  }
  // Una rechazada y otra en camino: se dicen las dos cosas (el caso no se cierra solo).
  if (rechazo && camino) return no(E2(`${hecho ? `Se devolvieron ${money(hecho)} de ${money(total)}. ` : ""}Stripe no pudo con ${money(total - hecho - enCamino)} y ${money(enCamino)} van en camino. El caso sigue abierto: cuando termine, actualiza y devuelve lo que falta.`,
    `${hecho ? `${money(hecho)} of ${money(total)} refunded. ` : ""}Stripe could not do ${money(total - hecho - enCamino)}, and ${money(enCamino)} is on its way. The case stays open: when it finishes, refresh and refund what is left.`));
  if (rechazo) return no(hecho ? E2(`Se devolvieron ${money(hecho)} de ${money(total)}; Stripe no pudo con el resto. El caso sigue abierto: actualiza y devuelve lo que falta.`, `${money(hecho)} of ${money(total)} refunded; Stripe could not do the rest. The case stays open: refresh and refund what is left.`) : rechazo, true);
  if (camino) return no(E2(`${camino} Cuando termine, el caso se cierra solo y tu respuesta le llega a la persona.`, `${camino} When it finishes, the case closes by itself and your reply reaches the person.`));
  // Todas las partes del intento, no solo las que se mandaron ahora: con una rechazada antes, el caso sigue abierto y no se dice «Resuelto».
  const { n: st, mal, van, todo } = (await db().query<{ n: number; mal: number; van: number; todo: number }>(`select count(*) filter (where r.status not in ('done', 'failed'))::int as n, count(*) filter (where r.status = 'failed')::int as mal,
       coalesce(sum(r.amount_cents) filter (where r.status = 'done'), 0)::int as van, coalesce(sum(r.amount_cents), 0)::int as todo
     from support_refunds r where r.idem_key like left($1::text, 39) || '-p%' and r.case_id = (select x.case_id from support_refunds x where x.id = $2::bigint)`, [idem, partes[0]!.id])).rows[0]!;
  if (mal && !st) return no(E2(`Se devolvieron ${money(van)} de ${money(todo)}; Stripe no pudo con el resto. El caso sigue abierto: actualiza y devuelve lo que falta.`, `${money(van)} of ${money(todo)} refunded; Stripe could not do the rest. The case stays open: refresh and refund what is left.`), true);
  return st ? no(E2("La devolución ya está en camino. Actualiza en un momento.", "The refund is already on its way. Refresh in a moment.")) : { ok: true, mensaje: E2(`Resuelto y devueltos ${money(todo)} a su tarjeta.`, `Resolved, and ${money(todo)} refunded to their card.`), numero };
}
/* Las otras partes del mismo intento (la llave sin su cobro): cuántas no han quedado hechas y sus filas. */
async function otrasPartes(c: PoolClient, caso: string, idem: string, id: string): Promise<{ faltan: number; ids: string[] }> {
  return (await c.query<{ faltan: number; ids: string[] }>(`select count(*) filter (where status <> 'done')::int as faltan, coalesce(array_agg(id::text), '{}') as ids
     from support_refunds where case_id = $1::bigint and left(idem_key, 39) = left($2::text, 39) and id <> $3::bigint`, [caso, idem, id])).rows[0]!;
}

/* 9t2 · El caso de una devolución de Soporte que acaba de quedar hecha (lib/cobros: cerrarDevolucionPago, por su llave tk-…), en ESA transacción y
   una sola vez (la fila pending → done): «Te devolvimos», lo devuelto sumado al caso, el caso resuelto y su auditoría (quién: el sistema, que cierra lo
   que decidió la persona del equipo). La respuesta la pone quien la pidió (conRespuesta) o, si la cerró el barrido, sale la que quedó guardada como
   nota interna cuando la devolución fue en camino. Devuelve el número del caso si lo resolvió (para avisar después del commit). */
export async function cerrarCasoDevuelto(c: PoolClient, idem: string, amt: number, conRespuesta: boolean): Promise<string | null> {
  const f = (await c.query<{ id: string; caso: string }>(
    `update support_refunds set status = 'done', done_at = now() where idem_key = $1 and status = 'pending' returning id::text, case_id::text as caso`, [idem])).rows[0];
  if (!f) return null;
  const k = (await c.query<{ city: string; num: string; staff: string }>(
    `select c.city_id as city, c.number as num, r.staff_id::text as staff from support_cases c join support_refunds r on r.case_id = c.id where r.id = $1::bigint for update of c`, [f.id])).rows[0];
  if (!k) return null;
  // 24 dic · Con varias partes (una cita), el caso suma cada una y se cierra con la última; con una rechazada, sigue abierto.
  const otras = await otrasPartes(c, f.caso, idem, f.id);
  if (otras.faltan) {
    await c.query(`update support_cases set refunded_cents = refunded_cents + $2 where id = $1::bigint`, [f.caso, amt]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('system', null, 'soporte.devolucion_hecha', 'support_case', $1, $2, $3::jsonb, $4::jsonb)`,
      [k.num, k.city, JSON.stringify({ devolucion: "en camino" }), JSON.stringify({ devolucion: "hecha en parte", devuelto: money(amt) })]);
    return null;
  }
  if (!conRespuesta) {
    const n = (await c.query<{ body: string; staff: string }>(
      `select body, staff_id::text as staff from support_messages where case_id = $1::bigint and sender = 'staff' and internal and vars->>'respuesta_de' = any($2::text[]) and body is not null order by id desc limit 1`, [f.caso, [f.id, ...otras.ids]])).rows[0];
    if (n) await c.query(`insert into support_messages (case_id, city_id, sender, staff_id, body) values ($1::bigint, $2, 'staff', $3::uuid, $4)`, [f.caso, k.city, n.staff, tapar(n.body).texto]);
  }
  await c.query(`update support_cases set refunded_cents = refunded_cents + $2 where id = $1::bigint`, [f.caso, amt]);
  // A la persona se le dice todo lo que volvió desde el último «Te devolvimos» del caso: también lo que salió en un intento con una parte rechazada, que entonces no se le dijo.
  const sinDecir = (await c.query<{ n: number }>(`select coalesce(sum(r.amount_cents), 0)::int as n from support_refunds r where r.case_id = $1::bigint and r.id <> $2::bigint and r.status = 'done'
     and r.done_at > coalesce((select max(m.at) from support_messages m where m.case_id = $1::bigint and m.sys_key = 'devuelto'), '-infinity')`, [f.caso, f.id])).rows[0]!.n;
  await c.query(`insert into support_messages (case_id, city_id, sender, sys_key, vars) values ($1::bigint, $2, 'system', 'devuelto', $3::jsonb)`, [f.caso, k.city, JSON.stringify({ monto: money(amt + sinDecir) })]);
  const res = await c.query(`update support_cases set status = 'resolved', resolved_by = 'staff', resolved_at = now(), first_reply_at = coalesce(first_reply_at, now()), assigned_staff_id = coalesce(assigned_staff_id, $2::uuid)
                              where id = $1::bigint and status not in ('resolved', 'merged')`, [f.caso, k.staff]);
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('system', null, 'soporte.devolucion_hecha', 'support_case', $1, $2, $3::jsonb, $4::jsonb)`,
    [k.num, k.city, JSON.stringify({ devolucion: "en camino" }), JSON.stringify({ devolucion: "hecha", devuelto: money(amt), caso: res.rowCount ? EST.resolved : "ya estaba cerrado" })]);
  return res.rowCount ? k.num : null;
}

/* Pasar a Finanzas (o a un Admin): sube la prioridad, queda sin asignar y lo ve la pestaña «Escalados». Nota interna con el motivo. */
export async function pasarAFinanzas(s: Staff, numero: string, a: string, motivo: string): Promise<ResE> {
  if (!puedeEditar(s)) return no("Tu rol solo puede ver Soporte.");
  if (a !== "finanzas" && a !== "admin") return no("Elige a quién se pasa.");
  const m = tapar(limpio(motivo, 300)).texto.slice(0, 300);
  if (m.length < 3) return no("Escribe el motivo.");
  return txAcceso({ equipo: s.id }, async (c) => {
    const k = await abrirAjeno(c, s, numero);
    if (typeof k === "string") return no(k);
    if (cerrado(k)) return no(cerrado(k)!);
    await c.query(`update support_cases set escalated_to = $2, priority = 'alta', assigned_staff_id = null where id = $1`, [k.id, a]);
    await c.query(`insert into support_messages (case_id, city_id, sender, sys_key, vars, internal) values ($1, $2, 'system', 'escalado', $3, true)`, [k.id, k.city_id, JSON.stringify({ a, motivo: m, quien: s.first_name ?? "" })]);
    await audit(c, s, k, "soporte.escalar", { prioridad: k.priority === "alta" ? "alta" : "normal" }, { pasado_a: a === "finanzas" ? "Finanzas" : "Admin", prioridad: "alta" }, m);
    return { ok: true, mensaje: `Pasado a ${a === "finanzas" ? "Finanzas" : "un Admin"}. Sale primero en Escalados.` };
  });
}
/* Unir un duplicado a otro caso de la MISMA persona (y el mismo negocio). El duplicado queda «unido» con un enlace; nada se borra. */
export async function unir(s: Staff, numero: string, destino: string, motivo: string): Promise<ResE> {
  if (!puedeEditar(s)) return no("Tu rol solo puede ver Soporte.");
  const m = tapar(limpio(motivo, 300)).texto.slice(0, 300), dst = limpio(destino, 20).toUpperCase();
  if (m.length < 3) return no("Escribe el motivo.");
  if (!NUM_TK.test(dst) || dst === numero) return no("Escribe el número del otro caso (TK-…).");
  return txAcceso({ equipo: s.id }, async (c) => {
    // Los dos con candado, siempre en el mismo orden (nunca se cruzan).
    const [a, b] = [numero, dst].sort();
    // 30 nov («Fusión 0260: lo que queda», (2)) · Los dos con la regla de lo suyo (abrirAjeno): ni el suyo ni uno de un negocio suyo.
    const ka = await abrirAjeno(c, s, a!);
    if (typeof ka === "string") return no(ka);
    const kb = await abrirAjeno(c, s, b!);
    if (typeof kb === "string") return no(kb);
    const k = ka.number === numero ? ka : kb, d = ka.number === numero ? kb : ka;
    if (k.status === "merged" || d.status === "merged") return no("Uno de los dos ya está unido a otro.");
    if (k.user_id !== d.user_id || k.business_id !== d.business_id) return no("Solo se unen casos de la misma persona (y del mismo negocio).");
    // H-3 · Un aviso de seguridad no se une ni recibe a otro: es su tema y su visita lo que lo hace sonar y lo que lo esconde de la otra parte.
    if ([k, d].some((x) => x.topic === "seguridad" && x.operation_id)) return no("Un aviso de seguridad se atiende aparte: no se une a otro caso.");
    await c.query(`update support_cases set status = 'merged', merged_into_id = $2 where id = $1`, [k.id, d.id]);
    await c.query(`insert into support_messages (case_id, city_id, sender, sys_key, vars) values ($1, $2, 'system', 'unido', $3)`, [k.id, k.city_id, JSON.stringify({ num: d.number })]);
    await c.query(`insert into support_messages (case_id, city_id, sender, sys_key, vars) values ($1, $2, 'system', 'unido_desde', $3)`, [d.id, d.city_id, JSON.stringify({ num: k.number })]);
    await audit(c, s, k, "soporte.unir", { estado: EST[k.status] }, { estado: "unido", con: d.number }, m);
    return { ok: true, mensaje: `Unido a ${d.number}. La persona sigue en ese caso.`, numero: d.number };
  });
}
/* Reabrir un caso resuelto (vuelve a la cola con plazo nuevo). */
export async function reabrir(s: Staff, numero: string, motivo: string): Promise<ResE> {
  if (!puedeEditar(s)) return no("Tu rol solo puede ver Soporte.");
  const m = tapar(limpio(motivo, 300)).texto.slice(0, 300);
  if (m.length < 3) return no("Escribe el motivo.");
  return txAcceso({ equipo: s.id }, async (c) => {
    const k = await abrirAjeno(c, s, numero);
    if (typeof k === "string") return no(k);
    if (k.status !== "resolved") return no("Solo se reabre un caso resuelto.");
    await c.query(`update support_cases set status = 'reopened', resolved_by = null, resolved_at = null, csat = null, csat_at = null, assigned_staff_id = $2 where id = $1`, [k.id, s.id]);
    await c.query(`insert into support_messages (case_id, city_id, sender, sys_key) values ($1, $2, 'system', 'reabierto')`, [k.id, k.city_id]);
    await audit(c, s, k, "soporte.reabrir", { estado: EST.resolved }, { estado: EST.reopened }, m);
    return { ok: true, mensaje: "Reabierto. Volvió a la cola." };
  });
}
/* S-73 · Volver a leer un caso resuelto: con motivo, solo para quien lo da y durante 10 minutos (motivoVigente). El caso sigue resuelto. */
export async function releer(s: Staff, numero: string, motivo: string): Promise<ResE> {
  if (!puedeVer(s)) return no("Tu rol no ve Soporte.");
  const m = limpio(motivo, 300);
  if (m.length < 10) return no("Escribe por qué necesitas leerlo (al menos 10 letras).");
  return txAcceso({ equipo: s.id }, async (c) => {
    const k = await abrirAjeno(c, s, numero);
    if (typeof k === "string") return no(k);
    if (k.status !== "resolved" && k.status !== "merged") return no("Este caso está abierto: ya se lee.");
    await audit(c, s, k, "soporte.releer", null, { minutos: 10 }, m);
    return { ok: true, mensaje: "Puedes leerlo durante 10 minutos. Queda en la auditoría con tu motivo." };
  });
}
/* Ligar el caso a una operación (#1234, C-…, B-…) o a una «Ayuda con …» (H-…) de la misma persona (o del mismo negocio). */
export async function ligar(s: Staff, numero: string, ref: string, motivo: string): Promise<ResE> {
  if (!puedeEditar(s)) return no("Tu rol solo puede ver Soporte.");
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const r = limpio(ref, 24).replace(/^#/, "").toUpperCase(), m = tapar(limpio(motivo, 300)).texto.slice(0, 300);
  if (!/^([A-Z]{1,3}-)?\d{1,12}$/.test(r)) return no("Escribe el número del pedido, la cita o la ayuda (por ejemplo 1234, C-5678 o H-90).");
  if (m.length < 3) return no("Escribe el motivo.");
  return txAcceso({ equipo: s.id }, async (c) => {
    const k = await abrirAjeno(c, s, numero);
    if (typeof k === "string") return no(k);
    if (k.status === "merged") return no("Este caso se unió a otro.");
    if (k.topic === "seguridad" && k.operation_id) return no("Un aviso de seguridad se queda ligado a su visita.");
    // 30 nov («Fusión 0260: lo que queda», (2)) · Lo que se liga, leído de la base ANTES de escribir: su clienta y su negocio. Ligarlo a una operación (o una
    // ayuda) suya o de un negocio suyo haría el caso suyo: lo liga otra persona del equipo.
    const h = r.startsWith("H-") ? (await c.query<{ id: string; op: string; cuenta: string | null; negocio: string | null }>(
      `select h.id::text, h.operation_id::text as op, o.user_id::text as cuenta, h.business_id as negocio from help_requests h left join operations o on o.id = h.operation_id
        where h.number = $1 and h.user_id = $2::uuid`, [r, k.user_id])).rows[0] : undefined;
    if (r.startsWith("H-") && !h) return no("Esa ayuda no es de esta persona.");
    const o = h ? undefined : (await c.query<{ id: string; cuenta: string | null; negocio: string | null }>(
      `select id::text, user_id::text as cuenta, business_id as negocio from operations where number = $1 and (user_id = $2::uuid or ($3::text is not null and business_id = $3))`, [r, k.user_id, k.business_id])).rows[0];
    if (!h && !o) return no(k.business_id ? "Esa operación no es de esta persona ni de su negocio." : "Esa operación no es de esta persona.");
    const d = (h ?? o)!;
    if (await esSuPersona(c, s.id, d.cuenta)) return no(LIGAR_SUYO(E2));
    if (await esSuNegocio(c, s.id, d.negocio)) return no(LIGAR_SUYO(E2));
    if (h) await c.query(`update support_cases set help_request_id = $2, operation_id = coalesce(operation_id, $3::bigint) where id = $1`, [k.id, h.id, h.op]);
    else await c.query(`update support_cases set operation_id = $2 where id = $1`, [k.id, d.id]);
    await c.query(`insert into support_messages (case_id, city_id, sender, sys_key, vars, internal) values ($1, $2, 'system', 'ligado', $3, true)`, [k.id, k.city_id, JSON.stringify({ ref: r, quien: s.first_name ?? "" })]);
    await audit(c, s, k, "soporte.ligar", null, { ligado_a: r }, m);
    return { ok: true, mensaje: `Ligado a ${r}.` };
  });
}
/* Ocultar el texto de un mensaje (datos que no debían quedar): queda «Mensaje oculto por el equipo» y el motivo en la auditoría. */
export async function ocultarMensaje(s: Staff, numero: string, id: string, motivo: string): Promise<ResE> {
  if (!s.puede("sop", "aprobar")) return no("Solo quien aprueba en Soporte oculta un mensaje.");
  const m = tapar(limpio(motivo, 300)).texto.slice(0, 300);
  if (m.length < 3) return no("Escribe el motivo.");
  if (!/^\d{1,18}$/.test(String(id))) return no("Ese mensaje no existe.");
  return txAcceso({ equipo: s.id }, async (c) => {
    const k = await abrirAjeno(c, s, numero);
    if (typeof k === "string") return no(k);
    const u = await c.query(`update support_messages set hidden_at = now(), hidden_reason = $3, hidden_by = $4 where id = $1::bigint and case_id = $2 and hidden_at is null and sender <> 'system'`, [id, k.id, m, s.id]);
    if (!u.rowCount) return no("Ese mensaje ya está oculto.");
    await audit(c, s, k, "soporte.ocultar", null, { mensaje: "oculto" }, m);
    return { ok: true, mensaje: "Oculto. La persona ve que el equipo lo ocultó." };
  });
}

/* ── Macros ── */
export async function listaMacros(s: Staff, soloOn = false): Promise<Macro[]> {
  if (!puedeVer(s)) return [];
  return (await db().query<Macro>(
    `select m.key, m.title, m.body, m.topic, m.status = 'on' as on, ${ISO("m.updated_at")} as at, u.first_name as quien
       from support_macros m left join users u on u.id = coalesce(m.updated_by, m.created_by) where ($1::boolean is not true or m.status = 'on') order by m.status, m.sort, m.key`, [soloOn])).rows;
}
const SIN_HTML = /<[A-Za-z!/?]|<\s*\/|javascript:|on\w+\s*=/i;
const LLAVES_MALAS = /\{(?!nombre\}|name\})/;
export async function guardarMacro(s: Staff, x: { key?: string | null; tituloEs: string; tituloEn: string; textoEs: string; textoEn: string; tema?: string | null }, motivo: string): Promise<ResE> {
  if (!s.puede("sop", "aprobar")) return no("Solo quien aprueba en Soporte cambia las macros.");
  const t = { es: limpio(x?.tituloEs, 60), en: limpio(x?.tituloEn, 60) }, b = { es: limpio(x?.textoEs, 1000), en: limpio(x?.textoEn, 1000) }, m = tapar(limpio(motivo, 300)).texto.slice(0, 300);
  if (t.es.length < 2 || t.en.length < 2) return no("Escribe el título en español y en inglés.");
  if (b.es.length < 10 || b.en.length < 10) return no("Escribe el texto en español y en inglés (10 letras o más).");
  if ([t.es, t.en, b.es, b.en].some((v) => SIN_HTML.test(v))) return no("Las macros son texto: sin etiquetas ni código.");
  if ([b.es, b.en].some((v) => LLAVES_MALAS.test(v))) return no("La única llave que se cambia sola es {nombre} ({name} en inglés).");
  if (m.length < 3) return no("Escribe el motivo.");
  const tema = x?.tema && TEMAS[x.tema as Tema] ? x.tema : null;
  const key = x?.key ? limpio(x.key, 40) : t.es.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 34) || "macro";
  return tx(async (c) => {
    const antes = (await c.query<{ title: Bi; body: Bi }>(`select title, body from support_macros where key = $1 for update`, [key])).rows[0];
    if (x?.key && !antes) return no("Esa macro no existe.");
    const k = x?.key ? key : (await c.query<{ k: string }>(`select $1 || case when exists (select 1 from support_macros where key = $1) then '-' || (select count(*) + 1 from support_macros where key like $1 || '%') else '' end as k`, [key])).rows[0]!.k;
    await c.query(`insert into support_macros (key, title, body, topic, created_by, updated_by) values ($1, $2, $3, $4, $5, $5)
                   on conflict (key) do update set title = excluded.title, body = excluded.body, topic = excluded.topic, updated_by = excluded.updated_by, updated_at = now()`,
      [k, JSON.stringify(t), JSON.stringify(b), tema, s.id]);
    await auditar(c, { actor: s.id, action: "soporte.macro", targetKind: "support_macro", targetId: k, before: antes ? { titulo: antes.title.es, texto: antes.body.es.slice(0, 80) } : null, after: { titulo: t.es, texto: b.es.slice(0, 80) }, reason: m });
    return { ok: true, mensaje: antes ? "Macro guardada." : "Macro creada." };
  });
}
export async function estadoMacro(s: Staff, key: string, on: boolean, motivo: string): Promise<ResE> {
  if (!s.puede("sop", "aprobar")) return no("Solo quien aprueba en Soporte cambia las macros.");
  const m = tapar(limpio(motivo, 300)).texto.slice(0, 300);
  if (m.length < 3) return no("Escribe el motivo.");
  return tx(async (c) => {
    const u = await c.query(`update support_macros set status = $2, updated_by = $3, updated_at = now() where key = $1 and status <> $2`, [limpio(key, 40), on ? "on" : "off", s.id]);
    if (!u.rowCount) return no("Esa macro ya estaba así.");
    await auditar(c, { actor: s.id, action: "soporte.macro", targetKind: "support_macro", targetId: limpio(key, 40), before: { estado: on ? "apagada" : "encendida" }, after: { estado: on ? "encendida" : "apagada" }, reason: m });
    return { ok: true, mensaje: on ? "Encendida." : "Apagada. Ya no sale al responder." };
  });
}

/* ── Barrido: un caso que pasó su plazo sin respuesta sube a prioridad alta (sale primero) y se avisa a quien lo tiene; una vez por plazo. ── */
export async function barrerSoporte(): Promise<number> {
  const L = (await db().query<{ num: string; staff: string | null; city: string }>(
    `update support_cases c set priority = 'alta'
      where soporte_toca_equipo(c.status) and c.sla_due_at < now() and c.priority = 'normal'
      returning c.number as num, c.assigned_staff_id::text as staff, c.city_id as city`)).rows;
  if (!L.length) return 0;
  const { avisar } = await import("./avisos");
  const h = (await db().query<{ h: number }>(`select cfg_int('soporte_sla_h') as h`)).rows[0]?.h ?? 8;
  // 27 nov (9t9, los barridos que no son de dinero, 2ª tanda) · Cada aviso por su cuenta (lib/barrido-uno.ts): el caso ya subió a «alta» arriba, así que un
  // aviso que lanzaba dejaba sin el suyo, para siempre, a los casos de detrás; ahora siguen y la tarea sale fallida diciendo cuál.
  await (await import("./barrido-uno")).cadaUno("soporte", L.filter((x) => x.staff), (x) => x.num, async (x) => {
    await avisar(x.staff!, "sop_vencido", { num: x.num, horas: h }, { href: `/admin/soporte?caso=${x.num}`, ref: ["support", x.num] });
  });
  return L.length;
}

/* Lo que dice la ficha del plazo («vence hoy antes de las 4:30 PM»). */
export async function plazoDicho(due: string, ciudad: string | null, es = true) {
  const tz = (await db().query<{ tz: string }>(`select coalesce((select timezone from cities where id = $1), 'America/New_York') as tz`, [ciudad])).rows[0]!.tz;
  return prometido(due, tz, es);
}
export { horario };
