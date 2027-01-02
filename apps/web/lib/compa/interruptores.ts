import "server-only";
import { qAcceso, txAcceso } from "../acceso-db";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "../admin";
import { db, tx } from "../db";
import { MSJ_DE_ANTES } from "../de-quien-sql";
import { ENTORNO } from "../entorno";
import type { Canal, Uso } from "./modelo";
import { esSuNegocio } from "../su-persona";
import { idioma } from "../idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";

/* 7c · Los interruptores de El Compa (fase7-compa.md §3 «Tope e interruptores»; MD L1706; guardián compaInterruptores). ÚNICO lugar que los
   lee o los cambia:
   - Por nivel (global): feature_flags compa.use.neighbor · owner · auto_reply · copilot.
   - Por canal (global): feature_flags compa.channel.app · whatsapp · sms (la web cuenta como app).
   - Por ciudad o por negocio: compa_pauses (todo El Compa o un nivel), con motivo; se levanta, no se borra.
   Apagado = el camino de siempre (la Ayuda abre el formulario, Soporte dice «Escríbenos», el panel avisa, no hay respuestas automáticas, el
   copiloto no sale). Se lee de la base en cada turno (sin caché): un apagado vale para el mensaje siguiente.
   CANDADO: en producción El Compa no se enciende antes de la fase 9 (regla 2): sin TOLATINO_COMPA=encendido, todo responde «apagado». */
export const NIVELES: Uso[] = ["neighbor", "owner", "auto_reply", "copilot"];
export const CANALES = ["app", "whatsapp", "sms"] as const;
export type CanalFlag = (typeof CANALES)[number];
export const flagUso = (u: Uso) => `compa.use.${u}`;
export const flagCanal = (c: Canal) => `compa.channel.${c === "web" ? "app" : c}`;
export const candadoProduccion = () => ENTORNO === "produccion" && process.env.TOLATINO_COMPA !== "encendido";

/* 23 y 24 dic · Los mensajes entre un negocio y su cliente donde El Compa NO entra, en un solo lugar. No es un interruptor: nadie lo enciende, ni el
   negocio ni el equipo, y vale aunque el negocio tuviera las respuestas encendidas (no se toca su fila). Guardián compaFueraDeSalud.
   - SIN_COMPA_EN_MENSAJES: Doctores y Medicina (la categoría) y los abogados y la ayuda con documentos de inmigración (subcategorías: basta con que
     CUALQUIERA de las del negocio esté; y uno de Profesionales que todavía no dice a qué se dedica cuenta como ellos). Ni contesta solo ni redacta un borrador: ese texto no va al proveedor de IA.
   - «reservado» y «chat»: donde la base dice que El Compa no puede leer. Lo decide el SERVICIO (1261): si lo delicado es la categoría o la especialidad principal, no entra en ningún
     mensaje del negocio («reservado»); si es una secundaria, solo entra en las conversaciones que se sabe que nacen de otro servicio y no pasaron a tratar de ese («chat» = en esta no;
     queda anotado en el hilo y no se vuelve a encender). Igual que los anteriores: ni contesta, ni borrador, ni se guarda nada para él. «reservado» es también la respuesta cuando
     no se sabe (la base falla, el negocio no aparece, o no se dice de qué conversación se habla: WhatsApp y SMS).
   - COMPA_SOLO_BORRADOR: el resto de Profesionales. No contesta solo por ningún canal; sí propone un borrador que manda una persona.
   El asistente del panel (que no lee esos mensajes) sigue en todos. */
export const SIN_COMPA_EN_MENSAJES = ["NEG-SALUD", "NEG-PRO-01", "NEG-PRO-02", "NEG-PRO-04", "NEG-PRO-05", "NEG-PRO-06", "NEG-PRO-07", "NEG-PRO-08", "NEG-PRO-09", "NEG-PRO-10", "NEG-PRO-11", "NEG-PRO-12", "NEG-PRO-13"];
export const COMPA_SOLO_BORRADOR = ["NEG-PRO"];
export type CasoMensajes = "salud" | "abogados" | "reservado" | "chat" | "profesionales";
/* De qué se pregunta: una conversación (su id), los ajustes del negocio («ajustes»: ¿entra en alguna?) o nada. Sin decirlo vale lo más reservado: cualquier especialidad delicada frena. */
export type Donde = string | "ajustes" | null;
/* El caso de un negocio, en SQL: `b` es el alias de businesses; `sin` y `solo`, los parámetros con las dos listas de arriba. Tres preguntas: casoSql, sin decir de qué conversación (basta
   una especialidad delicada); casoAjustesSql, ¿entra en alguna?; casoHiloSql, ¿entra en esta? (`hilo`: el parámetro con su id). */
const casoDe = (b: string, sin: string, solo: string, lee: string) =>
  `case when ${b}.category_id = any (${sin}::text[]) then 'salud' when ${b}.subcategory_ids && ${sin}::text[] or (${b}.category_id = any (${solo}::text[]) and cardinality(${b}.subcategory_ids) = 0) then 'abogados' ${lee} when ${b}.category_id = any (${solo}::text[]) then 'profesionales' end`;
export const casoSql = (b: string, sin: string, solo: string) => casoDe(b, sin, solo, `when negocio_compa_lee(${b}.id) is not true then 'reservado'`);
export const casoAjustesSql = (b: string, sin: string, solo: string) => casoDe(b, sin, solo, `when negocio_compa_principal(${b}.id) is not true then 'reservado'`);
export const casoHiloSql = (b: string, sin: string, solo: string, hilo: string) => casoDe(b, sin, solo, `when negocio_compa_principal(${b}.id) is not true then 'reservado' when hilo_compa_lee(${hilo}::bigint, ${b}.id) is not true then 'chat'`);
/* Lo escrito antes de que el negocio cambiara a qué se dedica no se le manda al modelo: pudo escribirse con la protección de arriba (1225). Tampoco lo de antes de saberse de qué servicio
   nace la conversación (compa_origen_at, 1261). `m` es el alias de los mensajes y `neg`, el parámetro con el negocio. */
/* La conversación es siempre $1 (las dos lecturas de lib/compa/conversacion.ts). */
export const DESDE_COMPA_SQL = (m: string, neg: string) => `not ${MSJ_DE_ANTES(m, neg, "$1")} and ${m}.created_at >= coalesce((select b.compa_mensajes_desde from businesses b where b.id = ${neg}), '-infinity') and ${m}.created_at >= compa_hilo_desde(${m}.thread_id)`;
/* ¿Qué frena a El Compa en los mensajes de este negocio? null = nada. `borrador`: lo que se pide es un borrador que manda una persona. `donde`: la conversación, o los ajustes (Donde).
   `c`: la transacción de quien pregunta. */
export async function frenoMensajes(negocio: string, borrador = false, donde: Donde = null, c?: PoolClient): Promise<CasoMensajes | null> {
  // Ante la duda (la base falla o el negocio no aparece), El Compa no entra.
  let caso: CasoMensajes | null = "reservado";
  try {
    const args: unknown[] = [String(negocio ?? ""), SIN_COMPA_EN_MENSAJES, COMPA_SOLO_BORRADOR];
    if (donde !== null && donde !== "ajustes") args.push(/^\d{1,18}$/.test(donde) ? donde : "0");
    const r = (await (c ?? db()).query<{ caso: CasoMensajes | null }>(
      donde === null ? `select ${casoSql("b", "$2", "$3")} as caso from businesses b where b.id = $1`
        : donde === "ajustes" ? `select ${casoAjustesSql("b", "$2", "$3")} as caso from businesses b where b.id = $1`
          : `select ${casoHiloSql("b", "$2", "$3", "$4")} as caso from businesses b where b.id = $1`, args)).rows[0];
    if (r) caso = r.caso;
  } catch { /* se queda en «reservado» */ }
  return borrador && caso === "profesionales" ? null : caso;
}
/* La misma pregunta con la conversación tomada: nadie la cambia de puerta mientras se guarda la respuesta. Las operaciones de la persona se miran en el momento (hilo_compa_lee). Dentro de una transacción con quién pide. */
export async function frenoConCandado(c: PoolClient, negocio: string, borrador: boolean, hilo: string): Promise<CasoMensajes | null> {
  if (!(await c.query(`select 1 from chat_threads where id = $1::bigint for update`, [/^\d{1,18}$/.test(hilo) ? hilo : "0"])).rowCount) return "reservado";
  return frenoMensajes(negocio, borrador, hilo, c);
}
/* Lo que se le dice al negocio cuando pide algo que ahí no se hace (encender, probar o un borrador). */
export const TXT_FRENO: Record<CasoMensajes, { es: string; en: string }> = {
  salud: { es: "En Doctores y Medicina, El Compa no entra en los mensajes con tus pacientes: contestas tú.", en: "In Doctors and Medicine, El Compa stays out of the messages with your patients: you reply yourself." },
  abogados: { es: "En abogados e inmigración, y mientras no elijas a qué te dedicas, El Compa no entra en los mensajes con tus clientes: contestas tú.", en: "In legal and immigration services, and until you choose what you do, El Compa stays out of the messages with your clients: you reply yourself." },
  reservado: { es: "En tu tipo de negocio El Compa no lee ni contesta mensajes: lo que te escriben es confidencial. Contestas tú o tu equipo, y tu respuesta fuera de horario sigue igual.", en: "For your type of business, El Compa does not read or answer messages: what people write to you is confidential. You or your team reply, and your closed-hours reply stays the same." },
  chat: { es: "En este chat El Compa no lee ni contesta: trata de algo confidencial, o no sabemos de qué servicio viene. Contestas tú o tu equipo.", en: "El Compa does not read or answer in this chat: it is about something confidential, or we can’t tell which service it came from. You or your team reply." },
  profesionales: { es: "En Profesionales, El Compa no contesta solo a tus clientes. En Mensajes puedes pedirle un borrador: lo revisas y lo mandas tú.", en: "In Professionals, El Compa does not reply to your clients on its own. In Messages you can ask it for a draft: you review it and send it yourself." },
};

export type Disponible = { ok: true } | { ok: false; por: "produccion" | "nivel" | "canal" | "ciudad" | "negocio" | CasoMensajes };
/* `mensajes`: lo que se pide lee los mensajes del negocio con su cliente (el borrador de «Sugerir respuesta»); auto_reply siempre los lee. */
export async function disponible(x: { uso: Uso; canal: Canal; ciudad: string | null; negocio?: string | null; mensajes?: boolean; donde?: Donde }): Promise<Disponible> {
  if (candadoProduccion()) return { ok: false, por: "produccion" };
  const freno = (x.uso === "auto_reply" || x.mensajes) && x.negocio ? await frenoMensajes(x.negocio, x.uso !== "auto_reply", x.donde ?? null) : null;
  if (freno) return { ok: false, por: freno };
  const r = (await db().query<{ nivel: boolean | null; canal: boolean | null; ciudad: boolean; negocio: boolean }>(
    `select (select enabled from feature_flags where key = $1) as nivel, (select enabled from feature_flags where key = $2) as canal,
            exists (select 1 from compa_pauses where scope = 'city' and city_id = $3 and lifted_at is null and (use is null or use = $5)) as ciudad,
            exists (select 1 from compa_pauses where scope = 'business' and business_id = $4 and lifted_at is null and (use is null or use = $5)) as negocio`,
    [flagUso(x.uso), flagCanal(x.canal), x.ciudad, x.negocio ?? null, x.uso])).rows[0];
  // Una bandera que no existe cuenta como apagada (nunca encendido por accidente).
  if (!r?.nivel) return { ok: false, por: "nivel" };
  if (!r.canal) return { ok: false, por: "canal" };
  if (r.ciudad) return { ok: false, por: "ciudad" };
  if (r.negocio) return { ok: false, por: "negocio" };
  return { ok: true };
}

/* 7h · ¿Sale algo por este canal? (WhatsApp o SMS): el candado de producción y el interruptor POR CANAL. La salida (canales.ts) lo vuelve a
   leer antes de CADA envío: canal apagado = nada sale, aunque el turno ya se haya hecho. */
export async function canalEncendido(canal: "whatsapp" | "sms"): Promise<boolean> {
  if (candadoProduccion()) return false;
  return !!(await db().query<{ on: boolean }>(`select enabled as on from feature_flags where key = $1`, [flagCanal(canal)])).rows[0]?.on;
}

/* ── Super Admin › El Compa › Interruptores ── */
export type EstadoInterruptores = {
  niveles: { uso: Uso; on: boolean; nota: string | null; at: string | null }[];
  canales: { canal: CanalFlag; on: boolean; at: string | null }[];
  pausas: { id: string; scope: "city" | "business"; donde: string; nombre: string; uso: Uso | null; motivo: string; quien: string | null; at: string }[];
  ciudades: { id: string; nombre: string }[];
  candado: boolean;
};
const ISO = (c: string) => `to_char(${c} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
export async function estadoInterruptores(): Promise<EstadoInterruptores> {
  const [F, P, C] = await Promise.all([
    db().query<{ key: string; enabled: boolean; note: string | null; at: string }>(`select key, enabled, note, ${ISO("updated_at")} as at from feature_flags where key like 'compa.%'`),
    db().query<EstadoInterruptores["pausas"][number]>(
      `select p.id::text, p.scope, coalesce(p.city_id, p.business_id) as donde, coalesce(ci.name, b.name, '') as nombre, p.use as uso, p.reason as motivo,
              nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), '') as quien, ${ISO("p.paused_at")} as at
         from compa_pauses p left join cities ci on ci.id = p.city_id left join businesses b on b.id = p.business_id left join users u on u.id = p.paused_by
        where p.lifted_at is null order by p.paused_at desc limit 100`),
    db().query<{ id: string; nombre: string }>(`select id, name as nombre from cities order by name`),
  ]);
  const f = new Map(F.rows.map((x) => [x.key, x]));
  return {
    niveles: NIVELES.map((u) => ({ uso: u, on: !!f.get(flagUso(u))?.enabled, nota: f.get(flagUso(u))?.note ?? null, at: f.get(flagUso(u))?.at ?? null })),
    canales: CANALES.map((c) => ({ canal: c, on: !!f.get(`compa.channel.${c}`)?.enabled, at: f.get(`compa.channel.${c}`)?.at ?? null })),
    pausas: P.rows, ciudades: C.rows, candado: candadoProduccion(),
  };
}

type Res = { ok: true; msg: string } | { ok: false; msg: string };
const limpiar = (m: string) => String(m ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 300);
const ETQ: Record<string, string> = { "compa.use.neighbor": "vecinos", "compa.use.owner": "panel del negocio", "compa.use.auto_reply": "respuestas automáticas", "compa.use.copilot": "copiloto",
  "compa.channel.app": "app y web", "compa.channel.whatsapp": "WhatsApp", "compa.channel.sms": "SMS" };

/* Encender o pausar un nivel o un canal (compa:aprobar; lo revisa la acción). Pausar pide motivo; queda en la auditoría con antes → después. */
export async function cambiarInterruptor(s: Staff, clave: string, encender: boolean, motivo: string): Promise<Res> {
  if (!Object.hasOwn(ETQ, clave)) return { ok: false, msg: "Ese interruptor no existe." };
  const m = limpiar(motivo);
  if (m.length < 3) return { ok: false, msg: "Escribe el motivo: queda en el historial." };
  return tx(async (c): Promise<Res> => {
    const a = (await c.query<{ enabled: boolean }>(`select enabled from feature_flags where key = $1 for update`, [clave])).rows[0];
    if (!a) return { ok: false, msg: "Ese interruptor no existe." };
    if (a.enabled === encender) return { ok: false, msg: encender ? "Ya está encendido." : "Ya está en pausa." };
    await c.query(`update feature_flags set enabled = $2, updated_at = now(), updated_by = $3 where key = $1`, [clave, encender, s.id]);
    await auditar(c, { actor: s.id, action: encender ? "compa.encender" : "compa.pausar", targetKind: "feature_flag", targetId: clave,
      before: { [`El Compa · ${ETQ[clave]}`]: a.enabled ? "encendido" : "en pausa" }, after: { [`El Compa · ${ETQ[clave]}`]: encender ? "encendido" : "en pausa" }, reason: m });
    return { ok: true, msg: encender ? `Encendido: El Compa · ${ETQ[clave]}.` : `En pausa: El Compa · ${ETQ[clave]}. La gente ve el camino de siempre.` };
  });
}

/* Pausar El Compa en una ciudad o en un negocio (todo o un nivel), y levantar la pausa. Nada se borra: la pausa guarda quién, cuándo y por qué. */
export async function pausarEn(s: Staff, x: { scope: "city" | "business"; donde: string; uso: Uso | null }, motivo: string): Promise<Res> {
  const m = limpiar(motivo);
  if (m.length < 3) return { ok: false, msg: "Escribe el motivo: queda en el historial." };
  if (x.uso && !NIVELES.includes(x.uso)) return { ok: false, msg: "Ese nivel no existe." };
  const donde = String(x.donde ?? "").trim().toLowerCase().slice(0, 80);
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return tx(async (c): Promise<Res> => {
    const d = x.scope === "city"
      ? (await c.query<{ id: string; nombre: string }>(`select id, name as nombre from cities where id = $1`, [donde])).rows[0]
      : (await c.query<{ id: string; nombre: string }>(`select id, name as nombre from businesses where (id = $1 or lower(name) = $1) and status <> 'merged' order by (id = $1) desc limit 1`, [donde])).rows[0];
    if (!d) return { ok: false, msg: x.scope === "city" ? "Esa ciudad no existe." : "Ese negocio no existe (escribe su id o su nombre exacto)." };
    // 30 nov (0260 · revisión de Fable, M1) · Ni pausar El Compa en su propio negocio (la ruta de al lado de «Apagar El Compa aquí»). Guardián equipoNoActuaSobreSuNegocio.
    const neg = x.scope === "business" ? d.id : null;
    if (await esSuNegocio(c, s.id, neg)) return { ok: false, msg: E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): another team member does it.") };
    const ya = await c.query(`select 1 from compa_pauses where scope = $1 and coalesce(city_id, business_id) = $2 and coalesce(use, '*') = coalesce($3, '*') and lifted_at is null`, [x.scope, d.id, x.uso]);
    if (ya.rowCount) return { ok: false, msg: "Ya está en pausa ahí." };
    await c.query(`insert into compa_pauses (scope, city_id, business_id, use, reason, paused_by) values ($1, $2, $3, $4, $5, $6)`,
      [x.scope, x.scope === "city" ? d.id : null, x.scope === "business" ? d.id : null, x.uso, m, s.id]);
    await auditar(c, { actor: s.id, action: "compa.pausar_en", targetKind: x.scope === "city" ? "city" : "business", targetId: d.id, city: x.scope === "city" ? d.id : null,
      before: { [`El Compa en ${d.nombre}`]: "encendido" }, after: { [`El Compa en ${d.nombre}`]: `en pausa${x.uso ? ` (${ETQ[flagUso(x.uso)]})` : ""}` }, reason: m });
    return { ok: true, msg: `En pausa en ${d.nombre}. Ahí la gente ve el camino de siempre.` };
  });
}
export async function levantarPausa(s: Staff, id: string, motivo: string): Promise<Res> {
  const m = limpiar(motivo);
  if (m.length < 3) return { ok: false, msg: "Escribe el motivo: queda en el historial." };
  if (!/^\d{1,12}$/.test(String(id ?? ""))) return { ok: false, msg: "Esa pausa no existe." };
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return tx(async (c): Promise<Res> => {
    const p = (await c.query<{ scope: string; donde: string; city_id: string | null; nombre: string; negocio: string | null }>(
      `select p.scope, coalesce(p.city_id, p.business_id) as donde, p.city_id, p.business_id as negocio, coalesce(ci.name, b.name, '') as nombre
         from compa_pauses p left join cities ci on ci.id = p.city_id left join businesses b on b.id = p.business_id where p.id = $1 and p.lifted_at is null for update of p`, [id])).rows[0];
    if (!p) return { ok: false, msg: "Esa pausa ya se levantó." };
    // 30 nov (0260 · revisión de Fable, M1) · Ni levantar la pausa de El Compa en su propio negocio. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, p.negocio)) return { ok: false, msg: E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): another team member does it.") };
    await c.query(`update compa_pauses set lifted_at = now(), lifted_by = $2, lift_reason = $3 where id = $1`, [id, s.id, m]);
    await auditar(c, { actor: s.id, action: "compa.levantar", targetKind: p.scope === "city" ? "city" : "business", targetId: p.donde, city: p.city_id,
      before: { [`El Compa en ${p.nombre}`]: "en pausa" }, after: { [`El Compa en ${p.nombre}`]: "encendido" }, reason: m });
    return { ok: true, msg: "Pausa levantada: El Compa vuelve a contestar ahí." };
  });
}

/* ── 7f · Respuestas automáticas ──
   - La pausa de To'Latino en un negocio («Apagar El Compa aquí», Super Admin) es la misma de arriba: compa_pauses del negocio con el nivel
     auto_reply (o todo El Compa). pausaAuto() la lee para el panel y el Super Admin.
   - «Apagar El Compa aquí» en UNA conversación de Mensajes (desde el reporte de un cliente): chat_threads.compa_off_*, con motivo y auditoría; se
     enciende otra vez, no se borra. hiloApagado() la lee en cada respuesta. Apagado = el camino de siempre (la respuesta fija, si el negocio la
     tiene). */
export async function pausaAuto(negocio: string): Promise<{ id: string; motivo: string; at: string; todo: boolean } | null> {
  return (await db().query<{ id: string; motivo: string; at: string; todo: boolean }>(
    `select id::text, reason as motivo, ${ISO("paused_at")} as at, use is null as todo from compa_pauses
      where scope = 'business' and business_id = $1 and lifted_at is null and (use is null or use = 'auto_reply') order by paused_at desc limit 1`, [String(negocio ?? "")])).rows[0] ?? null;
}
export async function hiloApagado(hilo: string | number): Promise<boolean> {
  return !!(await qAcceso({ sistema: "compa-auto" }, `select 1 from chat_threads where id = $1 and compa_off_at is not null`, [Number(hilo) || 0])).rowCount;
}
export async function apagarEnHilo(s: Staff, hilo: string | number, encender: boolean, motivo: string): Promise<Res> {
  const m = limpiar(motivo);
  if (m.length < 3) return { ok: false, msg: "Escribe el motivo: queda en el historial." };
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return txAcceso({ equipo: s.id }, async (c): Promise<Res> => {
    const t = (await c.query<{ id: string; off: boolean; city: string | null; negocio: string; bid: string }>(
      `select t.id::text, t.compa_off_at is not null as off, t.city_id as city, b.name as negocio, b.id as bid from chat_threads t join businesses b on b.id = t.business_id where t.id = $1 for update of t`, [Number(hilo) || 0])).rows[0];
    if (!t) return { ok: false, msg: "Esa conversación no existe." };
    // 30 nov (0260 · revisión de Fable, M4) · Ni apagar o encender El Compa en una conversación de su propio negocio. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, t.bid)) return { ok: false, msg: E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): another team member does it.") };
    if (t.off === !encender) return { ok: false, msg: encender ? "El Compa ya contesta en esta conversación." : "El Compa ya está apagado en esta conversación." };
    await c.query(encender ? `update chat_threads set compa_off_at = null, compa_off_by = null, compa_off_reason = null, compa_pending_until = null where id = $1`
      : `update chat_threads set compa_off_at = now(), compa_off_by = $2, compa_off_reason = $3, compa_pending_until = null where id = $1`, encender ? [t.id] : [t.id, s.id, m]);
    await auditar(c, { actor: s.id, action: encender ? "compa.encender_hilo" : "compa.apagar_hilo", targetKind: "chat_thread", targetId: t.id, city: t.city,
      before: { [`El Compa en una conversación de ${t.negocio}`]: encender ? "apagado" : "encendido" }, after: { [`El Compa en una conversación de ${t.negocio}`]: encender ? "encendido" : "apagado" }, reason: m });
    return { ok: true, msg: encender ? "El Compa vuelve a contestar en esta conversación." : "Listo: El Compa ya no contesta en esta conversación. El negocio la ve como siempre." };
  });
}
