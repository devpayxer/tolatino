"use server";
/* Decisiones de las colas (ADM-COLAS). Cada una: permiso (colas:aprobar), la cola es de su rol y de su ciudad, el
   caso sigue abierto → cambio en la fuente + caso decidido + auditoría con motivo, en una transacción. */
import { avisarPorDecidir } from "@/lib/cierre-citas";
import { candados, mirandoEn, type Fuera } from "@/lib/fuera-de-horario";
import { FALTA_CAUSA, causaOculto } from "@/lib/causa-oculto";
import { revalidatePath } from "next/cache";
import { recalcularFiltrosSP } from "@/lib/salud-pro";
import type { PoolClient } from "pg";
import { auditar, staff, type Staff } from "@/lib/admin";
import { casoSoloAdmin, colasVisibles, exigirCola } from "@/lib/admin-colas";
import { CASO_DELICADO, type ClaseCaso } from "@/lib/delicado-equipo";
import type { Cola } from "@/lib/colas";
import type { CosaD } from "@/lib/derechos-comun";
import { db, tx } from "@/lib/db";
import { ponerAcceso, qAcceso, txAcceso } from "@/lib/acceso-db";
import type { Retenida } from "@/lib/retencion-decidir";
import { fechaIso } from "@/lib/admin-alcohol-comun";
import { avisar, avisarNegocio } from "@/lib/avisos";
import { diaReal, esInspeccion, LIC_CAMBIO, LIC_MOTIVO, LIC_PIDE_FECHA, LIC_SIN_FECHA, motivoLic, VISTO_LIC_SQL, LIC_TOPE, RECOMPROBAR_TOPE_SQL } from "@/lib/licencias-comun";
import { uuidONulo } from "@/lib/llave-sql";
import { esSuNegocio, esSuPersona, partesDelCaso, vendioEsosBoletos } from "@/lib/su-persona";
import type { Reporto } from "@/lib/reporte-resultado";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd as dolares } from "@/lib/dinero-comun";
import { centavosDeTexto, esCeroTexto, leerDinero, MONTO_MAL, usd } from "@/lib/dinero-comun";
import { NO_EXISTE } from "@/lib/fecha-real";
import { acordarRebaja } from "@/lib/ayuda-acuerdo";
import { COBROS_TX, DE_ESTE_CASO } from "@/lib/devolver-equipo";
import { etapaConCandado } from "@/lib/ayuda-etapa";
import { cancelarNoAtendida, devolverNoAtendida, type Cancelada } from "@/lib/citas-no-atendida";
import { EN_DISPUTA, TOPE_COBRO_SQL } from "@/lib/cobro-queda";
import { DE_PLAN_SQL } from "@/lib/ayuda-cita";
import { DADA_DE_PLAN_SQL, tomarPagoDeVisita } from "@/lib/ayuda-plan";
import { AYUDA_DE_HOY } from "@/lib/de-quien-sql";
import { hayDelMes, porQueNo } from "@/lib/ayuda-plan-txt";
import { nombreOTel } from "@/lib/nombre-equipo";

export type ResAdm = { ok: true; mensaje?: string; caso?: string } | { ok: false; mensaje: string; /* S-99 · el caso reservado que hay que abrir para seguir */ abrir?: { clase: ClaseCaso; id: string }; otra?: true /* no salió nada: la hoja pide otra llave (SOP-1) */; segunda?: { n: number; centavos: number; fallidas: number; clave: string } /* se puede, con una segunda confirmación (previo-negocio.ts) */ };
/* Belleza, pieza A · Lo que un cambio desde una cola dejó sin resolver: el negocio recibe el aviso, después de guardar. */
type Dentro = { id: string; L: Fuera[] };
const avisarDentro = async (d: Dentro | null): Promise<void> => { if (d) await avisarPorDecidir(d.id, d.L, `biz_por_decidir:${d.id}:${new Date().toISOString().slice(0, 16)}`); };
const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const motivoOk = (m: unknown) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 500) : "");
const motivoLargo = (m: unknown) => typeof m === "string" && m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().length > 500;
type Fila = { id: string; queue: Cola; subject_kind: string; subject_id: string; business_id: string | null; city_id: string | null; status: string; assigned_to: string | null; assignee: string | null };

/* El caso abierto, de su cola y de su ciudad, bloqueado (sin mirar de quién es: «Asignar a…» y «Soltar» lo reparten a otra persona). */
async function abrirCaso(c: PoolClient, s: Staff, id: string): Promise<Fila | string> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!/^\d{1,18}$/.test(String(id))) return E2("Ese caso no existe.", "That case does not exist.");
  const q = (await c.query<Fila>(
    `select q.id::text, q.queue, q.subject_kind, q.subject_id, q.business_id, q.city_id, q.status, q.assigned_to, u.first_name as assignee
       from queue_items q left join users u on u.id = q.assigned_to where q.id = $1 for update of q`, [id])).rows[0];
  if (!q || !colasVisibles(s).includes(q.queue) || (s.cities.length && (!q.city_id || !s.cities.includes(q.city_id))) || casoSoloAdmin(s, q.subject_kind)) return E2("Ese caso no existe.", "That case does not exist.");
  if (q.status !== "open") return E2("Este caso ya se decidió.", "This case has already been decided.");
  return q;
}
/* 30 nov (0260 · LAUNCH 9b «Fusión 0258: lo que queda», (3)) · Para decidirlo o tomarlo: el caso de un negocio suyo (el del caso, el que se fusiona, el
   recomendado…: caso_partes) lo decide otra persona del equipo; sin botones en la pantalla (caso().suyoN). Con el caso bloqueado, antes de cualquier
   cambio. Lo de su persona lo dice cada decisión con su mensaje (0258), o «Tomar». Guardián equipoNoActuaSobreSuNegocio. */
/* (Revisión de Fable de 0260, M5 y N5) Lo que se dice de un caso que caso_partes no conoce: el mismo texto en abrir() (decidir y «Tomar») y en repartir
   («Asignar a…» y el lote): no es «de esa persona», es que el tipo de caso todavía no dice de quién es. */
const DESCONOCIDO = (E2: (a: string, b: string) => string) => E2("Este tipo de caso todavía no dice de quién es: nadie lo decide desde aquí hasta que lo tenga. Avisa al equipo técnico.", "This kind of case doesn’t say yet whose it is: no one decides it from here until it does. Tell the tech team.");
async function abrir(c: PoolClient, s: Staff, id: string): Promise<Fila | string> {
  const q = await abrirCaso(c, s, id);
  if (typeof q === "string") return q;
  const k = await partesDelCaso(c, s.id, q.id), es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  // (Revisión de Fable, M5) Un tipo de caso que caso_partes no conoce falla cerrado: no se decide hasta tener su rama.
  if (k.desconocido) return DESCONOCIDO(E2);
  if (await esSuNegocio(c, s.id, ...k.negocios)) return E2("Este caso es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "This case is about a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
  return q;
}
const TOMAR_SUYO = (E2: (a: string, b: string) => string) => E2("Este caso es tuyo, o de un negocio tuyo (tu cuenta o una que se juntó con la tuya): no lo tomas ni te lo asignas. Lo decide otra persona del equipo.", "This case is yours, or about a business of yours (your account or one merged with yours): you don’t take it or assign it to yourself. Another team member decides it.");
/* 30 nov (0260 · la DECISIÓN TOMADA «Moderar lo tuyo») · Lo que escribió o subió su persona, o una conversación suya, lo decide otra persona del equipo. */
const MIO = (E2: (a: string, b: string) => string) => E2("Es tuyo (lo escribió o lo subió tu cuenta, o una que se juntó con la tuya, o es una conversación tuya): lo decide otra persona del equipo.", "It’s yours (your account, or one merged with yours, wrote or uploaded it, or it’s your conversation): another team member decides it.");
async function quien(): Promise<Staff | null> {
  const s = await staff();
  return s && s.puede("colas", "aprobar") ? s : null;
}
const cerrar = (c: PoolClient, q: Fila, s: Staff, decision: string, motivo: string) =>
  c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = $4, decided_at = now() where id = $1`, [q.id, decision, motivo, s.id]);
const EST_CUENTA: Record<string, string> = { active: "activa", muted: "silenciada", suspended: "suspendida", banned: "baneada" };
const listo = () => { revalidatePath("/admin/colas"); revalidatePath("/admin"); revalidatePath("/admin/negocios"); };

/* Tomar un caso (bloqueo suave: «Lo está viendo X»). */
export async function tomarCaso(id: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    // 30 nov (0260) · Ni lo de su persona (quien lo pidió, de quien trata, quien pagó o escribió…: caso_partes). Guardián equipoNoActuaSobreSuNegocio.
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return TOMAR_SUYO(E2);
    if (q.assigned_to === s.id) return "ok";
    await c.query(`update queue_items set assigned_to = $2, assigned_at = now() where id = $1`, [q.id, s.id]);
    await auditar(c, { actor: s.id, action: "cola.tomar", targetKind: "case", targetId: q.id, city: q.city_id, before: { asignado: q.assignee ?? null }, after: { asignado: s.first_name } });
    return "ok";
  });
  if (r !== "ok") return no(r);
  listo();
  return { ok: true, mensaje: E2("Lo tomaste. Nadie más lo trabaja mientras tanto.", "You took it. No one else works on it meanwhile.") };
}

/* 9n · Asignar un caso a una persona concreta del equipo (L990): quien reparte (colas:editar) elige a alguien activo cuyo rol ve esa cola
   (queue_roles) y con colas:aprobar, en la ciudad del caso. «Soltar» lo deja sin asignar. El lote (escritorio) hace lo mismo con varios a la vez,
   cada uno con su auditoría; los que no se pueden (ya decididos, de otra ciudad) se saltan y se dice cuántos. */
async function puedeTrabajar(c: PoolClient, uid: string, q: Fila): Promise<string | null> {
  const p = (await c.query<{ nombre: string }>(
    `select /* pantalla */ coalesce(nullif(u.first_name, ''), 'Alguien') as nombre from staff_members m join users u on u.id = m.user_id
      where m.user_id = $1 and m.status = 'active'
        and exists (select 1 from queue_roles r where r.role = m.role and r.queue = $2 and r.allowed)
        and exists (select 1 from role_permissions p where p.role = m.role and p.section = 'colas' and p.action = 'aprobar' and p.allowed)
        and (cardinality(m.cities) = 0 or $3::text = any(m.cities))
        and ($4::text <> 'retencion_legal' or m.role = 'admin') and ($4::text <> 'baneo_revision' or m.role = 'admin')`, [uid, q.queue, q.city_id, q.subject_kind])).rows[0];
  return p?.nombre ?? null;
}
/* 9u · La nota de la hoja (por qué se le asigna o se suelta) queda en la auditoría: antes se pedía y no se guardaba.
   30 nov (0260 · revisión de Fable, M9) · «Soltar» lo que uno tiene asignado lo puede cualquiera que trabaja la cola (colas:aprobar), aunque no
   reparta: un caso que resultó suyo (de su persona o su negocio) y ya estaba asignado a ella no queda atrapado. Quien reparte (colas:editar) suelta
   cualquiera y asigna. */
export async function asignarCaso(ids: string[], uid: string | null, nota?: string): Promise<ResAdm> {
  const s = await staff();
  if (s && uid === null && !s.puede("colas", "editar") && s.puede("colas", "aprobar")) return repartir(s, ids, null, motivoOk(nota) || null, false, true);
  if (!s || !s.puede("colas", "editar")) return no(dosIdiomas((await idioma()) !== "en", "Tu rol no reparte casos.", "Your role doesn’t hand out cases."));
  return repartir(s, ids, uid, motivoOk(nota) || null);
}
async function repartir(s: Staff, ids: string[], uid: string | null, nota: string | null = null, propio = false, soloMios = false): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const L = (Array.isArray(ids) ? ids : []).map(String).filter((x) => /^\d{1,18}$/.test(x)).slice(0, 100);
  if (!L.length) return no(E2("Elige al menos un caso.", "Pick at least one case."));
  if (uid !== null && !/^[0-9a-f-]{36}$/.test(String(uid))) return no(E2("Elige a alguien del equipo.", "Pick a team member."));
  let hechos = 0, saltados = 0, suyos = 0, desconocidos = 0, nombre = "";
  for (const id of L) {
    const r = await tx(async (c) => {
      const q = await abrirCaso(c, s, id);
      if (typeof q === "string") return false;
      if (uid === null) {
        // Soltar: el caso asignado (con soloMios, solo si está asignado a quien suelta; lo decide la base en el where).
        const u = await c.query(`update queue_items set assigned_to = null, assigned_at = null where id = $1 and assigned_to is not null and ($2::uuid is null or assigned_to = $2::uuid)`, [q.id, soloMios ? s.id : null]);
        if (!u.rowCount) return false;
        await auditar(c, { actor: s.id, action: "cola.soltar", targetKind: "case", targetId: q.id, city: q.city_id, before: { asignado: q.assignee ?? null }, after: { asignado: null }, reason: nota });
        return true;
      }
      // 30 nov (0260 · LAUNCH 9b «Fusión 0258: lo que queda») · Ni a quien es el caso: su persona (quien lo pidió, de quien trata…) o un negocio suyo
      // (tampoco «Tomar» en lote, que se lo asigna a sí misma); un tipo de caso que caso_partes no conoce, a nadie. Se salta y se cuenta. Guardián
      // equipoNoActuaSobreSuNegocio.
      const k = await partesDelCaso(c, s.id, q.id);
      if (k.desconocido) return "desconocido";
      if (await esSuPersona(c, uid, ...k.cuentas)) return "suyo";
      if (await esSuNegocio(c, uid, ...k.negocios)) return "suyo";
      const n = await puedeTrabajar(c, uid, q);
      if (!n) return false;
      nombre = n;
      await c.query(`update queue_items set assigned_to = $2, assigned_at = now() where id = $1`, [q.id, uid]);
      await auditar(c, { actor: s.id, action: "cola.asignar", targetKind: "case", targetId: q.id, city: q.city_id, before: { asignado: q.assignee ?? null }, after: { asignado: n }, reason: nota });
      return true;
    });
    if (r === "suyo") suyos++; else if (r === "desconocido") desconocidos++; else if (r) hechos++; else saltados++;
  }
  // (N5, 30 nov) Un caso que caso_partes no conoce no se asigna a nadie y lo dice con el texto de abrir(), no con «es de esa persona».
  const otro = desconocidos ? ` ${DESCONOCIDO(E2)}` : "";
  if (!hechos && desconocidos && !suyos && !saltados) return no(DESCONOCIDO(E2));
  // (Revisión de Fable, M10) Cada mensaje entero en los dos idiomas: nada de piezas en español pegadas a otras traducidas.
  if (!hechos && suyos && !saltados) return no((propio ? TOMAR_SUYO(E2) : E2("Ese caso es de esa persona, o de un negocio suyo: asígnalo a otra persona del equipo.", "That case is about that person, or a business of theirs: assign it to another team member.")) + otro);
  if (!hechos) return no(uid === null ? E2("Ninguno estaba asignado (o no a ti).", "None was assigned (or not to you).")
    : E2(`Esa persona no trabaja esa cola o esa ciudad, o el caso ya se decidió.${suyos ? ` ${suyos === 1 ? "Uno es" : `${suyos} son`} de esa persona o de un negocio suyo: lo decide otra persona del equipo.` : ""}`,
      `That person doesn’t work that queue or city, or the case was already decided.${suyos ? ` ${suyos === 1 ? "One is" : `${suyos} are`} about that person or a business of theirs: another team member decides it.` : ""}`) + otro);
  listo();
  if (uid === null) return { ok: true, mensaje: E2(`Sueltos: ${hechos}.${saltados ? ` ${saltados} no se ${saltados === 1 ? "pudo" : "pudieron"} (otra cola, otra ciudad o ya decidido).` : ""}`,
    `Released: ${hechos}.${saltados ? ` ${saltados} could not be (another queue, another city or already decided).` : ""}`) };
  if (propio) return { ok: true, mensaje: E2(`${hechos === 1 ? "Tomado" : `${hechos} tomados`}: nadie más los trabaja mientras tanto.${saltados ? ` ${saltados} no se ${saltados === 1 ? "pudo" : "pudieron"} (otra cola, otra ciudad o ya decidido).` : ""}${suyos ? ` ${suyos === 1 ? "Uno es tuyo" : `${suyos} son tuyos`} o de un negocio tuyo: lo decide otra persona del equipo.` : ""}`,
    `${hechos === 1 ? "Taken" : `${hechos} taken`}: no one else works on them meanwhile.${saltados ? ` ${saltados} could not be (another queue, another city or already decided).` : ""}${suyos ? ` ${suyos === 1 ? "One is yours" : `${suyos} are yours`} or about a business of yours: another team member decides it.` : ""}`) + otro };
  return { ok: true, mensaje: E2(`${hechos === 1 ? "Asignado" : `${hechos} asignados`} a ${nombre}. Queda en la auditoría.${saltados ? ` ${saltados} no se ${saltados === 1 ? "pudo" : "pudieron"} (otra cola, otra ciudad o ya decidido).` : ""}${suyos ? ` ${suyos === 1 ? "Uno es" : `${suyos} son`} de esa persona o de un negocio suyo: lo decide otra persona del equipo.` : ""}`,
    `${hechos === 1 ? "Assigned" : `${hechos} assigned`} to ${nombre}. It’s in the audit log.${saltados ? ` ${saltados} could not be (another queue, another city or already decided).` : ""}${suyos ? ` ${suyos === 1 ? "One is" : `${suyos} are`} about that person or a business of theirs: another team member decides it.` : ""}`) + otro };
}
/* Tomar varios a la vez (lote en escritorio). */
export async function tomarLote(ids: string[]): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  return repartir(s, ids, s.id, null, true);
}
/* Quién puede trabajar una cola (para el selector de «Asignar a…»): del equipo activo, su rol la ve y decide, en la ciudad del caso. */
export async function equipoDeCola(id: string): Promise<{ id: string; nombre: string }[]> {
  const s = await staff();
  if (!s || !s.puede("colas", "editar") || !/^\d{1,18}$/.test(String(id))) return [];
  // Seguridad · S-02 · caso_es_de pregunta a caso_partes, que responde solo al equipo declarado.
  return (await qAcceso<{ id: string; nombre: string }>({ equipo: s.id },
    `select /* pantalla */ m.user_id::text as id, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), 'Alguien') || ' · ' || (r.name->>'es') as nombre
       from queue_items q join staff_members m on m.status = 'active' join users u on u.id = m.user_id join staff_roles r on r.key = m.role
      where q.id = $1::bigint and exists (select 1 from queue_roles x where x.role = m.role and x.queue = q.queue and x.allowed)
        and exists (select 1 from role_permissions p where p.role = m.role and p.section = 'colas' and p.action = 'aprobar' and p.allowed)
        and (cardinality(m.cities) = 0 or q.city_id = any(m.cities))
        and (q.subject_kind <> 'retencion_legal' or m.role = 'admin')
        and (q.subject_kind <> 'baneo_revision' or m.role = 'admin')
        and not caso_es_de(q.id, m.user_id) order by u.first_name limit 50`, [id])).rows; // 30 nov (0260) · ni a quien es el caso (su persona o un negocio suyo)
}

/* 9n · Quién ve cada cola (queue_roles): solo un Admin, con motivo y auditoría. El Admin siempre ve todas (no se le quita). */
export async function colaVisibilidad(queue: string, role: string, ver: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin" || !s.puede("colas", "editar")) return no(E2("Solo un Admin cambia quién ve cada cola.", "Only an Admin changes who sees each queue."));
  const m = motivoOk(motivo);
  if (m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  if (role === "admin") return no(E2("El Admin ve todas las colas.", "The Admin sees all queues."));
  const r = await tx(async (c) => {
    const x = (await c.query<{ allowed: boolean }>(`select allowed from queue_roles where queue = $1 and role = $2 for update`, [queue, role])).rows[0];
    if (!x) return E2("Esa cola o ese rol no existe.", "That queue or role does not exist.");
    if (x.allowed === !!ver) return E2("Ya estaba así.", "It was already like that.");
    await c.query(`update queue_roles set allowed = $3, updated_by = $4, updated_at = now() where queue = $1 and role = $2`, [queue, role, !!ver, s.id]);
    await auditar(c, { actor: s.id, action: "cola.visibilidad", targetKind: "queue", targetId: queue, before: { [role]: x.allowed ? "la ve" : "no la ve" }, after: { [role]: ver ? "la ve" : "no la ve" }, reason: m });
    return "ok";
  });
  if (r !== "ok") return no(r);
  listo();
  return { ok: true, mensaje: E2("Guardado. Vale desde la próxima vez que esa persona abra Colas.", "Saved. It applies the next time that person opens Queues.") };
}

/* 9n · Feriados del equipo (L982): el plazo de Soporte en horas hábiles no cuenta esos días (soporte_sla). Solo un Admin; nada se borra. */
export async function feriadoEquipo(dia: string, ciudad: string | null, nombre: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin") return no(E2("Solo un Admin cambia los feriados del equipo.", "Only an Admin changes the team holidays."));
  const d = String(dia ?? ""), n = motivoOk(nombre).slice(0, 60);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return no(E2("Escribe la fecha como 2026-12-25.", "Write the date as 2026-12-25."));
  if (!diaReal(d)) return no(dosIdiomas(es, NO_EXISTE.es, NO_EXISTE.en));
  if (n.length < 3) return no(E2("Escribe el nombre del feriado.", "Write the holiday name."));
  const c0 = ciudad && /^[a-z0-9-]{2,40}$/.test(ciudad) ? ciudad : null;
  const r = await tx(async (c) => {
    if ((await c.query(`select 1 from staff_holidays where status = 'active' and day = $1::date and coalesce(city_id, '') = coalesce($2::text, '')`, [d, c0])).rowCount) return E2("Ese día ya es feriado.", "That day is already a holiday.");
    const id = (await c.query<{ id: string }>(`insert into staff_holidays (day, city_id, name, created_by) values ($1::date, $2, $3::jsonb, $4) returning id::text`, [d, c0, JSON.stringify({ es: n, en: n }), s.id])).rows[0]!.id;
    await auditar(c, { actor: s.id, action: "equipo.feriado", targetKind: "staff_holiday", targetId: id, city: c0, after: { día: d, nombre: n } });
    return "ok";
  });
  if (r !== "ok") return no(r);
  listo();
  return { ok: true, mensaje: E2("Feriado guardado: el plazo de Soporte no cuenta ese día.", "Holiday saved: the Support deadline does not count that day.") };
}
export async function quitarFeriadoEquipo(id: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin") return no(E2("Solo un Admin cambia los feriados del equipo.", "Only an Admin changes the team holidays."));
  if (!/^\d{1,18}$/.test(String(id))) return no(E2("Ese feriado no existe.", "That holiday does not exist."));
  const r = await tx(async (c) => {
    const x = (await c.query<{ day: string; city: string | null }>(`update staff_holidays set status = 'removed', removed_by = $2, removed_at = now() where id = $1::bigint and status = 'active' returning day::text, city_id as city`, [id, s.id])).rows[0];
    if (!x) return E2("Ese feriado ya no está.", "That holiday is no longer there.");
    await auditar(c, { actor: s.id, action: "equipo.feriado_quitar", targetKind: "staff_holiday", targetId: id, city: x.city, before: { día: x.day } });
    return "ok";
  });
  if (r !== "ok") return no(r);
  listo();
  return { ok: true, mensaje: E2("Quitado.", "Removed.") };
}

/* Tomar siguiente: el primero sin asignar de MIS colas (la más vieja contra su plazo). Un caso de Soporte (ticket) se toma en Super Admin ›
   Soporte («Tomar siguiente» de ahí), que también lo asigna en el caso. */
export async function tomarSiguiente(): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver las colas.", "Your role can only view the queues."));
  const vis = colasVisibles(s);
  const sla = (await import("@/lib/admin-colas")).SLA_SQL;
  const r = await tx(async (c) => {
    await ponerAcceso(c, { equipo: s.id }); // Seguridad · S-02 · caso_es_de → caso_partes responde solo al equipo declarado
    // 30 nov (0260 · LAUNCH 9b «Fusión 0258: lo que queda») · Salta lo suyo (su persona o un negocio suyo: caso_es_de, la misma regla que «Tomar»), entre
    // los 25 más viejos contra su plazo: «top» se materializa, así caso_partes corre a lo sumo 25 veces (revisión de Fable, M8; sin eso Postgres podía
    // evaluarlo antes del límite). Guardián equipoNoActuaSobreSuNegocio.
    const q = (await c.query<{ id: string; city_id: string }>(
      `with top as materialized (select q.id, extract(epoch from now() - q.opened_at) / (${sla} * 3600) as r from queue_items q
                                  where q.status = 'open' and q.assigned_to is null and q.queue = any($1::text[]) and q.queue <> 'ticket' and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[]))
                                    and (q.subject_kind <> 'retencion_legal' or $4::boolean) and (q.subject_kind <> 'baneo_revision' or $4::boolean)
                                  order by r desc limit 25)
       select q.id::text, q.city_id from top join queue_items q using (id)
        where q.status = 'open' and q.assigned_to is null and not caso_es_de(q.id, $3::uuid)
        order by top.r desc limit 1 for update of q skip locked`, [vis, s.cities, s.id, s.role === "admin"])).rows[0];
    if (!q) return null;
    await c.query(`update queue_items set assigned_to = $2, assigned_at = now() where id = $1`, [q.id, s.id]);
    await auditar(c, { actor: s.id, action: "cola.tomar", targetKind: "case", targetId: q.id, city: q.city_id, before: { asignado: null }, after: { asignado: s.first_name } });
    return q.id;
  });
  if (!r) return no(E2("No hay nada sin asignar en tus colas.", "There is nothing unassigned in your queues."));
  listo();
  return { ok: true, caso: r, mensaje: E2("Lo tomaste. Nadie más lo trabaja mientras tanto.", "You took it. No one else works on it meanwhile.") };
}

/* Sello: aprobar (las 3 comprobaciones), pedir un dato o no aprobar. */
export async function decidirSello(id: string, accion: "aprobar" | "info" | "no", motivo: string, checks: Record<string, boolean>): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = accion === "aprobar" ? "Las tres comprobaciones pasaron" : motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const marcas = { existe: !!checks?.existe, representa: !!checks?.representa, coincide: !!checks?.coincide };
  if (accion === "aprobar" && !(marcas.existe && marcas.representa && marcas.coincide)) return no(E2("Marca las tres comprobaciones primero.", "Check all three items first."));
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "sello") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    if (accion === "aprobar") {
      // Sin candado: aquí el caso ya está bloqueado y selloRevisar toma primero el negocio (al revés se trabarían).
      const neg = (await c.query<{ st: string }>(`select status as st from businesses where id = $1`, [q.business_id])).rows[0]?.st;
      if (neg !== "active") return E2("Ese negocio no está activo: el sello se da a negocios activos.", "That business isn't active: the seal is given to active businesses.");
      const st = (await c.query<{ plan: string }>(`select plan from business_stats_cache where business_id = $1 for update`, [q.business_id])).rows[0];
      if (st?.plan !== "pro") return E2("Ese negocio ya no es Pro: el sello se da a negocios Pro.", "That business is no longer Pro: the seal is given to Pro businesses.");
    }
    const est = accion === "aprobar" ? "ok" : accion;
    const viva = await c.query(`update verification_requests set status = $2, checks = $3::jsonb, note = $4, reviewed_by = $5, decided_at = now() where id = $1::bigint and status = 'review'`,
      [q.subject_id, est, JSON.stringify({ ...marcas, por: s.id, at: new Date().toISOString() }), accion === "aprobar" ? null : m, s.id]);
    if (!viva.rowCount) return E2("Esa solicitud ya no está en revisión.", "That request is no longer under review.");
    if (accion === "aprobar") await c.query(`update business_stats_cache set verified = true, updated_at = now() where business_id = $1`, [q.business_id]);
    await cerrar(c, q, s, accion, m);
    await auditar(c, { actor: s.id, action: accion === "aprobar" ? "negocio.sello.aprobar" : accion === "info" ? "negocio.sello.pedir_dato" : "negocio.sello.rechazar", targetKind: "business", targetId: q.business_id, city: q.city_id, before: { sello: "en revisión" }, after: { sello: accion === "aprobar" ? "verificado" : accion === "info" ? "te falta un dato" : "no aprobado" }, reason: m });
    return "ok";
  });
  if (r !== "ok") return no(r);
  listo();
  // 9l · El sello decidido (L143, L345): al dueño, con su motivo cuando falta un dato o no se aprobó (push y SMS de respaldo). Después del commit.
  const nb = (await db().query<{ b: string; n: string }>(`select q.business_id as b, b.name as n from queue_items q join businesses b on b.id = q.business_id where q.id = $1::bigint`, [id]).catch(() => ({ rows: [] }))).rows[0];
  if (nb) await avisarNegocio(nb.b, accion === "aprobar" ? "sello_ok" : accion === "info" ? "sello_info" : "sello_no", { negocio: nb.n, motivo: accion === "aprobar" ? "" : m }, { href: `/panel/${nb.b}` }).catch(() => undefined);
  return { ok: true, mensaje: accion === "aprobar" ? E2("Sello otorgado. El negocio lo ve en su panel y en su ficha.", "Badge granted. The business sees it in its dashboard and on its listing.") : E2("Listo. Quedó en la auditoría.", "Done. It's in the audit log.") };
}

/* Negocios nuevos: todo bien (revisado) u ocultar con motivo. */
export async function decidirNuevo(id: string, accion: "ok" | "ocultar", motivo: string, causa: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = accion === "ok" ? "Revisión ligera sin hallazgos" : motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const k = accion === "ocultar" ? causaOculto(causa) : null;
  if (accion === "ocultar" && !k) return no(FALTA_CAUSA(E2));
  // Por seguridad se devuelve dinero y se congelan pagos: lo mismo que ocultar desde el 360°, con el mismo permiso y lo mismo en la auditoría.
  if (k === "seguridad" && !s.puede("neg", "retirar")) return no(E2("Frenar por seguridad devuelve dinero y congela pagos: lo hace quien puede ocultar negocios (un Admin). Pásale este caso.", "Stopping for safety refunds money and freezes payouts: someone who can hide businesses (an Admin) does it. Hand them this case."));
  const biz = k === "seguridad" && /^\d+$/.test(String(id)) ? (await db().query<{ b: string | null }>(`select business_id as b from queue_items where id = $1::bigint and queue = 'nuevo'`, [id])).rows[0]?.b : null;
  const previo = biz ? await (await import("@/lib/frenar-negocio")).previoNegocio(s, biz) : null;
  let frenado = null as { id: string; nombre: string } | null;
  let dentro = null as Dentro | null;
  let nuevo: string | null = null;
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "nuevo") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    nuevo = q.business_id;
    if (accion === "ocultar") {
      await candados(c, q.business_id!); // antes de tomar la fila del negocio: quien reserva los pide en ese orden
      const b = (await c.query<{ name: string }>(`select name from businesses where id = $1 and status = 'active' for update`, [q.business_id])).rows[0];
      if (b && k === "seguridad") { await (await import("@/lib/frenar-negocio")).frenarNegocio(c, { negocio: q.business_id!, ciudad: q.city_id!, staff: s.id, motivo: m }); frenado = { id: q.business_id!, nombre: b.name }; }
      const { r: u, dentro: L } = await mirandoEn(c, q.business_id!, () => c.query(`update businesses set status = 'hidden', status_reason = $2, status_at = now(), status_by = $3, hidden_cause = $4, updated_at = now() where id = $1 and status = 'active'`, [q.business_id, m, s.id, k]));
      if (!frenado) dentro = { id: q.business_id!, L }; // por seguridad se cancelan y se avisan aparte
      if (!u.rowCount) return E2("Ese negocio ya no está a la vista: míralo en su 360° y cierra este caso con «Todo bien».", "That business is no longer visible: check its 360° and close this case with “All good”.");
      await auditar(c, { actor: s.id, action: "negocio.ocultar", targetKind: "business", targetId: q.business_id, city: q.city_id, before: { estado: "visible" }, after: { estado: "oculto", causa: k, ...(k === "seguridad" ? { pagos: "congelados", ...(previo ? { personas: previo.personas, por_devolver: previo.devuelve, por_soltar: previo.suelta } : {}) } : {}) }, reason: m });
    } else {
      await auditar(c, { actor: s.id, action: "negocio.revisado", targetKind: "business", targetId: q.business_id, city: q.city_id, before: { revision: "nuevo" }, after: { revision: "revisado" }, reason: m });
    }
    await cerrar(c, q, s, accion, m);
    return "ok";
  });
  if (r !== "ok") return no(r);
  if (frenado) await (await import("@/lib/frenar-negocio")).despuesDeFrenar(frenado.id, frenado.nombre);
  await avisarDentro(dentro);
  if (accion === "ocultar" && nuevo) await (await import("@/lib/video-archivo")).conciliarNegocio(nuevo); // S-47 · su video sale con él
  listo();
  return { ok: true, mensaje: accion === "ok" ? E2("Listo. Quedó en la auditoría.", "Done. It's in the audit log.") : frenado ? E2("Frenado por seguridad. Lo que no se había recibido se cancela con su devolución completa y sus pagos quedan congelados: el caso está en Colas.", "Stopped for safety. What had not been received is cancelled with a full refund and its payouts are frozen: the case is in Queues.") : E2("Oculto. El dueño ve el motivo en su panel.", "Hidden. The owner sees the reason in their dashboard.") };
}

/* Medios marcados: está bien (se mantiene) o quitar foto con motivo (también la única visible). Con el negocio bloqueado: al quedar en cero, un aviso al
   dueño con el motivo y «sube otra», después del commit. */
export async function decidirMedios(id: string, accion: "mantener" | "quitar", motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const rv = await exigirCola(s, id); if (rv) return { ok: false, mensaje: E2(rv.es, rv.en), abrir: rv.abrir }; // Seguridad · S-99 · reservado: con el caso abierto
  // 30 nov (0260) · los mensajes de lo suyo, en su idioma
  const m = accion === "mantener" ? "Falso positivo" : motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  let foto: string | null = null, reportaron: string[] = [], negocioFoto: string | null = null, sinFotos: string | null = null, deRevision: { media: string; quien: string | null; publicada: boolean; capa: string | null } | null = null;
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "medios") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    if (q.subject_kind === "retencion_legal") return E2("Este caso se confirma o se levanta.", "This case is confirmed or lifted.");
    if (q.subject_kind === "business_video") return E2("Este caso es un video: apruébalo o no lo apruebes.", "This case is a video: approve it or don’t approve it.");
    // 30 nov (0260) · Moderar lo suyo: su persona (quien lo escribió o lo subió, o la conversación es suya: caso_partes). Guardián equipoNoActuaSobreSuNegocio.
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);
    // El negocio se bloquea antes que la foto (el mismo orden que la ficha 360): dos quitas a la vez se cuentan una detrás de otra y avisa solo la última.
    if (accion === "quitar" && q.business_id) await c.query(`select 1 from businesses where id = $1 for update`, [q.business_id]);
    let quitada = false;
    // R3 · Una foto que la revisión automática ocultó (capa 3: reportes) ya no está en lo público (su archivo vive en la llave privada). Decidirla es lo
    // mismo que decidir su apelación: «Está bien» la publica y «Quitar foto» la deja rechazada (decisión de una persona, en el libro de veredictos).
    // Sin esto el caso se cerraba pero la foto seguía oculta, y el barrido podía publicarla después contra lo que decidió la persona.
    const rev = (await c.query<{ subio: string | null; capa: string | null }>(`select uploaded_by::text as subio, rev_capa as capa from media where id = $1::uuid and rev_llave is not null and purged_at is null and status in ('review', 'removed') for update`, [q.subject_id])).rows[0];
    let deLaRevision: string[] = [];
    if (rev) {
      foto = q.subject_id;
      // Quienes reportaron, antes de que la decisión cierre sus reportes: a ellos también se les avisa el resultado.
      deLaRevision = (await c.query<{ u: string }>(`select reporter_user_id::text as u from photo_reports where media_id = $1::uuid and status = 'open'`, [q.subject_id])).rows.map((x) => x.u);
      const { decidirFotoPorPersona } = await import("@/lib/fotos-revision");
      if (!(await decidirFotoPorPersona(c, q.subject_id, s.id, accion === "mantener" ? "lifted" : "upheld", m))) return E2("Esa foto ya no está en revisión.", "That photo is no longer under review.");
      deRevision = { media: q.subject_id, quien: rev.subio, publicada: accion === "mantener", capa: rev.capa };
      quitada = accion === "quitar";
    } else if (accion === "quitar") {
      const r = await c.query(`update media set status = 'removed', removed_reason = 'admin', removed_note = $2, removed_by = $3, removed_at = now() where id = $1::uuid and status = 'visible'`, [q.subject_id, m, s.id]);
      quitada = !!r.rowCount;
      if (!quitada) await (await import("@/lib/derechos-retencion")).otraCausa(c, "media", q.subject_id, m); // ya la ocultaba un aviso de derechos: queda también por esta causa
      await c.query(`update business_stats_cache set photo_count = (select count(*) from media where owner_kind = 'business' and owner_id = $1 and status = 'visible'), updated_at = now() where business_id = $1`, [q.business_id]);
    }
    // Solo una foto de la galería del negocio, y solo si esta decisión fue la que la quitó.
    if (quitada && (await c.query(`select 1 from media m where m.id = $1::uuid and m.owner_kind = 'business' and m.owner_id = $2
        and not exists (select 1 from media v where v.owner_kind = 'business' and v.owner_id = $2 and v.status = 'visible')`, [q.subject_id, q.business_id])).rowCount) sinFotos = q.business_id;
    reportaron = [...deLaRevision, ...(await c.query<{ u: string }>(`update photo_reports set status = $2, decided_by = $3, decided_at = now(), decision_reason = $4 where media_id = $1::uuid and status = 'open' returning reporter_user_id::text as u`,
      [q.subject_id, accion === "quitar" ? "removed" : "kept", s.id, m])).rows.map((x) => x.u)];
    negocioFoto = q.business_id;
    await cerrar(c, q, s, accion, m);
    await auditar(c, { actor: s.id, action: accion === "quitar" ? "negocio.foto.quitar" : "foto.reporte.mantener", targetKind: "media", targetId: q.subject_id, city: q.city_id, before: { foto: "marcada" }, after: { foto: accion === "quitar" ? "quitada" : "aprobada", negocio: q.business_id }, reason: m });
    return "ok";
  }).catch(async (e) => {
    if (await (await import("@/lib/retencion-subida")).quedoRetenida(e, foto)) return E2("Esa foto no se puede publicar: quedó rechazada.", "That photo can’t be published: it was rejected.");
    // R3 · Publicar una foto de la revisión la devuelve al almacén público: si el almacén no responde, la transacción se deshace entera (nada cambia) y se dice.
    if (/almacenamiento|revisión:|ECONN|timeout/i.test(String((e as Error)?.message ?? e))) return E2("No se pudo mover la foto en el almacén de fotos. No cambió nada: prueba otra vez en un momento.", "The photo could not be moved in the photo store. Nothing changed: try again in a moment.");
    throw e;
  });
  if (r !== "ok") return no(r);
  listo();
  // R3 · Una foto de la revisión automática: si se publicó, sus variantes, la copia privada fuera y el aviso de que vuelve; si quedó rechazada, el aviso con el motivo.
  const dr = deRevision as { media: string; quien: string | null; publicada: boolean; capa: string | null } | null;
  if (dr) {
    const href = `/cuenta/moderacion?k=media&id=${dr.media}`;
    if (dr.publicada) await (await import("@/lib/fotos-revision")).despuesDePersona(dr.media).catch(() => undefined);
    if (dr.quien) await avisar(dr.quien, dr.publicada ? (dr.capa === "c3" ? "foto_vuelve" : "foto_aprobada") : "foto_rechazada", dr.publicada ? {} : { motivo: m.slice(0, 160) }, { href, ref: ["media", dr.media], sinSms: true }).catch(() => undefined);
  }
  if (sinFotos) {
    const id = sinFotos as string;
    const nombre = (await db().query<{ n: string }>(`select name as n from businesses where id = $1`, [id]).catch(() => ({ rows: [] }))).rows[0]?.n ?? "";
    await avisarNegocio(id, "biz_sin_fotos", { negocio: nombre, motivo: m.replace(/[\s.]+$/, "") }, { href: `/panel/${id}/pagina/fotos`, ref: ["business", id] }).catch(() => undefined);
  }
  // 9l · El resultado a quien reportó la foto (L350: la pantalla dice «Te avisamos el resultado»). Después del commit; una vez por reporte.
  const nf = negocioFoto ? (await db().query<{ n: string }>(`select name as n from businesses where id = $1`, [negocioFoto]).catch(() => ({ rows: [] }))).rows[0]?.n ?? "" : "";
  for (const u of [...new Set(reportaron)]) await avisar(u, accion === "quitar" ? "foto_rep_quitada" : "foto_rep_queda", { negocio: nf }, { href: negocioFoto ? `/n/${negocioFoto}` : undefined, ref: ["media", id] }).catch(() => undefined);
  return { ok: true, mensaje: accion === "quitar" ? E2("Quitada. El dueño ve el motivo en su panel.", "Removed. The owner sees the reason in their dashboard.") : E2("Listo. Quedó en la auditoría.", "Done. It's in the audit log.") };
}

/* Seguridad · S-47 · «Retener por protección de menores» (Medios: la foto de un negocio, de la Comunidad o de un mensaje; Apelaciones: una foto). La decide
   quien ya puede decidir esa cola y ese caso (abrir, y nunca lo de su persona). Se quita, se conserva aparte y pasa a un caso que solo ve un Admin. */
const ALMACEN = (E2: (a: string, b: string) => string) => (e: unknown): string => {
  if (/almacenamiento|revisión:|ECONN|timeout/i.test(String((e as Error)?.message ?? e))) return E2("El almacén de fotos no respondió. No cambió nada: prueba otra vez en un momento.", "The photo store did not respond. Nothing changed: try again in a moment.");
  throw e;
};
export async function retenerPorMenores(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const rv = await exigirCola(s, id); if (rv) return { ok: false, mensaje: E2(rv.es, rv.en), abrir: rv.abrir }; // Seguridad · S-99 · reservado: con el caso abierto
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const L = await import("@/lib/retencion-decidir");
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    const media = q.queue === "medios" && q.subject_kind === "media" ? uuidONulo(q.subject_id)
      : q.queue === "apel" && q.subject_kind === "appeal" ? uuidONulo((await c.query<{ m: string }>(`select target_id as m from appeals where id = $1::bigint and target_kind = 'media' and status = 'open'`, [q.subject_id])).rows[0]?.m ?? null) : null;
    // Un video de presentación en revisión sigue el mismo camino (lib/retencion-video.ts).
    const video = q.queue === "medios" && q.subject_kind === "business_video" ? q.subject_id : null;
    if (!media && !video) return E2("Ese caso no es de una foto ni de un video.", "That case is not about a photo or a video.");
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);
    await ponerAcceso(c, { equipo: s.id });
    const R: Retenida[] = media ? await L.retenerFoto(c, s.id, media) : await L.retenerVideo(c, s.id, { video: video! });
    if (!R.length) return media ? E2("Esa foto ya no está.", "That photo is gone.") : E2("Ese video ya no está.", "That video is gone.");
    await c.query(`select retencion_anotar_nota($1::uuid, $2::uuid, $3)`, [media ?? R[0]!.id, s.id, m]);
    await cerrar(c, q, s, "quitar", video ? E2("El video no cumple las reglas de To'Latino.", "The video breaks To'Latino’s rules.") : E2("Quitada: no cumple las reglas de To'Latino.", "Removed: it breaks To'Latino’s rules."));
    await auditar(c, { actor: s.id, action: "fotos.caso.abrir", targetKind: "media", targetId: null, city: q.city_id, after: null });
    return R;
  }).catch(ALMACEN(E2));
  if (typeof r === "string") return no(r);
  await L.despuesDeRetener(r);
  listo();
  return { ok: true, mensaje: r[0]?.video ? E2("Quitado y conservado aparte. Lo decide un Admin.", "Removed and kept separately. An Admin decides.") : E2("Quitada y conservada aparte. La decide un Admin.", "Removed and kept separately. An Admin decides.") };
}
/* S-47 · El caso, solo para un Admin (la base lo vuelve a exigir): confirmar, o levantar con motivo diciendo si la foto está bien o rompe otra regla. */
export async function decidirRetencion(id: string, accion: "confirmar" | "levantar", motivo: string, destino: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s || s.role !== "admin") return no(E2("Ese caso no existe.", "That case does not exist."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  if (accion !== "confirmar" && accion !== "levantar") return no(E2("Elige qué hacer.", "Choose what to do."));
  if (accion === "levantar" && destino !== "bien" && destino !== "regla") return no(E2("Elige qué pasa con la foto.", "Choose what happens to the photo."));
  const L = await import("@/lib/retencion-decidir");
  let quedan = 0; // S-66 · apelaciones que decide otro Admin
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "medios" || q.subject_kind !== "retencion_legal") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);
    await ponerAcceso(c, { equipo: s.id });
    if (await esSuNegocio(c, s.id, ...(await L.negociosDelCaso(c, q.subject_id)))) return MIO(E2);
    const x = accion === "confirmar" ? await L.confirmarRetencion(c, s.id, q.subject_id) : await L.levantarRetencion(c, s.id, q.subject_id, m, destino as "bien" | "regla");
    if (!x) return E2("Este caso ya se decidió.", "This case has already been decided.");
    await cerrar(c, q, s, accion === "confirmar" ? "confirmada" : "levantada", m);
    quedan = await L.seguirApelaciones(c, x.medias, accion === "levantar");
    await auditar(c, { actor: s.id, action: accion === "confirmar" ? "fotos.caso.confirmar" : "fotos.caso.levantar", targetKind: "retencion_legal", targetId: q.subject_id, city: q.city_id, after: accion === "confirmar" ? { caso: "confirmado" } : "papel" in x ? { caso: "levantado", papel: "sigue su revisión" } : { caso: "levantado", foto: destino }, reason: m });
    return x;
  }).catch(ALMACEN(E2));
  if (typeof r === "string") return no(r);
  if ("retenidas" in r) await L.despuesDeRetener(r.retenidas); else await L.despuesDeLevantar(r);
  const { avisarDecision } = await import("@/lib/apelaciones");
  for (const a of r.apelaciones) await avisarDecision(a, a.estado, a.motivo);
  listo();
  if ("papel" in r) return { ok: true, mensaje: E2("Levantado. Sigue su revisión normal en la cola del equipo.", "Lifted. It goes on with its normal review in the team’s queue.") };
  if (accion === "confirmar" && quedan) return { ok: true, mensaje: E2("Confirmada. Su apelación no la puedes decidir tú: el caso sigue abierto para otro Admin.", "Confirmed. You can’t decide its appeal: the case stays open for another Admin.") };
  return { ok: true, mensaje: accion === "confirmar" ? E2("Confirmada. Se conserva aparte, sin plazo.", "Confirmed. It is kept separately, with no end date.") : E2("Levantada. Se borraron su copia y los datos guardados.", "Lifted. Its copy and the saved data were deleted.") };
}

/* C-001 · Video de presentación (cola «Medios», subject_kind business_video): aprobar (sale en la tarjeta y la portada; el aprobado anterior
   queda reemplazado) o no aprobar con motivo (el dueño lo ve en su panel y le llega un aviso). El aprobado de antes sigue mientras se revisa. */
export async function decidirVideo(id: string, accion: "aprobar" | "rechazar", motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  // 30 nov (0260) · los mensajes de lo suyo, en su idioma
  const m = accion === "aprobar" ? "Aprobado" : motivoOk(motivo);
  if (accion === "rechazar" && m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  let negocio: string | null = null, video: string | null = null;
  const { codigoVideo, motivoParaDueno, sinPunto } = await import("@/lib/video-motivos");
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "medios" || q.subject_kind !== "business_video") return E2("Ese caso no es un video.", "That case is not a video.");
    // 30 nov (0260) · Moderar lo suyo: su persona (quien lo escribió o lo subió, o la conversación es suya: caso_partes). Guardián equipoNoActuaSobreSuNegocio.
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);
    const v = (await c.query<{ business_id: string; status: string }>(`select business_id, status from business_videos where id = $1::bigint for update`, [q.subject_id])).rows[0];
    if (!v || v.status !== "revision") return E2("Ese video ya no está en revisión (el negocio lo cambió o lo quitó).", "That video is no longer under review (the business changed or removed it).");
    if (accion === "aprobar") {
      // S-47 · El que está puesto sale cuando este ya tiene su copia en la dirección pública (lib/video-archivo.ts); el que esperaba ponerse, ya.
      await c.query(`update business_videos set status = 'reemplazado', ended_at = now() where business_id = $1 and status = 'aprobado' and publico_at is null`, [v.business_id]);
      await c.query(`update business_videos set status = 'aprobado', reviewed_by = $2, reviewed_at = now() where id = $1::bigint`, [q.subject_id, s.id]);
    } else {
      await c.query(`update business_videos set status = 'rechazado', reject_reason = $3, motivo_codigo = $4, reviewed_by = $2, reviewed_at = now(), ended_at = now() where id = $1::bigint`, [q.subject_id, s.id, m.slice(0, 300), codigoVideo(m)]);
    }
    await cerrar(c, q, s, accion, m);
    await auditar(c, { actor: s.id, action: accion === "aprobar" ? "negocio.video.aprobar" : "negocio.video.rechazar", targetKind: "business", targetId: v.business_id, city: q.city_id,
      before: { video: q.subject_id, estado: "revision" }, after: { video: q.subject_id, estado: accion === "aprobar" ? "aprobado" : "rechazado", motivo: accion === "aprobar" ? null : m } });
    negocio = v.business_id;
    video = q.subject_id;
    return "ok";
  }).catch(async (e) => {
    // S-47 · Ese contenido está retenido (la base no lo aprueba): queda rechazado y se contesta así.
    const suyo = (await db().query<{ v: string }>(`select subject_id as v from queue_items where id = $1::bigint and subject_kind = 'business_video'`, [id])).rows[0]?.v;
    const L = await import("@/lib/retencion-decidir"), R = suyo ? await L.videoQuedoRetenido(e, suyo) : false;
    if (!R) throw e;
    await L.despuesDeRetener(R);
    return E2("Ese video no se puede aprobar: quedó rechazado.", "That video can’t be approved: it was rejected.");
  });
  if (r !== "ok") return no(r);
  const puesto = video ? await (await import("@/lib/video-archivo")).conciliarYa(video) : null;
  listo();
  if (negocio) {
    const nombre = (await db().query<{ n: string }>(`select name as n from businesses where id = $1`, [negocio]).catch(() => ({ rows: [] }))).rows[0]?.n ?? "";
    await avisarNegocio(negocio, accion === "aprobar" ? "biz_video_ok" : "biz_video_no", { negocio: nombre, motivo: accion === "aprobar" ? "" : sinPunto(motivoParaDueno(codigoVideo(m), m)) }, { href: `/panel/${negocio}/pagina/fotos`, ref: ["business_video", id] }).catch(() => undefined);
  }
  return { ok: true, mensaje: accion === "aprobar" ? (puesto === "puesto" || puesto === "en_su_sitio" ? E2("Video aprobado. Ya sale en su tarjeta y en su página.", "Video approved. It now shows on their card and on their page.") : E2("Video aprobado. Sale en su página en cuanto esté listo.", "Video approved. It shows on their page as soon as it is ready.")) : E2("No aprobado. El dueño ve el motivo en su panel.", "Not approved. The owner sees the reason in their dashboard.") };
}

/* Recomendaciones: ya existe (con cuál) o descartar con motivo. «Crear semilla» llega con Reclamar negocio. */
export async function decidirRec(id: string, accion: "existe" | "descartar", motivo: string, negocio?: string | null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  // 30 nov (0260) · los mensajes de lo suyo, en su idioma
  // «Ya existe»: a la recomendación (que la persona puede descargar con sus datos) va un texto fijo; lo que el equipo escribió queda solo en la auditoría.
  const m = accion === "existe" ? "Ya estaba en To’Latino" : motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const notaEquipo = accion === "existe" ? (motivoOk(motivo) || m) : m;
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "rec") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    // 30 nov (0260) · Moderar lo suyo: su persona (quien lo escribió o lo subió, o la conversación es suya: caso_partes). Guardián equipoNoActuaSobreSuNegocio.
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);
    let bid: string | null = null;
    if (accion === "existe") {
      bid = typeof negocio === "string" && /^[a-z0-9-]{1,80}$/.test(negocio) ? ((await c.query<{ id: string }>(`select id from businesses where id = $1 and city_id = $2`, [negocio, q.city_id])).rows[0]?.id ?? null) : null;
      if (!bid) return E2("Elige cuál negocio es.", "Pick which business it is.");
      // 30 nov (0260) · Ni ligarla a un negocio suyo.
      if (await esSuNegocio(c, s.id, bid)) return E2("Ese negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "That business is yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    }
    await c.query(`update recommendations set status = $2, business_id = coalesce($3, business_id), decided_by = $4, decided_at = now(), decision_reason = $5 where id = $1::bigint`,
      [q.subject_id, accion === "existe" ? "duplicate" : "declined", bid, s.id, m]);
    await cerrar(c, q, s, accion, m);
    await auditar(c, { actor: s.id, action: accion === "existe" ? "recomendacion.duplicada" : "recomendacion.descartar", targetKind: "recommendation", targetId: q.subject_id, city: q.city_id, before: { estado: "recomendación" }, after: { estado: accion === "existe" ? "duplicada" : "descartada", negocio: bid }, reason: notaEquipo });
    return "ok";
  });
  if (r !== "ok") return no(r);
  listo();
  return { ok: true, mensaje: E2("Listo. Quedó en la auditoría.", "Done. It's in the audit log.") };
}

/* Licencias: verificada (coincide con el registro), vencida o no aparece. La ficha Licencia muestra el estado real; la
   tarjeta, el chip y el filtro «Licencia verificada» solo cuentan las verificadas (licencias_refrescar). */
export async function decidirLicencia(id: string, accion: "valid" | "expired" | "not_found", motivo: string, x: { vence?: string | null; razon?: string | null; visto?: string; sinVence?: boolean } = {}): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  if (!["valid", "expired", "not_found"].includes(accion)) return no(E2("Esa decisión no existe.", "That decision does not exist."));
  let m = accion === "valid" ? "Coincide con el registro oficial" : motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  // CA-7a (P5) · Verificada con la fecha del registro: MM/DD/AAAA, un día que exista y que no haya pasado (en la ciudad del negocio). Rechazada, con el motivo que ve el negocio (lista cerrada).
  const vTxt = accion === "valid" && typeof x?.vence === "string" ? x.vence.trim() : "", sinVence = accion === "valid" && x?.sinVence === true; // 1236 · sinVence: la fecha es la de volver a comprobarla
  let vence = vTxt ? fechaIso(vTxt) : null;
  if (vTxt && !diaReal(vence)) return no(E2("Escribe la fecha como MM/DD/AAAA.", "Type the date as MM/DD/YYYY."));
  const razon = accion === "valid" ? null : accion === "expired" ? "vencida" : typeof x?.razon === "string" && Object.hasOwn(LIC_MOTIVO, x.razon) ? x.razon : "no_aparece";
  let avisa: { negocio: string; nombre: string; titulo: { es: string; en: string }; licencia: string; local: boolean } | null = null;
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "lic" || q.subject_kind !== "license") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    const l = (await c.query<{ status: string; kind: string; titulo: string; ti: { es: string; en: string }; nombre: string; alcohol: boolean; local: boolean; dio: string | null; visto: string; pasada: boolean; lejos: boolean; vencida: boolean; sin_fecha: boolean; no_vence: boolean; dicha: string | null; tope: string; pasa_tope: boolean }>(
      `select l.status, l.kind, ${RECOMPROBAR_TOPE_SQL("l")}::text as tope, coalesce($2::date > ${RECOMPROBAR_TOPE_SQL("l")}, false) as pasa_tope, l.expires_on is null as sin_fecha, k.no_vence, l.fecha_dicha::text as dicha, coalesce(nullif(l.title, '{}'::jsonb), k.title)->>'es' as titulo, coalesce(nullif(l.title, '{}'::jsonb), k.title) as ti, b.name as nombre, coalesce(l.expires_on < fecha_en_ciudad(l.city_id, now()), false) as vencida,
              coalesce($2::date < fecha_en_ciudad(l.city_id, now()), false) as pasada, coalesce($2::date > fecha_en_ciudad(l.city_id, now()) + 3660, false) as lejos, k.local_issuer as local, l.issued_by as dio, ${VISTO_LIC_SQL("l")} as visto, k.alcohol from licenses l join license_kinds k on k.key = l.kind join businesses b on b.id = l.business_id where l.id = $1::bigint for update of l`, [q.subject_id, vence])).rows[0];
    if (!l || l.status === "withdrawn") return E2("El negocio retiró esa licencia.", "The business withdrew that license.");
    // 9al-7 · Una licencia de licor (pa_plcb*) NO se decide aquí: se verifica con dos personas contra el registro del PLCB (acciones-alcohol.ts).
    if (l.alcohol) return E2("Es una licencia de licor: se verifica en dos pasos, con otra persona del equipo, desde su detalle.", "It’s a liquor license: it’s verified in two steps, with another team member, from its detail.");
    // 0792 · La etiqueta de inspector se verifica con especialidadVerificar (motivo y auditoría); aquí solo se dice que no aparece.
    if (esInspeccion(l.kind) && accion !== "not_found") return E2("Sale de la etiqueta de inspector: se verifica o se quita en la ficha del negocio, en «Lo que declara».", "It comes from the inspector label: verify it or remove it on the business profile, under “What it declares”.");
    if (x?.visto !== l.visto) return E2(LIC_CAMBIO.es, LIC_CAMBIO.en); // se decide sobre lo que se miró, no sobre lo que el negocio puso después
    if (l.local && accion === "valid") m = "Comprobada con quien la dio"; // 0690 · no hay un registro único
    if (sinVence && l.pasa_tope) return E2(LIC_TOPE.es, LIC_TOPE.en);
    if (sinVence && !vence) vence = l.tope; // el documento no trae vencimiento: 12 meses en su ciudad
    // Sin fecha nueva se queda la que tenía; si ya pasó, hay que poner la del registro (si no, seguiría vencida).
    if (accion === "valid" && !vence && l.vencida) return E2("Su fecha ya pasó: usa «Verificada con vencimiento» y pon la nueva.", "Its date has passed: use “Verified with expiration” and enter the new one.");
    if (accion === "valid" && l.local && !vence && l.sin_fecha) return E2(LIC_SIN_FECHA.es, LIC_SIN_FECHA.en);
    if (accion === "valid" && !l.no_vence && !vence && l.sin_fecha) return E2(LIC_PIDE_FECHA.es, LIC_PIDE_FECHA.en); // 1235 · la base también lo exige
    if (l.pasada) return E2("Esa fecha ya pasó: márcala vencida.", "That date has passed: mark it expired.");
    if (l.lejos) return E2("Revisa el año: la fecha queda demasiado lejos.", "Check the year: the date is too far away.");
    // 0792 · Al volver a comprobarla no aparece: se quita también la etiqueta (la base la deja en revisión, y aquí queda como no encontrada).
    if (esInspeccion(l.kind) && q.business_id) await (await import("@/lib/licencias")).quitarInspector(c, q.business_id);
    await c.query(
      `update licenses set status = $2, status_reason = $3, biz_reason = $5, expires_on = case when $2 = 'valid' then coalesce($6::date, expires_on) else expires_on end, fecha_dicha = case when $2 = 'valid' then null else fecha_dicha end, checked_at = now(), checked_by = $4, updated_at = now(),
              verified_at = case when $2 = 'valid' then now() else verified_at end, verified_by = case when $2 = 'valid' then $4 else verified_by end,
              recomprobar = case when $2 = 'valid' and $6::date is not null then $7::boolean else recomprobar end,
              next_review = case when $2 = 'valid' then least((now() + interval '3 months')::date, coalesce($6::date, expires_on)) else next_review end
        where id = $1::bigint`, [q.subject_id, accion, m, s.id, razon, vence, sinVence]);
    if (q.business_id && (l.status !== accion || (accion === "valid" && l.sin_fecha && vence))) avisa = { negocio: q.business_id, nombre: l.nombre, titulo: l.ti, licencia: q.subject_id, local: l.local };
    if (q.business_id) await (await import("@/lib/escrito-a-mano")).revisarAbiertos(c, q.business_id); // 1146 · lo escrito a mano que la esperaba
    await c.query(`select licencias_refrescar($1)`, [q.business_id]); await (await import("@/lib/ninos")).recalcularFiltrosNinos(c, q.business_id ?? ""); // Niños: la tarjeta sigue a la licencia del DHS (4eb)
    if (q.business_id) await recalcularFiltrosSP(c, q.business_id); // «El médico habla español» sale de las licencias verificadas del equipo
    await cerrar(c, q, s, accion, m);
    const L: Record<string, string> = { valid: "verificada", expired: "vencida", not_found: "no se pudo verificar" };
    await auditar(c, { actor: s.id, action: accion === "valid" ? "licencia.verificar" : accion === "expired" ? "licencia.vencida" : "licencia.no_aparece", targetKind: "business", targetId: q.business_id, city: q.city_id, before: { licencia: l.titulo, estado: l.status === "valid" ? "verificada, revisión por vencer" : L[l.status] ?? "por verificar" }, after: { licencia: l.titulo, estado: L[accion], ...(vence ? (sinVence ? { se_vuelve_a_comprobar: vence } : { vence }) : {}), ...(l.dicha ? { fecha_que_dijo_el_negocio: l.dicha } : {}), ...(l.dio ? { quien_la_dio: l.dio } : {}), ...(razon ? { motivo_para_el_negocio: motivoLic(razon, l.local)!.es } : {}) }, reason: m });
    return "ok";
  });
  if (r !== "ok") return no(r);
  // El negocio lo sabe en cuanto se decide (una revisión que queda igual no avisa).
  const av = avisa as { negocio: string; nombre: string; titulo: { es: string; en: string }; licencia: string; local: boolean } | null;
  if (av) await avisarNegocio(av.negocio, accion !== "valid" ? "biz_licencia_no" : av.local ? "biz_licencia_ok_local" : "biz_licencia_ok", { negocio: av.nombre, licencia: av.titulo, ...(razon ? { motivo: motivoLic(razon, av.local)! } : {}) }, { href: `/panel/${av.negocio}/pagina/lic`, ref: ["license", av.licencia] });
  listo();
  return { ok: true, mensaje: E2("Listo. Quedó en la auditoría.", "Done. It's in the audit log.") };
}

/* 0792 · El taller que ofrece la inspección del estado sin haberla declarado: alguien del equipo ya le escribió. Solo cierra el caso (no vuelve solo): nada sale ni se verifica aquí. */
export async function inspeccionAvisada(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "lic" || q.subject_kind !== "business") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    await cerrar(c, q, s, "avisado", m);
    await auditar(c, { actor: s.id, action: "inspeccion.avisado", targetKind: "business", targetId: q.business_id, city: q.city_id, before: { caso: "ofrece la inspección del estado sin declararla" }, after: { caso: "se le escribió; sigue sin salir" }, reason: m });
    return "ok";
  });
  if (r !== "ok") return no(r);
  listo();
  return { ok: true, mensaje: E2("Listo. Quedó en la auditoría.", "Done. It's in the audit log.") };
}

/* Con el cambio de dueño ya guardado: Stripe queda como dice la base (lo que no conteste lo repite el barrido) y salen los avisos. */
async function despuesDeCambiarDueno(negocio: string, avisos: Array<import("@/lib/negocio-cambios").Aviso>) {
  await (await import("@/lib/pagos-banco")).aplicarPausaEnStripe(negocio).catch((e) => console.error("[cambio de dueño] la pausa de los pagos: la repite el barrido", e));
  const dueno = (await db().query<{ d: string | null }>(`select owner_user_id::text as d from businesses where id = $1`, [negocio])).rows[0]?.d;
  if (dueno) await (await import("@/lib/suscripcion")).soltarVerificacionesDelAnterior(negocio, dueno).catch((e) => console.error("[cambio de dueño] lo que esperaba al banco del anterior: lo repite el barrido", e));
  const { avisar } = await import("@/lib/avisos");
  for (const a of avisos) await avisar(a.uid, a.tpl, a.vars, { href: a.href, ref: a.ref }).catch(() => undefined);
}

/* Reclamo (Cambios sensibles): aplicar el cambio de dueño o rechazarlo. Con dueño anterior (decisión R2): solo un Admin
   y solo pasados 7 días desde que el dueño vio el aviso en su panel. Nada se borra: el dueño anterior sale del panel
   como miembro «removed / claim». */
export async function decidirReclamo(id: string, aprobar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  let avisosNeg: Array<import("@/lib/negocio-cambios").Aviso> = [], cambiado: string | null = null;
  const { conTraspasos } = await import("@/lib/negocio-cambios");
  const r = await conTraspasos(() => tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "cambio" || q.subject_kind !== "claim") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    const cl = (await c.query<{ id: string; user_id: string; status: string; role: string; owner_notified_at: string | null }>(
      `select id, user_id, status, role, owner_notified_at from claims where id = $1 for update`, [q.subject_id])).rows[0];
    if (!cl || cl.status !== "pending") return E2("Este reclamo ya se decidió.", "This claim has already been decided.");
    const NC = await import("@/lib/negocio-cambios");
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [q.business_id]); // E-4 · quien sale suelta sus citas: el mismo candado que reservar y confirmar
    await (await import("@/lib/equipo-permisos")).candadoEquipo(c, q.business_id!); // S-71 · nadie da partes ni invita mientras cambia el dueño
    if (aprobar && q.business_id) await NC.tomarTraspasos(c, [q.business_id]); // caso → cambio del traspaso vivo, antes que el negocio y después de los dos candados
    const b = (await c.query<{ owner: string | null; status: string; name: string }>(`select owner_user_id as owner, status, name from businesses where id = $1 for update`, [q.business_id])).rows[0];
    // 30 nov (0258 · LAUNCH 9b «Fusión 0258: lo que queda», revisión de Fable, I1) · Ni su propio reclamo ni el de un negocio suyo (quien reclama o el dueño
    // de hoy es de su persona: su cuenta, sus fusionadas en cadena o la cuenta en que terminó): ni aplicarlo ni rechazarlo. Guardián equipoNoActuaSobreSuPersona.
    if (await esSuPersona(c, s.id, cl.user_id, b?.owner)) return E2("Este reclamo es tuyo, o el negocio es tuyo (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.", "This claim is yours, or the business is yours (your account or one merged with yours): another team member decides it.");
    if (!b || b.status !== "active") return E2("El negocio ya no está activo.", "The business is no longer active.");
    if (aprobar && b.owner !== cl.user_id && await NC.cobraPorLaApp(c, q.business_id!)) return E2(NC.COBRA_POR_LA_APP.es, NC.COBRA_POR_LA_APP.en);
    if (aprobar && b.owner && b.owner !== cl.user_id) {
      if (s.role !== "admin") return E2("Este negocio ya tiene dueño: solo un Admin aprueba el cambio.", "This business already has an owner: only an Admin approves the change.");
      if (!cl.owner_notified_at || Date.now() - new Date(cl.owner_notified_at).getTime() < 7 * 86_400_000) return E2("El dueño actual tiene 7 días desde el aviso para responder. Todavía no se puede aplicar.", "The current owner has 7 days from the notice to respond. It can’t be applied yet.");
    }
    const fr = aprobar ? await (await import("@/lib/frenar")).frenaElCambio(c, [q.business_id]) : null;
    if (fr) return fr;
    if (aprobar) {
      const u = (await c.query<{ nombre: string }>(`select /* pantalla */ coalesce(nullif(trim(coalesce(first_name,'') || ' ' || coalesce(last_name,'')), ''), 'Dueño') as nombre from users where id = $1`, [cl.user_id])).rows[0]!;
      // Un solo sitio cambia el dueño (lib/negocio-cambios.ts): la tarjeta del anterior deja de pagar, la cuenta de cobro espera a que la confirmen y un traspaso vivo se cierra.
      avisosNeg = await NC.ponerDueno(c, q.business_id!, cl.user_id, "claim", s.id);
      cambiado = q.business_id;
      const antes = b.owner ? (await c.query<{ n: string }>(`select ${nombreOTel("u")} as n from users u where u.id = $1`, [b.owner])).rows[0]?.n : null;
      await auditar(c, { actor: s.id, action: "negocio.dueno.cambiar", targetKind: "business", targetId: q.business_id, city: q.city_id, before: { dueno: antes ?? "sin dueño", ref: { usuario: b.owner } }, after: { dueno: u.nombre, reclamo: cl.id, ref: { usuario: cl.user_id } }, reason: m });
    }
    await c.query(`update claims set status = $2, reason = $3, decided_by = $4, decided_at = now() where id = $1`, [cl.id, aprobar ? "approved" : "rejected", m, s.id]);
    await cerrar(c, q, s, aprobar ? "aprobar" : "rechazar", m);
    await auditar(c, { actor: s.id, action: aprobar ? "reclamo.aprobar" : "reclamo.rechazar", targetKind: "claim", targetId: cl.id, city: q.city_id, before: { estado: "en revisión" }, after: { estado: aprobar ? "aprobado" : "no aprobado" }, reason: m });
    return "ok";
  })).catch(async (e) => { const { CUENTA_UNIDA, esCuentaUnida } = await import("@/lib/cuenta-unida"); if (!esCuentaUnida(e)) throw e; return E2(CUENTA_UNIDA.equipo.es, CUENTA_UNIDA.equipo.en); });
  if (r !== "ok") return no(r);
  listo();
  if (cambiado) await despuesDeCambiarDueno(cambiado, avisosNeg);
  return { ok: true, mensaje: aprobar ? E2("Cambio aplicado. Ya es el dueño.", "Change applied. They are now the owner.") : E2("Listo. Quien reclamó ve el motivo.", "Done. The claimant sees the reason.") };
}

/* Cambios sensibles de una cuenta (por ahora, borrar): lo pide una persona del equipo y lo aplica OTRA. Al aplicar el
   borrado: la cuenta queda «borrándose» 30 días (se puede restaurar), sus sesiones se cierran y no puede entrar. */
export async function decidirCambio(id: string, aprobar: boolean, motivo: string, motivoPersonas?: import("@/lib/traspaso-motivos").MotivoTraspaso): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  let borrada = "";
  let avisosNeg: Array<import("@/lib/negocio-cambios").Aviso> = [], negocioCambiado: string | null = null, duenoCambiado: string | null = null, rangoDe: string | null = null, rangoFusionada: string | null = null, fusionada: { uid: string; boletos: number } | null = null;
  const { conTraspasos } = await import("@/lib/negocio-cambios");
  const r = await conTraspasos(() => tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "cambio" || q.subject_kind !== "sensitive_change") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    const sc = (await c.query<{ id: string; type: string; status: string; target_id: string; requested_by: string; personas: string[] }>(
      `select id, type, status, target_id, requested_by,
              case when target_kind = 'user' then array[target_id, payload->>'into']
                   when type = 'transferOwner' then array[payload->>'to', (select b.owner_user_id::text from businesses b where b.id = target_id)] || array[payload->>'de'] else '{}'::text[] end as personas
         from sensitive_changes where id = $1 for update`, [q.subject_id])).rows[0];
    if (!sc || sc.status !== "pending") return E2("Este cambio ya se decidió.", "This change has already been decided.");
    // 30 nov (0258 · LAUNCH 9b «Fusión 0258: lo que queda», revisión de Fable, I1) · Un cambio sobre su propia persona (borrar o fusionar su cuenta o
    // fusionar otra hacia la suya; transferir un negocio suyo o hacia ella): ni aplicarlo ni rechazarlo. Antes, aplicarlo lo frenaban «es del equipo» y
    // fusionar(); rechazarlo, nada. Guardián equipoNoActuaSobreSuPersona.
    if (await esSuPersona(c, s.id, ...sc.personas)) return E2("Este cambio es sobre tu persona (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.", "This change is about you (your account or one merged with yours): another team member decides it.");
    if (sc.requested_by === s.id) return E2("Lo pediste tú: lo aplica otra persona del equipo.", "You requested it: another team member applies it.");
    if (!["deleteUser", "mergeUser", "mergeBiz", "changeCategory", "transferOwner"].includes(sc.type)) return E2("Este cambio todavía no se puede aplicar.", "This change can’t be applied yet.");
    // 9n-8 · Los cambios de un NEGOCIO (fusionar, categoría, dueño): lo que pasa al aplicarlos vive en lib/negocio-cambios.ts. Quitarle el negocio a
    // un dueño que ya lo tiene lo aplica solo un Admin (como un reclamo de un negocio con dueño).
    if (["mergeBiz", "changeCategory", "transferOwner"].includes(sc.type) && aprobar) {
      const p = (await c.query<{ dup: string | null; to: string | null; de: string | null; traspaso: string | null }>(`select payload->>'dup' as dup, payload->>'to' as to, payload->>'de' as de, payload->>'traspaso' as traspaso from sensitive_changes where id = $1`, [sc.id])).rows[0]!;
      const NC = await import("@/lib/negocio-cambios");
      const fr = sc.type === "changeCategory" ? null : await (await import("@/lib/frenar")).frenaElCambio(c, [sc.target_id, p.dup]);
      if (fr) return fr;
      if (sc.type === "transferOwner" && s.role !== "admin" && p.traspaso) return E2("Un traspaso lo aplica solo un Admin.", "Only an Admin applies a handover.");
      if (sc.type === "transferOwner" && s.role !== "admin" && (await c.query(`select 1 from businesses where id = $1 and owner_user_id is not null`, [sc.target_id])).rowCount)
        return E2("Este negocio tiene dueño: solo un Admin aplica la transferencia.", "This business has an owner: only an Admin applies the transfer.");
      const ap = sc.type === "mergeBiz" ? (p.dup ? await NC.aplicarFusion(c, { queda: sc.target_id, dup: p.dup, aprobo: s.id, motivo: m }) : { ok: false as const, msg: E2("Al pedido le falta el otro negocio.", "The order is missing the other business.") })
        : !p.to ? { ok: false as const, msg: E2("Al pedido le falta el dato nuevo.", "The order is missing the new detail.") }
        : sc.type === "changeCategory" ? await NC.aplicarCategoria(c, { id: sc.target_id, a: p.to }) : await NC.aplicarTransferencia(c, { id: sc.target_id, a: p.to, de: p.de, traspaso: p.traspaso, aprobo: s.id });
      if (!ap.ok) return E2(ap.msg, "en" in ap && ap.en ? ap.en : ap.msg);
      const accion = sc.type === "mergeBiz" ? "negocio.fusionar" : sc.type === "changeCategory" ? "negocio.categoria.cambiar" : "negocio.dueno.cambiar";
      await auditar(c, { actor: s.id, action: accion, targetKind: "business", targetId: sc.target_id, city: q.city_id, before: ap.antes, after: { ...ap.despues, pedido: sc.id }, reason: m });
      if (sc.type === "mergeBiz" && p.dup) await auditar(c, { actor: s.id, action: "negocio.fusionado", targetKind: "business", targetId: p.dup, city: q.city_id, before: { estado: "visible" }, after: { estado: "fusionado", queda: sc.target_id, pedido: sc.id }, reason: m });
      avisosNeg = ap.avisos;
      negocioCambiado = sc.target_id;
      if (sc.type === "transferOwner" || ap.despues.dueno === "pasó con el duplicado") duenoCambiado = sc.target_id;
    }
    // Rechazar un traspaso que pidió el dueño lo termina en la misma transacción (el cambio y el caso los cierra esta decisión, abajo) y lo saben las dos personas.
    if (sc.type === "transferOwner" && !aprobar) {
      const t = (await c.query<{ id: string | null }>(`select payload->>'traspaso' as id from sensitive_changes where id = $1`, [sc.id])).rows[0]?.id;
      if (t) {
        await c.query(`update sensitive_changes set status = 'rejected', decided_by = $2, decided_at = now(), decision_reason = $3 where id = $1`, [sc.id, s.id, m]);
        await c.query(`select 1 from businesses where id = $1 for update`, [sc.target_id]);
        // Las dos personas leen un motivo de la lista fija; lo que escribió el equipo queda en la auditoría.
        const { MOTIVOS_TRASPASO, motivoTraspaso } = await import("@/lib/traspaso-motivos"), dicho = MOTIVOS_TRASPASO[motivoTraspaso(motivoPersonas)];
        const x = await (await import("@/lib/negocio-cambios")).cerrarTraspaso(c, { id: t, estado: "rejected", actor: { kind: "staff", id: s.id }, razon: "rechazado" });
        if (x) avisosNeg = [x.de, x.a].filter((u): u is string => !!u).map((uid) => ({ uid, tpl: "traspaso_rechazado", vars: { negocio: x.nombre, motivo: dicho }, href: "/soporte", ref: ["business", x.negocio] as [string, string] }));
      }
    }
    // 9d · Fusionar cuentas (L186): la aplica OTRA persona del equipo (fusionar() y la base lo vuelven a exigir).
    if (sc.type === "mergeUser" && aprobar) {
      const p = (await c.query<{ into: string | null; reason: string }>(`select payload->>'into' as into, reason from sensitive_changes where id = $1`, [sc.id])).rows[0];
      if (!p?.into) return E2("Al pedido le falta la otra cuenta.", "The request is missing the other account.");
      const { fusionar } = await import("@/lib/datos/fusionar");
      const f = await fusionar(c, { desde: sc.target_id, hacia: p.into, pidio: sc.requested_by, aprobo: s.id, motivo: `${p.reason} · ${m}`, cambio: sc.id });
      if (!f.ok) {
        const AU = await import("@/lib/datos/al-unir"), falta = await AU.porQueNo(c, s, sc.target_id, p.into); // S-113 · la misma mirada de la hoja, según su rol y sus ciudades
        if (!falta.length) return E2(f.msg, f.en ?? f.msg);
        const d = AU.enUnaLinea(falta);
        return E2(d.es, d.en);
      }
      await auditar(c, { actor: s.id, action: "usuario.fusionar", targetKind: "user", targetId: sc.target_id, city: q.city_id, before: { estado: "activa" },
        after: { estado: "fusionada", hacia: p.into, pedido: sc.id, tablas: Object.keys(f.tablas).length, boletos: f.tablas["tickets.holder_user_id"] ?? 0, quedan: Object.values(f.quedan).reduce((a, n) => a + n, 0), bloqueos: f.bloqueos,
          seguidores: f.tablas["follows.target_id"] ?? 0, votos: f.votos, utiles: f.utiles, coi: f.coi, votosVuelta: f.votosVuelta, utilesVuelta: f.utilesVuelta, ref: { quedan: f.quedan } }, reason: m });
      // 29 nov · Los votos de la que se fue a lo de la que queda dejaron de contar y sus puntos se revirtieron: su rango, después de guardar. 29 nov
      // (0246) · Y al revés (los votos de la que queda a lo que se quedó en la fusionada): el rango de la fusionada.
      if (f.avisos.length) avisosNeg = f.avisos;
      if (f.puntos < 0) rangoDe = p.into;
      if (f.puntosVuelta < 0) rangoFusionada = sc.target_id;
      fusionada = { uid: p.into, boletos: f.tablas["tickets.holder_user_id"] ?? 0 };
    }
    if (sc.type === "deleteUser" && aprobar) {
      const u = (await c.query<{ status: string; staff: boolean }>(
        `select status, exists (select 1 from staff_members m where m.user_id = u.id and m.status = 'active') as staff from users u where u.id = $1::uuid for update`, [uuidONulo(sc.target_id)])).rows[0];
      if (!u || ["deleted_pending", "deleted", "merged"].includes(u.status)) return E2("Esta cuenta ya está borrada.", "This account is already deleted.");
      if (u.staff) return E2("Es del equipo de To’Latino: quítale el rol en Sistema › Equipo antes.", "It belongs to the To’Latino team: remove the role in System › Team first.");
      await c.query(`update users set status = 'deleted_pending', delete_at = now() + interval '30 days', status_until = null where id = $1::uuid`, [uuidONulo(sc.target_id)]);
      await c.query(`update sessions set signed_out_at = coalesce(signed_out_at, now()), salio_solo = false where user_id = $1::uuid and (signed_out_at is null or salio_solo)`, [uuidONulo(sc.target_id)]);
      borrada = sc.target_id;
      await auditar(c, { actor: s.id, action: "usuario.borrar", targetKind: "user", targetId: sc.target_id, city: q.city_id, before: { estado: EST_CUENTA[u.status] ?? "activa" }, after: { estado: "borrándose · 30 días de gracia", pedido: sc.id }, reason: m });
    }
    await c.query(`update sensitive_changes set status = $2, decided_by = $3, decided_at = now(), decision_reason = $4 where id = $1`, [sc.id, aprobar ? "applied" : "rejected", s.id, m]);
    await cerrar(c, q, s, aprobar ? "aplicar" : "rechazar", m);
    await auditar(c, { actor: s.id, action: aprobar ? "cambio.aplicar" : "cambio.rechazar", targetKind: "sensitive_change", targetId: sc.id, city: q.city_id, before: { estado: "pendiente" }, after: { estado: aprobar ? "aplicado" : "rechazado" }, reason: m });
    return sc.type === "mergeUser" ? "ok-fusion" : ["mergeBiz", "changeCategory", "transferOwner"].includes(sc.type) ? "ok-negocio" : "ok";
  })).catch(async (e) => { const { CUENTA_UNIDA, esCuentaUnida } = await import("@/lib/cuenta-unida"); if (!esCuentaUnida(e)) throw e; return E2(CUENTA_UNIDA.equipo.es, CUENTA_UNIDA.equipo.en); });
  if (r !== "ok" && r !== "ok-fusion" && r !== "ok-negocio") return no(r);
  listo();
  revalidatePath("/admin/usuarios");
  // Decisión DE · Como si lo pidiera la persona: lo que nadie le aceptó se cancela, con el borrado ya guardado. Lo que falte lo termina el barrido.
  if (borrada) await (await import("@/lib/partes-cierre")).cerrarLoNoAceptado({ persona: borrada }).catch((e) => console.error("[borrar cuenta] lo no aceptado: lo retoma el barrido", e));
  if (negocioCambiado) { revalidatePath("/admin/negocios"); revalidatePath(`/admin/negocios/${negocioCambiado}`); }
  if (duenoCambiado) await despuesDeCambiarDueno(duenoCambiado, avisosNeg);
  else if (avisosNeg.length) { const { avisar } = await import("@/lib/avisos"); for (const a of avisosNeg) await avisar(a.uid, a.tpl, a.vars, { href: a.href, ref: a.ref }).catch(() => undefined); }
  if (rangoDe) await (await import("@/lib/puntos")).recalcularRango(rangoDe).catch(() => undefined);
  // 23 dic (ADM-17) · La persona se entera en la cuenta que queda; con boletos, que su QR es nuevo.
  const F = fusionada as { uid: string; boletos: number } | null;
  if (F) await avisar(F.uid, "cuenta_fusionada", { boletos: F.boletos ? { es: " Tus boletos tienen un QR nuevo: el anterior ya no entra.", en: " Your tickets have a new QR: the old one no longer works." } : "" }, { href: F.boletos ? "/cuenta/boletos" : "/cuenta", ref: ["user", F.uid], sinSms: true }).catch(() => undefined);
  if (rangoFusionada) await (await import("@/lib/puntos")).recalcularRango(rangoFusionada).catch(() => undefined);
  return { ok: true, mensaje: !aprobar ? E2("Rechazado. Queda en el historial.", "Rejected. It stays in the history.") : r === "ok-fusion" ? E2("Aplicado. Las cuentas quedaron fusionadas; quedó en la auditoría.", "Applied. The accounts were merged; it's in the audit log.") : r === "ok-negocio" ? E2("Aplicado. El dueño recibe su aviso; quedó en la auditoría.", "Applied. The owner gets their notice; it's in the audit log.") : E2("Aplicado. La cuenta tiene 30 días de gracia.", "Applied. The account has a 30-day grace period.") };
}

/* Recomendaciones · «Crear semilla»: negocio no reclamado que sale al final de «También en {ciudad}» de su categoría
   hasta que el dueño lo publique (decisión I: las semillas solo nacen de recomendaciones). */
export async function crearSemilla(id: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = "Negocio no reclamado creado; el dueño puede reclamarlo";
  // 30 nov (0260) · los mensajes de lo suyo, en su idioma
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "rec") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    // 30 nov (0260) · Ni crear la semilla de su propia recomendación (la misma regla que decidirla). Guardián equipoNoActuaSobreSuNegocio.
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);
    const rec = (await c.query<{ id: string; business_name: string; category_id: string | null; where: string | null; address: string | null }>(
      `select id::text, business_name, category_id, "where", address from recommendations where id = $1::bigint for update`, [q.subject_id])).rows[0];
    if (!rec) return E2("Esa recomendación no existe.", "That recommendation does not exist.");
    if (!rec.category_id) return E2("La recomendación no tiene categoría.", "The recommendation has no category.");
    // 31 dic · El contacto que dejó quien recomienda es solo para el equipo: no pasa a la semilla (guardián contactoDelRecomendado).
    const sd = (await c.query<{ id: string }>(
      `insert into seed_listings (recommendation_id, city_id, category_id, name, "where", address, created_by)
       values ($1::bigint, $2, $3, $4, $5, $6, $7) returning id::text`,
      [rec.id, q.city_id, rec.category_id, rec.business_name.slice(0, 80), rec.where === "sin_local" ? "sin_local" : "address", rec.where === "sin_local" ? null : rec.address, s.id])).rows[0]!;
    await c.query(`update recommendations set status = 'seeded', seed_id = $2::bigint, decided_by = $3, decided_at = now(), decision_reason = $4 where id = $1::bigint`, [rec.id, sd.id, s.id, m]);
    await cerrar(c, q, s, "semilla", m);
    await auditar(c, { actor: s.id, action: "recomendacion.semilla", targetKind: "recommendation", targetId: rec.id, city: q.city_id, before: { estado: "recomendación" }, after: { estado: "negocio no reclamado", semilla: sd.id }, reason: m });
    return "ok";
  });
  if (r !== "ok") return no(r);
  listo();
  return { ok: true, mensaje: E2("Semilla creada. Sale al final de su categoría como «sin reclamar».", "Seed created. It shows at the end of its category as \"unclaimed\".") };
}

/* Reportes de contenido · reseña: se queda (los reportes se descartan; si el negocio la pidió revisar, queda «revisada»)
   u se oculta con motivo (sale de la página y de las ★; el autor ve el motivo). Con sanción, además, al autor. */
const SANC_CONTENIDO = ["adv", "mute7", "nopub", "susp14"] as const;
/* Ayuda con pedidos y citas: To'Latino resuelve con un mensaje que el cliente ve en su pedido o su cita y el negocio en
   su panel. Con monto (solo quien aprueba dinero en Transacciones), además devuelve a la tarjeta lo pagado en la app
   (el pedido con tarjeta o el depósito de la cita).
   21 nov (9t) · Una sola devolución por caso, en tres pasos (el patrón de support_refunds y de los boletos):
   (1) con el caso bloqueado (abierto), la devolución queda 'pending' con la llave DEL CASO (`sop-q<caso>`, no la del toque: otra pestaña u otro
       toque llegan a la misma devolución) y su auditoría «transacciones.devolver», en una transacción;
   (2) la pasarela con esa llave (lib/cobros: ejecutarDevolucionPago); sin respuesta, queda en camino y el barrido la termina;
   (3) con el caso bloqueado otra vez: el caso se cierra y help_requests.refunded_cents suma lo que de verdad salió (la devolución del caso, hecha),
       una sola vez (quien cierra el caso). Si el proceso muere entre (1) y (3), el caso sigue abierto en la cola y la devolución la termina el
       barrido; al decidirlo otra vez se usa ESA devolución (con su monto), nunca otra. */
/* 23 dic (Hogar 2 · admin-avisos-1) · Lo que el equipo decide en Colas también le llega al NEGOCIO (todas las categorías): la decisión, el monto y el enlace
   a su pedido o cita. Sin el nombre del cliente ni la respuesta escrita para él. Una vez por caso y por dueño (unaVez). Guardián decisionLlegaAlNegocio. */
const SOBRE: Record<string, [string, string]> = { order: ["el pedido", "order"], market_order: ["el pedido", "order"], appointment: ["la cita", "booking"], visit: ["la visita", "visit"],
  hold: ["el apartado", "hold"], party: ["la fiesta", "party"], trip: ["el viaje", "trip"], night: ["la reserva de la noche", "night booking"], enrollment: ["la inscripción", "enrollment"],
  tickets: ["la compra de boletos", "ticket order"], private_event: ["el evento privado", "private event"] };
const enPanel = (biz: string, k: string, num: string) => k === "tickets" ? `/panel/${biz}/eventos`
  : `/panel/${biz}/hoy?det=${({ order: "ped", market_order: "merc", hold: "apt", party: "fiesta", trip: "viaje", night: "noche", enrollment: "insc", private_event: "evp" } as Record<string, string>)[k] ?? (num.startsWith("D-") ? "vis" : "cita")}:${num}`;
async function avisarDecisionAlNegocio(caso: string, ayuda: string, { decision }: { decision: { es: string; en: string } }) {
  const h = (await db().query<{ biz: string; hnum: string; num: string; k: string }>(
    `select h.business_id as biz, h.number as hnum, o.number as num, o.kind as k from help_requests h join operations o on o.id = h.operation_id where h.id = $1::bigint and ${AYUDA_DE_HOY()}`, [ayuda])).rows[0];
  if (!h) return; // tampoco si la ayuda es de quien tenía antes el negocio
  const [es, en] = SOBRE[h.k] ?? ["la compra", "purchase"], n = h.k === "order" ? `#${h.num}` : h.num;
  await avisarNegocio(h.biz, "biz_ayuda_decidida", { num: h.hnum, sobre: { es: `${es} ${n}`, en: `${en} ${n}` }, decision },
    { href: enPanel(h.biz, h.k, h.num), ref: ["help", h.hnum], unaVez: `sop_decidido:${caso}` });
}
export async function decidirSop(id: string, mensaje: string, monto?: string | null, clave?: string | null, borrador?: string | null, destino?: "cliente" | "local" | "cancelar" /* 31 dic · «No me atendieron» o «No ha llegado nadie» sin nada pagado en la app: se cancela */ | null, visto: string | null = null, eleccion?: { modo: string; huella: string } | null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const rv = await exigirCola(s, id); if (rv) return { ok: false, mensaje: E2(rv.es, rv.en), abrir: rv.abrir }; // Seguridad · S-99 · reservado: con el caso abierto
  if (!/^\d{1,18}$/.test(String(id))) return no(E2("Ese caso no existe.", "That case does not exist."));
  const m = motivoOk(mensaje);
  if (!m) return no(E2("Escribe la respuesta para el cliente.", "Write the reply for the customer."));
  // 11 dic (QA6) · motivoOk ya recorta a 500: el tope se mira en lo que llegó (antes esta línea nunca caía y lo de más se perdía en silencio). Guardián dineroEntradaEstricta.
  if (motivoLargo(mensaje)) return no(E2("Máximo 500 letras.", "Maximum 500 letters."));
  // 11 dic (QA6) · El monto, estricto (lib/dinero-comun): vacío o un cero escrito («0», «0.00») = resolver sin devolver, como siempre; «-5», «5.001» o texto se
  // rechazan (antes «-5» devolvía $5). Guardián dineroEntradaEstricta.
  const cents = !String(monto ?? "").trim() || esCeroTexto(monto) ? 0 : centavosDeTexto(monto);
  if (cents === null) return no(E2(MONTO_MAL.es, MONTO_MAL.en));
  // 23 dic · Boletos: qué devolución es (repetido, normal o cortesía) y lo que enseñó la hoja; el servidor lo vuelve a mirar (lib/boletos-devolucion-equipo).
  const equipoB = await import("@/lib/boletos-devolucion-equipo"), elec = equipoB.eleccionOk(eleccion);
  if (cents > 0 || elec) {
    if (!s.puede("tx", "aprobar")) return no(E2("Tu rol no devuelve dinero.", "Your role does not refund money."));
    if (!/^[0-9a-f-]{36}$/.test(String(clave ?? ""))) return no(E2("Prueba de nuevo.", "Try again."));
  }
  // S-73 · De un consultorio, lo que se contestó vive en el caso (con motivo), no en la auditoría que se lee desde el negocio.
  const enAuditoria = async (c: Pick<import("pg").PoolClient, "query">) => ((await c.query(`select 1 from queue_items q join help_requests h on h.id = entero_o_nulo(q.subject_id) join businesses b on b.id = h.business_id where q.id = $1::bigint and (b.category_id = 'NEG-SALUD' or ${CASO_DELICADO("h.operation_id", "h.business_id")})`, [id])).rowCount
    ? E2("Ayuda reservada: la respuesta está en el caso.", "Private help request: the reply is in the case.") : m);
  const usd = (n: number) => `$${(n / 100).toFixed(2)}`, idem = `sop-q${id}`; /* dinero fijo: super admin */
  const COLA = `q.queue in ('sop', 'cuidado', 'salir') and q.status = 'open' and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[]))`;
  const cobros = await import("@/lib/cobros"), fiestaDia = await import("@/lib/fiestas-dia");
  const noche: { op?: string; a?: "cliente" | "local"; monto: number } = { monto: 0 }; // No-1 · el depósito retenido de una mesa en revisión: se suelta o se cobra después de guardar
  // (1) La intención: el caso bloqueado, la devolución del caso (la que ya tenga o una nueva) y su auditoría, juntas.
  let bol: import("@/lib/boletos-devolucion-equipo").DevAnotada | null = null;
  let ampliada: string | null = null; // S-141 · la versión que se decide: si la persona la amplía antes de cerrar el caso, lo nuevo no se cierra
  const V = await import("@/lib/visto-colas");
  const a = await V.sinTrabarse(() => tx(async (c): Promise<string | { rf: string[] | null; pend?: string[]; estado?: null; acordado?: number; cancelada?: { op: string; hecha: Cancelada }; fiesta?: Extract<Awaited<ReturnType<typeof fiestaDia.decidirCaso>>, { cancelada: unknown }> }> => {
    bol = null; // si la transacción se repite, empieza de cero
    await ponerAcceso(c, { equipo: s.id });
    // El candado de la cita antes que el caso: el mismo orden que quien cancela la cita y cierra su reclamo.
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || h.business_id)) from queue_items q join help_requests h on h.id = q.subject_id::bigint join operations o on o.id = h.operation_id
                    where q.id = $1::bigint and q.subject_kind = 'help_request' and o.kind = 'appointment'`, [id]);
    await fiestaDia.candadoCaso(c, id); // y el de la fiesta, por lo mismo
    const q = (await c.query<{ hid: string; op: string; k: string | null; num: string; city: string | null; uid: string; cliente: string | null; biz: string; reason: string }>(
      `select h.id::text as hid, h.operation_id::text as op, o.kind as k, h.number as num, q.city_id as city, h.business_id as biz, h.reason, h.user_id::text as uid, o.user_id::text as cliente
         from queue_items q join help_requests h on h.id = q.subject_id::bigint left join operations o on o.id = h.operation_id
        where q.id = $1::bigint and ${COLA} for update of q`, [id, s.cities])).rows[0];
    if (!q) return E2("Este caso ya se decidió.", "This case has already been decided.");
    // 30 nov (0258 · LAUNCH 9b «Fusión 0258: lo que queda», segunda revisión de Fable, I1) · Su propia ayuda (la pidió su cuenta, una fusionada o la cuenta
    // en que terminó; o el pedido es suyo, que es a quien vuelve el dinero): ni resolverla ni devolverse dinero (antes, con tx:aprobar, se devolvía hasta
    // lo cobrado). Guardián equipoNoActuaSobreSuPersona.
    if (await esSuPersona(c, s.id, q.uid, q.cliente)) return E2("Esta ayuda es tuya (de tu cuenta o de una que se juntó con la tuya): la resuelve otra persona del equipo.", "This help request is yours (from your account or one merged with yours): another team member resolves it.");
    // 30 nov (0260) · Ni la ayuda sobre un negocio suyo: resolverla sin devolver (o devolviendo) es decidir a favor o en contra de su negocio. Los
    // negocios del caso salen de caso_partes (el de la cola y el de la ayuda; revisión de Fable, M11). Guardián equipoNoActuaSobreSuNegocio.
    const k = await partesDelCaso(c, s.id, id);
    if (await esSuNegocio(c, s.id, ...k.negocios)) return E2("Este caso es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "This case is about a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    if (await vendioEsosBoletos(c, s.id, q.op)) return E2("Son boletos que vendiste cuando el negocio era tuyo: lo decide otra persona del equipo.", "You sold these tickets while the business was yours: another team member decides it."); // S-72 · también sin monto: resolver sin devolver es decidir a su favor
    // Seguridad · S-141 · Se decide sobre lo que se miró. Guardián colasDecideLoQueVio.
    const t = await V.tomarSolicitud(c, { op: q.op, ayuda: q.hid, visto });
    if (t.cambio) return E2(V.AYUDA_CAMBIO.es, V.AYUDA_CAMBIO.en);
    ampliada = t.ampliada;
    // 24 dic · En una cita, una parte por cobro (`sop-q<caso>-p<cobro>`); en lo demás, la llave del caso. Una fallida soltó la suya y no cuenta.
    // De unos boletos, el cobro que vuelve puede ser de otra orden suya (el repetido): lo dice la llave.
    const DE = `r.id::text, r.status as st, r.amount_cents as amt, r.manual_at is not null as mano, r.status = 'failed' as falla, r.idem_key = $1::text as antes from refunds r`;
    const L = (await c.query<{ id: string; st: string; amt: number; mano: boolean; falla: boolean; antes: boolean }>(`select z.* from (select ${DE} join payments p on p.id = r.payment_id
      where ${DE_ESTE_CASO('$2::bigint')} and split_part(r.idem_key, '~fallida-', 1) in ($1::text, $1::text || '-p' || p.id::text) union select ${DE} where r.idem_key = $1::text) z order by z.id::bigint`, [idem, q.op])).rows, vivas = L.filter((x) => !x.falla);
    const ya = vivas.length ? { ids: vivas.map((x) => x.id), pend: vivas.filter((x) => x.st === "pending" && !x.mano).map((x) => x.id), amt: vivas.reduce((n, x) => n + x.amt, 0) } : null;
    // Si Stripe rechazó una parte, el mismo caso puede terminar lo que faltó (lo hecho cuenta: no se repite); si no, solo con lo que ya salió.
    // Seguridad · S-124 · Lo que salió con la llave del caso sin su cobro (la app de antes) no se completa desde aquí: lo mira el equipo de dinero (0774).
    const sigue = !!ya && q.k === "appointment" && !ya.pend.length && !vivas.some((x) => x.antes) && L.some((x) => x.falla) && cents > ya.amt;
    if (ya && !sigue) {
      // Ya salió (o va saliendo) dinero por este caso: se resuelve con ESA devolución, nunca con otra.
      if (cents > 0 && cents !== ya.amt) return E2(`En este caso ya hay una devolución de ${usd(ya.amt)} ${!ya.pend.length ? "hecha" : "en camino"}. Resuélvelo con ese monto (o sin monto); si hace falta más, usa Transacciones.`, `This case already has a refund of ${usd(ya.amt)} ${!ya.pend.length ? "done" : "on the way"}. Resolve it with that amount (or without an amount); if more is needed, use Transactions.`);
      if (elec) {
        const hecha = (await c.query<{ modo: string; es: string; en: string }>(`select v.note->>'modo' as modo, v.note->>'es' as es, v.note->>'en' as en from refunds r join payments p on p.id = r.payment_id join operation_events v on v.operation_id = p.operation_id and v.kind = 'team_refund' and v.note->>'devolucion' = r.id::text where r.id = any($1::bigint[]) limit 1`, [ya.ids])).rows[0];
        if (hecha && hecha.modo !== elec.modo) return E2(`En este caso ya se decidió otra devolución. ${hecha.es} Resuélvelo con un mensaje, sin elegir otra.`, `Another refund was already decided in this case. ${hecha.en} Resolve it with a message, without choosing another one.`);
      }
      return { rf: ya.ids, pend: ya.pend };
    }
    if (q.k === "tickets" && !(cents > 0) && !elec) return { rf: [], pend: [] };
    if (q.k === "tickets") {
      if (!elec) return E2("Elige qué devolución es: quién la paga y qué pasa con el boleto.", "Choose which refund this is: who pays it and what happens to the ticket.");
      const b = await equipoB.anotarEquipo(c, { opId: q.op, eleccion: elec, centavos: cents, actor: s.id, motivo: m, idem }, (y) => cobros.anotarDevolucionPago(c, { ...y, por: "admin" }));
      if (!b.ok) return E2(b.msg.es, b.msg.en);
      await auditar(c, { actor: s.id, action: "transacciones.devolver", targetKind: "operation", targetId: b.d.aviso.op, city: q.city, after: { solicitud: q.num, monto: usd(b.d.monto), cobro: `pago ${b.d.pago}`, que: b.d.que.es, desde: "Colas › Ayuda" }, reason: await enAuditoria(c) });
      bol = b.d;
      return { rf: [b.d.rf], pend: [b.d.rf] };
    }
    if (elec && !(cents > 0)) return E2(MONTO_MAL.es, MONTO_MAL.en);
    // 23 dic (Fiestas · FI-1a) · El caso del día de la fiesta decide también la fiesta: devolver todo la cancela; sin monto, «el cliente no estaba» se cierra con su política. Guardián fiestasDia.
    const f = await fiestaDia.decidirCaso(c, q.op, cents, s.id);
    if ("mal" in f) return E2(f.mal.es, f.mal.en);
    if ("cancelada" in f) {
      await auditar(c, { actor: s.id, action: f.devuelve ? "transacciones.devolver" : "fiestas.cerrar", targetKind: "operation", targetId: q.op, city: q.city, after: { solicitud: q.num, fiesta: f.cancelada.num, deposito: `${usd(f.queda)} ${f.devuelve ? "vuelve al cliente" : "se queda con el negocio"}`, desde: "Colas › Ayuda" }, reason: await enAuditoria(c) });
      return { rf: null, estado: null, fiesta: f };
    }
    // No-1 (Noche) · Una mesa en revisión con el depósito solo retenido: cualquier resolución mueve dinero (se suelta o se cobra), así que pide su permiso y se dice a quién va. La decisión
    // queda escrita con su caso (a_favor_caso): si lo de después falla, repetirla la termina, y nadie la cambia a mitad.
    const mesa = (await c.query<{ cents: number; det: string | null; st: string; favor: string | null; caso: string | null }>(
      `select p.amount_cents as cents, p.status as st, o.status_detail as det, o.details->>'a_favor' as favor, o.details->>'a_favor_caso' as caso from operations o join payments p on p.operation_id = o.id and p.kind = 'deposit'
        where o.id = $1::bigint and o.kind = 'night' and o.status = 'done' for update of o, p`, [q.op])).rows[0];
    const decidido = !!mesa && mesa.det === "resuelta" && mesa.caso === String(id);
    if (mesa && (decidido || (mesa.det === "en_ayuda" && mesa.st === "held"))) {
      if (!s.puede("tx", "aprobar")) return E2("El depósito de esta mesa está retenido: resolverla mueve dinero y tu rol no lo hace.", "This table's deposit is on hold: resolving it moves money and your role does not do that.");
      if (destino !== "cliente" && destino !== "local") return E2(`Elige a quién va el depósito de ${usd(mesa.cents)}: vuelve al cliente o se cobra para el local.`, `Choose where the ${usd(mesa.cents)} deposit goes: back to the customer or charged for the venue.`);
      if (cents > 0) return E2("Aquí no se escribe un monto: el depósito va entero al cliente o al local.", "No amount is entered here: the whole deposit goes to the customer or to the venue.");
      if (decidido && mesa.favor !== destino) return E2(`Este caso ya se decidió: el depósito ${mesa.favor === "cliente" ? "vuelve al cliente" : "se cobra para el local"}. Elige eso para terminarlo.`, `This case was already decided: the deposit ${mesa.favor === "cliente" ? "goes back to the customer" : "is charged for the venue"}. Choose that to finish it.`);
      if (!decidido) {
        await c.query(`update operations set status_detail = 'resuelta', details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [q.op, JSON.stringify({ a_favor: destino, a_favor_caso: String(id) })]);
        await auditar(c, { actor: s.id, action: destino === "cliente" ? "transacciones.devolver" : "transacciones.cobrar", targetKind: "operation", targetId: q.op, city: q.city, before: { deposito: "Retenido", monto: usd(mesa.cents) },
          after: { solicitud: q.num, monto: usd(mesa.cents), para: destino === "cliente" ? "Cliente: se suelta entera" : "Local: se cobra", desde: "Colas › Ayuda" }, reason: await enAuditoria(c) });
      }
      Object.assign(noche, { op: q.op, a: destino, monto: mesa.cents });
      return { rf: [], pend: [] };
    }
    // 31 dic · Le da la razón y no había nada pagado (la visita de un plan, o sin depósito): la cita se cancela igual, y la del plan se repone.
    if (destino === "cancelar") {
      if (cents > 0) return E2("Aquí no se escribe un monto.", "No amount is entered here.");
      if ((await etapaConCandado(c, q.biz, q.op)) !== "sin" || q.reason !== "noatendio") return E2("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
      // Lo cobrado se cancela con su monto a la vista. Con el banco decidiendo (lo dice el banco) o solo retenido (se suelta), se cancela aquí, y pide el permiso del dinero.
      const dep = (await c.query<{ paga: boolean; mueve: boolean }>(`select coalesce(bool_or(status in ('captured', 'partially_refunded') and cobro_queda(id) > 0 and not coalesce(cobro_en_disputa(id), false)), false) as paga,
          coalesce(bool_or(status = 'held' or cobro_en_disputa(id)), false) as mueve from payments where operation_id = $1::bigint and kind = 'deposit'`, [q.op])).rows[0]!;
      if (dep.paga) return E2("Hay dinero pagado en la app: cancélala con «Cancelar la cita y devolver».", "There is money paid in the app: cancel it with “Cancel booking and refund”.");
      if (dep.mueve && !s.puede("tx", "aprobar")) return E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.");
      const hecha = await cancelarNoAtendida(c, q.biz, q.op, { por: "admin", actorId: s.id });
      if (!hecha) return E2("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
      await auditar(c, { actor: s.id, action: "soporte.cancelar_cita", targetKind: "operation", targetId: q.op, city: q.city, after: { solicitud: q.num, cita: hecha.casa ? "Cancelada: no llegó nadie" : "Cancelada: no la atendieron", desde: "Colas › Ayuda" }, reason: await enAuditoria(c) });
      return { rf: [], pend: [], cancelada: { op: q.op, hecha } };
    }
    if (destino) return E2("Este depósito ya cambió. Actualiza la pantalla.", "This deposit already changed. Refresh the screen.");
    if (!(cents > 0)) return { rf: [], pend: [] };
    // 22 dic (S4 de docs/diseno/plan/citas-dinero-salidas.md) · La misma regla que el negocio: con la cita abierta la Ayuda no devuelve (el cobro final lo volvería a tomar). En marcha,
    // queda acordado y se aplica al cerrar; en «No me atendieron», la cita se cancela y vuelve todo lo pagado. Con el candado de la cita. Guardián ayudaMediaCitaSinDevolver.
    const etapa = await etapaConCandado(c, q.biz, q.op);
    if (etapa === "media") {
      const mal = await acordarRebaja(c, { opId: q.op, ayuda: q.hid, centavos: cents, actor: "admin", actorId: s.id });
      if (mal) return E2(mal.es, mal.en);
      await auditar(c, { actor: s.id, action: "soporte.rebaja", targetKind: "operation", targetId: q.op, city: q.city, after: { solicitud: q.num, rebaja: usd(cents), desde: "Colas › Ayuda" }, reason: await enAuditoria(c) });
      return { rf: [], pend: [], acordado: cents };
    }
    if (etapa === "sin" && q.reason === "noatendio") {
      const { n: queda, disputa } = (await c.query<{ n: number; disputa: boolean }>(`select coalesce(sum(case when status = 'held' then coalesce(nullif(amount_cents, 0), held_cents) else cobro_queda(id) end), 0)::int as n, coalesce(bool_or(cobro_en_disputa(id)), false) as disputa from payments where operation_id = $1::bigint and kind = 'deposit' and status in ('held', 'captured', 'partially_refunded')`, [q.op])).rows[0]!; // lo retenido se suelta
      if (disputa) return E2(EN_DISPUTA.es, EN_DISPUTA.en); // S-98
      if (cents !== queda) return queda > 0 ? E2(`Aquí vuelve todo lo pagado o retenido (${usd(queda)}) y la cita se cancela: escribe ese monto, o resuelve sin monto.`, `Here everything paid or held (${usd(queda)}) goes back and the booking is cancelled: enter that amount, or resolve without one.`)
        : E2("Ahí no hay nada pagado en la app para devolver.", "There is nothing paid in the app there to refund.");
      const hecha = await cancelarNoAtendida(c, q.biz, q.op, { por: "admin", actorId: s.id });
      if (!hecha) return E2("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
      await auditar(c, { actor: s.id, action: "transacciones.devolver", targetKind: "operation", targetId: q.op, city: q.city, after: { solicitud: q.num, monto: usd(queda), cita: hecha.casa ? "Cancelada: no llegó nadie" : "Cancelada: no la atendieron", desde: "Colas › Ayuda" }, reason: await enAuditoria(c) });
      return { rf: [], pend: [], cancelada: { op: q.op, hecha } };
    }
    if (etapa !== "fuera") return E2("La cita sigue abierta: el dinero se ve cuando termine. Resuélvelo con un mensaje o espera a que cierre.", "The booking is still open: money is handled when it ends. Resolve it with a message or wait until it closes.");
    // Un pedido del mercado con dos cobros: sale del que alcanza (el más nuevo); si ninguno alcanza, se mira el que más tiene: así el «hasta» es el de la ficha (admin-colas › pago).
    // S-111 · La visita de un plan que sí se dio: vuelve lo cobrado por su mes, con todo tomado; en disputa o con otra devolución en camino, no.
    const mes = await tomarPagoDeVisita(c, q.biz, q.op, q.hid);
    if (mes?.que === "cobrado" && (mes.no === "disputa" || mes.no === "camino")) { const t = porQueNo(mes)!; return E2(t.es, t.en); }
    const p = mes?.que === "cobrado" && mes.equipo > 0 ? { pid: mes.pago } : (await c.query<{ pid: string }>(`select p.id::text as pid from payments p join operations o on o.id = p.operation_id where p.operation_id = $1::bigint and p.kind <> 'tip' and p.status in ('captured', 'partially_refunded')
      order by (o.kind = 'market_order' and ${TOPE_COBRO_SQL} >= $2::int) desc, case when o.kind = 'market_order' and ${TOPE_COBRO_SQL} < $2::int then ${TOPE_COBRO_SQL} end desc nulls last, p.id desc limit 1`, [q.op, cents])).rows[0];
    if (!p && mes) { const t = hayDelMes(mes, "equipo"); return E2(t.es, t.en); }
    // A-1 · En camino y con el pago solo retenido: no hay cobro que devolver; la salida es cerrarlo como no entregado, y la retención se suelta.
    if (!p) return (await c.query(`select 1 from operations o join payments p on p.operation_id = o.id where o.id = $1::bigint and o.status = 'confirmed' and o.stage = 'on_the_way' and p.status = 'held' limit 1`, [q.op])).rowCount
      ? E2("El pago de este pedido está solo retenido y sigue en camino: no hay nada cobrado que devolver. Lo cierra el negocio con «No se pudo entregar» › «No pudimos llevarlo», y la retención se suelta.", "This order's payment is only on hold and it is still on its way: there is no charge to refund. The business closes it with “Could not deliver” › “We could not deliver it”, and the hold is released.")
      : E2("Ahí no hay nada pagado en la app para devolver.", "There is nothing paid in the app there to refund.");
    // 24 dic · Una cita puede tener varios cobros (depósito, visita, estimado, algo más): se devuelve de todos, repartido, con el tope de lo que queda (la misma
    // puerta que la Ayuda del negocio, que toma los cobros).
    const razon = await enAuditoria(c);
    if (q.k === "appointment") {
      const d = await cobros.anotarDevolucionOperacion(c, { opId: q.op, centavos: cents, kinds: COBROS_TX.appointment!, por: "admin", actorId: s.id, motivo: m, idem, mas: mes?.que === "cobrado" ? mes.pago : null /* S-111 · el cobro del mes cuelga del plan */ },
        (c2, x) => auditar(c2, { actor: s.id, action: "transacciones.devolver", targetKind: "operation", targetId: q.op, city: q.city, after: { solicitud: q.num, monto: usd(x.centavos), ...(x.centavos !== cents ? { de: usd(cents) } : {}), cobro: `${x.parte} · pago ${x.pago}`, desde: "Colas › Ayuda" }, reason: razon }));
      if (!d.ok) throw new NoCabeSop(E2(d.msg.es, d.msg.en)); // si una parte no cabe, no queda ninguna
      return { rf: [...(ya?.ids ?? []), ...d.ids.filter((x) => !ya?.ids.includes(x))], pend: d.ids };
    }
    // 20 nov · El dinero que sale queda auditado en la MISMA transacción que lo anota (alGuardar), ahora la de la intención, antes de la pasarela.
    const d = await cobros.anotarDevolucionPago(c, { paymentId: p.pid, centavos: cents, por: "admin", actorId: s.id, motivo: m, idem },
      (c2, x) => auditar(c2, { actor: s.id, action: "transacciones.devolver", targetKind: "operation", targetId: q.op, city: q.city, after: { solicitud: q.num, monto: usd(x.centavos), cobro: `pago ${x.pago}`, desde: "Colas › Ayuda" }, reason: razon }));
    if (!d.ok) return E2(d.msg.es, d.msg.en);
    return { rf: [d.id], pend: d.estado === "pending" ? [d.id] : [] };
  })).catch((e) => { if (e instanceof NoCabeSop) return e.message; throw e; });
  if (typeof a === "string") return no(a);
  // (2) La pasarela, fuera de la base, con la llave del caso (la misma llave nunca devuelve dos veces).
  // Se mandan TODAS las partes (una que Stripe rechaza no detiene a las demás); si algo no salió, el caso sigue abierto y se dice cuánto sí.
  let camino: { es: string; en: string } | null = null, rechazo: { es: string; en: string } | null = null;
  for (const rf of a.pend ?? []) {
    const d = (await equipoB.esDeBoletos(rf)) ? await equipoB.mandarBoletos(rf) : await cobros.ejecutarDevolucionPago(rf);
    if (!d.ok) { if (d.enCamino) camino = d.msg; else rechazo = d.msg; }
  }
  if (bol) await equipoB.avisarAnulados(bol);
  if (rechazo) {
    // Solo lo hecho se dice devuelto; lo que Stripe no contestó va aparte, en camino.
    const { salio, va } = (await db().query<{ salio: number; va: number }>(`select coalesce(sum(amount_cents) filter (where status = 'done' or manual_at is not null), 0)::int as salio, coalesce(sum(amount_cents) filter (where status = 'pending' and manual_at is null), 0)::int as va
       from refunds where id = any($1::bigint[])`, [a.rf])).rows[0]!;
    if (va) return no(E2(`${salio ? `Se devolvieron ${usd(salio)} de ${usd(cents)}. ` : ""}${usd(va)} van en camino y Stripe no pudo con el resto. El caso sigue abierto: cuando termine, inténtalo otra vez con el mismo monto.`, `${salio ? `${usd(salio)} of ${usd(cents)} refunded. ` : ""}${usd(va)} is on its way and Stripe could not do the rest. The case stays open: when it finishes, try again with the same amount.`));
    return no(salio ? E2(`Se devolvieron ${usd(salio)} de ${usd(cents)}; Stripe no pudo con el resto. El caso sigue abierto: inténtalo otra vez con el mismo monto, o resuélvelo sin monto.`, `${usd(salio)} of ${usd(cents)} refunded; Stripe could not do the rest. The case stays open: try again with the same amount, or resolve it without one.`) : E2(rechazo.es, rechazo.en));
  }
  if (camino) return no(E2(`${camino.es} El caso sigue abierto: resuélvelo cuando termine.`, `${camino.en} The case stays open: resolve it when it finishes.`));
  // «No me atendieron»: lo pagado vuelve por la cancelación, con la llave de la solicitud (lo suma su cierre). Si el proceso muere aquí, lo termina barrerDeudas.
  if (a.cancelada) await devolverNoAtendida(a.cancelada.op, a.cancelada.hecha);
  if (a.fiesta) await fiestaDia.trasDecidirCaso(a.fiesta, s.id); // si el proceso muere aquí, lo termina barrerDia
  // No-1 (Noche) · Si la pasarela no contesta ahora, el barrido termina lo decidido (cobros › repararPagos). El mensaje dice lo que de verdad pasó, leído del cobro.
  const soltada = noche.op && noche.a === "cliente" ? await cobros.soltarRetencion(noche.op, { es: "La Ayuda se resolvió a favor del cliente", en: "The help request was resolved for the customer" }) : null;
  if (noche.op && noche.a === "local") await cobros.cobrarOperacion(noche.op);
  const quedo = noche.op ? (await qAcceso<{ st: string; cents: number; codigo: string | null }>({ equipo: s.id }, `select status as st, amount_cents as cents, failure_code as codigo from payments where operation_id = $1::bigint and kind = 'deposit'`, [noche.op])).rows[0] : null;
  // (3) El cierre del caso con lo que de verdad salió.
  return V.sinTrabarse(() => tx(async (c) => {
    const q = (await c.query<{ subject_id: string; business_id: string | null; city_id: string }>(
      `select q.subject_id, q.business_id, q.city_id from queue_items q where q.id = $1::bigint and ${COLA} for update`, [id, s.cities])).rows[0];
    if (!q) return no(E2("Este caso ya se decidió.", "This case has already been decided."));
    // E2 (0380, LAUNCH 9t «la devolución de la cola de Soporte que Stripe da por fallida…») · La solicitud tomada ANTES de leer la devolución (el orden de
    // cobros › devolucionFallidaEnStripe: la solicitud, el cobro, la devolución): si Stripe la da por fallida a la vez, o la ve fallida aquí y no la suma, o
    // espera a que esto termine y resta lo que se sumó. Lo sumado queda marcado (help_queue_refunds, en esta transacción): el webhook resta solo eso.
    await c.query(`select 1 from help_requests where id = $1::bigint for update`, [q.subject_id]);
    const hoy = (await c.query<{ ampliada: string | null }>(`select widened_at::text as ampliada from help_requests where id = $1::bigint`, [q.subject_id])).rows[0];
    if (hoy?.ampliada !== ampliada) { const x = a.rf?.length || a.acordado || a.cancelada || a.fiesta || noche.op ? V.AYUDA_AMPLIADA : V.AYUDA_CAMBIO; return no(E2(x.es, x.en)); } // S-141
    const partes: { rf: string; amt: number }[] = [];
    for (const rf of a.rf ?? []) partes.push({ rf, amt: (await c.query<{ amt: number }>(`select amount_cents as amt from refunds where id = $1::bigint and (status = 'done' or manual_at is not null)`, [rf])).rows[0]?.amt ?? -1 });
    const devuelto = partes.reduce((n, x) => n + x.amt, 0);
    if (partes.some((x) => x.amt < 0)) return no(E2("La devolución de este caso todavía no terminó. Inténtalo en un momento.", "The refund for this case has not finished yet. Try again in a moment."));
    const h = await c.query(`update help_requests set status = 'resolved', resolution = $2, resolved_at = now(), resolved_by = $3, closed_by = 'admin', refunded_cents = refunded_cents + $4, updated_at = now()
                              where id = $1::bigint and status in ('open', 'answered', 'escalated') returning number`, [q.subject_id, m, s.id, devuelto]);
    if (!h.rowCount) {
      if (!devuelto) return no(E2("Esta solicitud ya se resolvió.", "This request has already been resolved."));
      // La solicitud se cerró por otro lado, pero el dinero de este caso salió: queda sumado (una vez: este paso cierra el caso de la cola), con su marca.
      await c.query(`update help_requests set refunded_cents = refunded_cents + $2, updated_at = now() where id = $1::bigint`, [q.subject_id, devuelto]);
      h.rows.push((await c.query<{ number: string }>(`select number from help_requests where id = $1::bigint`, [q.subject_id])).rows[0]!);
    }
    // E2 (0380) · Lo sumado, marcado en la misma transacción (help_queue_refunds): el webhook que la dé por fallida resta solo esto.
    if (devuelto > 0 && a.rf) await c.query(`insert into help_queue_refunds (refund_id, help_request_id, city_id, amount_cents) select z.rf, $2::bigint, $3, z.amt from unnest($1::bigint[], $4::int[]) as z(rf, amt)`, [partes.map((x) => x.rf), q.subject_id, q.city_id, partes.map((x) => x.amt)]);
    await c.query(`update queue_items set status = 'decided', decision = 'resuelta', reason = $2, decided_by = $3, decided_at = now() where id = $1::bigint`, [id, m, s.id]);
    // 7g · El mensaje salió de un borrador del copiloto (de ESTA ayuda, de ESTA persona del equipo, sin usar): se anota una vez si tal cual o editado.
    if (borrador && /^[0-9a-f-]{36}$/.test(String(borrador)))
      await c.query(`update compa_drafts set used = case when btrim(regexp_replace(draft, '\\s+', ' ', 'g')) = btrim(regexp_replace($4, '\\s+', ' ', 'g')) then 'sent_as_is' else 'edited' end
                      where id = $1::uuid and help_request_id = $2::bigint and staff_id = $3 and used is null`, [borrador, q.subject_id, s.id, m]);
    await auditar(c, { actor: s.id, action: "soporte.resolver", targetKind: "business", targetId: q.business_id ?? "", city: q.city_id, before: { solicitud: (h.rows[0] as { number: string }).number, estado: "abierta" }, after: { estado: "resuelta", ...(devuelto ? { devuelto: `$${(devuelto / 100).toFixed(2)}` } : {}) }, reason: await enAuditoria(c) }); /* dinero fijo: super admin */
    const decision = a.acordado ? { es: `quedó acordado descontar ${dolares(a.acordado)}, que se aplica al cerrar la cita`, en: `${dolares(a.acordado)} off was agreed, applied when the booking closes` }
      : a.cancelada ? null // el negocio ya recibió «no atendieron la cita» con su dinero (lib/citas-no-atendida.ts): no se le avisa dos veces
      : devuelto ? { es: `devolvimos ${dolares(devuelto)} al cliente`, en: `we refunded ${dolares(devuelto)} to the customer` }
      : { es: "resuelta sin devolver dinero", en: "resolved with no refund" };
    if (a.acordado) return { ok: true as const, decision, mensaje: E2(`Resuelta. Quedó acordado: ${usd(a.acordado)} menos, que se aplican al cerrar la cita.`, `Resolved. Agreed: ${usd(a.acordado)} off, applied when the booking closes.`), caso: q.subject_id };
    if (noche.op) {
      const x = usd(noche.monto), en = noche.a === "cliente" ? soltada?.e === "retenida" ? E2(`El depósito de ${x} vuelve al cliente, pero la retención todavía no se soltó: el barrido la sigue soltando.`, `The ${x} deposit goes back to the customer, but the hold has not come off yet: the sweep keeps releasing it.`)
        : soltada?.e === "cobrada" || quedo?.st === "captured" ? E2(`El depósito de ${x} vuelve al cliente, pero ya estaba cobrado: devuélvelo desde Transacciones.`, `The ${x} deposit goes back to the customer, but it had already been charged: refund it from Transactions.`) : E2(`El depósito de ${x} volvió al cliente: se soltó la retención y no se cobró nada.`, `The ${x} deposit went back to the customer: the hold was released and nothing was charged.`)
        : quedo?.st === "captured" ? E2(`Se cobró el depósito de ${usd(quedo.cents)} para el local.`, `The ${usd(quedo.cents)} deposit was charged for the venue.`)
          : quedo?.st === "held" && !cobros.CAPTURA_TERMINAL.has(quedo.codigo ?? "") ? E2(`El depósito de ${x} es para el local, pero todavía no se cobró: el barrido lo sigue intentando.`, `The ${x} deposit is for the venue, but it has not been charged yet: the sweep keeps trying.`) : E2(`El depósito de ${x} era para el local, pero ya no se pudo cobrar: el equipo de dinero lo ve en sus alertas.`, `The ${x} deposit was for the venue, but it could no longer be charged: the money team sees it in its alerts.`);
      // Al local, lo que de verdad pasó con el depósito de su mesa (decisionLlegaAlNegocio).
      const alLocal = noche.a === "cliente" ? { es: `el depósito de ${dolares(noche.monto)} es para el cliente`, en: `the ${dolares(noche.monto)} deposit goes to the customer` }
        : quedo?.st === "captured" ? { es: `se cobró el depósito de ${dolares(quedo.cents)} para el local`, en: `the ${dolares(quedo.cents)} deposit was charged for the venue` }
        : quedo?.st === "held" && !cobros.CAPTURA_TERMINAL.has(quedo.codigo ?? "") ? { es: `el depósito de ${dolares(noche.monto)} es para el local; todavía no se cobró y seguimos intentando`, en: `the ${dolares(noche.monto)} deposit is for the venue; it has not been charged yet and we keep trying` }
        : { es: `el depósito de ${dolares(noche.monto)} era para el local, pero ya no se pudo cobrar`, en: `the ${dolares(noche.monto)} deposit was for the venue, but it could no longer be charged` };
      return { ok: true as const, decision: alLocal, mensaje: `${E2("Resuelta.", "Resolved.")} ${en}`, caso: q.subject_id };
    }
    if (a.fiesta) return { ok: true as const, mensaje: a.fiesta.devuelve ? E2("Resuelta. La fiesta quedó cancelada y se devuelve todo lo pagado en la app.", "Resolved. The party was cancelled and everything paid in the app is refunded.") : E2("Resuelta. La fiesta quedó cerrada y el depósito se queda con el negocio.", "Resolved. The party was closed and the business keeps the deposit."), caso: q.subject_id };
    if (a.cancelada) return { ok: true as const, decision, mensaje: E2("Resuelta. La cita quedó cancelada y se devuelve todo lo pagado.", "Resolved. The booking was cancelled and everything paid is refunded."), caso: q.subject_id };
    return { ok: true as const, decision, mensaje: E2(`Resuelta${devuelto ? ` y devueltos $${(devuelto / 100).toFixed(2)}` : ""}. El cliente la ve en su pedido o su cita.`, `Resolved${devuelto ? ` and refunded $${(devuelto / 100).toFixed(2)}` : ""}. The customer sees it in their order or booking.`), caso: q.subject_id }; /* dinero fijo: super admin */
  })).then(async (r) => {
    if (r.ok && r.caso) {
      const n = (await import("@/lib/db")).db; const o = (await n().query<{ num: string; k: string }>(`select o.number as num, o.kind as k from help_requests h join operations o on o.id = h.operation_id where h.id = $1::bigint`, [r.caso])).rows[0];
      // Solo la ayuda de un pedido de comida usa avisarAyuda (enlace a /pedido/…); las demás (citas, mercado, apartados, fiestas, viajes,
      // noche, inscripciones y visitas) usan avisarAyudaCita, que enlaza a su propia pantalla (guardián avisoAyudaPorTipo).
      // 23 dic · De la devolución de unos boletos la persona ya recibió su aviso al salir el dinero (cobros › deEquipo): uno, no dos.
      if (o?.k === "tickets" && a.rf?.[0] && await cobros.deEquipo(a.rf[0])) return { ok: true as const, mensaje: r.mensaje };
      if (o?.k === "order") await (await import("@/lib/ayuda")).avisarAyuda(o.num, "help_done");
      else if (o) await (await import("@/lib/ayuda-cita")).avisarAyudaCita(o.num, "help_done");
      if ("decision" in r && r.decision) await avisarDecisionAlNegocio(id, r.caso, { decision: r.decision }).catch(() => undefined);
    }
    return r.ok ? { ok: true as const, mensaje: r.mensaje } : r;
  });
}

/* 9n-4 · «Resolver y reponer» (ayuda con un pedido de comida que pide reposición): un pedido nuevo de $0 con esos platos que entra aceptado a la
   cocina del negocio (y al Repartidor si es delivery), y el caso queda resuelto con la respuesta. En la misma transacción; queda en la auditoría. */
class NoCabeSop extends Error {} // una parte no cabe: tx deshace todas
class NoReponer extends Error {} // un «no» después de escribir: tx lo deshace y fuera vuelve a ser no(…)
export async function reponerSop(id: string, mensaje: string, visto: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const rv = await exigirCola(s, id); if (rv) return { ok: false, mensaje: E2(rv.es, rv.en), abrir: rv.abrir }; // Seguridad · S-99 · reservado: con el caso abierto
  const m = motivoOk(mensaje);
  if (!m) return no(E2("Escribe la respuesta para el cliente.", "Write the reply for the customer."));
  // 11 dic (QA6) · motivoOk ya recorta a 500: el tope se mira en lo que llegó (antes esta línea nunca caía y lo de más se perdía en silencio). Guardián dineroEntradaEstricta.
  if (motivoLargo(mensaje)) return no(E2("Máximo 500 letras.", "Maximum 500 letters."));
  const V = await import("@/lib/visto-colas");
  const r = await V.sinTrabarse(() => tx(async (c) => {
    await ponerAcceso(c, { equipo: s.id }); // toma los cobros de la operación (S-02)
    // 24 dic (S-88) · El candado de las citas primero, como quien cierra una visita: el equipo y el negocio (o la persona) a la vez pasan de uno en uno.
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || business_id)) from queue_items where id = $1::bigint and business_id is not null`, [id]);
    const q = (await c.query<{ subject_id: string; business_id: string | null; city_id: string; num: string; uid: string; cliente: string; op: string; plan: boolean; dada: boolean; deHoy: boolean }>(
      `select q.subject_id, q.business_id, q.city_id, o.number as num, o.id::text as op, ${DE_PLAN_SQL} as plan, ${DADA_DE_PLAN_SQL} as dada, ${AYUDA_DE_HOY()} as "deHoy", h.user_id::text as uid, o.user_id::text as cliente from queue_items q join help_requests h on h.id = q.subject_id::bigint join operations o on o.id = h.operation_id
        where q.id = $1::bigint and q.queue = 'sop' and q.status = 'open' and (o.kind = 'order' or ${DE_PLAN_SQL} or ${DADA_DE_PLAN_SQL}) and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[])) for update of q`, [id, s.cities])).rows[0];
    if (!q) return no(E2("Este caso ya se decidió.", "This case has already been decided."));
    if (!q.deHoy) return no(E2("El negocio cambió de dueño y esta venta es de quien lo tenía antes: no se repone. Resuélvelo devolviendo el dinero.", "The business changed owners and this sale belongs to the previous one: it can't be replaced. Resolve it with a refund."));
    // 30 nov (0258 · segunda revisión de Fable, I1) · Ni reponerse su propio pedido. Guardián equipoNoActuaSobreSuPersona.
    if (await esSuPersona(c, s.id, q.uid, q.cliente)) return no(E2("Esta ayuda es tuya (de tu cuenta o de una que se juntó con la tuya): la resuelve otra persona del equipo.", "This help request is yours (from your account or one merged with yours): another team member resolves it."));
    // 30 nov (0260) · Ni reponer el pedido de un negocio suyo (la cocina de su negocio hace el pedido de $0); los negocios del caso, de caso_partes
    // (revisión de Fable, M11). Guardián equipoNoActuaSobreSuNegocio.
    const k = await partesDelCaso(c, s.id, id);
    if (await esSuNegocio(c, s.id, ...k.negocios)) return no(E2("Este caso es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "This case is about a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it."));
    if ((await V.tomarSolicitud(c, { op: q.op, ayuda: q.subject_id, visto })).cambio) return no(E2(V.AYUDA_CAMBIO.es, V.AYUDA_CAMBIO.en)); // S-141 · se repone lo que se miró
    const { reponerEn } = await import("@/lib/ayuda");
    // 5 dic (9w-9c) · reponerEn ya escribió el pedido de $0 (y sus renglones y eventos): un «no» desde aquí se LANZA para que tx lo deshaga
    // (con return se confirmaba la reposición con el caso sin resolver). Guardián sinRetornoTrasEscribir.
    // 24 dic (S-88) · La visita de un plan que no se dio: nace la que la repone (una sola; planes › reponerVisita), con su fecha.
    const v = q.plan ? await (await import("@/lib/planes")).reponerVisita(c, q.op, "negocio") : null;
    if (v && !v.repone) throw new NoReponer(E2("No se pudo poner otra visita: el plan está en pausa o cancelado, o el negocio no recibe nada nuevo. Resuélvelo con un mensaje; si toca devolver el mes, hazlo desde Transacciones con el número del plan.", "Another visit could not be set: the plan is paused or cancelled, or the business is not taking anything new. Resolve it with a message; if the month should be refunded, do it from Transactions with the plan number."));
    // HGR-3 · La que sí se dio: nace la visita de garantía, sin cargo y fuera del plan (una sola; garantia-plan).
    // El «sí» del equipo se escribe antes (la visita solo nace con uno guardado): de aquí en adelante todo «no» se LANZA y se deshace.
    const cerrar = () => c.query(`update help_requests set status = 'resolved', resolution = $2, resolved_at = now(), resolved_by = $3, closed_by = 'admin', updated_at = now()
                              where id = $1::bigint and status in ('open', 'answered', 'escalated') returning number`, [q.subject_id, m, s.id]);
    const G = q.dada ? await import("@/lib/garantia-plan") : null;
    if (G) await G.candadosDeGarantia(c, q.op);
    const antes = G ? await cerrar() : null;
    if (antes && !antes.rowCount) throw new NoReponer(E2("Esta solicitud ya se resolvió.", "This request has already been resolved."));
    const g = G ? await G.ponerGarantiaDePlan(c, q.op, q.subject_id, true) : null;
    if (q.dada && !g?.num) throw new NoReponer(E2("No se pudo poner la visita sin cargo: el negocio no recibe nada nuevo o no tiene día en las próximas semanas, o el cliente no pidió que volvieran. Resuélvelo con un mensaje.", "The free visit could not be set: the business is not taking anything new or has no day in the coming weeks, or the customer did not ask them to come back. Resolve it with a message."));
    const x = v ? { ok: true as const, nuevo: v.repone! } : g ? { ok: true as const, nuevo: g.num! } : await reponerEn(c, { numero: q.num, negocio: null, texto: m, actorId: s.id, por: "admin" });
    if (!x.ok) throw new NoReponer(x.msg.es);
    const h = antes ?? await cerrar();
    if (!h.rowCount) throw new NoReponer(E2("Esta solicitud ya se resolvió.", "This request has already been resolved."));
    await c.query(`update queue_items set status = 'decided', decision = 'resuelta', reason = $2, decided_by = $3, decided_at = now() where id = $1::bigint`, [id, m, s.id]);
    await auditar(c, { actor: s.id, action: "soporte.reponer", targetKind: "business", targetId: q.business_id ?? "", city: q.city_id, before: { solicitud: (h.rows[0] as { number: string }).number, estado: "abierta" }, after: { estado: "resuelta", repuesto: v || g ? x.nuevo : `#${x.nuevo}` }, reason: m });
    if (v) return { ok: true as const, mensaje: E2(`Resuelta: la visita ${x.nuevo} la repone sin costo. El cliente ya sabe la fecha.`, `Resolved: visit ${x.nuevo} makes it up at no cost. The customer has the date.`), num: q.num, nuevo: x.nuevo, ayuda: q.subject_id, visita: v };
    if (g) return { ok: true as const, mensaje: E2(`Resuelta: la visita sin cargo es la ${x.nuevo}. El cliente ya sabe la fecha.`, `Resolved: the free visit is ${x.nuevo}. The customer has the date.`), num: q.num, nuevo: x.nuevo, ayuda: q.subject_id, garantia: g };
    return { ok: true as const, mensaje: E2(`Resuelta: pedido #${x.nuevo} de $0, ya aceptado por el negocio. El cliente lo sabe.`, `Resolved: order #${x.nuevo} for $0, already accepted by the business. The customer knows.`), num: q.num, nuevo: x.nuevo, ayuda: q.subject_id };
  })).catch((e: unknown) => {
    if (e instanceof NoReponer) return no(e.message);
    // 5 dic (9w-12d) · el «no» que reponerEn lanza después de escribir (NoReponerTarde): tx ya lo deshizo.
    if (e instanceof Error && e.name === "NoReponerTarde" && "msg" in e) { const b = (e as Error & { msg: { es: string; en: string } }).msg; return no(E2(b.es, b.en)); }
    throw e;
  });
  if (!r.ok || !("nuevo" in r)) return r;
  if ("visita" in r && r.visita) {
    await (await import("@/lib/ayuda-cita")).avisarAyudaCita(r.num, "help_done").catch(() => undefined);
    await (await import("@/lib/planes")).avisarReposicion(r.num, r.visita, "otro").catch(() => undefined);
    const { diaLargo } = await import("@/lib/planes"), dia = diaLargo(r.visita.dia!);
    await avisarDecisionAlNegocio(id, r.ayuda, { decision: { es: `pusimos otra visita del plan sin costo, la ${r.nuevo}, el ${dia.es}`, en: `we set another plan visit at no cost, ${r.nuevo}, on ${dia.en}` } }).catch(() => undefined);
    return { ok: true, mensaje: r.mensaje };
  }
  if ("garantia" in r && r.garantia) {
    await (await import("@/lib/ayuda-cita")).avisarAyudaCita(r.num, "help_done").catch(() => undefined);
    if (r.garantia.nueva) await (await import("@/lib/garantia-plan")).avisarGarantia(r.nuevo).catch(() => undefined);
    const dia = (await import("@/lib/planes")).diaLargo(r.garantia.dia!);
    await avisarDecisionAlNegocio(id, r.ayuda, { decision: { es: `pusimos una visita sin cargo, la ${r.nuevo}, el ${dia.es}`, en: `we set a free visit, ${r.nuevo}, on ${dia.en}` } }).catch(() => undefined);
    return { ok: true, mensaje: r.mensaje };
  }
  const { avisarAyuda, avisarRepuesto } = await import("@/lib/ayuda");
  await avisarAyuda(r.num, "help_done").catch(() => undefined);
  await avisarRepuesto(r.nuevo).catch(() => undefined);
  await avisarDecisionAlNegocio(id, r.ayuda, { decision: { es: `repusimos el pedido con el pedido #${r.nuevo} de $0, ya aceptado`, en: `we replaced it with order #${r.nuevo} for $0, already accepted` } }).catch(() => undefined);
  return { ok: true, mensaje: r.mensaje };
}

export async function decidirRep(id: string, accion: "mantener" | "ocultar", motivo: string, sancion?: string | null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const sk = accion === "ocultar" && sancion ? (SANC_CONTENIDO as readonly string[]).includes(sancion) ? sancion as typeof SANC_CONTENIDO[number] : null : null;
  if (sancion && !sk) return no(E2("Esa sanción no existe.", "That sanction does not exist."));
  let sid: string | null = null, autor: string | null = null;
  // 30 nov (0258) · el texto de aplicarSancion, en su idioma
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "rep") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    // 30 nov (0260) · Moderar lo suyo: su persona (quien lo escribió o lo subió, o la conversación es suya: caso_partes). Guardián equipoNoActuaSobreSuNegocio.
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);
    const rv = (await c.query<{ id: string; user_id: string; business_id: string; status: string; estado: string | null; city_id: string }>(
      `select id::text, user_id::text, business_id, status, review_state as estado, city_id from reviews where id = $1::bigint for update`, [q.subject_id])).rows[0];
    if (!rv) return E2("Esa reseña ya no existe.", "That review no longer exists.");
    if (accion === "ocultar") {
      if (rv.status === "visible") await c.query(`update reviews set status = 'hidden', hidden_reason = $2, hidden_by = $3, hidden_at = now() where id = $1::bigint`, [rv.id, m, s.id]);
      else await (await import("@/lib/derechos-retencion")).otraCausa(c, "review", rv.id, m);
      await c.query(`select reviews_stats($1)`, [rv.business_id]);
      if (sk) {
        const { SANCIONES } = await import("@/lib/sanciones");
        const yaStaff = (await c.query(`select 1 from staff_members where user_id = $1 and status = 'active'`, [rv.user_id])).rowCount;
        if (yaStaff) return E2("El autor es del equipo de To’Latino: sanciónalo desde Sistema › Equipo.", "The author is on the To’Latino team: sanction them from System › Team.");
        // 5d · La sanción con su referencia (la reseña); el aviso con «Apelar» sale después de guardar.
        sid = await (await import("@/lib/apelaciones")).aplicarSancion(c, { userId: rv.user_id, ciudad: rv.city_id, kind: sk, motivo: m, staffId: s.id, ref: ["review", rv.id], E2 });
        autor = rv.user_id;
        await auditar(c, { actor: s.id, action: "usuario.sancionar", targetKind: "user", targetId: rv.user_id, city: rv.city_id, before: null, after: { sancion: SANCIONES[sk].es, por: "reseña" }, reason: m });
      }
    } else if (rv.estado === "disp") {
      await c.query(`update reviews set review_state = 'kept', review_state_at = now() where id = $1::bigint`, [rv.id]);
    }
    await c.query(`update content_reports set status = $2, decided_by = $3, decided_at = now() where target_kind = 'review' and target_id = $1 and status = 'open'`, [rv.id, accion === "ocultar" ? "actioned" : "dismissed", s.id]);
    await cerrar(c, q, s, accion, m);
    await auditar(c, { actor: s.id, action: accion === "ocultar" ? "resena.ocultar" : "resena.mantener", targetKind: "review", targetId: rv.id, city: rv.city_id, before: { resena: "reportada" }, after: { resena: accion === "ocultar" ? "oculta" : "se queda", negocio: rv.business_id }, reason: m });
    return "ok";
  }).catch(async (e) => (await import("@/lib/apelaciones")).textoSiNoAplica(e)); // 29 nov · La sanción a una cuenta fusionada: el texto claro y nada a medias.
  if (r !== "ok") return no(r);
  listo();
  if (sid && autor && sk) await (await import("@/lib/apelaciones")).avisarSancion(autor, sid, sk, m);
  return { ok: true, mensaje: accion === "ocultar" ? (sk ? E2("Oculta y sanción aplicada. El autor ve el motivo.", "Hidden and penalty applied. The author sees the reason.") : E2("Oculta. El autor ve el motivo.", "Hidden. The author sees the reason.")) : E2("Se queda. Quedó en la auditoría.", "It stays. It's in the audit log.") };
}

/* Mensajes reportados: ocultar un mensaje (avisa a quien lo escribió) y cerrar el caso (Todo bien / Resuelto). El hilo
   solo se toca con el caso abierto. Nada se borra. */
export async function chatOcultarMensaje(id: string, mensaje: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const rv = await exigirCola(s, id); if (rv) return { ok: false, mensaje: E2(rv.es, rv.en), abrir: rv.abrir }; // Seguridad · S-99 · reservado: con el caso abierto
  // 30 nov (0260) · los mensajes de lo suyo, en su idioma
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await txAcceso({ equipo: s.id }, async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "chat") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    // 30 nov (0260) · Moderar lo suyo: su persona (quien lo escribió o lo subió, o la conversación es suya: caso_partes). Guardián equipoNoActuaSobreSuNegocio.
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);
    if (q.subject_kind === "dm_thread") {
      // 5c · Mensaje entre vecinos: solo con el caso y un reporte abiertos (lib/admin-dm.ts).
      const d = await (await import("@/lib/admin-dm")).ocultarDm(c, q.subject_id, mensaje, m, s.id);
      if (!d) return E2("Ese mensaje no está en esta conversación o ya está oculto.", "That message is not in this conversation or is already hidden.");
      await auditar(c, { actor: s.id, action: "mensaje.vecino.ocultar", targetKind: "dm_message", targetId: d.id, city: q.city_id, before: { mensaje: "visible" }, after: { mensaje: "oculto" }, reason: m });
      return { id: d.id, autor: d.autor, de: "vecino" };
    }
    const x = (await c.query<{ id: string; autor: string | null; de: string }>(
      `update chat_messages set hidden_at = now(), hidden_reason = $3, hidden_by = $4 where id = $1::bigint and thread_id = $2::bigint and hidden_at is null
       returning id::text, sender_user_id::text as autor, sender as de`, [String(mensaje ?? "0").replace(/\D/g, "") || "0", q.subject_id, m, s.id])).rows[0];
    if (!x) return E2("Ese mensaje no está en esta conversación o ya está oculto.", "That message is not in this conversation or is already hidden.");
    await auditar(c, { actor: s.id, action: "mensaje.ocultar", targetKind: "chat_message", targetId: x.id, city: q.city_id, before: { mensaje: "visible" }, after: { mensaje: "oculto", hilo: q.subject_id }, reason: m });
    return x;
  });
  if (typeof r === "string") return no(r);
  if (r.autor && r.de === "vecino") {
    // 5d · Mensaje entre vecinos oculto: aviso con el motivo y «Apelar» (guardián ocultarAvisaYApela).
    const { avisarOculto } = await import("@/lib/apelaciones");
    await avisarOculto(r.autor, "dm_message", r.id, m);
  } else if (r.autor && (r.de === "user" || r.de === "business")) {
    const { avisar } = await import("@/lib/avisos");
    await avisar(r.autor, "mod_hide", { tipo: { es: "mensaje", en: "message" }, motivo: m }, { href: r.de === "user" ? "/cuenta/mensajes" : undefined }).catch(() => undefined);
  }
  listo();
  return { ok: true, mensaje: E2("Mensaje oculto. Quien lo escribió ve el motivo.", "Message hidden. Its author sees the reason.") };
}
export async function decidirChat(id: string, accion: "mantener" | "resuelto", motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const rv = await exigirCola(s, id); if (rv) return { ok: false, mensaje: E2(rv.es, rv.en), abrir: rv.abrir }; // Seguridad · S-99 · reservado: con el caso abierto
  // 30 nov (0260) · los mensajes de lo suyo, en su idioma
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const { hechosDeConversacion, huboAlgo, huboMedidas } = await import("@/lib/reporte-resultado");
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "chat") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    // 30 nov (0260) · Moderar lo suyo: su persona (quien lo escribió o lo subió, o la conversación es suya: caso_partes). Guardián equipoNoActuaSobreSuNegocio.
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);
    // 23 dic (COM-10) · Lo que de verdad se hizo se lee ANTES de cerrar (los mensajes entre vecinos solo se leen con el reporte abierto).
    const vecinos = q.subject_kind === "dm_thread", hechos = await hechosDeConversacion(c, s.id, { id: q.id, vecinos, hilo: q.subject_id }, k);
    const rep = (await c.query<Reporto>(
      `with y as (update content_reports set status = $2, decided_by = $3, decided_at = now() where target_kind = $4 and target_id = $1 and status = 'open' returning reporter_user_id, by_business, by_system, created_at)
       select cuenta_que_queda(y.reporter_user_id)::text as quien, bool_or(y.by_business) as negocio, extract(epoch from min(y.created_at))::float8 as desde from y where not y.by_system group by 1`,
      [q.subject_id, accion === "resuelto" ? "actioned" : "dismissed", s.id, vecinos ? "dm" : "chat"])).rows;
    await cerrar(c, q, s, accion, m);
    await auditar(c, { actor: s.id, action: accion === "resuelto" ? "chat.resuelto" : "chat.mantener", targetKind: q.subject_kind === "dm_thread" ? "dm_thread" : "chat_thread", targetId: q.subject_id, city: q.city_id, before: { conversacion: "reportada" }, after: { conversacion: accion === "resuelto" ? "resuelta" : "todo bien" }, reason: m });
    return { rep, hechos, vecinos };
  });
  if (typeof r === "string") return no(r);
  // El resultado a quien reportó, sin enlace: «tomamos medidas» solo si las hubo; si no, lo que se decidió. Nunca qué medida ni el motivo. Guardián reporteConResultado.
  const { avisarMuchos } = await import("@/lib/avisos"), con = r.rep.filter((y) => huboMedidas(y, r.hechos, r.vecinos)).map((y) => y.quien), sin = r.rep.filter((y) => !con.includes(y.quien)), fin = sin.filter((y) => accion === "resuelto" || huboAlgo(y, r.hechos, r.vecinos)).map((y) => y.quien);
  await avisarMuchos(con, "rep_rev_ok", { es: {}, en: {} }).catch(() => undefined);
  await avisarMuchos(fin, "rep_rev_fin", { es: {}, en: {} }).catch(() => undefined);
  await avisarMuchos(sin.map((y) => y.quien).filter((y) => !fin.includes(y)), "rep_rev_no", { es: {}, en: {} }).catch(() => undefined);
  listo();
  return { ok: true, mensaje: accion === "resuelto" ? E2("Caso cerrado. La conversación ya no se puede leer desde aquí.", "Case closed. The conversation can no longer be read from here.") : E2("Todo bien. Caso cerrado.", "All good. Case closed.") };
}

/* Disputas con el banco: responder con evidencia (resumen del equipo + lo que tenemos) o aceptar la devolución. Pide
   colas:aprobar y, por tocar dinero, tx:aprobar. El banco decide después (webhook). */
export async function decidirDisputa(id: string, accion: "responder" | "aceptar", texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const rv = await exigirCola(s, id); if (rv) return { ok: false, mensaje: E2(rv.es, rv.en), abrir: rv.abrir }; // Seguridad · S-99 · reservado: con el caso abierto
  if (!s.puede("tx", "aprobar")) return no(E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money."));
  const m = motivoOk(texto);
  if (m.length < 10) return no(accion === "responder" ? E2("Escribe el resumen para el banco (mínimo 10 letras).", "Write the summary for the bank (at least 10 letters).") : E2("Escribe el motivo.", "Write the reason."));
  const q = await tx(async (c) => abrir(c, s, id));
  if (typeof q === "string") return no(q);
  if (q.queue !== "disputa") return no(E2("Ese caso no es de esta cola.", "That case is not in this queue."));
  // 30 nov (0258 · cuarta revisión de Fable, I1) · Una disputa de un cobro de su propia persona (quien pagó o el dueño del pedido; su cuenta, una fusionada o
  // la cuenta en que terminó) la decide otra persona del equipo: «Aceptar» le devolvía el dinero a costa del negocio. «Responder» (o «Aceptar») la disputa de un
  // negocio suyo lo cierra abrir() (0260, guardián equipoNoActuaSobreSuNegocio). Guardián equipoNoActuaSobreSuPersona.
  const dp = (await qAcceso<{ quien: string | null; cliente: string | null }>({ equipo: s.id }, 
    `select p.user_id::text as quien, o.user_id::text as cliente from disputes d left join payments p on p.id = d.payment_id left join operations o on o.id = coalesce(d.operation_id, p.operation_id)
      where d.id = $1::bigint`, [q.subject_id])).rows[0];
  if (await esSuPersona(db(), s.id, dp?.quien, dp?.cliente)) return no(E2("Esa disputa es de un cobro tuyo (de tu cuenta o de una que se juntó con la tuya): la decide otra persona del equipo.", "That dispute is about a charge of yours (from your account or one merged with yours): another team member decides it."));
  // S-72 · Ni la de boletos que vendió cuando el negocio era suyo.
  const vd = (await qAcceso<{ op: string | null }>({ equipo: s.id }, `select coalesce(d.operation_id, p.operation_id)::text as op from disputes d left join payments p on p.id = d.payment_id where d.id = $1::bigint`, [q.subject_id])).rows[0];
  if (await vendioEsosBoletos(db(), s.id, vd?.op)) return no(E2("Son boletos que vendiste cuando el negocio era tuyo: lo decide otra persona del equipo.", "You sold these tickets while the business was yours: another team member decides it."));
  const D = await import("@/lib/disputas");
  // 20 nov · La auditoría entra con el cambio de la disputa, en su transacción (alGuardar): antes se escribía aparte, al cerrar el caso, y se saltaba
  // en silencio si el caso ya no estaba abierto (dinero aceptado para el cliente sin renglón). Cerrar el caso de la cola sigue después.
  // 21 nov (9t) · Si un webhook (u otra persona) la cambió entre la lectura y la escritura, la disputa no se pisa: el renglón dice lo que se mandó a
  // Stripe y el estado que encontró (cambio), y la acción lo dice.
  // 3 dic (quinta revisión de Fable del webhook 0267, m1) · El caso de la cola se cierra con la decisión y el motivo de quien decide en la MISMA transacción
  // que la disputa (con la disputa ya bloqueada por su update): antes se cerraba después, y un evento de Stripe que llegaba en medio (efectosCierreEn de la
  // aceptada) lo cerraba como «sistema» y la decisión y el motivo del equipo no quedaban en el caso. Si la disputa cambió por otro lado, el caso no se toca.
  const audita = async (c: PoolClient, x: { cambio: string | null }) => {
    await auditar(c, { actor: s.id, action: accion === "responder" ? "disputa.responder" : "disputa.aceptar", targetKind: "dispute", targetId: q.subject_id, city: q.city_id,
      before: { disputa: "abierta" }, after: x.cambio ? { disputa: accion === "responder" ? "respuesta enviada a Stripe; no se anotó" : "aceptación enviada a Stripe; no se anotó", ya_estaba: x.cambio }
        : { disputa: accion === "responder" ? "respondida con evidencia" : "aceptada · devuelto al cliente" }, reason: m });
    if (x.cambio) return;
    const q2 = await abrir(c, s, id);
    if (typeof q2 !== "string") await cerrar(c, q2, s, accion, m);
  };
  const r = accion === "responder" ? await D.responderDisputa(q.subject_id, s.id, m, audita) : await D.aceptarDisputa(q.subject_id, audita);
  if (!r.ok) return no(r.msg);
  listo();
  return { ok: true, mensaje: accion === "responder" ? E2("Respondida. El banco decide; te avisamos el resultado y al negocio también.", "Answered. The bank decides; we will tell you the result, and the business too.") : E2("Aceptada: el dinero vuelve al cliente.", "Accepted: the money goes back to the customer.") };
}

/* 24 dic (KG + JP, pieza 6a; dinero) · Un mes de un plan en revisión: se dio, no se dio o pasa al mes que viene (lib/plan-cola.ts). Los permisos de «Disputas con el banco»: colas:aprobar y,
   por tocar dinero, tx:aprobar. visto: lo que la pantalla dijo que iba a pasar; si ya es otra cosa, no se decide. El mes, su dinero, el caso y la auditoría van en la misma transacción.
   Guardián planUnMesUnPago; equipoNoActuaSobreSuPersona y equipoNoActuaSobreSuNegocio (abrir). */
const PLAN_MES: Record<string, [string, string]> = { dio: ["plan.mes_dio", "la visita se dio"], no_dio: ["plan.mes_no_dio", "la visita no se dio"], mes: ["plan.mes_pasa", "lo pagado pasa al mes que viene"] };
export async function decidirPlanMes(id: string, que: "dio" | "no_dio" | "mes", texto: string, visto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  if (!s.puede("tx", "aprobar")) return no(E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money."));
  const m = motivoOk(texto);
  if (m.length < 4) return no(E2("Escribe el motivo.", "Write the reason."));
  if (!Object.hasOwn(PLAN_MES, que) || typeof visto !== "string") return no(E2("Actualiza la pantalla.", "Refresh the screen."));
  const PC = await import("@/lib/plan-cola"), cobros = await import("@/lib/cobros");
  const vio = await tx(async (c) => { // sin candados todavía: de qué mes es y si es de su cola, de su ciudad y no suyo
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return E2(PC.ES_SUYO.es, PC.ES_SUYO.en);
    return q;
  });
  if (typeof vio === "string") return no(vio);
  if (vio.queue !== "plan" || vio.subject_kind !== "plan_month") return no(E2("Ese caso no es de esta cola.", "That case is not in this queue."));
  let d: Awaited<ReturnType<typeof PC.decidirMes>>;
  try {
    d = await tx(async (c) => {
      await ponerAcceso(c, { equipo: s.id });
      let q: Fila | null = null;
      const r = await PC.decidirMes(c, { fila: vio.subject_id, que, visto, quien: s.id }, async () => {
        const x = await abrir(c, s, id);
        if (typeof x === "string") throw new PC.NoSeDecide({ es: x, en: x });
        q = x;
      }, (y) => cobros.anotarDevolucionPago(c, { ...y, por: "admin", actorId: s.id, nadieMira: true, sinVisita: true }), m);
      if ("no" in r) return r;
      await cerrar(c, q!, s, que, m);
      await auditar(c, { actor: s.id, action: PLAN_MES[que]![0], targetKind: "plan", targetId: r.m.numero, city: vio.city_id, before: { mes: r.m.mes.slice(0, 7), estado: r.m.estado, motivo: r.m.motivo },
        after: { decision: PLAN_MES[que]![1], dinero: `${r.efecto} ${dolares(r.cents)}`, ...(r.a ? { pasa_a: r.a.slice(0, 7) } : {}) }, reason: m });
      return r;
    });
  } catch (e) {
    if (e instanceof PC.NoSeDecide) return no(E2(e.msg.es, e.msg.en));
    throw e;
  }
  if ("no" in d) return no(E2(d.no.es, d.no.en));
  const r = await PC.trasDecidir(d);
  listo();
  return { ok: true, mensaje: E2(r.es, r.en) };
}

/* 4ne · Noche (Mesas no respetadas / Sin identificación): pausar mesas y lista del local o cerrar como revisado. */
export async function decidirNoche(id: string, pausar: boolean, texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = motivoOk(texto);
  if (m.length < 4) return no(E2("Escribe el motivo.", "Write the reason."));
  let dentro = null as Dentro | null;
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if ((q.queue !== "mesa" && q.queue !== "noid" && q.queue !== "grupo" && q.queue !== "plantones" && q.queue !== "fcancela") || !q.business_id) return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    // 4eg · «Grupos que no abrieron» pausa las inscripciones (svc); Noche pausa mesas y lista (rsv).
    // 4ie · «Plantones» pausa las visitas y pruebas de manejo (svc).
    const mod = q.queue === "grupo" || q.queue === "plantones" || q.queue === "fcancela" ? "svc" : "rsv";
    if (pausar) {
      // Con una revisión de «Posible estafa» encima, esta queda anotada debajo (lib/pausas.ts).
      const g = await mirandoEn(c, q.business_id, async () => { if ((await (await import("@/lib/pausas")).moduloDebajo(c, q.business_id!, mod, m, s.id, true)) === "no") await c.query(`update businesses set modules_off = modules_off || jsonb_build_object($4::text, jsonb_build_object('reason', $2::text, 'at', now(), 'by', $3::text)), updated_at = now() where id = $1 and not (modules_off ? $4::text)`, [q.business_id, m, s.id, mod]); });
      dentro = { id: q.business_id, L: g.dentro };
      await auditar(c, { actor: s.id, action: "negocio.modulo.pausar", targetKind: "business", targetId: q.business_id, city: q.city_id, before: { modulo: q.queue === "grupo" ? "Inscripciones" : q.queue === "plantones" ? "Visitas" : q.queue === "fcancela" ? "Pedir fecha" : "Mesas y lista", estado: "activo" }, after: { estado: "pausado", cola: q.queue === "mesa" ? "Mesas no respetadas" : q.queue === "plantones" ? "Plantones" : q.queue === "fcancela" ? "Fiestas canceladas" : q.queue === "grupo" ? "Grupos que no abrieron" : "Sin identificación" }, reason: m });
    }
    await cerrar(c, q, s, pausar ? "pausar" : "revisado", m);
    await auditar(c, { actor: s.id, action: pausar ? "noche.cola_pausar" : "noche.cola_revisado", targetKind: "case", targetId: q.id, city: q.city_id, before: { caso: "abierto" }, after: { caso: pausar ? (q.queue === "fcancela" ? "pedir fecha en pausa" : "mesas y lista en pausa") : "revisado, sin cambios" }, reason: m });
    return `ok:${mod}`;
  });
  if (!r.startsWith("ok:")) return no(r);
  await avisarDentro(dentro);
  const mod = r.slice(3);
  listo();
  return { ok: true, mensaje: pausar ? (mod === "svc" ? E2("En pausa. El dueño ve el motivo en su panel.", "Paused. The owner sees the reason in their dashboard.") : E2("Mesas y lista en pausa. El dueño ve el motivo en su panel.", "Tables and waitlist paused. The owner sees the reason in their dashboard.")) : E2("Caso cerrado como revisado.", "Case closed as reviewed.") };
}

/* Una renta por decidir (4f-2; Seguridad · S-86): UN asunto a la vez, de $0 a lo pedido: el daño, los días tarde, la diferencia entre los dos días, la que no se ha devuelto (qué día volvió, o
   que no volvió) o la que perdió su retención. El caso se cierra cuando no queda ninguno. Pide decidir sobre dinero (tx:aprobar), su ciudad y que no sea suya. */
export async function decidirRenta(id: string, d: { asunto: import("@/lib/rentas").AsuntoRenta; monto?: string; dia?: string | null; visto?: string }, texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const rv = await exigirCola(s, id); if (rv) return { ok: false, mensaje: E2(rv.es, rv.en), abrir: rv.abrir }; // Seguridad · S-99 · reservado: con el caso abierto
  if (!s.puede("tx", "aprobar")) return no(E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money."));
  const m = motivoOk(texto);
  if (m.length < 4) return no(E2("Escribe el motivo.", "Write the reason."));
  const q = await tx(async (c) => abrir(c, s, id));
  if (typeof q === "string") return no(q);
  if (q.queue !== "renta") return no(E2("Ese caso no es de esta cola.", "That case is not in this queue."));
  const R = await import("@/lib/rentas"), num = await R.numeroDeRenta(q.subject_id);
  if (!num) return no(E2("Esa renta no existe.", "That rental does not exist."));
  // 30 nov (0258 · cuarta revisión de Fable, I2) · El daño de una renta de su propia persona (quien rentó o el dueño del pedido) lo decide otra persona del
  // equipo: «No descontar» le liberaba su propio depósito. resolverDano lo vuelve a mirar antes del update. Guardián equipoNoActuaSobreSuPersona.
  const x = (await db().query<{ uid: string; cliente: string | null }>(
    `select r.user_id::text as uid, o.user_id::text as cliente from rentals r join operations o on o.id = r.operation_id where r.id = $1::bigint`, [q.subject_id])).rows[0];
  if (await esSuPersona(db(), s.id, x?.uid, x?.cliente)) return no(E2("Esa renta es tuya (de tu cuenta o de una que se juntó con la tuya): el daño lo decide otra persona del equipo.", "That rental is yours (from your account or one merged with yours): another team member decides the damage."));
  const asunto = String(d?.asunto ?? ""), n = asunto === "deposito" ? { ok: true as const, v: 0 } : leerDinero(String(d?.monto ?? ""), { min: 0, max: 100_000, cero: true });
  if (!n.ok) return no(E2(n.msg.es, n.msg.en));
  // La decisión, el caso y la auditoría, en la misma transacción: la renta se toma primero y el caso después (el orden de la respuesta del cliente).
  const r = await R.resolverDano(num, { asunto: asunto as import("@/lib/rentas").AsuntoRenta, cents: n.v, dia: d?.dia ?? null, visto: d?.visto ?? null }, s.id, async (c, queda) => {
    const q2 = await abrir(c, s, id);
    if (typeof q2 === "string") return { es: q2, en: q2 };
    if (!queda) await cerrar(c, q2, s, "decidido", m);
    await auditar(c, { actor: s.id, action: asunto === "dano" ? (n.v ? "renta.dano_descontar" : "renta.dano_no") : `renta.${asunto}`, targetKind: "rental", targetId: num, city: q.city_id,
      before: { asunto, estado: "por decidir" }, after: { asunto, cobra: usd(n.v), ...(asunto === "volvio" ? { volvio: d?.dia || "no volvió" } : {}), caso: queda ? "quedan asuntos" : "cerrado" }, reason: m });
    return null;
  });
  if (!r.ok) return no(E2(r.msg.es, r.msg.en));
  listo();
  return { ok: true, mensaje: r.queda ? E2("Decidido. El caso sigue abierto: todavía queda algo por resolver.", "Decided. The case stays open: something is still left to settle.") : E2("Decidido. El caso se cerró y los dos ya lo saben.", "Decided. The case is closed and both of them already know.") };
}

/* 4eg · «Cuidado de niños»: ver los datos del niño exige un rol de Soporte o Admin y escribir el motivo; queda en la auditoría y la
   respuesta solo se muestra en la pantalla (nunca en un registro ni en el caso). */
export async function verNinoCaso(id: string, texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s || !["admin", "soporte"].includes(s.role)) return no(E2("Solo Soporte o Admin ven los datos de un niño.", "Only Support or Admin see a child’s data."));
  const m = motivoOk(texto);
  if (m.length < 10) return no(E2("Escribe para qué necesitas verlos (10 letras o más).", "Write why you need to see them (10 letters or more)."));
  const q = (await (await import("@/lib/db")).db().query<{ op: string; city: string; biz: string | null }>(
    `select h.operation_id::text as op, q.city_id as city, q.business_id as biz from queue_items q join help_requests h on h.id = entero_o_nulo(q.subject_id)
      where q.id = $1::bigint and q.queue = 'cuidado' and q.status = 'open' and (cardinality($2::text[]) = 0 or q.city_id = any($2::text[]))`, [String(id ?? ""), s.cities])).rows[0];
  if (!q) return no(E2("Ese caso ya no está abierto.", "That case is no longer open."));
  // 30 nov (0260) · Ni ver los datos del niño de una queja sobre un negocio suyo (el que cuidaba). Guardián equipoNoActuaSobreSuNegocio.
  if (await esSuNegocio(db(), s.id, q.biz)) return no(E2("Este caso es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "This case is about a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it."));
  const n = await (await import("@/lib/ninos-privado")).leerNino(q.op, { cola: String(id), equipo: s.id, motivo: m }); // anota quién, qué caso y el motivo (Ni-1)
  if (!n) return { ok: true, mensaje: E2(`Los datos de ese niño ya se borraron (${await (await import("@/lib/config")).valor("ninos_purga_dias")} días después de terminar).`, `That child's data was already deleted (${await (await import("@/lib/config")).valor("ninos_purga_dias")} days after it ended).`) };
  return { ok: true, mensaje: `${n.nombre} · ${n.edad != null ? `${n.edad} años` : n.grado ?? n.rango ?? "—"}${n.escuela ? ` · escuela: ${n.escuela}` : ""}${n.nota ? ` · nota: «${n.nota}»` : ""}` };
}


/* 4if · «Posible estafa» (Iglesias, Bienes Raíces, Autos). Sancionar: lo pausado se queda fuera con el motivo de To'Latino y queda una
   advertencia al negocio. Sin acción: lo pausado vuelve a verse. En los dos, la solicitud se resuelve con tu mensaje (lo ve la persona) y al
   negocio le llega el aviso. AQUÍ NUNCA SE DEVUELVE DINERO: no pasó por la app (guardián sinDineroEnAyuda). */
export async function decidirEstafa(id: string, accion: "sancion" | "sin_accion", texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const rv = await exigirCola(s, id); if (rv) return { ok: false, mensaje: E2(rv.es, rv.en), abrir: rv.abrir }; // Seguridad · S-99 · reservado: con el caso abierto
  const m = motivoOk(texto);
  if (m.length < 8) return no(E2("Escribe lo que encontraste (lo ve la persona).", "Write what you found (the person sees it)."));
  if (accion !== "sancion" && accion !== "sin_accion") return no(E2("Elige qué decides.", "Pick what you decide."));
  const E = await import("@/lib/ayuda-estafa");
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "estafa") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    const h = (await c.query<{ id: string; number: string; status: string; uid: string }>(`select id::text, number, status, user_id::text as uid from help_requests where id = $1::bigint for update`, [q.subject_id])).rows[0];
    if (!h || h.status === "resolved") return E2("Esta solicitud ya se resolvió.", "This request has already been resolved.");
    // 30 nov (0258 · segunda revisión de Fable) · Su propia ayuda tampoco se decide aquí (sancionar al negocio o «sin acción»). Guardián equipoNoActuaSobreSuPersona.
    if (await esSuPersona(c, s.id, h.uid)) return E2("Esta ayuda es tuya (de tu cuenta o de una que se juntó con la tuya): la resuelve otra persona del equipo.", "This help request is yours (from your account or one merged with yours): another team member resolves it.");
    const item = accion === "sancion" ? await E.sancionarPorAyuda(c, h.id, s.id, m) : volvioDe(await E.reanudarPausa(c, h.id, s.id, m));
    await c.query(`update help_requests set status = 'resolved', resolution = $2, resolved_at = now(), resolved_by = $3, closed_by = 'admin', updated_at = now() where id = $1::bigint`, [h.id, m, s.id]);
    await cerrar(c, q, s, accion === "sancion" ? "sancion" : "sin_accion", m);
    await auditar(c, { actor: s.id, action: accion === "sancion" ? "estafa.sancionar" : "estafa.sin_accion", targetKind: "business", targetId: q.business_id ?? "", city: q.city_id, before: { solicitud: h.number, caso: "abierto" }, after: { caso: accion === "sancion" ? "sanción: advertencia y anuncio retirado" : "sin acción", anuncio: item ?? "—", ...(accion === "sancion" && item ? { causa: "seguridad" } : {}) }, reason: m });
    return `ok|${h.number}|${q.business_id ?? ""}|${item ?? ""}`;
  });
  if (!r.startsWith("ok|")) return no(r);
  const [, hnum, biz, item] = r.split("|");
  const { db } = await import("@/lib/db");
  const o = (await db().query<{ num: string }>(`select o.number as num from help_requests h join operations o on o.id = h.operation_id where h.number = $1`, [hnum])).rows[0];
  if (o) await (await import("@/lib/ayuda-cita")).avisarAyudaCita(o.num, "help_done");
  // S-46 · Iglesias: el aviso de lo que se canceló; si se corta aquí, lo termina el barrido.
  if (biz && accion === "sancion") await (await import("@/lib/inscripciones")).terminarInscSeguridad(biz).catch((e) => console.error("[colas] insc seguridad", String((e as Error)?.message ?? e).slice(0, 200)));
  if (biz) {
    const { avisarNegocio } = await import("@/lib/avisos");
    if (accion === "sancion") await avisarNegocio(biz, "biz_help_sancion", { item: item ? `«${item}»` : { es: "Tu anuncio", en: "Your listing" } }, { ref: ["business", biz] });
    else if (item) await avisarNegocio(biz, "biz_help_reanuda", { item: `«${item}»` }, { ref: ["business", biz] });
  }
  listo();
  return { ok: true, mensaje: accion === "sancion" ? E2("Sancionado: el anuncio queda fuera y el negocio tiene una advertencia. La persona ve tu respuesta.", "Penalized: the listing is taken down and the business gets a warning. The person sees your reply.") : item ? E2("Sin acción: el anuncio se ve otra vez. La persona ve tu respuesta.", "No action: the listing shows again. The person sees your reply.") : E2("Sin acción. La persona ve tu respuesta.", "No action. The person sees your reply.") };
}

const volvioDe = (x: { nombre: string; volvio: boolean } | null) => (x?.volvio ? x.nombre : null);
/* 4if · Pausar o reanudar lo señalado mientras decides (con motivo; queda en la auditoría). */
export async function pausaEstafa(id: string, pausar: boolean, texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const rv = await exigirCola(s, id); if (rv) return { ok: false, mensaje: E2(rv.es, rv.en), abrir: rv.abrir }; // Seguridad · S-99 · reservado: con el caso abierto
  const m = motivoOk(texto);
  if (m.length < 4) return no(E2("Escribe el motivo.", "Write the reason."));
  const E = await import("@/lib/ayuda-estafa");
  let sigue = false, der: string | null = null;
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "estafa") return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    const h = (await c.query<{ id: string; number: string; business_id: string; city_id: string; user_id: string; on: boolean }>(
      `select id::text, number, business_id, city_id, user_id::text, paused_at is not null and unpaused_at is null as on from help_requests where id = $1::bigint for update`, [q.subject_id])).rows[0];
    if (!h) return E2("Esa solicitud ya no existe.", "That request no longer exists.");
    if (await esSuPersona(c, s.id, h.user_id)) return E2("Esta ayuda es tuya (de tu cuenta o de una que se juntó con la tuya): la resuelve otra persona del equipo.", "This help request is yours (from your account or one merged with yours): another team member resolves it.");
    if (h.on === pausar) return pausar ? E2("Ya está en pausa.", "It is already paused.") : E2("No está en pausa.", "It is not paused.");
    const item = pausar ? await E.pausarPorAyuda(c, h, { kind: "staff", id: s.id }) : await E.reanudarPausa(c, h.id, s.id, m);
    if (item == null) return pausar ? E2("No hay nada que pausar.", "There is nothing to pause.") : E2("No está en pausa.", "It is not paused.");
    sigue = typeof item === "object" && !item.volvio;
    // 24 dic · Si lo que lo sigue ocultando es un aviso de derechos de autor, se dice cuál y queda en la auditoría.
    der = typeof item === "object" && item.queda ? /^Aviso de derechos de autor (DA-\d+)$/.exec(item.queda)?.[1] ?? null : null;
    await auditar(c, { actor: s.id, action: pausar ? "estafa.pausar" : "estafa.reanudar", targetKind: "case", targetId: q.id, city: q.city_id, before: { anuncio: pausar ? "visible" : "en pausa" }, after: { anuncio: pausar ? "en pausa" : der ? "oculto por un aviso de derechos de autor" : sigue ? "sigue fuera por otra revisión o pausa" : "visible", ...(der ? { aviso: der } : {}), solicitud: h.number }, reason: m });
    return "ok";
  });
  if (r !== "ok" && !der) return no(r);
  listo();
  if (der) return { ok: true, mensaje: E2(`Quitaste la pausa. Lo sigue ocultando el aviso de derechos de autor ${der}: vuelve cuando ese aviso se levante.`, `You lifted the pause. Copyright notice ${der} still keeps it hidden: it comes back when that notice is lifted.`) };
  return { ok: true, mensaje: pausar ? E2("En pausa mientras decides.", "Paused while you decide.") : sigue ? E2("Tu parte quedó levantada, pero sigue sin verse: hay otra revisión abierta o está en pausa por otra razón.", "Your part was lifted, but it still doesn’t show: another review is open or it is paused for another reason.") : E2("Se ve otra vez; el caso sigue abierto.", "It shows again; the case stays open.") };
}

/* 4ig · «Vivienda justa». Una propiedad para mayores: «Confirmar» la deja como está; «No se confirma» la oculta con el motivo (la misma decisión
   que Negocios 360°, lib/vivienda-cola.ts). Textos frenados: «Revisado, sin acción» cierra el caso; «Advertir» deja una advertencia al negocio
   (sanctions) y le avisa. En los cuatro, el caso se cierra con el motivo y queda en la auditoría; el negocio recibe el aviso salvo en «revisado». */
export async function decidirVivienda(id: string, accion: "confirmar" | "rechazar" | "revisado" | "advertir", texto: string, visto: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  if (!["confirmar", "rechazar", "revisado", "advertir"].includes(accion)) return no(E2("Elige qué decides.", "Pick what you decide."));
  const m = motivoOk(texto) || (accion === "confirmar" ? "La declaración de vivienda para mayores está en orden" : "");
  if (m.length < 4) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "vivienda" || !q.business_id) return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    const esProp = q.subject_kind === "listing";
    if (esProp !== (accion === "confirmar" || accion === "rechazar")) return E2("Esa decisión no es de este caso.", "That decision does not belong to this case.");
    let nombre = "";
    if (esProp) {
      const V = await (await import("@/lib/vivienda-cola")).revisarMayores(c, q.business_id, q.subject_id, accion === "confirmar", m, s.id, visto);
      if (!V.ok) return V.cambio ? E2("La propiedad cambió desde que la abriste. Ábrela otra vez y revisa lo nuevo.", "The property changed since you opened it. Open it again and review what is new.") : V.error;
      nombre = V.nombre;
      await auditar(c, { actor: s.id, action: accion === "confirmar" ? "inm.mayores.confirmar" : "inm.mayores.rechazar", targetKind: "business", targetId: q.business_id, city: q.city_id, before: { propiedad: V.nombre, mayores: "por revisar" }, after: accion === "confirmar" ? { mayores: "confirmada" } : { mayores: "no confirmada", causa: "otra" }, reason: m });
    } else {
      if ((await (await import("@/lib/vivienda-textos")).textosPorRevisar(c, q.business_id)).length) return E2("Faltan textos publicados por decidir en este caso.", "There are published texts left to decide in this case.");
      if (accion === "advertir") await c.query(`insert into sanctions (target_kind, target_id, city_id, kind, reason, by_staff) values ('business', $1, $2, 'adv', $3, $4)`, [q.business_id, q.city_id, `Vivienda justa: ${m}`.slice(0, 500), s.id]);
      await cerrar(c, q, s, accion, m);
      await auditar(c, { actor: s.id, action: accion === "advertir" ? "vivienda.advertir" : "vivienda.revisado", targetKind: "business", targetId: q.business_id, city: q.city_id, before: { caso: "abierto" }, after: { caso: accion === "advertir" ? "advertencia al negocio" : "revisado, sin acción" }, reason: m });
    }
    return `ok|${q.business_id}|${nombre}`;
  });
  if (!r.startsWith("ok|")) return no(r);
  const [, biz, nombre] = r.split("|");
  const mm = m.endsWith(".") ? m : `${m}.`, A = await import("@/lib/avisos"), href = `/panel/${encodeURIComponent(biz!)}/vendes`;
  if (accion === "confirmar" || accion === "rechazar") await A.avisarNegocio(biz!, accion === "confirmar" ? "biz_mayores_ok" : "biz_mayores_no", { item: `«${nombre}»`, motivo: mm }, { href }).catch(() => undefined);
  if (accion === "advertir") await A.avisarNegocio(biz!, "biz_vivienda_aviso", { motivo: mm }, { href }).catch(() => undefined);
  listo();
  return { ok: true, mensaje: accion === "confirmar" ? E2("Confirmada: sale como vivienda para mayores. El dueño recibe el aviso.", "Confirmed: it shows as senior housing. The owner gets the notice.") : accion === "rechazar" ? E2("No confirmada: la propiedad queda oculta con el motivo. El dueño recibe el aviso.", "Not confirmed: the property stays hidden with the reason. The owner gets the notice.")
    : accion === "advertir" ? E2("Advertencia al negocio. Recibe el aviso.", "Warning sent to the business. They get the notice.") : E2("Caso cerrado como revisado.", "Case closed as reviewed.") };
}

/* Br-2 (23 dic) · Un texto ya publicado que el repaso marcó (lib/vivienda-textos.ts): «Se queda» lo da por bueno mientras no cambie; «Quitar» lo saca de la vista con el motivo y avisa al
   negocio. Lo que decía queda en la auditoría. El caso se cierra solo cuando no queda ningún texto ni frenada por mirar. */
export async function decidirTextoVivienda(id: string, textoId: string, vista: string, accion: "queda" | "quitar", texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  if (accion !== "queda" && accion !== "quitar") return no(E2("Elige qué decides.", "Pick what you decide."));
  const m = motivoOk(texto);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const T = await import("@/lib/vivienda-textos");
  let biz = "", que = { es: "", en: "" };
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "vivienda" || q.subject_kind !== "business" || !q.business_id) return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    const d = await T.decidirTexto(c, q.business_id, String(textoId), accion, m, s.id, String(vista));
    if (!d.ok) return E2(d.error.es, d.error.en);
    biz = q.business_id; que = T.FUENTE_L[d.fuente];
    await auditar(c, { actor: s.id, action: accion === "quitar" ? "vivienda.texto.quitar" : "vivienda.texto.queda", targetKind: "business", targetId: biz, city: q.city_id, before: { [que.es]: d.antes.join(" · ").slice(0, 1500) }, after: { texto: accion === "quitar" ? "quitado" : "se queda" }, reason: m });
    if (!d.quedan && !(await c.query(`select 1 from audit_entries where action = 'inm.vivienda_justa.frenada' and target_id = $1 and at > now() - interval '30 days' limit 1`, [biz])).rowCount && !(await (await import("@/lib/vivienda-cola")).quedaPorMirar(c, biz))) await cerrar(c, q, s, "revisado", m);
    return "";
  });
  if (r) return no(r);
  if (accion === "quitar") await (await import("@/lib/visitas-inm")).avisarRetiradas(biz).catch(() => undefined); // S-40 · si era un anuncio con visitas; si falla, lo manda el barrido
  if (accion === "quitar") await avisarNegocio(biz, "biz_vivienda_quitado", { item: que, motivo: m.endsWith(".") ? m : `${m}.` }, { href: `/panel/${encodeURIComponent(biz)}` }).catch(() => undefined);
  listo();
  return { ok: true, mensaje: accion === "quitar" ? E2("Quitado de su página. El negocio recibe el aviso.", "Removed from their page. The business gets the notice.") : E2("Se queda. No vuelve a la cola mientras no cambie.", "It stays. It won't come back to the queue unless it changes.") };
}


/* 23 dic (carril Confianza, pieza 1; 1223) · «Negocios reportados»: un negocio o una propiedad que reportaron los vecinos. «Se queda», «Ocultar» (además de
   colas:aprobar pide neg:retirar; la hacen las acciones de la ficha 360, cambiarEstado y propiedadOcultar) o «Ya no está» (el dueño o el equipo ya lo sacó: el
   servidor lo comprueba). Primero el candado de la cosa, el mismo que toma reportar, y después el caso: nunca al revés. Cierra todos los reportes abiertos y
   avisa el resultado una vez a cada persona; al dueño, solo el motivo de quien decide (nunca quién lo reportó ni su nota). Guardián reporteDeNegocio. */
export async function decidirRepNeg(id: string, accion: "mantener" | "ocultar" | "ya_no", motivo: string, causa: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  if (!["mantener", "ocultar", "ya_no"].includes(accion)) return no(E2("Elige qué decides.", "Pick what you decide."));
  if (accion === "ocultar" && !s.puede("neg", "retirar")) return no(E2("Tu rol no puede ocultar negocios: asígnalo a alguien que sí.", "Your role can’t hide businesses: assign it to someone who can."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  if (!/^\d{1,18}$/.test(String(id))) return no(E2("Ese caso no existe.", "That case does not exist."));
  const k = accion === "ocultar" ? causaOculto(causa) : null;
  if (accion === "ocultar" && !k) return no(FALTA_CAUSA(E2));
  const k0 = k; // dentro, `k` es de quién es el caso
  const { cosaReportada } = await import("@/lib/admin-rep-neg"), { LLAVE_REP } = await import("@/lib/reportar-negocio-comun"), { cambiarEstado, propiedadOcultar } = await import("./acciones-negocios");
  const r = await tx(async (c) => {
    const d = (await c.query<{ k: string; i: string }>(`select subject_kind as k, subject_id as i from queue_items where id = $1::bigint and queue = 'repNeg'`, [id])).rows[0];
    if (!d) return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [LLAVE_REP(d.k, d.i)]);
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "repNeg" || !q.business_id || (q.subject_kind !== "business" && q.subject_kind !== "property")) return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);
    if ((await c.query(`select 1 from content_reports r where r.target_kind = $1 and r.target_id = $2 and r.status = 'open' and r.reporter_user_id = any ((select sus_cuentas(cuenta_que_queda($3::uuid)))::uuid[]) limit 1`, [q.subject_kind, q.subject_id, s.id])).rowCount)
      return E2("Tú también lo reportaste: lo decide otra persona del equipo.", "You reported it too: another team member decides it.");
    const x = await cosaReportada(c, q.subject_kind, q.subject_id, q.business_id, accion !== "ocultar");
    if (x && s.cities.length && !s.cities.includes(x.ciudad)) return E2("Ese negocio ya no es de tus ciudades.", "That business is no longer in your cities.");
    if (accion === "ya_no" && x?.vivo) return E2("Todavía se ve en To’Latino: decide si se queda o se oculta.", "It still shows on To’Latino: decide whether it stays or gets hidden.");
    if (accion !== "ya_no" && !x?.vivo) return E2("Ya no se ve en To’Latino: cierra el caso con «Ya no está».", "It no longer shows on To’Latino: close the case with “It’s gone”.");
    if (accion === "ocultar" && x) {
      // Único sitio que oculta. La acción de la ficha 360 abre SU transacción y bloquea el negocio: por eso aquí no se bloquea antes (se esperarían una a la
      // otra). Si después no se pudiera cerrar el caso, queda abierto y dice que ya no se ve: se cierra con «Ya no está».
      const h = q.subject_kind === "business" ? await cambiarEstado(x.biz, "hidden", m, k0) : await propiedadOcultar(x.biz, q.subject_id, true, m, false, k0);
      if (!h.ok) return h.mensaje;
    }
    const rep = (await c.query<{ quien: string }>(
      `with y as (update content_reports set status = $3, decided_by = $4, decided_at = now() where target_kind = $1 and target_id = $2 and status = 'open' returning reporter_user_id)
       select distinct cuenta_que_queda(y.reporter_user_id)::text as quien from y`, [q.subject_kind, q.subject_id, accion === "ocultar" ? "actioned" : "dismissed", s.id])).rows.map((y) => y.quien);
    await cerrar(c, q, s, accion, m);
    await auditar(c, { actor: s.id, action: accion === "ocultar" ? "reporte.negocio.ocultar" : accion === "ya_no" ? "reporte.negocio.ya_no" : "reporte.negocio.mantener", targetKind: "business", targetId: q.business_id, city: q.city_id,
      before: { reportes: rep.length, ...(q.subject_kind === "property" ? { propiedad: x?.nombre.es ?? q.subject_id } : {}) }, after: { decision: accion === "ocultar" ? "oculto" : accion === "ya_no" ? "ya no estaba" : "se queda" }, reason: m });
    return { rep, biz: q.business_id, kind: q.subject_kind, tid: q.subject_id, nombre: x?.nombre ?? { es: "Lo que reportaste", en: "What you reported" } };
  });
  if (typeof r === "string") return no(r);
  const { avisarMuchos } = await import("@/lib/avisos"), mm = /[.!?]$/.test(m) ? m : `${m}.`;
  await avisarMuchos(r.rep, accion === "ocultar" ? "rep_neg_ok" : accion === "ya_no" ? "rep_neg_ya" : "rep_neg_no", { es: { nombre: r.nombre.es }, en: { nombre: r.nombre.en } }, { ref: [r.kind, r.tid] }).catch(() => undefined);
  if (accion === "ocultar") {
    await avisarNegocio(r.biz, "biz_rep_oculto", { nombre: r.nombre, motivo: mm }, { href: `/panel/${encodeURIComponent(r.biz)}${r.kind === "property" ? "/vendes" : ""}`, ref: ["queue_item", String(id)] }).catch(() => undefined);
    revalidatePath(`/admin/negocios/${r.biz}`);
  }
  listo();
  return { ok: true, mensaje: accion === "ocultar" ? E2("Oculto. El dueño recibe tu motivo y quienes reportaron, el resultado.", "Hidden. The owner gets your reason, and those who reported it get the result.")
    : accion === "ya_no" ? E2("Caso cerrado: ya no estaba. Quienes reportaron reciben el aviso.", "Case closed: it was already gone. Those who reported it are notified.") : E2("Se queda. Quienes reportaron reciben el aviso.", "It stays. Those who reported it are notified.") };
}

/* 24 dic (carril Confianza, pieza 2) · Derechos de autor: decidir el aviso. Completo → se oculta SOLO lo señalado, con las acciones de siempre, y se avisa a quien
   lo publicó y a quien avisó; falta algo o no procede → se le escribe el motivo. En tres pasos: (1) la marca de retención, (2) ocultar (cada acción abre su
   transacción), (3) comprobar en la base que ya nada se ve y cerrar. Si algo falla en medio, el caso sigue abierto y se repite sin daño. */
async function abrirDmca(c: PoolClient, s: Staff, id: string, kind: "dmca_notice" | "dmca_counter", E2: (a: string, b: string) => string): Promise<Fila | string> {
  const q = await abrir(c, s, id);
  if (typeof q === "string") return q;
  if (q.queue !== "dmca" || q.subject_kind !== kind) return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
  const k = await partesDelCaso(c, s.id, q.id);
  if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);
  // Quien avisó tampoco lo decide (su correo es el de alguien del equipo), y todo lo señalado es de sus ciudades.
  const D = await import("@/lib/derechos"), av = kind === "dmca_notice" ? q.subject_id : (await c.query<{ n: string }>(`select notice_id::text as n from dmca_counters where id = $1::bigint`, [q.subject_id])).rows[0]?.n ?? "0";
  if (await D.esQuienAviso(c, s.id, av)) return MIO(E2);
  if (!(await D.deSusCiudades(c, s.cities, av))) return E2("Señala algo de otra ciudad: lo decide alguien con esa ciudad.", "It points to something in another city: someone with that city decides it.");
  return q;
}
export async function decidirDmca(id: string, accion: "aceptar" | "falta" | "no", motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  if (!["aceptar", "falta", "no"].includes(accion)) return no(E2("Elige qué decides.", "Pick what you decide."));
  if (accion === "aceptar" && !(s.puede("neg", "retirar") && s.puede("cont", "retirar"))) return no(E2("Tu rol no puede ocultar: asígnalo a alguien que sí.", "Your role can’t hide things: assign it to someone who can."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  type I = { id: string; kind: string; target_id: string | null; business_id: string | null; status: string; held: boolean; city_id: string };
  const V = await import("@/lib/derechos-vuelta"), D = await import("@/lib/derechos"), { RAZON, candadoCosas } = await import("@/lib/derechos-retencion");
  const leer = async (c: PoolClient) => {
    const q = await abrirDmca(c, s, id, "dmca_notice", E2);
    if (typeof q === "string") return q;
    const n = (await c.query<{ id: string; numero: string; status: string }>(`select id::text, number as numero, status from dmca_notices where id = $1::bigint for update`, [q.subject_id])).rows[0];
    if (!n || n.status !== "received") return E2("Este caso ya se decidió.", "This case has already been decided.");
    const L = (await c.query<I>(`select id::text, kind, target_id, business_id, status, held, city_id from dmca_items where notice_id = $1::bigint order by dmca_items.id for update`, [n.id])).rows;
    if (s.cities.length && L.some((x) => !s.cities.includes(x.city_id))) return E2("Señala algo de otra ciudad: lo decide alguien con esa ciudad.", "It points to something in another city: someone with that city decides it.");
    return { q, n, L };
  };
  if (accion !== "aceptar") {
    const r = await tx(async (c) => {
      const x = await leer(c);
      if (typeof x === "string") return x;
      await c.query(`update dmca_notices set status = $2, decided_by = $3, decided_at = now(), reason = $4, closed_at = now() where id = $1::bigint`, [x.n.id, accion === "falta" ? "incomplete" : "rejected", s.id, m]);
      await V.soltarNoAceptado(c, x.n.id); // con una aceptación a medias, lo que se alcanzó a ocultar vuelve
      await cerrar(c, x.q, s, accion, m);
      await auditar(c, { actor: s.id, action: accion === "falta" ? "derechos.falta" : "derechos.rechazar", targetKind: "dmca_notice", targetId: x.n.id, city: x.q.city_id, before: { aviso: x.n.numero, estado: "recibido" }, after: { estado: accion === "falta" ? "le falta algo" : "no procede" }, reason: m });
      return x.n;
    });
    if (typeof r === "string") return no(r);
    const salio = await D.escribirAlAviso({ equipo: s.id }, r.id, accion === "falta"
      ? { asunto: { es: `A tu aviso ${r.numero} le falta algo`, en: `Your notice ${r.numero} is missing something` }, texto: { es: `${m} Manda un aviso nuevo con eso completo.`, en: `${m} Send a new notice with that completed.` }, cta: { l: { es: "Mandar otro aviso", en: "Send another notice" }, href: "/dmca" }, idem: `dmca:falta:${r.id}` }
      : { asunto: { es: `Tu aviso ${r.numero} no procede`, en: `Your notice ${r.numero} was not accepted` }, texto: { es: m, en: m }, idem: `dmca:no:${r.id}` }).catch(() => false);
    listo();
    return { ok: true, mensaje: salio ? E2("Listo. Le escribimos a quien avisó con tu motivo.", "Done. We wrote to the person who sent the notice with your reason.") : E2("Caso cerrado. No dejó correo: contéstale por carta.", "Case closed. They left no email: answer them by mail.") };
  }
  const uno = await tx(async (c) => {
    const x = await leer(c);
    if (typeof x === "string") return x;
    if (x.L.some((y) => y.kind === "page" && y.status === "reported")) return E2("Un enlace es a la página entera: señala primero qué foto o qué texto es.", "One link is to the whole page: point out first which photo or text it is.");
    if (!x.L.some((y) => y.kind !== "page")) return E2("No hay nada señalado que ocultar.", "There is nothing reported to hide.");
    await candadoCosas(c, x.L); // si a la vez se levanta otro aviso sobre lo mismo, uno espera al otro
    await c.query(`update dmca_items set held = true where notice_id = $1::bigint and status = 'reported' and kind <> 'page'`, [x.n.id]);
    return x;
  });
  if (typeof uno === "string") return no(uno);
  // La causa (S-46) es «otra»: un aviso de derechos de autor no es por seguridad ni por estafa.
  const N = await import("./acciones-negocios"), C = await import("./acciones-comunidad"), razon = RAZON(uno.n.numero);
  for (const x of uno.L) {
    if (x.kind === "page" || !x.target_id || !(await tx((c) => V.seVe(c, x.kind as CosaD, x.target_id!)))) continue; // ya no se ve (su autor lo quitó): queda retenido igual
    const t = x.target_id, b = x.business_id ?? "";
    let h: ResAdm;
    if (x.kind === "com_post") h = await C.pubOcultar(t, true, razon);
    else if (x.kind === "com_comment") h = await C.cmComOcultar(t, true, razon);
    else if (x.kind === "post_comment") h = await N.comentarioOcultar(b, t, true, razon);
    else if (x.kind === "review") h = await N.resenaOcultar(b, t, true, razon);
    else if (x.kind === "post") h = await N.novedadOcultar(b, t, true, razon);
    else if (x.kind === "job") h = await N.vacanteOcultar(b, t, true, razon, "otra");
    else if (x.kind === "event") { const e = await (await import("@/lib/evt-revision")).ocultarEvento(s, t, true, razon, "otra"); h = e.err ? no(e.err) : { ok: true }; }
    else if (x.kind === "item") {
      const cat = (await db().query<{ k: string }>(`select category_id as k from businesses where id = $1`, [b])).rows[0]?.k;
      h = cat === "NEG-INMUEBLE" ? await N.propiedadOcultar(b, t, true, razon, false, "otra") : cat === "NEG-DEALER" ? await N.carroOcultar(b, t, true, razon, false, "otra") : await N.platoOcultar(b, t, true, razon, "otra");
    } else {
      // Una foto de la galería de un negocio, con su acción; las demás (de una publicación, una reseña, un producto…) no tienen una: aquí, con su auditoría.
      const gal = (await db().query<{ o: string }>(`select owner_id as o from media where id = $1::uuid and owner_kind = 'business'`, [t])).rows[0]?.o;
      h = gal ? await N.foto(gal, t, true, razon) : await tx(async (c): Promise<ResAdm> => {
        if (!(await V.quitarFoto(c, t, s.id, razon))) return no(E2("Esa foto no existe.", "That photo does not exist."));
        await auditar(c, { actor: s.id, action: "derechos.foto.quitar", targetKind: "media", targetId: t, city: x.city_id, before: { foto: "visible" }, after: { foto: "quitada" }, reason: razon });
        return { ok: true };
      });
    }
    if (!h.ok) await tx((c) => V.soltarNoAceptado(c, uno.n.id));
    if (!h.ok) return no(E2(`No se pudo ocultar todo: ${h.mensaje} El caso sigue abierto.`, `Not everything could be hidden: ${h.mensaje} The case stays open.`));
  }
  const r = await tx(async (c) => {
    const x = await leer(c);
    if (typeof x === "string") return x;
    await candadoCosas(c, x.L);
    for (const y of x.L) if (y.kind !== "page" && (!y.held || (await V.seVe(c, y.kind as CosaD, y.target_id!)))) return E2("Algo de lo señalado todavía se ve. Inténtalo otra vez.", "Something reported still shows. Try again.");
    await c.query(`update dmca_notices set status = 'accepted', decided_by = $2, decided_at = now(), reason = $3 where id = $1::bigint`, [x.n.id, s.id, m]);
    await c.query(`update dmca_items set status = 'hidden', hidden_at = now() where notice_id = $1::bigint and held and status = 'reported'`, [x.n.id]);
    await cerrar(c, x.q, s, "aceptar", m);
    await D.mirarReincidencia(c, x.n.id);
    await auditar(c, { actor: s.id, action: "derechos.aceptar", targetKind: "dmca_notice", targetId: x.n.id, city: x.q.city_id, before: { aviso: x.n.numero, estado: "recibido" }, after: { estado: "aceptado", ocultas: x.L.filter((y) => y.kind !== "page").length }, reason: m });
    return x.n;
  });
  if (typeof r === "string") { await tx((c) => V.soltarNoAceptado(c, uno.n.id)); return no(r); } // si mientras tanto alguien no lo aceptó, nada queda oculto por él
  await D.avisarDuenos(r.id, "oculto").catch(() => undefined);
  await D.escribirAlAviso({ equipo: s.id }, r.id, { asunto: { es: `Aviso ${r.numero}: lo ocultamos`, en: `Notice ${r.numero}: we hid it` },
    texto: { es: "Revisamos tu aviso y ocultamos lo que señalaste. Quien lo publicó puede contestar; si lo hace, te pasamos su respuesta.", en: "We reviewed your notice and hid what you reported. Whoever posted it can answer; if they do, we will pass their answer on to you." }, idem: `dmca:si:${r.id}` }).catch(() => false);
  listo();
  return { ok: true, mensaje: E2("Oculto solo lo señalado. Avisamos a quien lo publicó y a quien mandó el aviso.", "Only what was reported is hidden. We told whoever posted it and whoever sent the notice.") };
}
/* Un enlace a la página entera: el equipo elige qué foto o qué texto es (una o varias cosas), o que ahí no hay nada. La página nunca se oculta por esto. */
export async function senalarDmca(id: string, itemId: string, elegido: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const D = await import("@/lib/derechos"), E = String(elegido ?? "").split(",").filter(Boolean).slice(0, 20);
  const r = await tx(async (c) => {
    const q = await abrirDmca(c, s, id, "dmca_notice", E2);
    if (typeof q === "string") return q;
    const i = /^\d{1,18}$/.test(String(itemId)) ? (await c.query<{ id: string; negocio: string; path: string; detail: string | null; city: string }>(
      `select id::text, business_id as negocio, path, detail, city_id as city from dmca_items where id = $1::bigint and notice_id = $2::bigint and kind = 'page' and status = 'reported' for update`, [itemId, q.subject_id])).rows[0] : null;
    if (!i) return E2("Eso ya se señaló.", "That was already pointed out.");
    const hay = new Set((await D.deLaPagina(c, i.negocio)).map((x) => x.k));
    if (E.some((x) => !hay.has(x))) return E2("Eso ya no está en la página. Abre el caso otra vez.", "That is no longer on the page. Open the case again.");
    for (const x of E) {
      const [k, t] = x.split(":") as [string, string], d = await D.duenoDe(c, k, t);
      await c.query(`insert into dmca_items (notice_id, city_id, kind, target_id, path, detail, owner_side, user_id, business_id) values ($1::bigint, $2, $3, $4, $5, $6, $7, $8, $9) on conflict do nothing`,
        [q.subject_id, i.city, k, t, i.path, i.detail, d.lado, d.quien, i.negocio]);
    }
    await c.query(`update dmca_items set status = 'kept' where id = $1::bigint`, [i.id]);
    await auditar(c, { actor: s.id, action: "derechos.senalar", targetKind: "dmca_notice", targetId: q.subject_id, city: q.city_id, before: { enlace: i.path }, after: { cosas: E.length }, reason: m });
    return null;
  });
  if (r) return no(r);
  listo();
  return { ok: true, caso: String(id), mensaje: E.length ? E2("Señalado. Ya puedes decidir.", "Pointed out. You can decide now.") : E2("Ese enlace queda sin nada que ocultar.", "That link has nothing to hide.") };
}
/* La respuesta de quien lo publicó: pasarla a quien avisó (ahí corre el plazo), pedirle lo que falta, no aceptarla, anotar una demanda o volver a mostrarlo. */
export async function decidirContra(id: string, accion: "pasar" | "carta" | "falta" | "no" | "demanda" | "mostrar" | "reenviar", motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  if (!["pasar", "carta", "falta", "no", "demanda", "mostrar", "reenviar"].includes(accion)) return no(E2("Elige qué decides.", "Pick what you decide."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const D = await import("@/lib/derechos");
  if (accion === "mostrar") {
    const cid = /^\d{1,18}$/.test(String(id)) ? (await db().query<{ i: string }>(`select subject_id as i from queue_items where id = $1::bigint and queue = 'dmca' and subject_kind = 'dmca_counter'`, [id])).rows[0]?.i : null;
    if (!cid) return no(E2("Ese caso no es de esta cola.", "That case is not in this queue."));
    const v = await D.volverPorContra(cid, s.id, async (c) => { const q = await abrirDmca(c, s, id, "dmca_counter", E2); return typeof q === "string" ? q : null; });
    if (!v.ok) return no(typeof v.msg === "string" ? v.msg : E2(v.msg.es, v.msg.en));
    listo();
    return { ok: true, mensaje: v.n ? E2("Se ve otra vez. Avisamos a los dos.", "It shows again. We told both sides.") : E2("El aviso ya no lo retiene, pero sigue oculto por otra causa.", "The notice no longer holds it, but it stays hidden for another reason.") };
  }
  const NUEVO = { pasar: "sent", carta: "sent", falta: "incomplete", no: "rejected", demanda: "lawsuit", reenviar: "sent" } as const;
  const r = await tx(async (c) => {
    // El orden de candados de volverPorContra y levantarDerechos: primero la respuesta, después el caso.
    if (!/^\d{1,18}$/.test(String(id))) return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    await c.query(`select id from dmca_counters where id = (select entero_o_nulo(subject_id) from queue_items where id = $1::bigint and queue = 'dmca' and subject_kind = 'dmca_counter') for update`, [id]);
    const q = await abrirDmca(c, s, id, "dmca_counter", E2);
    if (typeof q === "string") return q;
    const k = (await c.query<{ id: string; aviso: string; quien: string; status: string }>(`select id::text, notice_id::text as aviso, user_id::text as quien, status from dmca_counters where id = $1::bigint for update`, [q.subject_id])).rows[0];
    if (!k || k.status !== (accion === "demanda" || accion === "reenviar" ? "sent" : "received")) return E2("Esa respuesta ya pasó de ese paso.", "That answer is already past that step.");
    // El nombre y la dirección de quien contesta salen por correo solo a uno confirmado (o de un aviso que el equipo dio de alta); si no, por carta y se anota.
    const sirve = accion === "pasar" || accion === "reenviar" ? await D.correoSirve(c, k.aviso) : "si";
    if (sirve !== "si") return sirve === "no_dejo" ? E2("Quien avisó no dejó correo: mándale la respuesta por carta y toca «La mandé por carta».", "The person who sent the notice left no email: mail them the answer and tap “I sent it by mail”.")
      : E2("El correo de quien avisó está sin confirmar: no le mandamos ahí los datos de otra persona. Mándale la respuesta por carta y toca «La mandé por carta».", "The sender’s email is not confirmed: we don’t send someone else’s details there. Mail them the answer and tap “I sent it by mail”.");
    if (accion === "reenviar") { // solo el correo otra vez: el plazo no se mueve
      const y = (await c.query<{ desde: string; hasta: string; ciudad: string; numero: string }>(`select /* pantalla */ k.from_on::text as desde, k.until_on::text as hasta, k.city_id as ciudad, n.number as numero from dmca_counters k join dmca_notices n on n.id = k.notice_id where k.id = $1::bigint`, [k.id])).rows[0]!;
      await auditar(c, { actor: s.id, action: "derechos.contra.reenviar", targetKind: "dmca_notice", targetId: k.aviso, city: q.city_id, after: { aviso: y.numero }, reason: m });
      return { ...k, ...y };
    }
    const x = (await c.query<{ desde: string | null; hasta: string | null; ciudad: string }>(
      `update dmca_counters set status = $2, reason = $3, decided_by = $4::uuid, decided_at = now(), lawsuit_at = case when $2 = 'lawsuit' then now() end, lawsuit_by = case when $2 = 'lawsuit' then $4::uuid end where id = $1::bigint
       returning from_on::text as desde, until_on::text as hasta, city_id as ciudad`, [k.id, NUEVO[accion], m, s.id])).rows[0]!;
    if (accion === "falta") await c.query(`update dmca_items set counter_id = null where counter_id = $1::bigint and status = 'hidden'`, [k.id]);
    // Pasada: el caso sigue abierto y vuelve a contar desde el día en que se puede volver a mostrar.
    if (accion === "pasar" || accion === "carta") await c.query(`update queue_items set opened_at = ($2::date)::timestamp at time zone coalesce((select timezone from cities where id = $3), 'America/New_York'), assigned_to = null, assigned_at = null where id = $1::bigint`, [q.id, x.desde, x.ciudad]);
    else await cerrar(c, q, s, accion, m);
    if (accion === "no" || accion === "demanda") await D.mirarReincidencia(c, k.aviso); // ya no está pendiente: vuelve a contar
    const n = (await c.query<{ numero: string }>(`select number as numero from dmca_notices where id = $1::bigint`, [k.aviso])).rows[0]!;
    await auditar(c, { actor: s.id, action: `derechos.contra.${accion}`, targetKind: "dmca_notice", targetId: k.aviso, city: q.city_id, before: { aviso: n.numero, ref: { estado: k.status } }, after: { respuesta: NUEVO[accion], ...(x.desde && NUEVO[accion] === "sent" ? { desde: x.desde, hasta: x.hasta } : {}) }, reason: m });
    return { ...k, ...n, ...x };
  });
  if (typeof r === "string") return no(r);
  const dia = (d: string, en: boolean) => new Date(`${d}T12:00:00Z`).toLocaleDateString(en ? "en-US" : "es-US", { day: "numeric", month: "long", timeZone: "UTC" });
  const tpl = { pasar: "dmca_contra_pasada", carta: "dmca_contra_pasada", falta: "dmca_contra_falta", no: "dmca_contra_no", demanda: "dmca_contra_demanda" } as const;
  if (accion !== "reenviar") await avisar(r.quien, tpl[accion], { numero: r.numero, motivo: /[.!?]$/.test(m) ? m : `${m}.`, dia: r.hasta ? { es: dia(r.hasta, false), en: dia(r.hasta, true) } : "" }, { href: `/cuenta/derechos/${r.numero}`, ref: ["dmca_notice", r.aviso], sinSms: true }).catch(() => undefined);
  let salio = true;
  if (accion === "pasar" || accion === "reenviar") {
    const d = await D.datosDe({ equipo: s.id }, "contra", r.id);
    salio = !!d && await D.escribirAlAviso({ equipo: s.id }, r.aviso, { asunto: { es: `Contestaron tu aviso ${r.numero}`, en: `Your notice ${r.numero} was answered` },
      texto: { es: `Quien lo publicó dice, bajo pena de perjurio, que lo quitamos por error. Si no nos avisas de una demanda, vuelve a mostrarse entre el ${dia(r.desde!, false)} y el ${dia(r.hasta!, false)}.`, en: `Whoever posted it says, under penalty of perjury, that it was removed by mistake. Unless you tell us about a lawsuit, it shows again between ${dia(r.desde!, true)} and ${dia(r.hasta!, true)}.` },
      filas: [[{ es: "Nombre", en: "Name" }, d.nombre], [{ es: "Dirección", en: "Address" }, d.direccion]], idem: `dmca:contra:${r.id}${accion === "reenviar" ? `:${new Date().toISOString().slice(0, 16)}` : ""}` }).catch(() => false);
  }
  listo();
  if (accion === "reenviar") return salio ? { ok: true, mensaje: E2("Mandada otra vez. El plazo sigue igual.", "Sent again. The deadline stays the same.") } : no(E2("No se pudo enviar. Inténtalo en unos minutos o mándala por carta.", "It could not be sent. Try again in a few minutes or send it by mail."));
  if (accion === "carta") return { ok: true, mensaje: E2(`Anotado: la mandaste por carta. Puede volver a mostrarse desde el ${dia(r.desde!, !es)}.`, `Recorded: you sent it by mail. It can show again from ${dia(r.desde!, !es)}.`) };
  return { ok: true, mensaje: accion === "pasar" ? (salio ? E2(`Pasada a quien avisó. Puede volver a mostrarse desde el ${dia(r.desde!, !es)}.`, `Passed on to the person who sent the notice. It can show again from ${dia(r.desde!, !es)}.`) : E2("El plazo ya corre, pero el correo no se pudo enviar: toca «Mandarla otra vez».", "The deadline is running, but the email could not be sent: tap “Send it again”."))
    : accion === "demanda" ? E2("Anotada. No vuelve a mostrarse mientras siga.", "Recorded. It won’t show again while it lasts.") : E2("Le avisamos con tu motivo.", "We told them with your reason.") };
}
/* Reincidencia: la cuenta llegó a dmca_reincidencia_n avisos aceptados sin revertir. Cerrar es solo de un Admin; nada se cierra solo. */
export async function decidirReincide(id: string, accion: "cerrar" | "dejar", motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s || s.role !== "admin") return no(E2("Esto lo decide solo un Admin.", "Only an Admin decides this."));
  if (accion !== "cerrar" && accion !== "dejar") return no(E2("Elige qué decides.", "Pick what you decide."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const { aplicarSancion, avisarSancion, textoSiNoAplica } = await import("@/lib/apelaciones");
  let dentro = null as Dentro | null;
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "dmca" || (q.subject_kind !== "user" && q.subject_kind !== "business")) return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    const k = await partesDelCaso(c, s.id, q.id), persona = q.subject_kind === "user";
    if (await esSuPersona(c, s.id, ...k.cuentas)) return MIO(E2);
    const x = (await c.query<{ n: number; tope: number }>(`select derechos_reincidencia($1, $2) as n, cfg_int('dmca_reincidencia_n') as tope`, [persona ? q.subject_id : null, persona ? null : q.subject_id])).rows[0]!;
    if (accion === "cerrar" && x.n < x.tope) return E2("Ya no llega al número de avisos: alguno se revirtió. Déjala abierta.", "It no longer reaches the number of notices: one was reverted. Leave it open.");
    // El negocio se cierra en esta misma transacción: o queda cerrado y el caso decidido, o ninguna de las dos. Con algo en curso no se cierra, y se dice qué.
    if (accion === "cerrar" && !persona) {
      if (await esSuNegocio(c, s.id, q.subject_id)) return MIO(E2);
      await candados(c, q.subject_id);
      if (!(await c.query(`select 1 from businesses where id = $1 and status = 'active' for update`, [q.subject_id])).rowCount) return E2("Ese negocio ya no está activo. Déjalo como está, o restáuralo en Negocios 360° y ciérralo.", "That business is no longer active. Leave it as is, or restore it in Business 360° and close it.");
      const curso = await (await import("@/lib/negocio-cambios")).enCurso(c, q.subject_id);
      if (curso.length) return E2(`Tiene algo en curso (${curso.map((y) => y.es).join(", ")}): espera a que termine o cancélalo antes de cerrar.`, `It has something in progress (${curso.map((y) => y.en).join(", ")}): wait for it to finish or cancel it before closing.`);
      await ponerAcceso(c, { equipo: s.id }); // el estado del negocio mueve la pausa de sus pagos
      const g = await mirandoEn(c, q.subject_id, () => c.query(`update businesses set status = 'closed', status_reason = $2, status_at = now(), status_by = $3, hidden_cause = 'otra', updated_at = now() where id = $1`, [q.subject_id, m, s.id]));
      dentro = { id: q.subject_id, L: g.dentro };
      await auditar(c, { actor: s.id, action: "negocio.cerrar", targetKind: "business", targetId: q.subject_id, city: q.city_id, before: { estado: "visible" }, after: { estado: "cerrado" }, reason: m });
    }
    let sid: string | null = null;
    if (accion === "cerrar" && persona) sid = await aplicarSancion(c, { userId: q.subject_id, ciudad: q.city_id, kind: "ban", clase: "otra", motivo: m, staffId: s.id, ref: ["user", q.subject_id], E2 });
    await cerrar(c, q, s, accion, m);
    await auditar(c, { actor: s.id, action: accion === "cerrar" ? "derechos.reincide.cerrar" : "derechos.reincide.dejar", targetKind: persona ? "user" : "business", targetId: q.subject_id, city: q.city_id, before: { avisos: x.n }, after: { decision: accion === "cerrar" ? "cerrar" : "se queda" }, reason: m });
    return { persona, tid: q.subject_id, sid };
  }).catch(textoSiNoAplica);
  if (typeof r === "string") return no(r);
  await avisarDentro(dentro);
  if (r.sid) await avisarSancion(r.tid, r.sid, "ban", m);
  if (!r.persona && accion === "cerrar") revalidatePath(`/admin/negocios/${r.tid}`);
  listo();
  return { ok: true, mensaje: accion === "cerrar" ? E2("Cerrada. Recibe tu motivo.", "Closed. They get your reason.") : E2("Se queda abierta.", "It stays open.") };
}
/* 1146 (IX) · «Escrito a mano»: dejar salir lo que el negocio escribió, o dejarlo oculto con el motivo. */
export async function decidirMano(id: string, mostrar: boolean, texto: string, visto: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = motivoOk(texto);
  if (m.length < 4) return no(E2("Escribe el motivo.", "Write the reason."));
  let avisa: { negocio: string; nombre: string } | null = null;
  const r = await tx(async (c) => {
    // Primero el artículo y después su caso, como al guardar en el panel (si no, se cruzan los candados).
    if (/^\d{1,18}$/.test(String(id))) await c.query(`select 1 from items where id = (select q.subject_id::bigint from queue_items q where q.id = $1::bigint and q.queue = 'mano' and q.subject_id ~ '^[0-9]{1,18}$') for update`, [id]);
    const q = await abrir(c, s, id);
    if (typeof q === "string") return q;
    if (q.queue !== "mano" || !q.business_id) return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    const EM = await import("@/lib/escrito-a-mano"), V = await import("@/lib/visto-colas"); // S-141 · lo que se decide es lo que se miró
    if (typeof visto !== "string" || (await EM.vistoEscrito(c, q.subject_id, q.business_id)) !== visto) return E2(V.ESCRITO_CAMBIO.es, V.ESCRITO_CAMBIO.en);
    const x = await EM.decidirEscrito(c, { negocio: q.business_id, item: q.subject_id, ok: mostrar === true, motivo: m, staff: s.id });
    await cerrar(c, q, s, mostrar === true ? "mostrar" : "ocultar", m);
    await auditar(c, { actor: s.id, action: mostrar === true ? "escrito.mostrar" : "escrito.no_mostrar", targetKind: "business", targetId: q.business_id, city: q.city_id, before: { articulo: x?.nombre ?? "ya no está", estado: x?.estabaOculto ? "oculto" : "publicado" }, after: { estado: mostrar === true ? "sale" : "oculto" }, reason: m });
    if (x && (mostrar !== true || x.estabaOculto)) avisa = { negocio: q.business_id, nombre: x.nombre }; // lo que ya salía y sigue saliendo no avisa
    return "ok";
  });
  if (r !== "ok") return no(r);
  const av = avisa as { negocio: string; nombre: string } | null;
  if (av) await avisarNegocio(av.negocio, mostrar === true ? "biz_mano_ok" : "biz_mano_no", { item: `«${av.nombre}»`, ...(mostrar === true ? {} : { motivo: /[.!?]$/.test(m) ? m : `${m}.` }) }, { href: `/panel/${encodeURIComponent(av.negocio)}/vendes` }).catch(() => undefined);
  listo();
  return { ok: true, mensaje: mostrar === true ? E2("Listo: ya no está oculto.", "Done: it is no longer hidden.") : E2("Queda oculto con el motivo. El dueño recibe el aviso.", "It stays hidden with the reason. The owner is notified.") };
}

/* 1515 · El reclamo de un negocio por una devolución al momento: quién la paga y qué se le contesta (lib/ayuda-reclamo.ts lo vuelve a exigir todo). */
export async function decidirReclamoDev(id: string, salida: "business" | "tolatino" | "doordash", texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no decide dinero.", "Your role does not decide money."));
  const r = await (await import("@/lib/ayuda-reclamo")).decidirReclamo(s, String(id ?? ""), salida, texto);
  if (!r.ok) return no(E2(r.msg.es, r.msg.en));
  listo();
  const n = usd(r.repone);
  return { ok: true, mensaje: r.repone > 0 ? E2(`Listo: el negocio ya tiene tu respuesta y le vuelven ${n}.`, `Done: the business has your answer and gets ${n} back.`) : E2("Listo: el negocio ya tiene tu respuesta.", "Done: the business has your answer.") };
}

/* 1516 · Contestar un reporte de salud, con el caso abierto con motivo. */
export async function contestarSaludCaso(id: string, texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const rv = await exigirCola(s, id); if (rv) return { ok: false, mensaje: E2(rv.es, rv.en), abrir: rv.abrir };
  const r = await (await import("@/lib/salud-pedido")).contestarSalud(s, String(id ?? ""), texto);
  if (!r.ok) return no(E2(r.msg.es, r.msg.en));
  listo();
  return { ok: true, mensaje: E2("Listo: la persona ya tiene tu respuesta.", "Done: the person has your answer.") };
}
